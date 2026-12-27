'use strict';
function receiptMonthKey(x){return feeReceiptMonth(x)}
function receiptOrderTime(raw){
 const day=feeReceiptDay(raw);if(!day)return -Infinity;
 const text=String(raw??'').trim();
 const zoned=/T.+(?:Z|[+-]\d{2}:\d{2})$/i.test(text);
 const local=text.match(/[ T](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)$/)?.[1]||'00:00:00';
 const ms=Date.parse(zoned?text:day.replaceAll('/','-')+'T'+local+'+08:00');
 return Number.isFinite(ms)?ms:-Infinity;
}
function receiptMonths(items,key){
 const out=new Map();for(const x of items){const m=receiptMonthKey(key(x));if(!out.has(m))out.set(m,[]);out.get(m).push(x)}
 return [...out].sort(([a],[b])=>a==='日期未記錄'?1:b==='日期未記錄'?-1:b.localeCompare(a)).map(([m,rows])=>[m,rows.sort((a,b)=>{const diff=receiptOrderTime(key(b))-receiptOrderTime(key(a));return Number.isNaN(diff)?0:diff})]);
}
function receiptCard(r){
 return div('card',el('strong',{text:r.status==='已作廢'?'收款確認單（已作廢）':'收款確認單'}),
  el('p',{class:'muted',text:'收款日：'+feeReceiptDateLabel(r.paidAt)+'｜'+r.method+'｜'+r.id}),
  typeof r.collectorName==='string'&&r.collectorName.trim()?el('p',{class:'muted',text:'收款確認：'+r.collectorName.trim()}):null,
  r.status==='已作廢'&&typeof r.voidReason==='string'&&r.voidReason.trim()?el('p',{class:'muted',text:'作廢原因：'+r.voidReason.trim()+(r.voidAt?'｜'+feeReceiptDateLabel(r.voidAt):'')}):null,
  r.status==='已收款'&&r.ack!==undefined?el('p',{class:r.ack?'muted':'hint',text:r.ack?'家長已確認｜'+feeReceiptDateLabel(r.ack.at):'家長尚未確認'}):null,
  ...r.items.map(x=>div('fee-line',div('',el('strong',{text:x.item}),el('div',{class:'muted',text:[x.player,'費用歸屬：'+feeServiceLabel(x.period)].filter(Boolean).join('｜')})),feeMoneyTag(x.amount))),
  div('fee-line',el('strong',{text:'可查看明細合計'}),feeMoneyTag(r.total)));
}
function receiptDialog(title,body){
 const pop=el('dialog',{'aria-label':title,class:'receipt-dialog'});
 const close=btn('關閉',()=>{if(pop.dataset.pending!=='true')pop.close()},'receipt-close');
 pop.append(el('h2',{text:title}),body,close);pop.addEventListener('close',()=>pop.remove(),{once:true});
 document.body.append(pop);pop.showModal();return pop;
}
function receiptViewButton(r){return btn('查看收款確認單',()=>receiptDialog('收款確認單',receiptCard(r)))}
const receiptListCache=new Map();
const receiptPending=new Map();
let receiptCacheEpoch=0;
function receiptListRead(manager=false){
 const scope=roleRequestScope(),generation=receiptCacheEpoch,key=scope+'|'+manager+'|'+generation;
 const cached=receiptListCache.get(key);
 if(cached&&Date.now()-cached.at<20000)return Promise.resolve(cached.data);
 if(receiptPending.has(key))return receiptPending.get(key);
 const pending=api('feeReceiptList',manager?{manager:true}:{}).then(data=>{
  if(scope!==roleRequestScope())throw roleScopeError();
  if(generation!==receiptCacheEpoch)return receiptListRead(manager);
  for(const [k,value] of receiptListCache)if(Date.now()-value.at>=20000||!k.startsWith(scope+'|'))receiptListCache.delete(k);
  receiptListCache.set(key,{at:Date.now(),data});return data;
 }).finally(()=>receiptPending.delete(key));
 receiptPending.set(key,pending);return pending;
}
function receiptListInvalidate(){receiptCacheEpoch++;receiptListCache.clear()}
// 第四十五批：家長確認收款確認單（舊後端沒有這個功能時不顯示）
const receiptAcksPending=new Map();
function receiptAcksRead(manager=false){
 const scope=roleRequestScope(),generation=receiptCacheEpoch,key=scope+'|'+manager+'|'+generation;
 if(receiptAcksPending.has(key))return receiptAcksPending.get(key);
 const pending=api('feeReceiptAcks',manager?{manager:true}:{}).then(d=>{
  if(scope!==roleRequestScope()||generation!==receiptCacheEpoch)return null;
  return d&&typeof d.acks==='object'&&d.acks?d.acks:null;
 }).catch(()=>null).finally(()=>receiptAcksPending.delete(key));
 receiptAcksPending.set(key,pending);return pending;
}
function receiptWithAcks(manager=false){
 const scope=roleRequestScope(),generation=receiptCacheEpoch;
 return Promise.all([receiptListRead(manager),receiptAcksRead(manager)]).then(([d,acks])=>{
  if(scope!==roleRequestScope())throw roleScopeError();
  if(generation!==receiptCacheEpoch)return receiptWithAcks(manager);
  const all=Array.isArray(d?.receipts)?d.receipts:[];
  return {...d,receipts:acks?all.map(r=>Object.prototype.hasOwnProperty.call(acks,r.id)?{...r,ack:acks[r.id]}:r):all};
 });
}
// Preserve deliberate receipt expansion through background fee refresh, but never across roles.
const receiptFoldOpen_=new Map();let receiptFoldScope_='';
function receiptFold_(key,label,children,onOpen){
 const scope=roleRequestScope();
 if(receiptFoldScope_!==scope){receiptFoldOpen_.clear();receiptFoldScope_=scope;}
 const d=fold(label,...children);d.open=receiptFoldOpen_.get(key)===true;
 const active=()=>d.isConnected&&scope===roleRequestScope();
 const start=()=>{if(active()&&d.open&&onOpen&&!d.dataset.requested){d.dataset.requested='true';onOpen()}};
 d.querySelector('summary')?.addEventListener('click',()=>{if(active())receiptFoldOpen_.set(key,!d.open)});
 d.addEventListener('toggle',()=>{if(active()){receiptFoldOpen_.set(key,d.open);start()}});
 if(d.open)queueMicrotask(start);
 return d;
}

function receiptMemberArea(){
 const scope=roleRequestScope();
 const box=div('receipt-member-area');box.hidden=true;
 const load=()=>{receiptWithAcks().then(d=>{
  if(!box.isConnected||scope!==roleRequestScope())return;
  const all=Array.isArray(d.receipts)?d.receipts:[];
  box.hidden=!all.length;
  const months=receiptMonths(all,r=>r.paidAt).map(([m,rs])=>receiptFold_('member-month:'+m,(m==='日期未記錄'?m:feeServicePeriod(m).group+' 實收')+'｜收款確認單（'+rs.length+' 張）',rs.map(r=>div('fee-line',el('span',{text:feeReceiptDateLabel(r.paidAt)+'｜'+r.method+'｜'+(r.status==='已作廢'?'已作廢':feeMoney(r.total))+(r.status==='已收款'&&r.ack?'｜已確認':'')}),div('fee-actions',receiptViewButton(r),receiptAckButton(r))))));
  box.replaceChildren(...(all.length?[receiptFold_('member-root','已繳紀錄｜收款確認單',months)]:[]));
 }).catch(()=>{if(box.isConnected&&scope===roleRequestScope()){box.hidden=false;box.replaceChildren(el('p',{class:'muted',text:'收款確認單暫時無法載入。'}),btn('重試',load))}})};
 queueMicrotask(()=>{if(box.isConnected&&scope===roleRequestScope())load()});
 return box;
}
function receiptEligibleCharges(charges){return charges.filter(c=>c.status==='未繳'&&Number.isSafeInteger(c.amount)&&c.amount>0)}
function receiptAckMatches(r,attempt){
 if(!r||r.id!=='RC-'+attempt.requestId||!['已收款','已作廢'].includes(r.status))return false;
 if(r.method!==attempt.method||!Number.isSafeInteger(r.total)||r.total!==attempt.total||!Array.isArray(r.items)||r.items.length!==attempt.chargeIds.length)return false;
 const ids=r.items.map(x=>x?.chargeId);
 return ids.every(x=>typeof x==='string'&&x)&&new Set(ids).size===ids.length&&ids.every(x=>attempt.chargeIds.includes(x))&&r.items.every(x=>Number.isSafeInteger(x.amount)&&x.amount>0&&attempt.amounts.some(y=>y.id===x.chargeId&&y.amount===x.amount))&&r.items.reduce((n,x)=>n+x.amount,0)===attempt.total;
}
function receiptConfirmForm(charges,seed=''){
 const eligible=receiptEligibleCharges(charges);
 if(!eligible.length){msg('目前沒有可確認的款項。');return}
 const receiptScope=roleRequestScope();const selected=new Set(eligible.some(c=>c.id===seed)?[seed]:[]);
 let retry=null,pending=false;
 const content=div('receipt-form');
 const sum=el('strong',{class:'receipt-total'});
 const status=el('p',{role:'status',class:'muted'});
 const method=el('select',{'aria-label':'付款方式'},el('option',{value:'現金',text:'現金'}),el('option',{value:'轉帳',text:'轉帳'}));
 const chosen=()=>eligible.filter(c=>selected.has(c.id));
 const total=()=>chosen().reduce((t,x)=>t+x.amount,0);
 const submit=btn('確認收款',async()=>{
  if(pending||!selected.size||selected.size>40)return;
  if(receiptScope!==roleRequestScope()||parentView()||previewAs()||!hasPerm('收費管理')){status.textContent='身分已切換，請重新開啟收款。';return;}
  const signature=JSON.stringify([method.value,[...selected].sort(),total()]);
  if(retry&&retry.signature!==signature){status.textContent='上一筆結果未確認，請保留原勾選與付款方式重試。';return}
  if(!await feeWriteConfirm_(chosen().map(c=>c.player+'｜'+c.item+' '+feeMoney(c.amount)).join('\n')+'\n未繳 → 已繳（'+method.value+'）｜'+feeMoney(total())+'？'))return;
  if(pending||signature!==JSON.stringify([method.value,[...selected].sort(),total()]))return;
  if(!retry)retry={signature,requestId:crypto.randomUUID(),method:method.value,chargeIds:[...selected],total:total(),amounts:chosen().map(c=>({id:c.id,amount:c.amount}))};
  pending=true;pop.dataset.pending='true';update();status.textContent='正在儲存…';
  try{
   const r=await api('feeReceiptConfirm',{requestId:retry.requestId,method:retry.method,chargeIds:retry.chargeIds,total:retry.total});
   if(!receiptAckMatches(r,retry))throw Error('尚未收到完整確認單，請保留原勾選重試。');
   retry=null;receiptListInvalidate();pop.close();
   msg(r.status==='已作廢'?'這次送出的確認單已作廢，不會重新登記。':'已確認收款並產生確認單');
   try{await reloadAfterFeeWrite()}catch{msg('確認結果已收到，但資料重新載入失敗，請回到收費頁重新整理，不要重複收款。')}
  }catch(e){status.textContent=e.message||'未收到確認，請保留原勾選再重試。'}
  finally{pending=false;pop.dataset.pending='false';update()}
 },'good');
 const inputs=[];
 function update(){sum.textContent='實收合計 '+feeMoney(total());submit.disabled=pending||!selected.size||selected.size>40;method.disabled=pending||!!retry;inputs.forEach(x=>{x.disabled=pending||!!retry})}
 const list=eligible.map(c=>{
  const input=el('input',{type:'checkbox'});
  inputs.push(input);input.checked=selected.has(c.id);
  input.addEventListener('change',()=>{input.checked?selected.add(c.id):selected.delete(c.id);update()});
  return el('label',{class:'receipt-option'},input,el('span',{text:feePlayerName(c.playerId)+'｜'+c.item}),feeMoneyTag(c.amount));
 });
 content.append(el('p',{class:'muted',text:'只勾選這一次付款包含的項目；同次付款會開一張確認單。'}),div('receipt-choices',...list),method,sum,submit,status);
 update();
 const pop=receiptDialog('確認收款',content);
 pop.addEventListener('cancel',e=>{if(pending)e.preventDefault()});
 pop.addEventListener('close',()=>{if(retry&&receiptScope===roleRequestScope()){receiptListInvalidate();msg('上一筆收款結果仍未核對。請先重新整理費用與確認單，確認後才再收款。');feeReload().catch(()=>{msg('資料尚未更新，請先重新載入再核對是否已收款。')});}} ,{once:true});
}
function receiptAdminArea(){
 const scope=roleRequestScope();
 const list=div('',el('p',{class:'muted',text:'正在載入確認單…'}));
 const load=()=>receiptWithAcks(true).then(d=>{
  if(!list.isConnected||scope!==roleRequestScope())return;
  list.replaceChildren(...(d.receipts?.length?receiptMonths(d.receipts,r=>r.paidAt).map(([m,rs])=>receiptFold_('admin-month:'+m,(m==='日期未記錄'?m:feeServicePeriod(m).group+' 實收')+'｜確認單（'+rs.length+' 張）',rs.map(r=>{
   const action=r.status==='已收款'?btn('作廢確認單',()=>receiptVoidForm(r),'danger'):null;
   return div('fee-line',el('span',{text:feeReceiptDateLabel(r.paidAt)+'｜'+r.status+'｜'+feeMoney(r.total)+(r.status==='已收款'&&r.ack!==undefined?'｜'+(r.ack?'家長已確認':'家長未確認'):'')}),div('fee-actions',receiptViewButton(r),action));
  }))):[el('p',{class:'muted',text:'目前沒有收款確認單。'})]));
 }).catch(()=>{if(list.isConnected&&scope===roleRequestScope())list.replaceChildren(el('p',{class:'muted',text:'無法載入收款確認單。'}),btn('重試',load))});
 return receiptFold_('admin-root','查收款確認單',[list],load);
}

function receiptVoidAckMatches(result,prior){return result?.status==='已作廢'&&typeof prior?.id==='string'&&prior.id.startsWith('RC-')&&Array.isArray(prior.items)&&receiptAckMatches(result,{requestId:prior.id.slice(3),method:prior.method,total:prior.total,chargeIds:prior.items.map(x=>x.chargeId),amounts:prior.items.map(x=>({id:x.chargeId,amount:x.amount}))});}

function receiptVoidResultMessage_(result,reason){return typeof result?.voidReason==='string'&&result.voidReason.trim()&&result.voidReason.trim()!==reason?'此單已作廢，保留原先作廢原因。':'已作廢，原單保留紀錄';}
function receiptVoidForm(r){
 if(!r||r.status!=='已收款'||parentView()||previewAs()||!hasPerm('收費管理'))return;
 const scope=roleRequestScope(),reason=el('textarea',{'aria-label':'作廢原因',maxlength:'120',rows:'3',placeholder:'請填寫作廢原因'});
 const status=el('p',{role:'status',class:'muted'});let pending=false,pop,retryReason=null;
 const submit=btn('確認作廢',async()=>{
  const why=reason.value.trim();if(pending||!why||why.length>120)return;
  if(retryReason!==null&&why!==retryReason){status.textContent='作廢結果未核對，請保留原原因重試。';return;}
  if(scope!==roleRequestScope()||parentView()||previewAs()||!hasPerm('收費管理')){status.textContent='身分已切換，請重新開啟確認單。';return;}
  if(!await feeWriteConfirm_(r.items.map(x=>x.player+'｜'+x.item+' '+feeMoney(x.amount)).join('\n')+'\n已收款 → 作廢（原款恢復未繳）｜'+feeMoney(r.total)+'\n原因：'+why))return;
  if(pending||why!==reason.value.trim())return;
  retryReason=why;pending=true;pop.dataset.pending='true';update();status.textContent='正在作廢…';
  try{
   const result=await api('feeReceiptVoid',{id:r.id,reason:why});
   if(!receiptVoidAckMatches(result,r))throw Error('作廢結果尚未核對，請保留原因並重新確認。');
   retryReason=null;receiptListInvalidate();pop.close();msg(receiptVoidResultMessage_(result,why));
   try{await reloadAfterFeeWrite()}catch{msg('作廢完成，但費用頁尚未更新，請重新載入確認，不要重送。')}
  }catch(e){status.textContent=e.message||'作廢結果尚未確認。'}
  finally{pending=false;pop.dataset.pending='false';update()}
 },'danger');
 const update=()=>{reason.disabled=pending||retryReason!==null;submit.disabled=pending||!reason.value.trim()||reason.value.trim().length>120};
 reason.addEventListener('input',update);update();
 pop=receiptDialog('作廢確認單',div('receipt-form',el('p',{text:'作廢 '+feeMoney(r.total)+' 的確認單後，原費用回到未繳；確認單保留作廢紀錄。'}),el('label',{},'作廢原因',reason),submit,status));
 pop.addEventListener('cancel',e=>{if(pending)e.preventDefault()});
 pop.addEventListener('close',()=>{if(retryReason!==null&&scope===roleRequestScope()){receiptListInvalidate();msg('作廢結果仍未核對，請重新載入確認單後再處理。');feeReload().catch(()=>msg('資料尚未更新，請重新載入核對。'));}},{once:true});reason.focus?.();
}

// ===== 第四十五批：家長確認收款確認單 =====
function receiptAckButton(r){
 if(!r||r.status!=='已收款'||r.ack!==null||previewAs())return null;
 return btn('確認',()=>run(async()=>{
  if(!(await askConfirm('確認已付 '+feeMoney(r.total)+'（收款日 '+feeReceiptDateLabel(r.paidAt)+'）？',{ok:'確認',cancel:'取消'})))return;
  const out=await api('feeReceiptAck',{id:r.id});
  if(out?.id!==r.id||!out?.ack?.at)throw Error('還沒收到確認結果，請重新整理再看一次。');
  receiptListInvalidate();msg('已確認收款確認單');render();
 }),'good');
}
// 有還沒確認的確認單才出現，沒有就不顯示
function receiptAckPrompt(){
 const scope=roleRequestScope(),box=div('receipt-ack-prompt');
 receiptWithAcks().then(d=>{
  if(scope!==roleRequestScope())return;
  const wait=(d.receipts||[]).filter(r=>r.status==='已收款'&&r.ack===null);
  if(!wait.length)return;
  box.replaceChildren(div('card',el('strong',{text:'有 '+wait.length+' 張收款確認單等你確認'}),
   ...wait.map(r=>div('fee-line',el('span',{text:feeReceiptDateLabel(r.paidAt)+'｜'+r.method+'｜'+feeMoney(r.total)}),div('fee-actions',receiptViewButton(r),receiptAckButton(r))))));
 }).catch(()=>{});
 return box;
}
// ===== 第四十五批：收款（月繳可以先收下一期） =====
function prepayPeriodText(c,n){const ps=c.periods.slice(0,n);return !ps.length?'這次不收':ps.length===1?ps[0].label:ps[0].label+' ～ '+ps[ps.length-1].label}
function prepayForm(seed=''){
 if(parentView()||previewAs()||!hasPerm('收費管理'))return;
 const scope=roleRequestScope(),players=feeSortedPlayers();
 const who=el('select',{'aria-label':'選擇球員'},el('option',{value:'',text:'請選球員'}),...players.map(p=>el('option',{value:p.id,text:feePlayerName(p.id)})));
 who.value=players.some(p=>p.id===seed)?seed:'';
 const body=div('receipt-form'),status=el('p',{role:'status',class:'muted'});
 let view=null,counts={},retry=null,pending=false,seq=0,pop=null;
 const method=el('select',{'aria-label':'付款方式'},el('option',{value:'現金',text:'現金'}),el('option',{value:'轉帳',text:'轉帳'}));
 const sum=el('strong',{class:'receipt-total'});
 const chosen=()=>(view?.categories||[]).filter(c=>counts[c.category]>0);
 const total=()=>chosen().reduce((t,c)=>t+c.periods.slice(0,counts[c.category]).reduce((n,x)=>n+x.amount,0),0);
 const submit=btn('收款',async()=>{
  if(pending||!view||!chosen().length)return;
  if(scope!==roleRequestScope()||parentView()||previewAs()||!hasPerm('收費管理')){status.textContent='身分已切換，請重新開啟收款。';return}
  const items=chosen().map(c=>({category:c.category,count:counts[c.category],from:c.periods[0].period}));
  const signature=JSON.stringify([view.playerId,method.value,items,total()]);
  if(retry&&retry.signature!==signature){status.textContent='上一筆結果還沒確認，請保留原本的選擇再按一次收款。';return}
  if(!await feeWriteConfirm_(feePlayerName(view.playerId)+'\n'+chosen().map(c=>c.category+'｜'+prepayPeriodText(c,counts[c.category])).join('\n')+'\n收款 '+feeMoney(total())+'（'+method.value+'）？'))return;
  if(pending||signature!==JSON.stringify([view.playerId,method.value,chosen().map(c=>({category:c.category,count:counts[c.category],from:c.periods[0].period})),total()]))return;
  if(!retry)retry={signature,requestId:crypto.randomUUID(),playerId:view.playerId,method:method.value,items,total:total()};
  pending=true;pop.dataset.pending='true';update();status.textContent='正在收款…';
  try{
   const r=await api('feePrepay',{requestId:retry.requestId,playerId:retry.playerId,method:retry.method,items:retry.items,total:retry.total});
   if(r?.id!=='RC-'+retry.requestId||r.status!=='已收款'||r.total!==retry.total)throw Error('還沒收到完整確認單，請保留原本的選擇再按一次收款。');
   retry=null;receiptListInvalidate();pop.close();msg('已收款並產生確認單，家長可以在「我的費用」確認');
   try{await reloadAfterFeeWrite()}catch{msg('收款已完成，但費用頁還沒更新，請重新整理，不要重複收款。')}
  }catch(e){status.textContent=e.message||'還沒收到結果，請保留原本的選擇再按一次收款。'}
  finally{pending=false;if(pop)pop.dataset.pending='false';update()}
 },'good');
 function update(){sum.textContent='實收合計 '+feeMoney(total());submit.disabled=pending||!chosen().length;method.disabled=pending||!!retry;who.disabled=pending||!!retry;body.querySelectorAll('.prepay-step button').forEach(b=>{b.disabled=pending||!!retry||b.dataset.off==='true'})}
 const draw=()=>{
  if(!view){body.replaceChildren();update();return}
  if(!view.categories.length){body.replaceChildren(el('p',{class:'hint',text:'這位球員沒有月繳可以先收。要先收下一期，請先到「繳費方式」改成月繳；次繳的費用要點名確認後才會出現。'}));update();return}
  body.replaceChildren(...view.categories.map(c=>{
   const n=counts[c.category],unit='個月';
   const minus=btn('－',()=>{counts[c.category]=Math.max(0,counts[c.category]-1);draw()}),plus=btn('＋',()=>{counts[c.category]=Math.min(c.periods.length,counts[c.category]+1);draw()});
   minus.dataset.off=String(n<=0);plus.dataset.off=String(n>=c.periods.length);
   minus.setAttribute('aria-label',c.category+'少收一期');plus.setAttribute('aria-label',c.category+'多收一期');
   const money=c.periods.slice(0,n).reduce((t,x)=>t+x.amount,0);
   return div('card prepay-cat',div('fee-line',el('strong',{text:c.category+'（'+c.method+'）'}),feeMoneyTag(money)),
    div('prepay-step',minus,el('b',{class:'prepay-count',text:n+' '+unit}),plus),
    el('p',{class:'muted',text:prepayPeriodText(c,n)}));
  }),el('label',{},'付款方式',method),sum);
  update();
 };
 const load=async()=>{
  const id=who.value,n=++seq;view=null;counts={};retry=null;draw();
  if(!id){status.textContent='';return}
  status.textContent='正在讀取可收的期別…';
  try{
   const v=await api('feePrepayView',{playerId:id});
   if(n!==seq||who.value!==id||scope!==roleRequestScope())return;
   if(!Array.isArray(v?.categories))throw Error('沒有收到可收的期別。');
   view={...v,categories:v.categories.filter(c=>c.category==='訓練費')};view.categories.forEach(c=>{counts[c.category]=1});status.textContent='';draw();
  }catch(e){if(n===seq)status.textContent=(e.message||'讀取失敗')+'，請重試。'}
 };
 who.addEventListener('change',load);
 pop=receiptDialog('收款',div('receipt-form',el('p',{class:'muted',text:'月繳可以先收下一期。按收款會開好那幾期的帳，並產生確認單給家長確認。'}),el('label',{},'球員',who),body,submit,status));
 pop.addEventListener('cancel',e=>{if(pending)e.preventDefault()});
 pop.addEventListener('close',()=>{if(retry&&scope===roleRequestScope()){receiptListInvalidate();msg('上一筆收款結果還沒核對，請先重新整理費用與確認單，確認後再收款。');feeReload().catch(()=>{})}},{once:true});
 if(who.value)load();else update();
}
