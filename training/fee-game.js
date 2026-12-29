'use strict';
// 收費（只記帳）與報名（課程、比賽、球隊活動）。
// 管理員：管理中心「收費管理」「報名管理」；球員／家長：「我的費用」「報名專區」。
// 指定賽事只從會員介面撤下；管理員仍可查賽果、報名和作廢紀錄。
const ARCHIVED_MEMBER_GAME='第30屆台中曲棍球聯賽季後賽';
const archivedMemberGameName=name=>String(name||'').replace(/\s/gu,'').replace(/臺/g,'台')===ARCHIVED_MEMBER_GAME;
const archivedMemberGame=g=>g?.status==='已刪除'||archivedMemberGameName(g?.name);
function archivedMemberGameIds(d){
 return new Set([...(d?.games||[]).filter(archivedMemberGame).map(g=>g.id),
  ...(d?.matches||[]).filter(m=>archivedMemberGameName(m.game)).map(m=>m.gameId)].filter(Boolean));
}
const visibleMemberMatch=(m,hidden)=>!archivedMemberGameName(m.game)&&!hidden.has(m.gameId);
let feeData=null,feeLoading=null,feeTab='收費總覽',feeFilter='未繳',feePlayer='',feeRemindPreview=null,feeMemberData=null;
const FEE_TRAIN=['次繳','月繳','大學生月繳','不收'];
const feeMoney=n=>n===null||n===undefined||n===''?'金額待定':'$'+Number(n).toLocaleString('en-US');
const feeMoneyTag=n=>el('span',{class:'fee-money',text:feeMoney(n)});
const feeSum=list=>list.reduce((s,c)=>s+(Number(c.amount)||0),0);
// 第十三批：金額待定的費用不算已繳、也不算未繳金額，另外標出「金額待定」
const feeTbd=c=>c.status==='未繳'&&(c.amount===null||c.amount===undefined||c.amount==='');
function feeOutstanding(list){
 const live=list.filter(c=>c.status!=='作廢'),open=live.filter(c=>c.status==='未繳');
 const known=open.filter(c=>!feeTbd(c));
 return {known, pending:open.length-known.length, total:feeSum(known), hasPaid:live.some(c=>c.status==='已繳')};
}
function feeDueText(list){
 const {known,pending:tbd,total,hasPaid}=feeOutstanding(list);
 const parts=[known.length?'未繳 '+feeMoney(total):'',tbd?'金額待定 '+tbd+' 筆':''].filter(Boolean);
 return {text:parts.length?parts.join('、'):hasPaid?'都繳清了':'目前沒有費用紀錄',due:known.length>0,tbd,clear:!known.length&&!tbd};
}
function campMemberFees(d,pid){const ids=new Set((d.games||[]).filter(g=>g.mode==='外部報名').map(g=>g.id));return (d.regs||[]).filter(r=>r.playerId===pid&&ids.has(r.gameId)&&r.status==='已核准'&&r.amount!=null&&['待確認收款','已核對','已收款'].includes(r.feeStatus)).map(r=>({id:r.id,playerId:pid,amount:r.amount,status:r.feeStatus==='已收款'?'已繳':'未繳'}))}
function feeDueTag(list){const d=feeDueText(list);return txt(d.text,d.clear?'fee-clear':d.due?'fee-due':'fee-tbd')}
const COURSE_TYPES=['比賽','精英班特訓','守門員特訓','外部教練課程'],MEMBER_TYPES=['正式球員','合訓球員','一般球員'];
// Member presentation only: raw group names and IDs still drive pricing and qualification.
function memberCourseGroupLabel(name){return ['正式球員','本隊球員','合訓球員','聯訓球員','外隊合訓','一般球員','外隊球員','自由球員','野馬球員','臨時試訓','試訓球員'].includes(String(name||'').trim())?'報名項目':name||''}
const courseDefaultOpen=t=>t==='比賽'?['正式球員','合訓球員']:MEMBER_TYPES.slice();
const courseWord=g=>g?.type==='比賽'?'比賽':'課程';
const feeStatusPill=s=>txt(s,'pill fee-pill '+({'已繳':'att','未繳':'leave','作廢':'neutral','已核准':'att','待審核':'pending','不符資格':'leave','已取消':'neutral','金額待定':'pending'}[s]||'neutral'));
const feeChargePill=c=>feeStatusPill(feeTbd(c)?'金額待定':c.status);
const feeToDateInput=d=>String(d||'').replaceAll('/','-');
function feeInput(label,value='',type='text',attrs={}){const n=el('input',{type,...attrs});n.value=value??'';return {node:el('label',{},label,n),input:n,get:()=>n.value}}
let feeReadEpoch=0,feeLoadScope='';
function feeReadScope(){return roleRequestScope()+'|'+feeReadEpoch}
async function feeReload(){feeReadEpoch++;const scope=feeReadScope(),fresh=await api('feeAdmin');if(scope!==feeReadScope())return;feeData=fresh;render()}
// 同一登入身分、同一讀取重疊時共用請求，不共用寫入或寫入後的強制更新。
const feeReads=new Map();
// 第四十八批：「我的費用」1 分鐘內讀過就直接用剛讀到的（回首頁不再每次重讀）；寫入後的更新照舊直接讀
let feeMineAt=0,feeMineAtScope='',feeMineAtData=null,feeMemberEntryEpoch=0,feeMemberEntrySeen=-1;
function noteFeeMineRead_(d){feeMineAt=Date.now();feeMineAtScope=feeReadScope();feeMineAtData=d}
function feeMineFresh_(){return !!(verifiedAuthScope&&feeMemberData&&feeMemberData===feeMineAtData&&feeMineAtScope===feeReadScope()&&Date.now()-feeMineAt<60000)}
function invalidateFeeReadsAfterWrite_(){
 feeReadEpoch++;feeMineAt=0;feeMineAtScope='';feeMineAtData=null;feeMemberData=null;feeStale=true;
 if(typeof feeCacheClear==='function')feeCacheClear();
}
function readFeeOnce(action,{fresh=false}={}){
 const scope=feeReadScope();
 if(!stateCacheKey)return api(action);
 if(!fresh&&action==='feeMine'&&feeMineFresh_())return Promise.resolve(feeMemberData);
 const key=action+'|'+scope;
 if(feeReads.has(key))return feeReads.get(key);
 const pending=api(action).then(d=>{if(scope!==feeReadScope())throw roleScopeError();if(action==='feeMine')noteFeeMineRead_(d);return d}).finally(()=>feeReads.delete(key));
 feeReads.set(key,pending);return pending;
}
async function reloadAfterFeeWrite(){
 const scope=roleRequestScope();
 try{await feeReload()}
 catch(e){
  if(scope!==roleRequestScope()||e.name==='RoleScopeChanged')return;
  feeStale=false;feeFromCache=false;
  feeData={error:'已儲存，但費用清單未更新。請重新載入，不必再次送出。'};
  msg(feeData.error);render();
 }
}
// 第五十一批：比賽的動作存好就先顯示「已儲存」，清單在背後更新（照第四十八批的做法，不再被「處理中」蓋住）
async function gameReloadQuiet(){if(lastMsg&&!lastMsg.err&&lastMsg.t)toast('✓ '+lastMsg.t,'ok');quietReload++;try{await reloadAfterFeeWrite()}finally{quietReload--}}
// 進入收費／比賽頁：有上次資料先顯示，背景再更新；資料有變才重畫
let feeStale=false;
function feeLoad(){
 const scope=feeReadScope();
 if(feeLoading&&feeLoadScope===scope)return;
 feeLoadScope=scope;
 const request=readFeeOnce('feeAdmin').then(d=>{if(scope!==feeReadScope())return false;const changed=JSON.stringify(d)!==JSON.stringify(feeData);feeData=d;return changed})
  .catch(e=>{if(scope!==feeReadScope()||e.name==='RoleScopeChanged')return false;if(!feeData||feeData.error){feeData={error:e.message};return true}msg(e.message,true);return false})
  .then(changed=>{if(feeLoading!==request)return;feeLoading=null;const shown=feeShowedUpdating;feeShowedUpdating=false;if(scope===feeReadScope()&&(changed||shown)&&((view==='admin'&&['收費管理','課程報名','報名管理'].includes(module))||view==='events'))render()});
 feeLoading=request;
}
// Fee snapshots are private: short-lived, verified, tab-memory only. No local/session storage.
let feeFromCache=false;
const feeMemoryCache=new Map(),FEE_MEMORY_TTL_MS=60000;
function feeCacheClear(){feeMemoryCache.clear()}
function feeCacheScope(){return stateCacheKey&&verifiedAuthScope.startsWith(stateCacheKey+'|')?feeReadScope()+'|'+verifiedAuthScope:''}
function feeCacheRead(a){
 const scope=feeCacheScope(),c=feeMemoryCache.get(a);
 if(!scope||!c||c.scope!==scope||c.day!==todayTaipei()||Date.now()-c.t>=FEE_MEMORY_TTL_MS||(a==='feeAdmin'&&!hasPerm('收費管理'))){feeMemoryCache.delete(a);return null}
 return c.data;
}
function feeCacheSave(a,d,key=stateCacheKey){
 const scope=feeCacheScope();
 if(!['feeAdmin','feeMine'].includes(a)||!scope||key!==stateCacheKey||!d||typeof d!=='object'||d.error||(a==='feeAdmin'&&!hasPerm('收費管理')))return;
 feeMemoryCache.set(a,{scope,t:Date.now(),day:todayTaipei(),data:d});
}
function feeMineHydrate(){if(!feeMemberData){const c=feeCacheRead('feeMine');if(c)feeMemberData=c}return feeMemberData}
function feeEnter(){
 if(!feeData){const c=feeCacheRead('feeAdmin');if(c){feeData=c;feeFromCache=true}}
 if(feeFromCache||feeStale||!feeData){feeFromCache=false;feeStale=false;if(feeData?.error)feeData=null;feeLoad()}}
let feeShowedUpdating=false;
function feeUpdating(){if(!feeLoading)return null;feeShowedUpdating=true;return el('p',{class:'muted board-refresh',role:'status',text:'更新中…'})}
function feePlayerName(id){const p=feeData?.players.find(x=>x.id===id);return p?(p.number?'#'+p.number+' ':'')+p.name+(p.externalTeamName?'（'+p.externalTeamName+'）':''):id}
// 第七十四批：照全站球員排序（斯巴達 → 野馬 → 外隊 → 試訓）
function feeSortedPlayers(all=false){return orderPlayers((feeData.players||[]).filter(p=>all||p.active))}

// ===== 管理員：收費管理 =====
function feeAdminPanel(){
 feeEnter();
 if(!feeData){return div('',adminModuleHeading('收費管理',moduleHelp['收費管理']),el('section',{},el('p',{class:'muted',role:'status',text:'正在載入收費資料…'})))}
 if(feeData.error)return div('',adminModuleHeading('收費管理',moduleHelp['收費管理']),el('section',{},el('p',{class:'warn',text:feeData.error}),btn('重新載入',()=>{feeData=null;feeStale=true;render()})));
 const tabs=grid(3,...['收費總覽','繳費方式','收費標準'].map(t=>el('button',{type:'button',class:feeTab===t?'selected':'','aria-pressed':String(feeTab===t),text:t,click:async()=>{if(feeTab!==t&&feePlanDirty&&feeTab==='繳費方式'&&!(await askConfirm('繳費方式還沒儲存，確定要離開嗎？',{ok:'離開',cancel:'留下'})))return;feePlanDirty=false;feeTab=t;render()}})));
 tabs.classList.add('fee-tabs');
 const warn=feeData.sync?.warning?el('p',{class:'warn',text:feeData.sync.warning}):null;
 const body=feeTab==='繳費方式'?feePlansPage():feeTab==='收費標準'?feeRatesPage():feeOverviewPage();
 const add=feeTab==='收費總覽'?formSlot('新增其他費用（可勾多位球員）',feeAddForm,{headerOnly:true}):null;
 return div('fee-admin',adminModuleHeading('收費管理',moduleHelp['收費管理'],add?pageAdd('新增其他費用（可勾多位球員）',add.add):null),add?.node,tabs,warn,feeTab==='收費總覽'?feeMustangPanel():null,body);
}
function feeOverviewPage(){
 const all=feeData.charges,live=all.filter(c=>c.status!=='作廢');
 const {known:unpaid,pending,total}=feeOutstanding(all);
 const month=todayTaipei().slice(0,7);
 const paidMonth=live.filter(c=>c.status==='已繳'&&feeReceiptMonth(c.paidAt)===month);
 const hasReceiptItems=feeData.receiptV1&&receiptEligibleCharges(all).length>0;
 const box=(v,l)=>div('card center stat-box',txt(v,'big fee-big'),el('div',{class:'stat-label',text:l}));
 const summary=sec('收費總覽',div('stat-row',box(feeMoney(total),'未繳金額'),box(String(unpaid.length),'未繳筆數'),box(feeMoney(feeSum(paidMonth)+(feeData.onsiteRows||[]).filter(r=>r.status==='已收款'&&feeReceiptMonth(r.paidAt)===month).reduce((n,r)=>n+Number(r.amount||0),0)),'本月實收')),
  pending?el('p',{class:'hint',text:pending+' 筆報名費金額還沒定：到「報名管理」把組別報名費填好，會自動補上；或在下方那筆填好收到的金額直接勾已付。'}):null,
  el('p',{class:'muted',text:'家長在 App「我的費用」就看得到每筆費用，不另外用 LINE 推播。'}),
  btn('匯出 Excel',()=>feeExport(),'full'),feeData.receiptV1?btn('收款（月繳可先收下一期）',()=>prepayForm(feePlayer),'good full'):null,feeData.receiptV1?(hasReceiptItems?btn('確認收款（可選多筆）',()=>receiptConfirmForm(all),'good'):el('p',{class:'muted receipt-empty',role:'status',text:pending?'目前沒有可確認的款項，請先補上未定金額。':'目前沒有可確認的款項。'})):null,feeData.receiptV1?receiptAdminArea():null);
 const filters=grid(3,...[['未繳','未繳'],['已繳','已繳'],['全部','全部（含作廢）']].map(([k,t])=>el('button',{type:'button',class:feeFilter===k?'selected':'','aria-pressed':String(feeFilter===k),text:t,click:()=>{feeFilter=k;render()}})));
 const sortedPlayers=feeSortedPlayers(true),withCharges=new Set(all.map(c=>c.playerId)),order=new Map(sortedPlayers.map((p,i)=>[p.id,i+1]));
 const who=el('select',{'aria-label':'選擇球員',change:e=>{feePlayer=e.target.value;render()}},el('option',{value:'',text:'全部球員'}),...sortedPlayers.filter(p=>p.active||withCharges.has(p.id)).map(p=>el('option',{value:p.id,text:feePlayerName(p.id)})));
 who.value=feePlayer;
 const shown=all.filter(c=>(feeFilter==='全部'||c.status===feeFilter)&&(!feePlayer||c.playerId===feePlayer));
 const byPlayer=new Map();shown.forEach(c=>{if(!byPlayer.has(c.playerId))byPlayer.set(c.playerId,[]);byPlayer.get(c.playerId).push(c)});
 const cards=[...byPlayer.entries()].sort((a,b)=>(order.get(a[0])||999)-(order.get(b[0])||999)).map(([pid,list])=>{
  list.sort((x,y)=>String(y.period).localeCompare(String(x.period)));
  const open=list.some(c=>c.status==='未繳');
  return div('card fee-player',div('fee-player-head',el('strong',{text:feePlayerName(pid)}),open?feeDueTag(list):null,feeData.receiptV1?btn('收款',()=>prepayForm(pid)):null),...list.map(feeChargeRow));
 });
 return div('',summary,sec('費用明細',filters,el('label',{},'球員',who),...(cards.length?cards:[txt(feePlayer&&!withCharges.has(feePlayer)?'這位球員目前沒有費用紀錄':feeFilter==='未繳'?'目前沒有未繳的費用':'沒有符合的費用','muted')])));
}
async function feeWriteConfirm_(summary){const scope=roleRequestScope();return !!(await askConfirm(summary,{ok:'確定',cancel:'取消'}))&&scope===roleRequestScope()&&!parentView()&&!previewAs()&&hasPerm('收費管理')}
function feeChargeSummary_(c){return c.player+'｜'+c.item+'｜'+feeMoney(c.amount)+'｜'+c.status}
function feeChargeRow(c){
 const meta=[c.category,'費用歸屬：'+feeServiceLabel(c.period),c.status==='已繳'?'收款日：'+feeReceiptDateLabel(c.paidAt)+(c.method?'（'+c.method+'）':''):'',c.reminded?'已提醒':'',c.note].filter(Boolean).join('｜');
 const pay=method=>run(async()=>{if(!await feeWriteConfirm_(feeChargeSummary_(c)+' → 已繳（'+method+'）？'))return;await api('feePay',{id:c.id,paid:true,method});msg(c.player+' '+c.item+' 已勾已付');await reloadAfterFeeWrite()});
 const fillAmount=()=>{const amt=feeInput('這筆金額還沒定，填好金額可以直接勾已付','','number',{inputmode:'numeric',min:'0',step:'1',placeholder:'例如 1500'});
  const paidWith=method=>run(async()=>{if(amt.get()==='')throw Error('請先填收到的金額');const amount=amt.get();if(!await feeWriteConfirm_(feeChargeSummary_(c)+' → 已繳 '+feeMoney(amount)+'（'+method+'）？'))return;await api('feePay',{id:c.id,paid:true,method,amount});msg(c.player+' '+c.item+' 已勾已付');await reloadAfterFeeWrite()});
  return div('fee-fill',amt.node,div('fee-actions',btn('存金額',()=>run(async()=>{if(amt.get()==='')throw Error('請先填金額');const amount=amt.get();if(!await feeWriteConfirm_(feeChargeSummary_(c)+' → '+feeMoney(amount)+'？'))return;await api('feeEdit',{id:c.id,amount,note:String(c.note||'').replace(/金額待定；?/,'')});msg('已填好金額');await reloadAfterFeeWrite()})),btn('已付（現金）',()=>paidWith('現金'),'good'),btn('已付（轉帳）',()=>paidWith('轉帳'),'good')))};
 const actions=feeData?.receiptV1&&c.status==='未繳' ? (Number.isSafeInteger(c.amount)&&c.amount>0 ? div('fee-actions',btn('確認收款',()=>receiptConfirmForm(feeData.charges,c.id),'good')) : null) : c.status==='未繳'&&c.amount===null?fillAmount()
  :c.status==='未繳'?div('fee-actions',btn('已付（現金）',()=>pay('現金'),'good'),btn('已付（轉帳）',()=>pay('轉帳'),'good'))
  :c.status==='已繳'&&feeData?.receiptV1?txt('已收款，請由收款確認單辦理更正。','muted')
  :c.status==='已繳'?div('fee-actions',btn('改回未繳',()=>run(async()=>{if(!await feeWriteConfirm_(feeChargeSummary_(c)+' → 改回未繳？'))return;await api('feePay',{id:c.id,paid:false});msg('已改回未繳');await reloadAfterFeeWrite()})))
  :div('fee-actions',btn('恢復這筆費用',()=>run(async()=>{if(!await feeWriteConfirm_(feeChargeSummary_(c)+' → 恢復未繳？'))return;await api('feeEdit',{id:c.id,void:false});msg('已恢復');await reloadAfterFeeWrite()})));
 const edit=c.status==='未繳'?(()=>{
  const amount=feeInput('金額',c.amount??'','number',{inputmode:'numeric',min:'0',step:'1'}),note=feeInput('備註',c.note||'');
  return fold('改金額、備註或作廢',amount.node,note.node,
   btn('儲存修改',()=>run(async()=>{const newAmount=amount.get(),newNote=note.get();if(!await feeWriteConfirm_(feeChargeSummary_(c)+' → '+feeMoney(newAmount)+'\n備註：'+(c.note||'（無）')+' → '+(newNote||'（無）')))return;await api('feeEdit',{id:c.id,amount:newAmount,note:newNote});msg('已修改');await reloadAfterFeeWrite()}),'primary full'),
   btn('作廢這筆費用',()=>run(async()=>{if(!await feeWriteConfirm_(feeChargeSummary_(c)+' → 作廢；家長看不到這筆。'))return;await api('feeEdit',{id:c.id,void:true});msg('已作廢');await reloadAfterFeeWrite()}),'full danger'));
 })():null;
 return div('fee-row'+(c.status==='作廢'?' fee-void':''),
  div('fee-line',div('fee-item',el('span',{text:c.item}),el('small',{class:'muted',text:meta})),div('fee-amount',el('b',{class:'fee-money',text:feeMoney(c.amount)}),feeChargePill(c))),
  actions,edit);
}
function feeAddForm(){
 const pick=playerPicker(feeSortedPlayers());
 const f={category:dropdown('類別',['其他','特訓報名費','比賽費','訓練費']),item:field('項目（例如：球衣、護具）'),amount:feeInput('每人金額','','number',{inputmode:'numeric',min:'0',step:'1'}),date:feeInput('日期',feeToDateInput(todayTaipei()),'date'),note:field('備註（選填）')};
 return sec('新增其他費用',el('p',{class:'muted',text:'勾好球員後，每人各記一筆同樣的費用。'}),pick.node,...Object.values(f).map(x=>x.node),btn('確認新增',()=>run(async()=>{const ids=pick.get();if(!ids.length)throw Error('請至少勾一位球員');const draft=Object.fromEntries(Object.entries(f).map(([k,v])=>[k,v.get()]));if(!await feeWriteConfirm_(ids.map(feePlayerName).join('、')+'\n新增費用：'+'類別 '+draft.category+'｜項目 '+draft.item+'｜每人 '+feeMoney(draft.amount)+'｜日期 '+draft.date+'｜備註 '+draft.note))return;const out=await api('feeAdd',{playerIds:ids,...draft});msg('已新增 '+(out?.created??ids.length)+' 筆費用');await reloadAfterFeeWrite()}),'primary full'));
}
// 勾選多位球員：上方分類篩選＋全選，清單可捲動
function feePlayerCategoryFilters(list){
 const seen=new Set(list.map(rosterDisplayCategory));
 return [['全部',()=>true],...['本隊球員','聯訓球員','外隊球員','試訓球員'].filter(c=>seen.has(c)).map(c=>[c,p=>rosterDisplayCategory(p)===c])];
}
function playerPicker(list,{filters=null,label='球員'}={}){
 const boxes=list.map(p=>{const b=el('input',{type:'checkbox',value:p.id});return {p,b,row:el('label',{class:'pick-row'},b,el('span',{class:'pick-name',text:feePlayerName(p.id)}),el('small',{class:'muted',text:rosterDisplayCategory(p)}))}});
 const count=el('span',{class:'pick-count'});
 const upd=()=>{count.textContent='已勾 '+boxes.filter(x=>x.b.checked).length+' 位'};
 boxes.forEach(x=>x.b.addEventListener('change',upd));
 let shown=boxes;
 const fs=filters||feePlayerCategoryFilters(list);
 const tabs=div('pick-filters',...fs.map(([t,fn],n)=>el('button',{type:'button',class:n?'':'selected',text:t,click:e=>{tabs.querySelectorAll('button').forEach(b=>b.classList.toggle('selected',b===e.currentTarget));shown=boxes.filter(x=>fn(x.p));boxes.forEach(x=>x.row.hidden=!shown.includes(x))}})));
 const all=btn('全選這些',()=>{const on=!shown.every(x=>x.b.checked);shown.forEach(x=>x.b.checked=on);upd()});
 upd();
 return {node:div('player-picker',el('div',{class:'pick-head'},el('b',{text:label}),count,all),tabs,div('pick-list',...boxes.map(x=>x.row))),get:()=>boxes.filter(x=>x.b.checked).map(x=>x.p.id),set:ids=>{boxes.forEach(x=>x.b.checked=ids.includes(x.p.id));upd()}};
}
function feePlanStandardPlaceholder(rates,category,method){
 if(method==='不收')return '不收費';
 const unit=({'次繳':'次','月繳':'月','大學生月繳':'月'})[method];
 const key=category+method;
 if(!unit||!Object.prototype.hasOwnProperty.call(rates||{},key))return '標準金額未設定';
 const raw=rates[key];
 const amount=typeof raw==='number'||(typeof raw==='string'&&raw.trim())?Number(raw):NaN;
 return Number.isFinite(amount)&&amount>=0?'標準 $'+amount.toLocaleString('zh-TW')+'／'+unit:'標準金額未設定';
}
// 第四十四批：繳費方式改了還沒儲存就離開要提醒
let feePlanDirty=false;
function feePlansPage(){
 if(feeData?.feePlanHistoryV1===true)return feeHistoryPlanPanel();
 // Do not let a candidate frontend on an old backend enter the immediate-charge path.
 const plans=new Map((feeData?.plans||[]).map(x=>[x.playerId,x]));
 const label=(cat,method,custom)=>cat+'：'+method+'｜'+(custom==null||custom===''?feePlanStandardPlaceholder(feeData?.rates,cat,method):feeMoney(custom));
 return sec('每位球員的繳費方式',txt('新期別繳法尚未啟用，目前僅供核對既有紀錄，避免直接開帳。','warn'),
  ...feeSortedPlayers().map(p=>{
   const q=plans.get(p.id)||{train:'次繳'};
   return div('fee-plan-row',el('strong',{text:feePlayerName(p.id)}),txt(rosterDisplayCategory(p)+(q.since?'｜'+q.since+' 起':''),'muted'),txt(label('訓練費',q.train,q.trainAmount)));
  }));
}
function feeRatesPage(){
 const r=feeData.rates;
 const num=(k,l)=>feeInput(l,r[k],'number',{inputmode:'numeric',min:'0',step:'1'});
 const f={'訓練費月繳':num('訓練費月繳','訓練費・月繳（每月）'),'訓練費次繳':num('訓練費次繳','訓練費・次繳（每次出席）'),'訓練費大學生月繳':num('訓練費大學生月繳','訓練費・大學生月繳（每月）'),
  '收費起算日':feeInput('收費起算日（這天以前的點名、月份都不收）',feeToDateInput(r['收費起算日']),'date')};
 const info=el('textarea',{'aria-label':'繳費方式說明',placeholder:'例如：現金交給管理員，或轉帳到 XX 銀行 XXX-XXX（請備註球員姓名）'});info.value=r['繳費說明']||'';
 const header=el('summary',{style:'display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px;cursor:pointer;list-style:none'},el('h2',{style:'margin:0',text:'收費標準'}));
 const panel=el('details',{open:'',class:'fee-rates-fold'},header,el('p',{class:'module-help',text:'大學生在「繳費方式」把訓練費選「大學生月繳」。改金額只影響之後新記的費用，已經記好的不會變；要改某一筆請到「收費總覽」點那筆修改。'}),...Object.values(f).map(x=>x.node),el('label',{},'繳費方式說明（家長的「我的費用」會顯示）',info),
  btn('確認儲存',()=>run(async()=>{const rates=Object.fromEntries(Object.entries(f).map(([k,v])=>[k,v.get()]));rates['繳費說明']=info.value;if(!await feeWriteConfirm_('收費標準\n'+Object.entries(rates).map(([k,v])=>k+'：'+(r[k]??'（空）')+' → '+v).join('\n')))return;await api('feeRates',{rates});msg('已儲存收費標準');await reloadAfterFeeWrite()}),'primary full'));
 // 存過收費標準就鎖住，按「修改」才能改
 if(typeof settingsLockBar==='function'&&String(r['收費起算日']||'').trim()){const bar=settingsLockBar(panel,'收費標準已存好，要改請按「修改」。');panel.insertBefore(bar,panel.children[2]||null);bar.lockNow()}
 return el('section',{},panel);
}

// ===== 匯出 Excel =====
function feeLoadXlsx(){
 if(window.XLSX)return Promise.resolve(window.XLSX);
 const load=src=>new Promise((ok,no)=>{const s=el('script',{src});s.onload=()=>window.XLSX?ok(window.XLSX):no(Error('載入失敗'));s.onerror=()=>no(Error('載入失敗'));document.head.append(s)});
 return load('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js').catch(()=>load('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'));
}
function feeExportSheets(){
 const d=feeData,num=n=>{
  if(typeof n!=='number'&&(typeof n!=='string'||!n.trim()))return '';
  const value=Number(n);return Number.isFinite(value)?value:'';
 };
 const sumAmounts=list=>list.reduce((total,c)=>total+(num(c.amount)===''?0:num(c.amount)),0);
 const paidDate=value=>{
  const raw=String(value||'').trim();
  if(/[T ]\d{2}:\d{2}/.test(raw)&&/(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)){
   const t=Date.parse(raw);if(!Number.isFinite(t))return '';
   return new Date(t).toLocaleDateString('sv-SE',{timeZone:'Asia/Taipei'});
  }
  return raw.slice(0,10);
 };
 const charges=[['球員','背號','類別','項目','日期或期間','金額','狀態','付款日','付款方式','備註','已提醒','場次','收款人']].concat(d.charges.map(c=>{const p=d.players.find(x=>x.id===c.playerId)||{};return [c.player,p.number||'',c.category,c.item,c.period,num(c.amount),c.status,paidDate(c.paidAt),c.method||'',c.note||'',c.reminded?'是':'','','']}));
 const sum=[['球員','背號','未繳筆數','未繳金額','已繳金額','金額待定筆數']].concat(feeSortedPlayers(true).map(p=>{const l=d.charges.filter(c=>c.playerId===p.id&&c.status!=='作廢');if(!l.length)return null;const u=l.filter(c=>c.status==='未繳');return [p.name,p.number||'',u.length,sumAmounts(u),sumAmounts(l.filter(c=>c.status==='已繳')),u.filter(c=>num(c.amount)==='').length]}).filter(Boolean));
 const plans=[['球員','背號','分類','訓練費繳法','訓練費自訂金額','生效日期']].concat(d.plans.map(x=>{const p=d.players.find(y=>y.id===x.playerId)||{};return [p.name,p.number||'',catName(p.category||''),x.train,num(x.trainAmount),x.since]}));
 const regs=[['類型','課程或比賽','日期','組別','球員','上課者 LINE ID','狀態','報名時間','報名人','備註']].concat(d.regs.map(r=>{const g=d.games.find(x=>x.id===r.gameId)||{};return [g.type||'比賽',g.name||'',g.date||'',r.group,r.player,r.lineId||'',r.status,r.time,r.byName||'',r.note||'']}));
 const walkins=d.onsiteRows||[];
 for(const r of walkins)if(r.status!=='作廢')charges.push([r.name,'','現場登記','臨時訓練費',r.date,num(r.amount),r.status,paidDate(r.paidAt),'','','',r.slot,r.paidBy]);
 const onsite=[['日期','場次','姓名','費用','狀態','登記時間','登記人','收款時間','收款人'],...walkins.map(r=>[r.date,r.slot,r.name,num(r.amount),r.status,r.createdAt,r.createdBy,r.paidAt,r.paidBy])];
 return [['費用明細',charges],['每人統計',sum],['繳費方式',plans],['課程報名',regs],['現場登記',onsite]];
}
async function feeExport(){
 await run(async()=>{
  const sheets=feeExportSheets(),name='斯巴達收費紀錄_'+todayTaipei().replaceAll('/','')+'.xlsx';
  let X;try{X=await feeLoadXlsx()}catch{X=null}
  if(!X){await feeCopyTable(sheets[0][1]);return}
  const wb=X.utils.book_new();
  sheets.forEach(([n,rows])=>{const ws=X.utils.aoa_to_sheet(rows);ws['!cols']=rows[0].map((_,i)=>({wch:Math.min(40,Math.max(8,...rows.map(r=>String(r[i]??'').length*2)))}));X.utils.book_append_sheet(wb,ws,n)});
  const blob=new Blob([X.write(wb,{bookType:'xlsx',type:'array'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const file=typeof File==='function'?new File([blob],name,{type:blob.type}):null;
  if(file&&navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:name});msg('已匯出 Excel');return}catch(e){if(e?.name==='AbortError'){msg('已取消匯出');return}}}
  const a=el('a',{href:URL.createObjectURL(blob),download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  msg('已下載 '+name+'。在 LINE 裡沒反應的話，請按右上角「⋯」用瀏覽器開啟再匯出。');
 });
}
async function feeCopyTable(rows){
 const tsv=rows.map(r=>r.map(x=>String(x??'').replace(/[\t\n]/g,' ')).join('\t')).join('\n');
 try{await navigator.clipboard.writeText(tsv);msg('Excel 元件載入失敗，已改成複製表格，可直接貼到 Excel')}catch{throw Error('匯出失敗，請檢查網路後再試一次')}
}

// ===== 管理員：報名管理（第二十二批：課程、比賽、活動；固定的訓練在「場次管理」）=====
let gameSlot=null,courseFilter='全部';
const KIND_OF=g=>g?.kind||(g?.type==='比賽'?'比賽':g?.type==='球隊活動'?'活動':'課程');
const COURSE_SUBTYPES=['精英班特訓','守門員特訓','外部教練課程'];
const KIND_HELP={課程:'精英班、守門員特訓、外部教練課程這類額外的課。可依身分不同價、可設名額。',比賽:'正式比賽。多天的比賽（例如中正杯七天）開成一個比賽，每天列日期、時間、地點；報名一次、比賽費收一次。',活動:'聚餐、球隊活動。家長填參加或不參加、幾個人，不用審核；有填每人費用就照人數記帳。'};
function gameAdminPanel(){
 feeEnter();
 if(!feeData){return el('section',{},el('p',{class:'muted',role:'status',text:'正在載入報名資料…'}))}
 if(feeData.error)return el('section',{},el('p',{class:'warn',text:feeData.error}),btn('重新載入',()=>{feeData=null;feeStale=true;render()}));
 // 第五十二批：比賽一層一層點進去（比賽列表 → 一場的隊伍 → 一隊的名單和費用）
 const inGame=b52Check();
 gameSlot=formSlot('新增報名項目（課程、比賽、活動）',()=>gameKindPicker(),{headerOnly:true});
 if(inGame)return b52View();
 const games=feeData.games.filter(g=>!archivedMemberGame(g)&&(courseFilter==='全部'||KIND_OF(g)===courseFilter));
 const hidden=archivedMemberGameIds(feeData);const pending=feeData.regs.filter(r=>!hidden.has(r.gameId)&&r.status==='待審核').length;
 const tabs=div('pick-filters',...['全部','課程','比賽','活動'].map(t=>el('button',{type:'button',class:courseFilter===t?'selected':'',text:t,click:()=>{courseFilter=t;render()}})));
 return div('',gameSlot.node,sec('報名項目（'+games.length+'）',pending?el('p',{class:'hint',text:'有 '+pending+' 筆報名待審核，請看下方各項目。'}):null,tabs,...(games.length?games.map(g=>KIND_OF(g)==='比賽'?b52GameTile(g):gameCard(g)):[txt('還沒有資料。按上方「＋新增報名項目」，先選課程、比賽或活動。','muted')])));
}
// 新增時先選類型
function gameKindPicker(){
 return sec('新增報名項目',el('p',{class:'muted',text:'先選類型。固定的球隊訓練請到「場次管理」開。'}),
  ...['課程','比賽','活動'].map(k=>el('button',{type:'button',class:'kind-pick full',click:()=>gameSlot.swap(gameForm(null,k))},el('b',{text:k}),el('small',{text:KIND_HELP[k]}))));
}
function scheduleEditor(rows,{single=false}={}){
 const list=div('schedule-rows');
 const add=(x={})=>{
  const d=el('input',{type:'date','aria-label':'日期'});d.value=feeToDateInput(x.date);
  const t=el('input',{placeholder:'時間（例如 09:00–12:00）','aria-label':'時間'});t.value=x.time||'';
  const pl=el('input',{placeholder:'地點','aria-label':'地點'});pl.value=x.place||'';
  const row=div('card schedule-row',d,grid(2,t,pl),single?null:btn('刪除這一天',()=>row.remove(),'danger'));
  row._get=()=>({date:d.value,time:t.value,place:pl.value});
  list.append(row);
 };
 (rows&&rows.length?rows:[{}]).forEach(add);
 return {node:div('',list,single?null:btn('＋ 新增一天',()=>add(),'full')),get:()=>[...list.children].map(r=>r._get()).filter(x=>x.date)};
}
function gameForm(g,kind=KIND_OF(g)){
 const isCourse=kind==='課程',isGame=kind==='比賽',isAct=kind==='活動';
 const sub=isCourse?dropdown('課程類型',COURSE_SUBTYPES,COURSE_SUBTYPES.includes(g?.type)?g.type:'精英班特訓'):null;
 const type=()=>isGame?'比賽':isAct?'球隊活動':sub.get();
 const openBoxes=MEMBER_TYPES.map(t=>{const b=el('input',{type:'checkbox',value:t});return {t,b,row:el('label',{class:'pick-row'},b,el('span',{text:typeof catLabel==='function'?catLabel(t):t}))}});
 openBoxes.forEach(x=>x.b.checked=(g?.openTo||courseDefaultOpen(type())).includes(x.t));
 const name=feeInput(isAct?'活動名稱（例如：年終聚餐）':isGame?'比賽名稱（例如：中正杯）':'課程名稱（例如：寒假精英班）',g?.name||'');
 const date=isCourse?feeInput('上課日期（多天的填第一天，其他寫在說明）',feeToDateInput(g?.date),'date'):null;
 const location=isCourse?feeInput('地點',g?.location||''):null;
 const deadline=feeInput('報名截止日（這天晚上 12 點前可報名）',feeToDateInput(g?.deadline),'date');
 const cap=isCourse?feeInput('名額（空白＝不限）',g?.cap??'','number',{inputmode:'numeric',min:'0',step:'1'}):null;
 const sched=isGame?scheduleEditor(g?.schedule):isAct?scheduleEditor(g?.schedule?.length?g.schedule:g?[{date:g.date,place:g.location}]:[],{single:true}):null;
 const actFee=isAct?feeInput('每人費用（不收費就空白）',g?.groups?.[0]?.fee??'','number',{inputmode:'numeric',min:'0',step:'1'}):null;
 const status=dropdown('狀態',['報名中','截止報名','已結束','已取消'],g?.status||'報名中');
 // 第二十四批：比賽的報名方式
 // 第四十九批：比賽的報名方式改成每一隊各自設定（下面的隊伍設定）
 const mode=null;
 const note=el('textarea',{'aria-label':'說明',placeholder:isAct?'集合時間、注意事項（選填）':'集合時間、注意事項（選填）'});note.value=g?.note||'';
 const regs=g?feeData.regs.filter(r=>r.gameId===g.id&&['待審核','已核准'].includes(r.status)):[];
 const list=div('game-groups');
 const addRow=(x={})=>{
  const used=x.id&&regs.some(r=>r.groupId===x.id);
  if(isGame){list.append(b49TeamRow(x,g,used));return}
  const gname=el('input',{placeholder:isGame?'組別名稱（例如女子組）':'班別或身分','aria-label':'組別名稱'});gname.value=x.name||'';
  const fee=el('input',{type:'number',inputmode:'numeric',min:'0',step:'1',placeholder:'費用（還不知道可空白）','aria-label':'費用'});fee.value=x.fee??'';
  const rule=el('input',{placeholder:'資格說明（例如 2010 年後出生）','aria-label':'資格說明'});rule.value=x.rule||'';
  const row=div('card game-group-row',grid(2,gname,fee),rule,used?el('small',{class:'muted',text:'已經有人報名，不能刪除'}):btn('刪除這一項',()=>row.remove(),'danger'));
  row._get=()=>({id:x.id||'',name:gname.value,fee:fee.value,rule:rule.value});
  list.append(row);
 };
 if(!isAct)(g?.groups?.length?g.groups:[{}]).forEach(addRow);
 const byRole=isCourse?btn('依身分分價（正式、合訓、外隊球員各一項）',()=>{list.replaceChildren();MEMBER_TYPES.forEach(t=>addRow({name:t}))},'full'):null;
 const save=btn(g?'儲存修改':'確認新增',()=>run(async()=>{
  const open=openBoxes.filter(x=>x.b.checked).map(x=>x.t);if(!open.length)throw Error('請至少勾一種可以報名的身分');
  const schedule=sched?sched.get():[];
  if((isGame||isAct)&&!schedule.length)throw Error(isAct?'請填活動日期':'請至少填一天賽程');
  const groupDraft=isAct?[]:[...list.children].map(r=>r._get());
  const feeDesc=isAct?'每人 '+feeMoney(g?.groups?.[0]?.fee)+' → '+feeMoney(actFee.get()):groupDraft.map(x=>{const old=g?.groups?.find(y=>y.id===x.id);return x.name+'：'+(x.team?'總額 '+feeMoney(old?.team?.total)+' → '+feeMoney(x.team.total)+'；帶隊費 '+feeMoney(old?.team?.lead)+' → '+feeMoney(x.team.lead):feeMoney(old?.fee)+' → '+feeMoney(x.fee))}).join('\n');
  const scope=roleRequestScope();if(!await askConfirm((g?'確認修改':'確認新增')+kind+'「'+name.get()+'」？\n'+feeDesc+'\n涉及費用時可能更新未繳帳務。',{ok:'確認',cancel:'取消'}))return;
  if(scope!==roleRequestScope()||parentView()||previewAs())return;
  const out=await api('gameSave',{id:g?.id||'',type:type(),open,name:name.get(),date:date?date.get():schedule[0]?.date||'',deadline:deadline.get(),
   location:location?location.get():'',cap:cap?cap.get():'',schedule,mode:mode?mode.get():'',fee:actFee?actFee.get():'',status:g?status.get():'報名中',note:note.value,
   groups:groupDraft});
  msg((g?'已修改':'已新增')+(out?.filled?'，並補上 '+out.filled+' 筆待定的費用':'')+(out?.updated?'，'+out.updated+' 筆未繳費用改成新金額':'')+(out?.created?'，新開 '+out.created+' 筆費用':''));gameSlot?.close();await gameReloadQuiet()}),'primary full');
 return sec((g?'修改':'新增')+kind+(g?'：'+g.name:''),el('p',{class:'muted',text:KIND_HELP[kind]}),
  sub?sub.node:null,name.node,mode?mode.node:null,date?date.node:null,location?location.node:null,
  sched?el('h3',{text:isAct?'日期、時間、地點':'賽程（一天一行）'}):null,sched?sched.node:null,
  actFee?actFee.node:null,cap?cap.node:null,deadline.node,g?status.node:null,el('label',{},'說明',note),
  el('h3',{text:'誰可以報名'}),div('open-boxes',...openBoxes.map(x=>x.row)),
  isAct?null:el('h3',{text:isGame?'隊伍與比賽費':'班別與費用'}),
  isGame?b49DivisionList():null,
  isAct?null:el('p',{class:'muted',text:isGame?'一個組別可以開好幾隊（例如青年組併帕克、青年組併野馬）。每一隊各收報名費和帶隊費：報名費總額等名單確定後，依我們加上併隊對方的總人數平均分攤（無條件進位）；帶隊費每人每天，比完賽按「帶隊費結算」才記。':'不同身分可設定不同費用；本隊、聯訓及外隊的報名資格依既有設定，家長只會看到自己可報名的項目。'}),
  isAct?null:list,isAct?null:btn(isGame?'＋ 新增一隊':'＋ 新增一項',()=>addRow(),'full'),byRole,save);
}
function scheduleLines(g){
 if(!g.schedule?.length)return null;
 return el('ul',{class:'schedule-list'},...g.schedule.map(x=>el('li',{text:[x.date.slice(5),x.time,x.place].filter(Boolean).join('　')})));
}
function campTeams(rows){
 const teams=new Map();for(const r of rows){const team=r.team||'未填隊別',key=r.playerId||r.player;let group=teams.get(team);if(!group){group=new Map();teams.set(team,group)}if(!group.has(key))group.set(key,[]);group.get(key).push(r)}
 return [...teams].map(([name,people])=>({name,people:[...people].map(([key,rows])=>({key,rows}))})).sort((a,b)=>a.name==='斯巴達'?-1:b.name==='斯巴達'?1:b.people.length-a.people.length||a.name.localeCompare(b.name,'zh-Hant'));
}
// A read-only project report. No regular-ledger entries or payment writes are produced.
function campReport(g){
 const rows=Array.isArray(g.projectRegistrations)?g.projectRegistrations:[];
 const headers=['課程','隊別','背號','球員','梯次','身分','應收金額','實收金額','未收金額','費用狀態','收款時間','收款人'];
 let due=0,paid=0,pending=0;const details=[];
 for(const r of rows){const confirmed=['待確認收款','已核對','已收款'].includes(r.feeStatus)&&r.amount!==null&&r.amount!==''&&Number.isSafeInteger(Number(r.amount))&&Number(r.amount)>=0;const a=confirmed?Number(r.amount):null,actual=confirmed&&r.feeStatus==='已收款'?a:0;if(confirmed){due+=a;paid+=actual}else pending++;details.push([g.name,r.team||'未填隊別',r.number||'',r.player,r.group,r.role||'球員',a??'',actual,a===null?'':a-actual,r.feeStatus,r.feeStatus==='已收款'?r.paidAt||'':'',r.feeStatus==='已收款'?r.paidBy||'':''])}
 return {due,paid,unpaid:due-paid,pending,table:[headers,...details,['合計','','','','','',due,paid,due-paid,pending?'另有 '+pending+' 筆待確認／核對':'','','']]};
}
function campReportCSV(report){const cell=x=>{if(typeof x==='number')return String(x);let t=String(x??'');if(/^\s*[=+@-]/.test(t)||/^[\t\r\n]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"'};return '\ufeff'+report.table.map(row=>row.map(cell).join(',')).join('\r\n');}
function campDetailAmount(r){
 const value=r.feeStatus==='待確認報名'?'待確認':r.amount==null?'待核對':feeMoney(r.amount);
 if(r.amount==null||!r.id||!r.gameId||!['已核對','待確認收款','已收款'].includes(r.feeStatus))return el('b',{class:'camp-amount',text:value});
 return btn(value,()=>run(async()=>{
  const q=await api('feeCampDetail',{gameId:r.gameId,id:r.id});
  if(q?.status!=='ok'){msg('這筆營隊費用還在核對，暫不顯示拆項。');return;}
  if(![q.course,q.lodgingTransport,q.jersey,q.total].every(x=>Number.isSafeInteger(x)&&x>=0)||q.total!==q.course+q.lodgingTransport+q.jersey)throw Error('金額待核對');
  window.alert(['營隊費用明細','課程訓練費 '+feeMoney(q.course),'住宿交通費 '+feeMoney(q.lodgingTransport),'球衣費 '+feeMoney(q.jersey),'總額 '+feeMoney(q.total)].join('\n'));
 }),'camp-amount link');
}
async function campReportExport(g){
 if(!data.admin)throw Error('僅管理員可匯出');
 const r=await api('feeCampExport',{gameId:g.id});
 if(!r?.base64)throw Error('沒有收到 Excel 檔案');
 const bytes=Uint8Array.from(atob(r.base64),c=>c.charCodeAt(0));
 if(bytes[0]!==80||bytes[1]!==75||bytes[2]!==3||bytes[3]!==4)throw Error('Excel 檔案格式不正確');
 const name='斯巴達_營隊報名與實收_'+todayTaipei().replaceAll('/','')+'.xlsx';
 const type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
 const blob=new Blob([bytes],{type});
 const file=typeof File==='function'?new File([blob],name,{type}):null;
 if(file&&navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:name});return}catch(e){if(e?.name==='AbortError')return}}
 const url=URL.createObjectURL(blob),a=el('a',{href:url,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 msg('已匯出 Excel 收費明細。');
}
function campReportBox(g){const r=campReport(g);return div('card camp-report',el('h3',{text:'實收費用'}),div('camp-report-totals',...[["應收",r.due],["實收",r.paid],["未收",r.unpaid]].map(([label,n])=>div('camp-report-stat',el('small',{text:label}),el('b',{text:feeMoney(n)})))),r.pending?el('p',{class:'muted',text:r.pending+' 筆待確認／核對，未列入應收'}):null,data.admin?btn('匯出 Excel',()=>run(()=>campReportExport(g)),'full'):null)}
function externalProjectAdminCard(g){
 const rows=Array.isArray(g.projectRegistrations)?g.projectRegistrations:[],teams=campTeams(rows);
 const amounts=rows.filter(r=>r.amount!==null&&r.amount!==undefined),pending=rows.filter(r=>['待核對','待確認報名'].includes(r.feeStatus)).length;
 const term=r=>String(r.group||'').includes('高中')?'高中公開':String(r.group||'').includes('國中')?'國中':r.group;
 const pay=r=>r.feeStatus==='待確認報名'?btn('確認報名',()=>run(async()=>{if(!await askConfirm('確認「'+r.player+'」的本梯報名並核定費用？'))return;await api('feeCampApprove',{gameId:g.id,id:r.id});await gameReloadQuiet()}),'camp-pay'):['待確認收款','已核對'].includes(r.feeStatus)&&Number(r.amount)>0?btn('確認收款',()=>run(async()=>{if(!await askConfirm('已實際收到「'+r.player+'」'+feeMoney(r.amount)+' 的營隊費？'))return;await api('feeCampPay',{gameId:g.id,id:r.id,amount:r.amount,confirmReceived:true});await gameReloadQuiet()}),'camp-pay'):el('small',{class:'camp-state muted',text:r.amount==null&&r.feeStatus==='待核對'?'':r.feeStatus});
 return div('card game-card camp-project-card',div('fee-player-head',el('h3',{},txt(g.type||'課程','course-type'),g.name),feeStatusPill(g.status)),scheduleLines(g),g.note?el('p',{class:'game-note',text:g.note}):null,el('p',{class:'muted',text:'外部報名・專案費用'}),
  campBatchRoster(g,null,{adminView:true}),
  btn('同步報名名單',()=>run(async()=>{const result=await api('feeCampSync',{gameId:g.id});msg('已新增 '+result.added+' 筆，共 '+result.total+' 筆');await gameReloadQuiet()}),'primary full'),
  div('camp-project-line camp-project-summary',el('span',{text:teams.reduce((n,t)=>n+t.people.length,0)+' 人／'+rows.length+' 筆'+(pending?'（'+pending+' 筆待核對）':'')}),el('b',{text:'已核計 '+feeMoney(amounts.reduce((n,r)=>n+Number(r.amount),0))})),
  ...teams.map(t=>div('camp-team',el('h4',{text:t.name+'（'+t.people.length+' 人）'}),...t.people.map(p=>div('camp-person',...p.rows.map((r,i)=>div('camp-person-reg',div('camp-person-line',el('strong',{class:'camp-name'},el('span',{class:'camp-jersey',text:i||!r.number?'':'#'+r.number}),el('span',{text:i?'':r.player+(r.role==='守門員'?'（守門員）':'')})),el('span',{class:'camp-term',text:term(r)}),campDetailAmount(r),pay(r)),r.holdReason||r.paidBy?el('small',{class:'muted',text:[r.holdReason,r.paidBy?'收款人 '+r.paidBy:''].filter(Boolean).join('｜')}):null)))))),campReportBox(g));
}
function gameCard(g){
 if(g.mode==='外部報名')return externalProjectAdminCard(g);
 const kind=KIND_OF(g),isAct=kind==='活動';
 const regs=feeData.regs.filter(r=>r.gameId===g.id);
 const count=(gid,s)=>regs.filter(r=>r.groupId===gid&&r.status===s).length;
 const pending=regs.filter(r=>r.status==='待審核'),ok=regs.filter(r=>r.status==='已核准'),other=regs.filter(r=>!['待審核','已核准'].includes(r.status));
 const review=(r,decision,q)=>run(async()=>{if(!await askConfirm(q||('確認「'+r.player+'」'+r.group+'：'+r.status+' → '+decision+'？可能產生報名費。')))return;const out=await api('gameReview',{id:r.id,decision});msg(out?.warning||(r.player+' '+r.group+'：'+decision));await gameReloadQuiet()});
 const regRow=(r,actions)=>div('game-reg',div('fee-item',el('span',{text:r.player+'｜'+(isAct?(r.status==='不參加'?'不參加':'參加 '+(r.count||1)+' 人'):r.group)}),el('small',{class:'muted',text:[r.lineId?'LINE ID '+r.lineId:'',r.byName?'報名人 '+r.byName:'',String(r.time).slice(5,16),r.note].filter(Boolean).join('｜')})),isAct?null:feeStatusPill(r.status),actions?div('fee-actions',...actions):null);
 const meta=[g.schedule?.length?'':g.date,g.schedule?.length?'':g.location,g.deadline?'報名截止 '+g.deadline:'',g.cap!==null&&g.cap!==undefined?'名額 '+g.cap+'（已報 '+g.taken+'）':''].filter(Boolean).join('｜');
 const people=ok.reduce((n,r)=>n+(r.count||1),0);
 const nope=regs.filter(r=>r.status==='不參加');
 return div('card game-card',
  div('fee-player-head',el('h3',{},txt(isAct?'活動':g.type||'比賽','course-type'),g.name),feeStatusPill(g.status)),
  scheduleLines(g),meta?el('p',{class:'muted',text:meta}):null,el('p',{class:'course-open',text:'可報名：'+(g.openTo||courseDefaultOpen(g.type)).map(t=>typeof catLabel==='function'?catLabel(t):t).join('、')+(kind==='比賽'&&!g.teams?'｜報名方式：'+(g.mode||'家長自由報名'):'')}),g.note?el('p',{class:'game-note',text:g.note}):null,
  isAct?el('p',{class:'hint',text:'參加 '+ok.length+' 家、共 '+people+' 人；不參加 '+nope.length+' 家'+(g.groups?.[0]?.fee?'；每人 '+feeMoney(g.groups[0].fee):'')}):
  el('ul',{class:'game-group-list'},...g.groups.filter(x=>x.active).map(x=>x.team?b49TeamItem(x,count(x.id,'已核准'),count(x.id,'待審核')):el('li',{text:x.name+'　'+feeMoney(x.fee)+(x.rule?'　'+x.rule:'')+'：已核准 '+count(x.id,'已核准')+'、待審核 '+count(x.id,'待審核')}))),
  kind==='比賽'?b49ClashNote(g):null,
  pending.length?div('game-section',el('h3',{text:'待審核（'+pending.length+'）'}),el('p',{class:'muted',text:'名冊沒有生日、性別，請確認資格再核准。核准後會記一筆'+(g.type==='比賽'?'比賽費':'特訓報名費')+'。'}),...pending.map(r=>regRow(r,[btn('核准',()=>review(r,'核准'),'good'),btn('不符資格',()=>review(r,'不符資格','確定「'+r.player+' '+r.group+'」不符資格？'),'bad')]))):null,
  ok.length?fold((isAct?'參加':'已核准')+'（'+ok.length+'）',...ok.map(r=>regRow(r,[btn('取消報名',()=>review(r,'取消','取消「'+r.player+'」的報名？還沒繳的費用會作廢。'))]))):null,
  other.length?fold(isAct?'不參加／已取消（'+other.length+'）':'不符資格／已取消（'+other.length+'）',...other.map(r=>regRow(r,r.status==='不符資格'?[btn('改為核准',()=>review(r,'核准'))]:null))):null,
  (!isAct&&(pending.length||ok.length))?fold(g.teams?'依隊伍看名單（含 LINE ID）':'依組別看名單（含 LINE ID）',...gameGroupRosters(g,regs)):null,
  kind==='比賽'&&(g.teams?g.groups.some(x=>x.active&&x.team?.mode==='管理員指定'):g.mode==='管理員指定')&&g.status!=='已取消'?fold('指定名單（一次勾好每隊的球員）',...gameAssignForms(g,regs)):null,
  kind==='比賽'&&g.teams&&g.status!=='已取消'?fold('名單確定與帶隊費',...g.groups.filter(x=>x.active&&x.team).map(x=>b49TeamActions(g,x,count(x.id,'待審核')))):null,
  kind==='比賽'?fold('大會賽程（貼上整份）'+(cupCount(g)?'：已存 '+cupCount(g)+' 場':''),cupAdminBox(g)):null,
  kind==='比賽'&&cupCount(g)?cupResultFold(g):null,
  g.status!=='已取消'&&!(kind==='比賽'&&g.mode==='管理員指定')?fold('代為報名',(isAct?activityForm:gameRegisterForm)(g,feeSortedPlayers().map(p=>({id:p.id,name:feePlayerName(p.id),category:p.category})),regs,async()=>{await gameReloadQuiet()},isAct?'':'管理員代報名會直接核准並記報名費。',{admin:true})):null,
  btn('修改',()=>gameSlot.edit(gameForm(g)),'full'),
  kind==='比賽'&&!pending.length&&!ok.length&&!cupResultCount(g)?btn('刪除這場比賽',()=>run(async()=>{if(!await askConfirm('刪除「'+g.name+'」？只有沒人報名、沒記費用的比賽可以刪。'))return;await api('gameDelete',{id:g.id});msg('已刪除「'+g.name+'」');await gameReloadQuiet()}),'danger full'):null);
}
// 第十二批：每個組別一份名單（已核准＋待審核），可複製姓名和 LINE ID 去拉群組
function gameGroupRosters(g,regs){
 return g.groups.filter(x=>x.active).map(x=>{
  const list=regs.filter(r=>r.groupId===x.id&&['已核准','待審核'].includes(r.status));
  if(!list.length)return div('game-roster',el('h4',{text:x.name+'（0）'}),el('p',{class:'muted',text:'還沒有人報名。'}));
  const copy=()=>run(async()=>{const t=list.map(r=>r.player+'\t'+(r.lineId||'（沒填）')+(r.status==='待審核'?'\t待審核':'')).join('\n');
   try{await navigator.clipboard.writeText(t);msg('已複製 '+x.name+' '+list.length+' 人的姓名和 LINE ID')}catch{throw Error('這個瀏覽器不能複製，請長按名單自己選取')}});
  return div('game-roster',el('h4',{text:x.name+'（'+list.length+'）'}),
   el('ul',{class:'game-roster-list'},...list.map(r=>el('li',{},el('span',{text:r.player}),el('span',{class:r.lineId?'line-id':'muted',text:r.lineId||'沒填 LINE ID'}),r.status==='待審核'?el('small',{class:'muted',text:'待審核'}):null))),
   btn('複製這組名單',copy,'full'));
 });
}
// 勾組別報名（家長、管理員共用）
// 第十二批：上課者 LINE ID。訓練課程家長報名必填（主辦會依組別拉 LINE 群組），比賽和管理員代報名可空白
const LINE_ID_HINT='填上課學員本人的 LINE ID，學員沒有 LINE 就填家長的。查 ID：LINE → 主頁 → 設定 → 個人檔案 → ID；查不到就填手機號碼。';
function gameRegisterForm(g,players,regs,after,help='',opt={}){
 if(!players.length)return txt('沒有可以報名的球員','muted');
 const who=el('select',{'aria-label':'報名球員'},...orderPlayers(players).map(p=>el('option',{value:p.id,text:p.name})));
 const boxes=div('game-checks');
 // 第十一批：已經報名的組別只在上面「我的報名」出現一次，這裡只列還能勾的組別
 const send=btn('送出報名',null,'primary full');
 const draw=()=>{
  // 第二十二批：依身分分價的項目只列自己身分那一項；有名額的額滿就不能再報
  const pp=players.find(p=>p.id===who.value)||{};
  const mineAlready=regs.some(r=>r.playerId===who.value&&['待審核','已核准'].includes(r.status));
  const full=g.cap!==null&&g.cap!==undefined&&g.taken>=g.cap&&!mineAlready;
  const open=full?[]:g.groups.filter(x=>x.active&&!regs.some(r=>r.playerId===who.value&&r.groupId===x.id&&['待審核','已核准'].includes(r.status))
   &&(opt.admin||!MEMBER_TYPES.includes(x.name)||!pp.category||catName(pp.category)===x.name));
  if(full){boxes.replaceChildren(el('p',{class:'warn',text:'名額已滿（'+g.cap+' 人）'}));send.hidden=true;note.hidden=true;return}
  boxes.replaceChildren(...(open.length?open.map(x=>el('label',{class:'game-check'},el('input',{type:'checkbox',value:x.id}),
   el('span',{class:'game-check-text'},el('b',{text:opt.admin?x.name:memberCourseGroupLabel(x.name)}),x.rule?el('small',{class:'muted',text:x.rule}):null),feeMoneyTag(x.fee))):[el('p',{class:'muted',text:'這位球員每一組都報名了。'})]));
  send.hidden=!open.length;note.hidden=!open.length;
 };
 const note=el('input',{placeholder:'備註（選填）','aria-label':'報名備註'});
 const needLine=!opt.admin&&g.type!=='比賽';
 const lineId=el('input',{placeholder:needLine?'上課者 LINE ID（必填）':'上課者 LINE ID（選填）','aria-label':'上課者 LINE ID',autocomplete:'off',autocapitalize:'off',spellcheck:'false',maxlength:'50'});
 const lineBox=el('label',{class:'game-line-id'},'上課者 LINE ID'+(needLine?'（必填）':''),lineId,el('small',{class:'muted',text:LINE_ID_HINT}));
 // 同一位球員之前留過的 LINE ID 自動帶入，可以改
 const fillLine=()=>{const last=regs.filter(r=>r.playerId===who.value&&r.lineId).sort((a,b)=>String(b.time).localeCompare(String(a.time)))[0];lineId.value=last?last.lineId:''};
 const draw0=draw;
 who.addEventListener('change',()=>{draw0();fillLine();lineBox.hidden=send.hidden});draw();fillLine();lineBox.hidden=send.hidden;
 send.addEventListener('click',()=>run(async()=>{const groupIds=[...boxes.querySelectorAll('input:checked')].map(b=>b.value);if(!groupIds.length)throw Error('請至少勾一個組別');
   const lid=lineId.value.trim();if(needLine&&!lid)throw Error('請填上課者的 LINE ID');
   if(opt.admin&&!await askConfirm('確認代為報名「'+(players.find(p=>p.id===who.value)?.name||'球員')+'」？\n'+g.name+'：'+g.groups.filter(x=>groupIds.includes(x.id)).map(x=>x.name+' '+feeMoney(x.fee)).join('、')+'\n核准後可能產生費用。'))return;const out=await api('gameRegister',{gameId:g.id,playerId:who.value,groupIds,note:note.value,lineId:lid});msg('已報名：'+out.groups.map(x=>opt.admin?x:memberCourseGroupLabel(x)).join('、'));await after()}));
 // 只有一位球員時，名字已經在頁面最上面，不再重複
 const showName=players.length===1&&typeof data!=='undefined'&&data&&data.bound&&data.bound.length>1;
 return div('game-register',players.length>1?el('label',{},'球員',who):showName?el('p',{},el('b',{text:players[0].name})):null,boxes,lineBox,note,help?el('p',{class:'muted',text:help}):null,send);
}

// 第二十二批：球隊活動：參加或不參加、幾個人；可以改到截止前
function activityForm(g,players,regs,after,help='',opt={}){
 if(!players.length)return txt('沒有可以報名的球員','muted');
 const who=el('select',{'aria-label':'用哪位球員報名'},...orderPlayers(players).map(p=>el('option',{value:p.id,text:p.name})));
 const mine=()=>regs.filter(r=>r.playerId===who.value&&['已核准','不參加'].includes(r.status)).sort((a,b)=>String(b.time).localeCompare(String(a.time)))[0];
 const yes=el('input',{type:'radio',name:'act-'+g.id+(opt.admin?'-a':''),value:'1'}),no=el('input',{type:'radio',name:'act-'+g.id+(opt.admin?'-a':''),value:'0'});
 const count=el('input',{type:'number',inputmode:'numeric',min:'1',max:'20',step:'1','aria-label':'參加人數'});
 const countBox=el('label',{class:'act-count'},'參加人數（含家長、兄弟姊妹）',count);
 const fee=g.groups?.[0]?.fee;
 const sum=el('p',{class:'muted'});
 const upd=()=>{countBox.hidden=!yes.checked;const n=Number(count.value)||0;sum.textContent=yes.checked&&fee?'費用 '+feeMoney(fee)+' × '+n+' 人 = '+feeMoney(fee*n):''};
 const fillFrom=()=>{const m=mine();yes.checked=!m||m.status!=='不參加';no.checked=!!m&&m.status==='不參加';count.value=m?.count||1;upd()};
 [yes,no,count].forEach(x=>{x.addEventListener('change',upd);x.addEventListener('input',upd)});
 who.addEventListener('change',fillFrom);fillFrom();
 const send=btn('送出',()=>run(async()=>{
  if(!yes.checked&&!no.checked)throw Error('請選參加或不參加');
  const n=Math.round(Number(count.value));if(yes.checked&&!(n>=1&&n<=20))throw Error('人數請填 1 到 20');
  if(opt.admin&&!await askConfirm('確認「'+(players.find(p=>p.id===who.value)?.name||'球員')+'」'+g.name+'：'+(yes.checked?'參加 '+n+' 人':'不參加')+'？可能影響活動費用。'))return;const out=await api('gameRegister',{gameId:g.id,playerId:who.value,attend:yes.checked,count:n});msg('已送出：'+out.groups.join('、'));await after()}),'primary full');
 return div('game-register act-form',players.length>1?el('label',{},opt.admin?'球員':'用哪位球員的名字報（一家報一次就好）',who):null,
  div('act-choice',el('label',{class:'game-check'},yes,el('b',{text:'參加'})),el('label',{class:'game-check'},no,el('b',{text:'不參加'}))),
  countBox,sum,help?el('p',{class:'muted',text:help}):null,send);
}

// ===== 球員／家長：我的費用、報名專區 =====
// 第十一批：我的費用、課程報名各自一頁（only='fees' 或 'courses'）
function feeMemberSections(only){
 const isFee=only!=='courses';
 const title=isFee?'我的費用':'報名專區';
 const box=sec(title,el('p',{class:'muted',role:'status',text:isFee?'正在載入費用…':'正在載入課程…'}));
 box.id=isFee?'my-fees':'my-courses';
 feeMineHydrate();
 const fill=d=>{feeMemberData=d;box.replaceChildren(...(isFee?feeMineBody(d):gameMineBody(d)));document.dispatchEvent(new CustomEvent('fee-member-data'))};
 if(feeMemberData)fill(feeMemberData);
 const scope=feeReadScope();
 const first=feeMemberEntrySeen!==feeMemberEntryEpoch;feeMemberEntrySeen=feeMemberEntryEpoch;
 if(!first&&feeMineFresh_())return [box];
 const retry=()=>{invalidateFeeReadsAfterWrite_();render()};
 readFeeOnce('feeMine',{fresh:first}).then(d=>{if(scope!==feeReadScope())return;if(box.isConnected||!feeMemberData)fill(d);else feeMemberData=d}).catch(e=>{if(scope!==feeReadScope()||e.name==='RoleScopeChanged')return;if(!feeMemberData)box.replaceChildren(el('h2',{text:title}),el('p',{class:'muted',text:(isFee?'費用':'報名資料')+'載入失敗，請稍後再試。'}),btn('重新載入',retry));else if(box.isConnected&&!box.querySelector('.b42-stale')){const h=box.querySelector('h2');const note=div('hint b42-stale',el('span',{text:'暫時無法更新，下面顯示的是上次的資料。'}),btn('重新載入',retry));h?h.after(note):box.prepend(note)}});
 return [box];
}
function feeExternalTrainingCounts(d){
 const authorized=new Set((d.players||[]).map(p=>p.id)), counts=new Map(), disputed=new Set();
 for(const x of Array.isArray(d.externalTraining)?d.externalTraining:[]){
  if(!authorized.has(x?.playerId)||!Number.isSafeInteger(x.unsettled)||x.unsettled<0)continue;
  if(counts.has(x.playerId)&&counts.get(x.playerId)!==x.unsettled)disputed.add(x.playerId);
  counts.set(x.playerId,x.unsettled);
 }
 for(const id of disputed)counts.delete(id);
 return counts;
}
function feeMineBody(d){
 const coachCounts=feeExternalTrainingCounts(d);
 const courses=new Map((d.games||[]).filter(g=>g.mode==='外部報名').map(g=>[g.id,g.name]));
 const courseRows=(d.regs||[]).filter(r=>courses.has(r.gameId)&&r.status==='已核准'&&r.amount!=null&&['待確認收款','已核對','已收款'].includes(r.feeStatus));
 const out=[div('fee-mine-heading',el('h2',{text:'我的費用'}),!d.charges.length&&!coachCounts.size&&todayTaipei()<'2027/01/01'?el('span',{class:'fee-start-date',text:courseRows.length?'訓練費 2027/1/1 起記帳':'2027/1/1 起開始記帳'}):null)];
 if(d.receiptV1)out.push(receiptAckPrompt(),receiptMemberArea());
 const authorizedPlayers=d.players||[];
 const boundPlayers=typeof data!=='undefined'&&data?.bound?.length?data.bound:authorizedPlayers;
 if(!boundPlayers.length){out.push(emptyState('🧾','目前沒有費用紀錄'));return out}
 boundPlayers.forEach(p=>{
  if(!authorizedPlayers.some(x=>x.id===p.id)){out.push(div('card fee-player',div('fee-player-head',el('strong',{text:p.name})),el('p',{class:'muted',text:'費用資料尚未取得'})));return;}
  const list=d.charges.filter(c=>c.playerId===p.id);const count=coachCounts.get(p.id),cr=courseRows.filter(r=>r.playerId===p.id);const noFees=!list.length&&count===undefined&&!cr.length;
  const coachNotice=count===undefined?null:el('p',{class:'hint',text:'訓練費由野馬教練結算。'+(count?'待結算 '+count+' 次。':'目前沒有待結算堂次。')});
  const unpaid=list.filter(c=>c.status==='未繳'),paid=list.filter(c=>c.status==='已繳');
  const line=c=>div('fee-line',div('fee-item',el('span',{},c.category==='比賽費'?el('span',{class:'course-type',text:'比賽'}):null,c.item),feeServicePeriod(c.period).line?el('small',{class:'muted',text:'費用歸屬：'+feeServiceLabel(c.period)}):null,c.status==='已繳'?el('small',{class:'muted',text:'收款日：'+feeReceiptDateLabel(c.paidAt)}):feeTbd(c)?el('small',{class:'muted',text:'金額還沒定，定了再繳'}):c.note&&c.note!==feeMoney(c.amount)?el('small',{class:'muted',text:c.note}):null),div('fee-amount',el('b',{class:'fee-money',text:feeMoney(c.amount)}),feeChargePill(c)));
  const groups=items=>feeServiceGroups(items).map(g=>div('fee-period-group',el('h4',{text:g.group}),...g.rows.map(line)));
  out.push(div('card fee-player',div('fee-player-head',el('strong',{text:p.name}),list.length||cr.length?feeDueTag(list.concat(campMemberFees(d,p.id))):null),noFees?el('p',{class:'muted',text:'目前沒有費用紀錄'}):null,coachNotice,
   ...groups(unpaid),cr.length?div('fee-period-group',el('h4',{text:'課程費用'}),...cr.map(r=>div('fee-line',div('fee-item',el('span',{text:courses.get(r.gameId)+'｜'+r.group})),div('fee-amount',campDetailAmount(r),el('span',{class:'muted',text:r.feeStatus==='已收款'?'已收款':'未繳'}))))):null,paid.length?fold('已繳紀錄（'+paid.length+' 筆）',...groups(paid)):null));
 });
 const late=d.charges.filter(c=>c.status==='未繳'&&!feeTbd(c)&&c.created&&Date.now()-Date.parse(String(c.created).slice(0,19).replaceAll('/','-').replace(' ','T')+'+08:00')>30*86400000).length;
 if(late)out.splice(1,0,el('p',{class:'warn',text:'有 '+late+' 筆超過 30 天還沒繳'}));
 if(d.payInfo)out.push(el('p',{class:'hint',text:'繳費方式：'+d.payInfo}));
 return out;
}
// 第二十二批：「報名專區」分課程、比賽、活動三頁，報過的直接看到狀態
let courseZoneTab='';
function externalCourseLink(g){
 if(g.mode!=='外部報名')return null;
 try{const u=new URL(String(g.externalRegistrationURL||''));return u.protocol==='https:'&&u.hostname&&!u.username&&!u.password?u.href:null}catch{return null}
}

function campMemberRegistrationRows(players,eligible,liveRegs,g,regRow){
 const ids=new Set(players.map(p=>p.id)), allowed=new Set(eligible.map(p=>p.id));
 const canOpen=g.open&&!(g.cap!=null&&g.taken>=g.cap);
 return [...players.map(p=>{
  const rows=liveRegs.filter(r=>r.playerId===p.id),can=allowed.has(p.id),pending=can&&canOpen;
  return div('camp-member-person',div('camp-member-person-head',el('strong',{text:(p.number?'#'+p.number+' ':'')+p.name}),
   rows.length?null:el('span',{class:pending?'camp-player-pending':'muted',text:!can?'不符資格':pending?'尚未報名':'未報名'})),
   ...rows.map(r=>regRow(r,false)));
 }),...liveRegs.filter(r=>!ids.has(r.playerId)).map(r=>regRow(r))];
}

// LINE169: one narrowly scoped camp roster; names never enter member/fee data or storage.
const CAMP_BATCH_GROUPS=Object.freeze({'國中':'國中菁英組','高中公開':'高中暨公開菁英組'});
const campBatchLabel=x=>Object.values(CAMP_BATCH_GROUPS).includes(x)?x:CAMP_BATCH_GROUPS[x]||'';
function campBatchCourse(g){
 return typeof g?.id==='string'&&!!g.id&&g.mode==='外部報名'&&KIND_OF(g)==='課程'&&g.name==='斯巴達第二屆寒假菁英競技訓練營'&&g.type==='精英班特訓'&&!['已刪除','已取消','草稿'].includes(g.status);
}
function campBatchAllowed(g,d,adminView){
 if(!campBatchCourse(g)||!stateCacheKey||!verifiedAuthScope.startsWith(stateCacheKey+'|')||previewAs())return null;
 const groups=(g.groups||[]).filter(x=>x&&x.active===true&&Object.values(CAMP_BATCH_GROUPS).includes(x.name)&&typeof x.id==='string'&&x.id);
 if(groups.length!==2||new Set(groups.map(x=>x.id)).size!==2||new Set(groups.map(x=>x.name)).size!==2)return null;
 const realCourseAdmin=!parentView()&&!data?.parentView&&(data?.superAdmin===true||(data?.admin===true&&Array.isArray(data.roles)&&data.roles.includes('管理員')&&Array.isArray(data.perms)&&data.perms.includes('課程報名')));
 if(realCourseAdmin)return new Map(groups.map(x=>[x.id,x.name]));
 if(adminView)return null;
 const bound=new Set((data?.bound||[]).filter(x=>x?.id&&x.active!==false).map(x=>x.id));
 const labels=new Set((d?.regs||[]).filter(r=>r.gameId===g.id&&r.status==='已核准'&&bound.has(r.playerId)).map(r=>campBatchLabel(r.group)).filter(Boolean));
 const allowed=new Map(groups.filter(x=>labels.has(x.name)).map(x=>[x.id,x.name]));
 return allowed.size?allowed:null;
}
function campBatchResult(g,response,allowed){
 if(response?.status!=='ok'||response.gameId!==g.id||!Array.isArray(response.groups)||response.groups.length<1||response.groups.length>allowed.size)return null;
 const seen=new Set(),out=[];
 for(const group of response.groups){
  if(!group||seen.has(group.groupId)||allowed.get(group.groupId)!==group.label||!Array.isArray(group.names)||!Number.isSafeInteger(group.count)||group.count!==group.names.length||group.names.some(n=>typeof n!=='string'||!n.trim()))return null;
  seen.add(group.groupId);out.push({label:group.label,count:group.count,names:group.names.slice()});
 }
 return out;
}
function campBatchRoster(g,d,{adminView=false}={}){
 const allowed=campBatchAllowed(g,d,adminView);
 if(!allowed)return null;
 let identity;try{identity=stateKeyFor()}catch{return null}
 if(!identity||identity!==stateCacheKey)return null;
 const scope=feeReadScope(),auth=verifiedAuthScope,page=view,currentTab=adminView?courseFilter:courseZoneTab,groupScope=JSON.stringify([...allowed]);
 const section=div('game-section camp-batch-roster');
 const content=div('camp-batch-content');content.hidden=true;
 let open=false,serial=0,watch=0,deadline=0;
 const trigger=el('button',{type:'button',class:'camp-batch-toggle','aria-expanded':'false',text:'各梯次報名名單',click:toggle});
 section.append(trigger,content);
 const sameScope=()=>{try{return section.isConnected&&!document.hidden&&scope===feeReadScope()&&auth===verifiedAuthScope&&identity===stateKeyFor()&&view===page&&currentTab===(adminView?courseFilter:courseZoneTab)&&JSON.stringify([...(campBatchAllowed(g,d,adminView)||[])])===groupScope}catch{return false}};
 const clearHidden=()=>{if(document.hidden)reset()},clearPage=()=>reset();
 function reset(remove=false){
  document.removeEventListener('visibilitychange',clearHidden);window.removeEventListener('pagehide',clearPage);
  serial++;open=false;clearInterval(watch);watch=0;content.replaceChildren();content.hidden=true;
  trigger.setAttribute('aria-expanded','false');if(remove)section.remove();
 }
 async function toggle(){
  if(open){reset();return}
  if(!sameScope()){reset(true);return}
  open=true;content.hidden=false;trigger.setAttribute('aria-expanded','true');content.replaceChildren(el('small',{class:'muted',role:'status',text:'名單載入中…'}));
  const request=++serial;deadline=Date.now()+30000;
  document.addEventListener('visibilitychange',clearHidden);window.addEventListener('pagehide',clearPage);
  watch=setInterval(()=>{if(!sameScope()){reset(true);return}if(Date.now()>=deadline)reset()},250);
  try{
   const raw=await api('courseBatchRoster',{gameId:g.id});
   if(request!==serial||!open)return;
   if(!sameScope()||Date.now()>=deadline){reset(true);return}
   const currentAllowed=campBatchAllowed(g,d,adminView),rows=campBatchResult(g,raw,currentAllowed);
   if(!rows){reset(true);return}
   content.replaceChildren(...rows.map(row=>div('camp-batch-group',el('h4',{text:row.label+'（'+row.count+' 人）'}),row.names.length?el('p',{class:'camp-batch-names'},...row.names.map(name=>el('span',{class:'camp-batch-name'+(Array.from(name).length>9?' camp-batch-name-wide':Array.from(name).length>4?' camp-batch-name-double':''),text:name}))):el('small',{class:'muted',text:'目前沒有已核准報名'}))));
   deadline=Date.now()+60000;
  }catch(_){if(request===serial){reset(true)}}
 }
 return section;
}

function gameMineBody(d){
 const out=[el('h2',{text:d.players.length?'報名專區':'課程資訊'})];
 const mine=d.players.filter(p=>p.canRegister);
 if(!d.players.length)out.push(el('p',{class:'hint',text:'這裡可以先看課程、比賽和活動。要報名，請先綁定球員，管理員審核後就能報名。'}));
 const kinds=['課程','比賽','活動'];
 const visibleGames=d.games.filter(g=>!archivedMemberGame(g));
 const count=k=>visibleGames.filter(g=>KIND_OF(g)===k).length;
 if(!courseZoneTab)courseZoneTab=kinds.find(k=>visibleGames.some(g=>KIND_OF(g)===k&&g.open))||kinds.find(count)||'課程';
 out.push(div('pick-filters zone-tabs',...kinds.map(k=>el('button',{type:'button',class:courseZoneTab===k?'selected':'','aria-pressed':String(courseZoneTab===k),text:k+(count(k)?'（'+count(k)+'）':''),click:()=>{courseZoneTab=k;render()}}))));
 const games=visibleGames.filter(g=>KIND_OF(g)===courseZoneTab).sort((x,y)=>String(x.date).localeCompare(String(y.date)));
 if(!games.length){out.push(emptyState('📅','目前沒有開放報名的'+courseZoneTab));return out}
 if(courseZoneTab!=='活動'&&mine.length&&games.some(g=>g.open&&g.mode!=='外部報名'))out.push(el('p',{class:'muted',text:'可以勾好幾組，每組各收一次費用。管理員確認資格後才算報名成功。'}));
 const reload=async()=>{feeMemberData=await api('feeMine');render()};
 games.forEach(g=>{
  const isAct=KIND_OF(g)==='活動';
  const external=g.mode==='外部報名', externalURL=externalCourseLink(g);
  const open=g.openTo||courseDefaultOpen(g.type);
  const ps=mine.filter(p=>open.includes(catName(p.category))).map(p=>({id:p.id,name:(p.number?'#'+p.number+' ':'')+p.name,category:p.category}));
  const regs=d.regs.filter(r=>r.gameId===g.id);
  const meta=[g.schedule?.length?'':g.date,g.schedule?.length?'':g.location,g.deadline?'報名截止 '+g.deadline:'',g.cap!==null&&g.cap!==undefined?'名額 '+g.cap+'（剩 '+Math.max(0,g.cap-g.taken)+'）':''].filter(Boolean).join('｜');
  const liveRegs=regs.filter(r=>r.status!=='已取消');
  const regRow=(r,showPlayer=true)=>div('game-reg',div('fee-item',el('span',{text:(showPlayer?r.player+'｜':'')+(isAct?(r.status==='不參加'?'不參加':'參加 '+(r.count||1)+' 人'):memberCourseGroupLabel(r.group))}),external?(r.amount!=null?div('camp-detail-inline',campDetailAmount(r),el('small',{class:'muted',text:r.feeStatus||'待確認收款'})):el('small',{class:'muted',text:r.amount==null?(r.status==='待審核'?'等待管理員確認報名':'營隊費待核對'):'營隊費 '+feeMoney(r.amount)+'｜'+(r.feeStatus||'待確認收款')})):!isAct&&g.mode==='管理員指定'?el('small',{class:'muted',text:'比賽費 '+feeMoney(g.groups.find(x=>x.id===r.groupId)?.fee)}):null),isAct?null:external&&r.status==='待審核'?el('span',{class:'camp-player-pending',text:'待確認報名'}):feeStatusPill(external&&r.status==='已核准'?'已報名':r.status),
   (!external&&(r.status==='待審核'&&g.mode!=='管理員指定'||(isAct&&g.open)))?div('fee-actions',btn('取消報名',()=>run(async()=>{if(!await askConfirm('取消「'+r.player+'」的報名？'))return;await api('gameCancel',{id:r.id});msg('已取消報名');await reload()}))):null);
  const regMine=external&&d.players.length?campMemberRegistrationRows(d.players,ps,liveRegs,g,regRow):liveRegs.map(r=>regRow(r));
  const can=g.open&&ps.length;
  const state=g.open?(g.cap!==null&&g.cap!==undefined&&g.taken>=g.cap?'已額滿':'報名中'):g.status==='報名中'?'截止報名':g.status;
  out.push(div('card game-card',div('fee-player-head',el('h3',{},txt(isAct?'活動':g.type||'比賽','course-type'),g.name),feeStatusPill(state)),
   scheduleLines(g),meta?el('p',{class:'muted',text:meta}):null,g.note?el('p',{class:'game-note',text:g.note}):null,
   isAct&&g.groups?.[0]?.fee?el('p',{class:'muted',text:'每人 '+feeMoney(g.groups[0].fee)}):null,
   regMine.length?div('game-section',el('h3',{text:'我的報名'}),...regMine):null,
   external?campBatchRoster(g,d):null,
   external?(g.open&&externalURL?div('game-section',el('a',{class:'button-link external-course-link',href:externalURL,target:'_blank',rel:'noopener noreferrer',text:'前往線上報名'}),el('p',{class:'muted',text:'每位球員請分別填寫一份表單；已報名的同一梯次不必重複填寫。'})):el('p',{class:'muted',text:g.open?'報名連結暫不可用，請聯絡管理員。':'已截止報名，若需更改請聯絡管理員。'}))
   :g.teams&&!isAct?b49MemberTeams(g,can,ps,regs,reload)
   :g.mode==='管理員指定'&&!isAct?gameAssignedView(g)
   :can?(isAct?activityForm(g,ps,regs,reload):gameRegisterForm(g,ps,regs,reload))
    :el('p',{class:'muted',text:!g.open?'已截止報名，要更改請聯絡管理員。':mine.length?'目前不符合本項報名資格，請聯絡管理員。':'綁定球員後才能報名。'})));
 });
 return out;
}

// ===== 第二十四批：杯賽 =====
// 報名方式「管理員指定」：家長只看名單和費用
function gameAssignedView(g){
 const rows=(g.assigned||[]).map(a=>{const gr=g.groups.find(x=>x.id===a.groupId);if(!gr)return null;
  return el('li',{},el('b',{text:gr.name}),' '+(gr.team?b49MemberFee(gr):feeMoney(gr.fee))+'：',a.names.length?a.names.join('、'):'還沒排好')}).filter(Boolean);
 return div('game-assigned',el('p',{class:'muted',text:'這場比賽由管理員指定各組名單，不用自己報名；有問題請聯絡管理員。'}),rows.length?el('ul',{class:'game-group-list'},...rows):null);
}
// 管理員一次勾好每組名單（勾了＝核准並記比賽費；取消勾＝取消報名，還沒繳的費用作廢）
function gameAssignForms(g,regs,bare=false){
 const open=g.openTo||courseDefaultOpen(g.type);
 const pool=feeSortedPlayers().filter(p=>open.includes(catName(p.category)));
 return g.groups.filter(x=>x.active&&(!x.team||x.team.mode==='管理員指定')).map(gr=>{
  const on=new Set(regs.filter(r=>r.groupId===gr.id&&['已核准','待審核'].includes(r.status)).map(r=>r.playerId));
  const boxes=pool.map(p=>{const b=el('input',{type:'checkbox',value:p.id});b.checked=on.has(p.id);return el('label',{class:'pick-row'},b,el('span',{text:feePlayerName(p.id)}))});
  const n=el('small',{class:'muted',text:'目前 '+on.size+' 人'});
  const save=btn(bare?'儲存名單':'儲存「'+gr.name+'」名單',()=>run(async()=>{
   const ids=[...boxes].map(x=>x.querySelector('input')).filter(x=>x.checked).map(x=>x.value);
   const gone=[...on].filter(id=>!ids.includes(id));
   const added=ids.filter(id=>!on.has(id));if(!added.length&&!gone.length)return;if(!await askConfirm(gr.name+' 名單變更？\n新增：'+(added.map(feePlayerName).join('、')||'無')+'\n取消：'+(gone.map(feePlayerName).join('、')||'無')+'\n報名費依名單更新，已收款受保護。'))return;
   const out=await api('gameAssign',{gameId:g.id,groupId:gr.id,playerIds:ids});
   const ch=[out.added.length?'加入 '+out.added.join('、'):'',out.removed.length?'取消 '+out.removed.join('、'):''].filter(Boolean).join('；');
   msg(gr.name+'：'+(ch||'名單沒有變')+(out.warning?'。'+out.warning:''));
   await gameReloadQuiet()}),'primary full');
  if(bare)return div('game-assign b52-assign',div('assign-boxes',...boxes),save);
  return div('card game-assign',div('fee-player-head',el('h4',{text:gr.team?gr.name:gr.name+'　'+feeMoney(gr.fee)}),n),gr.team?el('small',{class:'muted',text:b49MemberFee(gr)}):null,div('assign-boxes',...boxes),save);
 });
}
const cupCount=g=>(feeData?.matches||[]).filter(m=>m.gameId===g.id).length;
const cupResultCount=g=>(feeData?.matches||[]).filter(m=>m.gameId===g.id&&m.result).length;
// 大會賽程：整份貼上 → 拆成日期、時間、場地、組別、對戰 → 有「斯巴達」的自動勾 → 管理員調整後儲存
function cupParse(text,groups,keys,baseDate){
 const kw=keys.split(/[,，、\s]+/).filter(Boolean);
 const y0=+(String(baseDate||'').slice(0,4))||+todayTaipei().slice(0,4);
 const pad=n=>String(n).padStart(2,'0');
 const half=t=>t.replace(/[\uFF01-\uFF5E]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0)).replace(/\u3000/g,' ');
 const dateOf=t=>{let m=t.match(/(\d{4})\s*[\/\-.年]\s*(\d{1,2})\s*[\/\-.月]\s*(\d{1,2})/);if(m)return m[1]+'/'+pad(m[2])+'/'+pad(m[3]);
  m=t.match(/(?<![\d:])(\d{1,2})\s*[\/月]\s*(\d{1,2})(?![\d:])/);if(m&&+m[1]>=1&&+m[1]<=12&&+m[2]>=1&&+m[2]<=31)return y0+'/'+pad(m[1])+'/'+pad(m[2]);return ''};
 const timeOf=t=>{const m=t.match(/(\d{1,2}):(\d{2})(?:\s*[-~–至到]\s*(\d{1,2}):(\d{2}))?/);return m?pad(m[1])+':'+m[2]+(m[3]?'-'+pad(m[3])+':'+m[4]:''):''};
 const out=[],bad=[];let carry='';
 String(text||'').split(/\r?\n/).forEach(line0=>{
  const line=half(line0).trim();if(!line)return;
  let cells=line.split(/\t|\s{2,}|｜|\|/).map(x=>x.trim()).filter(Boolean);
  if(cells.length<3)cells=line.split(/\s+/).filter(Boolean);
  const date=dateOf(line);
  if(date)carry=date;
  const time=timeOf(line);
  const rest=cells.filter(c=>!(dateOf(c)&&c.replace(/[\d\/\-.年月日號()（）週周星期一二三四五六日天\s]/g,'')==='')&&!(timeOf(c)&&c.replace(/[\d:\-~–至到\s]/g,'')==='')&&!/^(第?\d+場?|#\d+|[A-Z]?\d{1,3})$/.test(c));
  if(!time&&!/vs|VS|對/.test(line)){if(!date)bad.push(line0);return}
  let teams='',idx=rest.findIndex(c=>/^(vs\.?|VS\.?|v\.s\.|對)$/i.test(c));
  if(idx>0&&idx<rest.length-1){teams=rest[idx-1]+' vs '+rest[idx+1];rest.splice(idx-1,3)}
  else{idx=rest.findIndex(c=>/\s*(vs\.?|VS|對)\s*/.test(c)&&c.length>3);if(idx>=0){teams=rest[idx].replace(/\s*(vs\.?|VS|對)\s*/i,' vs ');rest.splice(idx,1)}}
  const vi=rest.findIndex(c=>/場|館|中心|球場|Rink|Arena/i.test(c)&&!/vs/i.test(c));const place=vi>=0?rest.splice(vi,1)[0]:'';
  const di=rest.findIndex(c=>/組|級|U\d{1,2}|公開|男子|女子|國小|國中|高中/i.test(c)||groups.some(g=>g.name&&c.includes(g.name)));const division=di>=0?rest.splice(di,1)[0]:'';
  if(!teams&&rest.length>=2)teams=rest[rest.length-2]+' vs '+rest[rest.length-1];
  else if(!teams&&rest.length===1)teams=rest[0];
  if(!carry||!teams){bad.push(line0);return}
  const gr=groups.find(g=>g.name&&division&&(division.includes(g.name)||g.name.includes(division)))||(groups.length===1?groups[0]:null);
  out.push({id:'',date:carry,time,place,division,teams,groupId:gr?.id||'',ours:kw.some(k=>line.includes(k)),raw:line0.trim().slice(0,200)});
 });
 return {rows:out,bad};
}
function cupAdminBox(g){
 const groups=g.groups.filter(x=>x.active);
 let rows=(feeData?.matches||[]).filter(m=>m.gameId===g.id).map(m=>({...m})),onlyOurs=rows.some(r=>r.ours);
 const area=el('textarea',{placeholder:'把大會賽程整份貼進來（從 Excel、PDF、網頁複製都可以）。一行一場，例如：\n1/25　09:00　A場　U10組　斯巴達 vs 猛龍',rows:'6'});
 const key=el('input',{value:'斯巴達','aria-label':'我們隊名'});
 const info=el('p',{class:'muted'});
 const table=div('cup-rows');
 const draw=()=>{
  const list=onlyOurs?rows.filter(r=>r.ours):rows;
  table.replaceChildren(...(list.length?list.map(r=>{
   const b=el('input',{type:'checkbox'});b.checked=r.ours;b.addEventListener('change',()=>{r.ours=b.checked;sum()});
   const sel=el('select',{'aria-label':'我們的組別'},el('option',{value:'',text:'組別：全部'}),...groups.map(x=>el('option',{value:x.id,text:x.name})));sel.value=r.groupId||'';sel.addEventListener('change',()=>{r.groupId=sel.value});
   return div('cup-row'+(r.ours?' is-ours':''),el('label',{class:'cup-pick'},b),div('cup-text',el('b',{text:r.date.slice(5)+' '+(r.time||'')}),el('span',{text:r.teams}),el('small',{class:'muted',text:[r.division,r.place].filter(Boolean).join('｜')})),sel);
  }):[el('p',{class:'muted',text:rows.length?'沒有勾選的場次。':'還沒有賽程。'})]));
  sum();
 };
 const sum=()=>{info.textContent=rows.length?'共 '+rows.length+' 場，勾了 '+rows.filter(r=>r.ours).length+' 場（勾的才會給家長看，依組別只給那組的小孩看；組別選「全部」就是報這個比賽的都看得到）':''};
 const parse=btn('拆開看看',()=>{
  const out=cupParse(area.value,groups,key.value,g.date);
  if(!out.rows.length)return msg('沒有拆出任何一場，請確認每一行有日期、時間和對戰隊伍',true);
  rows=out.rows;onlyOurs=false;draw();
  msg('拆出 '+out.rows.length+' 場'+(out.bad.length?'，有 '+out.bad.length+' 行看不懂（例如：'+out.bad[0].slice(0,30)+'）':''),!!out.bad.length);
 },'full');
 const toggle=btn('只看勾選的／全部',()=>{onlyOurs=!onlyOurs;draw()},'full');
 const save=btn('儲存賽程',()=>run(async()=>{
  if(!rows.length)throw Error('請先貼上賽程，按「拆開看看」');
  const out=await api('gameMatches',{gameId:g.id,rows:rows.map(({id,date,time,place,division,teams,groupId,ours,raw})=>({id,date,time,place,division,teams,groupId,ours,raw}))});
  msg('已儲存賽程：共 '+out.total+' 場，我們 '+out.ours+' 場');await gameReloadQuiet()}),'primary full');
 draw();
 return div('cup-admin',el('p',{class:'muted',text:'貼上大會整份賽程，程式會拆成日期、時間、場地、組別、對戰；有我們隊名的會自動勾起來，可以再改。'}),
  area,el('label',{class:'cup-key'},'我們隊名（有好幾個寫法用逗號分開）',key),parse,info,toggle,table,save);
}
// 家長：賽事行程裡只看自己小孩那組的場次，可以回出席／請假（不另外收費）
function cupMineCards(d){
 const hidden=archivedMemberGameIds(d);
 const list=(d?.matches||[]).filter(m=>visibleMemberMatch(m,hidden));
 if(!list.length)return [];
 const names=new Map((d.players||[]).map(p=>[p.id,p.name]));
 return list.map(m=>{
  const kids=m.players.filter(id=>names.has(id));
  const reply=id=>(d.replies||[]).find(r=>r.matchId===m.id&&r.playerId===id);
  return div('card cup-card',el('h3',{text:m.date.slice(5)+(m.time?' '+m.time:'')+'　'+m.teams}),
   el('p',{class:'muted',text:[m.game,m.group||m.division,m.place].filter(Boolean).join('｜')}),
   m.result?el('p',{class:'cup-result',text:'結果：'+m.result.winner+' 勝'+(m.result.score?'　'+m.result.score:'')}):null,
   ...kids.map(id=>{const r=reply(id);
    const go=st=>run(async()=>{await api('gameMatchReply',{matchId:m.id,playerId:id,status:st});feeMemberData=await api('feeMine');msg(names.get(id)+' '+m.date.slice(5)+' '+st);render()});
    return div('cup-reply',el('b',{text:names.get(id)}),
     btn('出席',()=>go('出席'),r?.status==='出席'?'good':''),btn('請假',()=>go('請假'),r?.status==='請假'?'bad':''))}));
 });
}
// ===== 第二十六批（測試版 28）：管理員按每場勝敗，晉級場（D組勝、C組敗…）自動換成真正的隊伍 =====
// 我們不會打的晉級場家長就看不到；原本沒勾、但現在換成我們的場次，家長也看得到
const cupResultOpen=new Set();let cupResultAll=false;
function cupResultFold(g){
 const all=(feeData?.matches||[]).filter(m=>m.gameId===g.id);
 const played=all.filter(m=>m.result).length;
 const d=fold('比賽結果（按勝敗）'+(played?'：已記 '+played+' 場':''),...cupResultBox(g,all));
 if(cupResultOpen.has(g.id))d.open=true;
 d.addEventListener('toggle',()=>{d.open?cupResultOpen.add(g.id):cupResultOpen.delete(g.id)});
 return d;
}
function cupResultBox(g,all){
 const divs=new Set(all.filter(m=>m.ours||m.usNow).map(m=>m.division));
 const list=cupResultAll||!divs.size?all:all.filter(m=>divs.has(m.division));
 const no=m=>(String(m.raw||'').match(/^\s*(\d+)/)||[])[1]||'';
 const row=m=>{
  const sides=m.sides||[],wait=sides.some(x=>x.open),from=sides.filter(x=>x.from).map(x=>x.from+'＝'+x.name);
  const score=el('input',{placeholder:'比分（可空白，例如 3:1）','aria-label':'比分'});score.value=m.result?.score||'';
  const go=win=>run(async()=>{
   const out=await api('gameResult',{matchId:m.id,win,score:win?score.value:''});
   msg(win?(no(m)?'第 '+no(m)+' 場：':'')+out.winner+' 勝'+(out.score?'（'+out.score+'）':'')+'，後面的場次已跟著換':'已清掉這場的結果');
   await gameReloadQuiet()});
  const tag=m.hide?'我們不會打這場（家長看不到）':(m.ours||m.usNow)?'我們的場次':'';
  return div('card cup-result-row'+((m.ours||m.usNow)&&!m.hide?' is-ours':'')+(m.hide?' is-off':''),
   div('cup-text',el('b',{text:[no(m)?'#'+no(m):'',m.date.slice(5),m.time,m.label?m.label+'組':''].filter(Boolean).join('　')}),
    el('span',{text:m.teamsNow||m.teams}),
    (from.length||tag)?el('small',{class:'muted',text:[tag,...from].filter(Boolean).join('｜')}):null),
   wait?el('p',{class:'muted',text:'要等前面的場次按了勝敗，才知道這場是哪兩隊。'})
   :div('cup-result-act',div('cup-win',...sides.map((x,k)=>btn(x.name+' 勝',()=>go(String(k+1)),m.result?.win===String(k+1)?'good':''))),
    div('cup-score',score,m.result?btn('清掉結果',()=>go('')):null)));
 };
 return [el('p',{class:'muted',text:'比完一場就按贏的那隊；比分可以不填。後面寫「D組勝」「C組敗」的場次會自動換成真正的隊伍，家長打開賽事行程就是最新的。'}),
  div('cup-rows',...(list.length?list.map(row):[el('p',{class:'muted',text:'還沒有賽程。'})])),
  divs.size?btn(cupResultAll?'只看我們這組':'看全部組別',()=>{cupResultAll=!cupResultAll;render()},'full'):null];
}

function feeMustangQuote(raw,selected){
 const want=new Set(selected), keys=new Set(), valid=[];const rate=raw?.rate;
 for(const x of Array.isArray(raw?.items)?raw.items:[]){
  if(typeof x?.sessionId!=='string'||!x.sessionId||typeof x?.playerId!=='string'||!x.playerId||!want.has(x.sessionId))continue;
  const key=JSON.stringify([x.sessionId,x.playerId]);if(keys.has(key))throw Error('待結算名單有重複，請重新核對');
  keys.add(key);valid.push(x);
 }
 const sessions=[...new Set(valid.map(x=>x.sessionId))];
 return {sessionIds:sessions,expectedKeys:[...keys].sort(),expectedTotal:Number.isSafeInteger(rate)&&rate>0?rate*valid.length:null,valid};
}
function feeMustangPanel(){
 if(feeData?.mustangSettlementV1!==true)return null;
 const pane=div('fee-mustang-actions'), info=el('p',{class:'muted',role:'status',text:'預覽確認出席、還沒結算的野馬訓練。球員只看得到自己的待結算次數。'});
 const work=div('fee-mustang-list');const refresh=btn('查看待結算堂次',()=>loadQuote());
 const key=typeof stateCacheKey==='string'?stateCacheKey:'';
 const active=()=>pane.isConnected&&feeData?.mustangSettlementV1===true&&key===(typeof stateCacheKey==='string'?stateCacheKey:'');
 let busy=false;
 async function loadQuote(){
  if(busy||!active())return;
  busy=true;refresh.disabled=true;info.textContent='讀取中…';work.replaceChildren();
  try{const raw=await api('mustangSettlementPreview');if(!active())return;paint(raw);}
  catch(e){if(active())info.textContent=e.message||'讀取失敗，請重試。';}
  finally{busy=false;refresh.disabled=false;}
 }
 function paint(raw){
  const groups=new Map();for(const x of Array.isArray(raw?.items)?raw.items:[]){
   if(typeof x?.sessionId!=='string'||!x.sessionId||typeof x?.playerId!=='string'||!x.playerId)continue;
   if(!groups.has(x.sessionId))groups.set(x.sessionId,[]);groups.get(x.sessionId).push(x);
  }
  if(!groups.size){info.textContent='沒有待結算堂次。';return;}
  info.textContent=Number.isSafeInteger(raw.rate)&&raw.rate>0?'每位每堂 '+feeMoney(raw.rate)+'，勾選場次後核對明細。':'請先在收費標準設定訓練費次繳金額。';
  const choices=[...groups].map(([id,items])=>({id,items,box:el('input',{type:'checkbox'})}));
  const total=el('p',{class:'hint',role:'status',text:'未選場次'});
  const go=btn('確認結算',submit,'good');go.disabled=true;
  const quote=()=>feeMustangQuote(raw,choices.filter(x=>x.box.checked).map(x=>x.id));
  const sync=()=>{try{const q=quote();total.textContent=q.valid.length?q.valid.length+' 筆｜'+feeMoney(q.expectedTotal):'未選場次';go.disabled=busy||q.expectedTotal===null||q.valid.length===0;}catch(e){total.textContent=e.message;go.disabled=true;}};
  async function submit(){
   if(busy||!active())return;
   const {sessionIds,expectedKeys,expectedTotal,valid}=quote();if(!valid.length||expectedTotal===null)return;
   if(!await askConfirm('確認記錄 '+valid.length+' 筆訓練費結算，合計 '+feeMoney(expectedTotal)+'？'))return;
   busy=true;go.disabled=true;refresh.disabled=true;choices.forEach(x=>x.box.disabled=true);
   try{
    const r=await api('mustangSettlementConfirm',{sessionIds,expectedKeys,expectedTotal});
    if(!active())return;
    if(!Number.isSafeInteger(r?.settled)||(r.settled!==0&&r.settled!==valid.length))throw Error('尚未核對到已結算筆數');
    feeStale=true;
    work.replaceChildren();info.textContent=r.settled?'已記錄 '+r.settled+' 筆結算。':'這批已結算，沒有再新增。';feeMemberData=null;
   }catch(e){
    if(active()){work.replaceChildren();info.textContent=(e.message||'無法確認結果')+'。請重新讀取待結算堂次。';}
   }finally{busy=false;refresh.disabled=false;}
  }
  work.replaceChildren(...choices.map(({items,box})=>{
   const first=items[0];box.addEventListener('change',sync);
   return el('label',{class:'fee-line'},box,el('span',{text:[first.date,first.slot,'｜',items.length+' 人次',items.map(x=>x.name||'球員').join('、')].filter(Boolean).join(' ')}));
  }),total,go);
 }
 pane.append(info,refresh,work);
 return sec('野馬逐場結算',pane);
}

// Capability-gated actual plan history UI. Legacy page remains until backend activation.
let feeHistorySelection='';const feeHistoryAttempts=new Map();
function feeHistoryAmount(value){
 if(typeof value!=='number'&&(typeof value!=='string'||!/^\d+$/.test(value.trim())))return null;
 const n=Number(value);return Number.isSafeInteger(n)&&n>=0?n:null;
}
function feeHistoryExpected(category,method,raw,rates){
 if(category!=='訓練費'||!FEE_TRAIN.includes(method))return null;
 if(method==='不收')return raw==null||raw===''||feeHistoryAmount(raw)===0?0:null;
 return feeHistoryAmount(raw==null||raw===''?rates?.[category+method]:raw);
}
function feeHistoryTargetDate(value){
 const m=String(value||'').match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
 if(!m)return '';
 const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10).replaceAll('-','/')===value?value:'';
}
function feeHistoryPlanMatches(plan,method,amount){
 return Boolean(plan)&&amount!==null&&plan.method===method&&typeof plan.effectiveAmount==='number'&&plan.effectiveAmount===amount;
}
function feeHistorySamePlan(a,b,method,amount){
 const date=v=>String(v||'').replaceAll('/','-');
 return feeHistoryPlanMatches(a,method,amount)&&feeHistoryPlanMatches(b,method,amount)&&/^\d{4}-\d{2}-\d{2}$/.test(date(a.effective))&&date(a.effective)===date(b.effective);
}
function feeHistoryAckMatches(kind,out,row,intent){
 if(!out||!row?.current||!Number.isSafeInteger(out.revision)||out.revision!==row.revision)return false;
 if(kind==='first')return ['confirmed','already-confirmed'].includes(out.status)&&row.firstConfirmed===true&&row.firstConfirmable===false&&feeHistorySamePlan(out.current,row.current,intent.method,intent.amount)&&feeHistoryTargetDate(String(row.current.effective).replaceAll('-','/'))===intent.effective;
 if(kind==='cancel')return out.pending===null&&row.pending===null;
 if(out.pending===null&&row.pending===null)return feeHistorySamePlan(out.current,row.current,intent.method,intent.amount);
 return !!out.pending&&!!row.pending&&feeHistorySamePlan(out.pending,row.pending,intent.method,intent.amount)&&feeHistoryTargetDate(String(row.pending.effective).replaceAll('-','/'))===intent.effective;
}
function feeHistoryPlanPanel(){
 if(!feeData?.feePlanHistoryV1||parentView()||previewAs()||!hasPerm('收費管理'))return null;
 const eligible=feeSortedPlayers().map(p=>[p.id,rosterRowCaption(p)]);
 const roleScope=roleRequestScope();
 if(!eligible.length)return sec('繳費方式',txt('目前沒有可設定的球員','muted'));
 const body=div('fee-cycle-body'),status=el('p',{class:'muted',role:'status',hidden:true});
 const who=el('select',{'aria-label':'選擇球員'},el('option',{value:'',text:'請選球員'}),...eligible.map(([id,label])=>el('option',{value:id,text:label})));
 who.value=eligible.some(([p])=>p===feeHistorySelection)?feeHistorySelection:'';
 const money=plan=>{
  const value=feeHistoryAmount(plan?.effectiveAmount);
  return value===null?'金額待後端核對':feeMoney(value);
 };
 const say=(text,err=false)=>{status.hidden=!text;status.className=err?'warn':'muted';status.textContent=text};
 let seq=0;
 const load=async()=>{
  feePlanDirty=false;
  const id=who.value,n=++seq;
  if(!eligible.some(([key])=>key===id)){++seq;body.replaceChildren();say('');return false;}
  feeHistorySelection=id;body.replaceChildren();say('載入方案…');
  try{
   const result=await api('feeCycleView',{playerId:id});
   if(n!==seq||who.value!==id||!body.isConnected||roleScope!==roleRequestScope())return false;
   if(!result?.訓練費?.current)throw Error('沒有收到完整方案。');
   say('');
   body.append(...['訓練費'].map(category=>{
    const {current,pending,revision}=result[category];
    const quotedRates=result[category].rateOptions||feeData?.rates;
    if(result[category].excluded)return div('card',el('h3',{text:category}),txt(result[category].excludedReason==='waived'?'免收訓練費。':'由野馬教練結算，不列個人訓練費。','muted'));
    const card=div('card',el('h3',{text:category}),
     el('p',{text:(result[category].firstConfirmable?'本期預設（尚待確認）｜':'目前方案｜')+current.method+'・'+money(current)}),
     el('p',{class:pending?'hint':'muted',text:pending?'待生效｜'+pending.effective+' 起 '+pending.method+'・'+money(pending):'目前沒有待生效變更'}));
    if(result[category].firstConfirmable===true){
     const choices=['次繳','月繳','大學生月繳','不收'];
     const firstTarget=feeHistoryTargetDate(result[category].firstEffective);
     if(!firstTarget){card.append(txt('尚未取得後端生效日期，暫不可確認。請重新載入。','warn'));return card;}
     const scopeKey=JSON.stringify([roleScope,id,category,firstTarget]);
     const first=el('select',{'aria-label':category+'首次繳費方式'},...choices.map(v=>el('option',{value:v,text:v})));
     first.value=feeHistoryAttempts.get(scopeKey)?.method||'次繳';
     const firstAmount=feeInput('自訂金額（留空使用個別標準）',feeHistoryAttempts.get(scopeKey)?.custom??'','number',{min:'0',step:'1',inputmode:'numeric'});
     const firstQuote=el('p',{class:'muted'});
     const firstQuoteRefresh=()=>{firstAmount.input.disabled=first.value==='不收';if(firstAmount.input.disabled)firstAmount.input.value='';const v=feeHistoryExpected(category,first.value,firstAmount.get(),quotedRates);firstQuote.textContent=v===null?'費率未設定':'本期金額｜'+feeMoney(v)+'｜生效 '+firstTarget;};
     first.addEventListener('change',firstQuoteRefresh);firstAmount.node.addEventListener('input',firstQuoteRefresh);firstQuoteRefresh();
     first.addEventListener('change',()=>{feePlanDirty=true});firstAmount.node.addEventListener('input',()=>{feePlanDirty=true});
     card.append(el('label',{},'本期首次確認',first),firstAmount.node,firstQuote,btn('確認'+category+'繳法',()=>run(async()=>{
      if(n!==seq||who.value!==id||!card.isConnected||roleScope!==roleRequestScope())return;
      if(!hasPerm('收費管理')||parentView()||previewAs())throw Error('請切回有收費權限的管理身分。');
      if(!choices.includes(first.value))throw Error('不支援的繳法。');
      let attempt=feeHistoryAttempts.get(scopeKey);
      if(attempt&&attempt.method!==first.value)throw Error('上一筆結果還未確認，請先用原方案重試或重讀方案。');
      const raw=firstAmount.get();if(raw!==''&&(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw))||Number(raw)>1000000))throw Error('請輸入有效金額');const custom=raw===''?null:Number(raw);const expected=feeHistoryExpected(category,first.value,raw,quotedRates);
      if(expected===null)throw Error('標準費率未設定，請先核對金額。');
      if(attempt&&(attempt.amount!==expected||attempt.custom!==custom))throw Error('費率已變，請先核對上一筆結果。');
      if(!await feeWriteConfirm_(feePlayerName(id)+'｜'+category+'\n'+current.method+' → '+first.value+'｜'+feeMoney(expected)+'｜'+firstTarget))return;if(!attempt){attempt={method:first.value,amount:expected,custom,effective:firstTarget,key:crypto.randomUUID()};feeHistoryAttempts.set(scopeKey,attempt);}
      const out=await api('feeCycleFirstConfirm',{playerId:id,category,method:attempt.method,amount:attempt.custom,key:attempt.key,expectedEffective:attempt.effective});
      if(!['confirmed','already-confirmed','already-configured','not-personal'].includes(out?.status))throw Error('未收到確認結果，請保留原方案重試。');
      if(n!==seq||who.value!==id||!card.isConnected)return;
      const fresh=await load();
      if(who.value!==id||!body.isConnected||roleScope!==roleRequestScope()||parentView()||previewAs()||!hasPerm('收費管理'))return;
      const row=fresh?.[category];
      if(!row?.current||row.firstConfirmable!==false){msg('已收到伺服器回覆，但畫面尚未核對。請重讀方案。',true);return}
      if(['confirmed','already-confirmed'].includes(out.status)&&!feeHistoryAckMatches('first',out,row,attempt)){msg('已收到伺服器回覆，但尚未核對到同一筆確認。請重讀方案。',true);return}
      feeHistoryAttempts.delete(scopeKey);
      msg(out.status==='confirmed'||out.status==='already-confirmed'?'本期繳費方式已確認。':out.status==='already-configured'?'本期已有設定，未變更。':'此球員不適用個人繳費設定。');
     }),'primary'));
     return card;
    }
    if(result[category].canSchedule!==true){card.append(txt('目前尚不可變更繳法，請確認收費起算日。','muted'));return card;}
    const nextTarget=feeHistoryTargetDate(result[category].nextEffective);
    if(!nextTarget){card.append(txt('尚未取得後端生效日期，暫不可排定。請重新載入。','warn'));return card;}
    const plans=['次繳','月繳','大學生月繳','不收'];
    const chosen=el('select',{'aria-label':category+'下期繳費方式'},...plans.map(v=>el('option',{value:v,text:v})));
    chosen.value=pending?.method||current.method;
    const amount=feeInput('自訂金額（留空使用個別標準）',pending?.amount??'','number',{min:'0',step:'1',inputmode:'numeric'});
    const selectedQuote=el('p',{class:'muted'});
    const selectedQuoteRefresh=()=>{amount.input.disabled=chosen.value==='不收';if(amount.input.disabled)amount.input.value='';const v=feeHistoryExpected(category,chosen.value,amount.get(),quotedRates);selectedQuote.textContent=v===null?'金額待核對':'下期預計金額｜'+feeMoney(v)+'｜生效 '+nextTarget;};
    chosen.addEventListener('change',selectedQuoteRefresh);amount.node.addEventListener('input',selectedQuoteRefresh);selectedQuoteRefresh();
    chosen.addEventListener('change',()=>{feePlanDirty=true});amount.node.addEventListener('input',()=>{feePlanDirty=true});
    const change=cancel=>run(async()=>{
      if(n!==seq||who.value!==id||!card.isConnected||roleScope!==roleRequestScope()||parentView()||previewAs()||!hasPerm('收費管理'))return;
      const raw=amount.get();if(!cancel&&raw!==''&&(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw))||Number(raw)>1000000))throw Error('請輸入有效金額');
      const expected=cancel?null:feeHistoryExpected(category,chosen.value,raw,quotedRates);
      if(!cancel&&expected===null)throw Error('金額未核對，請確認標準或自訂費率。');
      const req={playerId:id,category,method:chosen.value,amount:raw===''?null:Number(raw),cancel,expectedRevision:revision,expectedEffective:nextTarget};
      if(!await feeWriteConfirm_(feePlayerName(id)+'｜'+category+'\n'+(pending?.method||current.method)+' → '+(cancel?'撤回待生效方案':req.method+' '+feeMoney(expected))+'｜'+nextTarget))return;const out=await api('feeCycleSchedule',req);const fresh=await load();if(who.value!==id||!body.isConnected||roleScope!==roleRequestScope()||parentView()||previewAs()||!hasPerm('收費管理'))return;
      const row=fresh?.[category], now=row?.pending;
      if(!feeHistoryAckMatches(cancel?'cancel':'next',out,row,{method:req.method,amount:expected,effective:nextTarget})){msg('排定結果還沒核對到，請重讀方案。',true);return;}
      msg(cancel?'已撤回待生效方案。':now?'已排定 '+now.effective+' 起生效。':'與目前方案相同，沒有變更。');
    });
    card.append(el('label',{},'下月方案',chosen),amount.node,selectedQuote,div('fee-actions',btn(pending?'更新待生效方案':'排定下期',()=>change(false),'primary'),pending?btn('撤回待生效變更',()=>change(true)):null));
    return card;
   }));
   return result;
  }catch(e){
   if(n===seq&&body.isConnected){say((e?.message||'方案載入失敗')+'，請重試。',true);body.append(btn('重讀方案',load));}
   return false;
  }
 };
 let whoBefore=who.value;
 who.addEventListener('change',async()=>{
  if(feePlanDirty&&!(await askConfirm('這位球員的繳費方式還沒儲存，確定要換人嗎？',{ok:'換人',cancel:'留下'}))){who.value=whoBefore;return}
  whoBefore=who.value;load();
 });
 queueMicrotask(()=>{if(body.isConnected)load()});
 return sec('繳費方式',el('p',{class:'hint',text:'只確認這個費別的本期繳法，不會立即開帳，也不會更改其他費別。'}),el('label',{},'球員',who),status,body);
}



// ===== 第四十九批：比賽「賽事 → 組別 → 隊伍」 =====
const B49_DIVISIONS=['公開組','女子組','青年組','青少年組','國小高年級組','國小中年級組','國小低年級組','長桿組','短桿組'];
function b49DivisionList(){return el('datalist',{id:'b49-divisions'},...B49_DIVISIONS.map(x=>el('option',{value:x})))}
function b49Num(attrs={}){return el('input',{type:'number',inputmode:'numeric',min:'0',step:'1',...attrs})}
// 修改比賽：一隊一張卡片
function b49TeamRow(x,g,used){
 const t=x.team||{};
 const division=el('input',{placeholder:'例如青年組','aria-label':'組別'});division.setAttribute('list','b49-divisions');division.value=t.division||(x.id&&!x.team?x.name:'');
 const partner=el('input',{placeholder:'沒有併隊就空白','aria-label':'併隊對象'});partner.value=t.partner||'';
 const pc=b49Num({placeholder:'沒併隊免填','aria-label':'併隊對方人數'});pc.value=t.partner?(t.partnerCount??''):'';
 const name=el('input',{placeholder:'空白就自動取名','aria-label':'隊名'});name.value=x.team?x.name:'';
 const mode=dropdown('報名方式',[['管理員指定','管理員指定（管理員勾名單）'],['家長自選','家長自選（家長自己報名，管理員核准）']],t.mode||(g?.mode==='家長自由報名'?'家長自選':'管理員指定'));
 const total=b49Num({placeholder:'還不知道可空白','aria-label':'報名費總額'});total.value=t.total??'';
 const lead=b49Num({'aria-label':'帶隊費每人每天'});lead.value=t.lead??400;
 const rule=el('input',{placeholder:'資格說明（例如 2010 年後出生）','aria-label':'資格說明'});rule.value=x.rule||'';
 const row=div('card game-group-row b52-team-edit',grid(2,el('label',{},'組別',division),el('label',{},'併隊對象',partner)),
  grid(2,el('label',{},'對方人數',pc),el('label',{},'隊名',name)),mode.node,
  grid(2,el('label',{},'這隊報名費總額',total),el('label',{},'帶隊費（每人每天）',lead)),rule,
  t.confirmedAt?el('small',{class:'muted',text:'名單已確定：每人 '+feeMoney(t.perHead)+'。改總額或對方人數要重按名單確定。'}):null,
  used?el('small',{class:'muted',text:'已經有人報名，不能刪除'}):btn('刪除這一隊',()=>row.remove(),'danger'));
 row._get=()=>({id:x.id||'',name:name.value.trim(),fee:x.fee??'',rule:rule.value,team:{division:division.value,partner:partner.value,partnerCount:pc.value,mode:mode.get(),total:total.value,lead:lead.value}});
 return row;
}
function b49TeamItem(x,ok,wait){
 const t=x.team;
 const fee=t.total===null||t.total===undefined?'報名費總額還沒填':'報名費總額 '+feeMoney(t.total)+(t.confirmedAt?'，每人 '+feeMoney(t.perHead):'，名單確定後分攤');
 const changed=t.confirmedAt&&t.confirmedCount!==ok;
 return el('li',{class:'b49-team'},div('b49-team-head',el('b',{text:x.name}),el('span',{class:'course-type',text:t.mode})),
  el('small',{class:'muted',text:[t.partner?'併 '+t.partner+'（對方 '+t.partnerCount+' 人）':'',fee,'帶隊費每人每天 '+feeMoney(t.lead)].filter(Boolean).join('｜')}),
  el('small',{class:'muted',text:'已核准 '+ok+' 人'+(wait?'、待審核 '+wait+' 人':'')+(x.rule?'｜'+x.rule:'')}),
  changed?el('small',{class:'warn',text:'名單有變動，請到「名單確定與帶隊費」重按名單確定'}):null);
}
function b49ClashNote(g){
 const list=(feeData?.gameClashes||[]).filter(c=>c.gameIds.includes(g.id));
 if(!list.length)return null;
 return el('p',{class:'warn',text:'同一天排了兩隊以上：'+list.map(c=>c.player+' '+c.date.slice(5)+'（'+c.teams.join('、')+'）').join('；')+'。可以照排，帶隊費兩隊各算。'});
}
function b49TeamActions(g,gr,wait){
 const t=gr.team,lead=div('b49-lead');
 const confirm=t.total===null||t.total===undefined?el('p',{class:'muted',text:'按「修改」填這隊的報名費總額後，才能名單確定。'}):btn(t.confirmedAt?'重新名單確定':'名單確定',()=>run(async()=>{
  if(wait)throw Error('還有 '+wait+' 筆待審核，請先核准或退回');
  if(!await askConfirm('「'+gr.name+'」名單確定？報名費總額 '+feeMoney(t.total)+' 會依我們的人數'+(t.partnerCount?'加上對方 '+t.partnerCount+' 人':'')+'平均分攤，記到我們每位球員。'))return;
  const out=await api('gameTeamConfirm',{gameId:g.id,groupId:gr.id});
  msg(gr.name+'：每人報名費 '+feeMoney(out.per)+'（'+out.headcount+' 人分攤）'+(out.warning?'。'+out.warning:''));await gameReloadQuiet()}),t.confirmedAt?'full':'primary full');
 const open=btn('帶隊費結算',()=>run(async()=>{const v=await api('gameLeadView',{gameId:g.id,groupId:gr.id});lead.replaceChildren(b49LeadForm(g,gr,v));msg('請勾每位球員有上場的日子')}),'full');
 lead.append(open);
 const feeNote=t.total===null||t.total===undefined?null:el('small',{class:'muted',text:t.confirmedAt?'報名費：已確定，每人 '+feeMoney(t.perHead)+'（'+t.confirmedCount+' 人'+(t.partnerCount?'＋對方 '+t.partnerCount+' 人':'')+'分攤 '+feeMoney(t.total)+'）':'報名費：名單排好後按名單確定，'+feeMoney(t.total)+' 依人數平均分攤。'});
 return div('card game-assign',el('h4',{text:gr.name}),feeNote,confirm,el('small',{class:'muted b49-lead-note',text:'帶隊費：比完賽再結算，每人每天 '+feeMoney(t.lead)+'。'}),lead);
}
function b49LeadForm(g,gr,v){
 if(!v.days.length)return el('p',{class:'muted',text:'這一隊還沒有已經比完的日子，比完賽再來結算。'});
 if(!v.players.length)return el('p',{class:'muted',text:'這一隊還沒有球員。'});
 const rows=v.players.map(p=>{
  const boxes=v.days.map(d=>{const b=el('input',{type:'checkbox',value:d});b.checked=p.played.includes(d);return {b,node:el('label',{class:'pick-row'},b,el('span',{text:d.slice(5)}))}});
  return {p,boxes,node:div('game-reg',div('fee-item',el('span',{text:p.name}),p.charge?el('small',{class:'muted',text:'已記 '+feeMoney(p.charge.amount)+'（'+p.charge.status+'）'}):null),div('assign-boxes',...boxes.map(x=>x.node)))};
 });
 const save=btn('記帳（每人每天 '+feeMoney(v.lead)+'）',()=>run(async()=>{
  const days={};rows.forEach(r=>days[r.p.id]=r.boxes.filter(x=>x.b.checked).map(x=>x.b.value));
  const summary=rows.map(r=>r.p.name+'：'+feeMoney(r.p.charge?.amount)+' → '+feeMoney((days[r.p.id]||[]).length*Number(v.lead||0))).join('\n');if(!await askConfirm(gr.name+' 帶隊費結算？\n'+summary+'\n已收款仍受保護。'))return;const out=await api('gameLeadSettle',{gameId:g.id,groupId:gr.id,days});
  msg(gr.name+' 帶隊費：共 '+feeMoney(out.total)+'（新記 '+out.added+' 筆、改 '+out.updated+' 筆'+(out.voided?'、作廢 '+out.voided+' 筆':'')+'）'+(out.warning?'。'+out.warning:''));await gameReloadQuiet()}),'primary full');
 return div('',el('p',{class:'muted',text:'勾的是有上場的日子，家長那天全部請假的已經先拿掉。'}),...rows.map(r=>r.node),save);
}
// 家長：管理員指定的隊伍看名單，家長自選的隊伍可以報名
function b49MemberFee(gr){const t=gr.team;return (t.confirmedAt?'報名費每人 '+feeMoney(t.perHead):'報名費待定')+'、帶隊費每天 '+feeMoney(t.lead)}
function b49MemberTeams(g,can,ps,regs,reload){
 const fixed=g.groups.filter(x=>x.active!==false&&x.team&&x.team.mode==='管理員指定');
 const free=g.groups.filter(x=>x.active!==false&&(!x.team||x.team.mode==='家長自選'));
 const fixedView=!fixed.length?null:!free.length?gameAssignedView({...g,groups:fixed}):div('game-assigned',el('p',{class:'muted',text:'下面這幾隊由管理員指定名單，不用自己報名：'}),
  el('ul',{class:'game-group-list'},...fixed.map(gr=>{const a=(g.assigned||[]).find(x=>x.groupId===gr.id);return el('li',{},el('b',{text:gr.name}),' '+b49MemberFee(gr)+'：',a&&a.names.length?a.names.join('、'):'還沒排好')})),
  el('p',{class:'muted',text:'其他隊伍開放家長自己報名：'}));
 return div('',fixedView,
  free.length?(can?gameRegisterForm({...g,groups:free.map(x=>x.team?{...x,rule:[x.rule,x.team.confirmedAt?'':'報名費名單確定後分攤','帶隊費每天 '+feeMoney(x.team.lead)].filter(Boolean).join('｜')}:x)},ps,regs,reload)
   :el('p',{class:'muted',text:!g.open?'已截止報名，要更改請聯絡管理員。':'綁定球員後才能報名。'})):null);
}

// ===== 第五十二批：管理員的比賽改成一層一層點進去 =====
// 第一層：比賽列表（一場一列）→ 第二層：這場的隊伍 → 第三層：一隊的名單、報名費、帶隊費。每頁只做一件事，不用展開收合。
let b52GameId='',b52TeamId='',b52Sub='';
function b52Reset(){b52GameId=b52TeamId=b52Sub=''}
function b52Go(game='',team='',sub=''){b52GameId=game;b52TeamId=team;b52Sub=sub;render();window.scrollTo(0,0)}
// 現在停在哪一層；比賽或隊伍不見了（例如刪掉）就回比賽列表
function b52Check(){
 if(!b52GameId)return false;
 const g=feeData.games.find(x=>x.id===b52GameId&&!archivedMemberGame(x));
 if(!g||KIND_OF(g)!=='比賽'){b52Reset();return false}
 if(b52TeamId&&!g.groups.some(x=>x.id===b52TeamId&&x.active))b52TeamId='';
 return true;
}
const b52Back=(label,go)=>btn('‹ '+label,go,'link');
const b52Teams=g=>(g.groups||[]).filter(x=>x.active);
function b52Days(g){
 const ds=(g.schedule||[]).map(x=>String(x.date||'').slice(5)).filter(Boolean);
 if(!ds.length)return g.date?String(g.date).slice(5):'';
 return ds.length>1?ds[0]+'–'+ds[ds.length-1]:ds[0];
}
// 還要管理員處理的事
function b52Todo(g){
 if(['已取消','已結束'].includes(g.status))return [];
 const regs=feeData.regs.filter(r=>r.gameId===g.id);
 const ok=id=>regs.filter(r=>r.groupId===id&&r.status==='已核准').length;
 const teams=b52Teams(g).filter(x=>x.team);
 const wait=regs.filter(r=>r.status==='待審核').length;
 const noTotal=teams.filter(x=>x.team.total===null||x.team.total===undefined).length;
 const confirm=teams.filter(x=>x.team.total!==null&&x.team.total!==undefined&&ok(x.id)&&(!x.team.confirmedAt||x.team.confirmedCount!==ok(x.id))).length;
 const clash=(feeData.gameClashes||[]).filter(c=>c.gameIds.includes(g.id)).length;
 return [wait?wait+' 筆待審核':'',confirm?confirm+' 隊要按名單確定':'',noTotal?noTotal+' 隊還沒填報名費總額':'',clash?clash+' 位同一天排兩隊':''].filter(Boolean);
}
function b52Row(title,lines,go,warn=[],tag=null){
 return el('button',{type:'button',class:'service-row b52-row',click:go},
  el('span',{class:'service-row-text'},div('b52-row-title',el('b',{text:title}),tag),...lines.filter(Boolean).map(t=>el('small',{text:t})),
   warn.length?el('small',{class:'b52-todo',text:'待處理：'+warn.join('、')}):null),
  el('span',{class:'service-row-go','aria-hidden':'true'}));
}
// 第一層：比賽列表的一列
function b52GameTile(g){
 const regs=feeData.regs.filter(r=>r.gameId===g.id&&r.status==='已核准');
 const teams=b52Teams(g);
 const people=new Set(regs.map(r=>r.playerId)).size;
 return div('b52-tile',b52Row(g.name,[[b52Days(g),g.schedule?.[0]?.place||g.location].filter(Boolean).join('　'),(g.teams?teams.length+' 隊':teams.length+' 組')+'、已排 '+people+' 人'],()=>b52Go(g.id),b52Todo(g),feeStatusPill(g.status)));
}
function b52View(){
 const g=feeData.games.find(x=>x.id===b52GameId&&!archivedMemberGame(x));
 if(b52TeamId)return b52TeamPage(g,g.groups.find(x=>x.id===b52TeamId));
 const back=b52Back(g.name,()=>b52Go(g.id));
 if(b52Sub==='cup')return div('',back,sec('大會賽程：'+g.name,cupAdminBox(g)));
 if(b52Sub==='result')return div('',back,sec('比賽結果：'+g.name,...cupResultBox(g,(feeData?.matches||[]).filter(m=>m.gameId===g.id))));
 return b52GamePage(g);
}
// 第二層：一場比賽，列出它的隊伍
function b52GamePage(g){
 const regs=feeData.regs.filter(r=>r.gameId===g.id);
 const count=(id,s)=>regs.filter(r=>r.groupId===id&&r.status===s).length;
 const teams=b52Teams(g);
 const meta=[g.deadline?'報名截止 '+g.deadline:'','可報名：'+(g.openTo||courseDefaultOpen(g.type)).map(t=>typeof catLabel==='function'?catLabel(t):t).join('、'),g.teams?'':'報名方式：'+(g.mode||'家長自由報名')].filter(Boolean).join('｜');
 const teamRow=gr=>{
  const t=gr.team||{},ok=count(gr.id,'已核准'),wait=count(gr.id,'待審核');
  const fee=!gr.team?feeMoney(gr.fee):t.total===null||t.total===undefined?'報名費總額還沒填':t.confirmedAt?'報名費每人 '+feeMoney(t.perHead):'報名費 '+feeMoney(t.total)+' 待名單確定';
  const todo=[wait?wait+' 筆待審核':'',gr.team&&t.total!==null&&t.total!==undefined&&ok&&(!t.confirmedAt||t.confirmedCount!==ok)&&g.status!=='已取消'?(t.confirmedAt?'名單有變動，要重按名單確定':'要按名單確定'):''].filter(Boolean);
  return b52Row(gr.name,[[t.partner?'併 '+t.partner+'（對方 '+t.partnerCount+' 人）':'','已排 '+ok+' 人'].filter(Boolean).join('｜'),fee],()=>b52Go(g.id,gr.id),todo,gr.team?el('span',{class:'course-type',text:t.mode}):null);
 };
 const cupN=cupCount(g),resN=cupResultCount(g);
 const canDelete=!regs.some(r=>['待審核','已核准'].includes(r.status))&&!resN;
 return div('',b52Back('比賽列表',()=>b52Go()),gameSlot.node,
  sec(g.name,div('fee-player-head',el('span',{class:'course-open',text:meta}),feeStatusPill(g.status)),
   scheduleLines(g),g.note?el('p',{class:'game-note',text:g.note}):null,
   b49ClashNote(g),
   el('h3',{text:'隊伍（'+teams.length+'）'}),
   teams.length?div('service-rows',...teams.map(teamRow)):el('p',{class:'muted',text:'還沒有隊伍，按下面「修改比賽」新增一隊。'}),
   el('h3',{text:'大會賽程與結果'}),
   div('service-rows',
    b52Row('大會賽程',[cupN?'已存 '+cupN+' 場':'還沒貼，把大會整份賽程貼進來'],()=>b52Go(g.id,'','cup')),
    cupN?b52Row('比賽結果',[resN?'已記 '+resN+' 場勝敗':'比完一場就按贏的那隊'],()=>b52Go(g.id,'','result')):null),
   btn('修改比賽（名稱、賽程、隊伍、報名費）',()=>gameSlot.edit(gameForm(g)),'full'),
   g.status!=='已取消'&&canDelete?btn('刪除這場比賽',()=>run(async()=>{if(!await askConfirm('刪除「'+g.name+'」？只有沒人報名、沒記費用的比賽可以刪。'))return;await api('gameDelete',{id:g.id});msg('已刪除「'+g.name+'」');b52Reset();await gameReloadQuiet()}),'danger full'):null));
}
// 第三層：一隊的名單、報名費、帶隊費
function b52TeamPage(g,gr){
 // 舊的比賽（沒有隊伍設定）：報名方式跟著整場比賽，報名費固定，沒有名單確定和帶隊費
 const t=gr.team||{mode:g.mode==='管理員指定'?'管理員指定':'家長自選'};
 const regs=feeData.regs.filter(r=>r.gameId===g.id&&r.groupId===gr.id);
 const pending=regs.filter(r=>r.status==='待審核'),ok=regs.filter(r=>r.status==='已核准'),other=regs.filter(r=>!['待審核','已核准'].includes(r.status));
 const live=g.status!=='已取消';
 const review=(r,decision,q)=>run(async()=>{if(!await askConfirm(q||('確認「'+r.player+'」'+gr.name+'：'+r.status+' → '+decision+'？可能產生報名費。')))return;const out=await api('gameReview',{id:r.id,decision});msg(out?.warning||(r.player+' '+gr.name+'：'+decision));await gameReloadQuiet()});
 const regRow=(r,actions)=>div('game-reg',div('fee-item',el('span',{text:r.player}),el('small',{class:'muted',text:[r.lineId?'LINE ID '+r.lineId:'沒填 LINE ID',r.byName?'報名人 '+r.byName:'',String(r.time).slice(5,16),r.note].filter(Boolean).join('｜')})),feeStatusPill(r.status),actions?div('fee-actions',...actions):null);
 const fixed=t.mode==='管理員指定';
 const copy=ok.length||pending.length?btn('複製名單（姓名＋LINE ID）',()=>run(async()=>{
  const list=[...ok,...pending];const lines=list.map(r=>r.player+'\t'+(r.lineId||'（沒填）')+(r.status==='待審核'?'\t待審核':'')).join('\n');
  try{await navigator.clipboard.writeText(lines);msg('已複製 '+gr.name+' '+list.length+' 人的姓名和 LINE ID')}catch{throw Error('這個瀏覽器不能複製，請長按名單自己選取')}}),'full'):null;
 // 名單
 const roster=[el('h3',{text:'名單（'+ok.length+' 人'+(pending.length?'，待審核 '+pending.length+' 筆':'')+'）'})];
 if(pending.length)roster.push(el('p',{class:'muted',text:'名冊沒有生日、性別，請確認資格再核准。核准後會記一筆比賽費。'}),...pending.map(r=>regRow(r,[btn('核准',()=>review(r,'核准'),'good'),btn('不符資格',()=>review(r,'不符資格','確定「'+r.player+'」不符資格？'),'bad')])));
 if(fixed&&live){roster.push(el('p',{class:'muted',text:'勾好這一隊的球員再按儲存：勾了就核准並記報名費，取消勾的會取消報名、還沒繳的費用作廢。'}),...gameAssignForms({...g,groups:[gr]},regs,true))}
 else{
  roster.push(...(ok.length?ok.map(r=>regRow(r,live?[btn('取消報名',()=>review(r,'取消','取消「'+r.player+'」的報名？還沒繳的費用會作廢。'))]:null)):[el('p',{class:'muted',text:'還沒有人報名。'})]));
  if(live)roster.push(el('h3',{text:'代為報名'}),gameRegisterForm({...g,groups:[gr]},feeSortedPlayers().map(p=>({id:p.id,name:feePlayerName(p.id),category:p.category})),regs,async()=>{await gameReloadQuiet()},'管理員代報名會直接核准並記報名費。',{admin:true}));
 }
 roster.push(copy);
 if(!gr.team)return div('',b52Back(g.name,()=>b52Go(g.id)),
  sec(gr.name,div('fee-player-head',el('span',{class:'muted',text:g.name+'　'+b52Days(g)}),el('span',{class:'course-type',text:t.mode})),
   gr.rule?el('p',{class:'muted',text:gr.rule}):null,...roster,
   el('h3',{text:'報名費'}),el('p',{class:'muted',text:gr.fee===null||gr.fee===undefined||gr.fee===''?'報名費待定，請回上一頁按「修改比賽」填好。':'每人 '+feeMoney(gr.fee)+'，排進名單就記到那位球員。'}),
   other.length?fold('不符資格／已取消（'+other.length+'）',...other.map(r=>regRow(r,r.status==='不符資格'&&live?[btn('改為核准',()=>review(r,'核准'))]:null))):null));
 // 報名費
 const hasTotal=t.total!==null&&t.total!==undefined;
 const changed=t.confirmedAt&&t.confirmedCount!==ok.length;
 const feeLine=!hasTotal?'報名費總額還沒填，請回上一頁按「修改比賽」填好。'
  :t.confirmedAt?'已確定：每人 '+feeMoney(t.perHead)+'（'+t.confirmedCount+' 人'+(t.partnerCount?'＋對方 '+t.partnerCount+' 人':'')+'分攤 '+feeMoney(t.total)+'）。'
  :'總額 '+feeMoney(t.total)+'，名單排好後按「名單確定」，依'+(t.partnerCount?'我們加上對方 '+t.partnerCount+' 人':'我們的人數')+'平均分攤（無條件進位）。';
 const confirm=hasTotal&&live?btn(t.confirmedAt?'重新名單確定':'名單確定',()=>run(async()=>{
  if(pending.length)throw Error('還有 '+pending.length+' 筆待審核，請先核准或退回');
  if(!await askConfirm('「'+gr.name+'」名單確定？報名費總額 '+feeMoney(t.total)+' 會依我們的人數'+(t.partnerCount?'加上對方 '+t.partnerCount+' 人':'')+'平均分攤，記到我們每位球員。'))return;
  const out=await api('gameTeamConfirm',{gameId:g.id,groupId:gr.id});
  msg(gr.name+'：每人報名費 '+feeMoney(out.per)+'（'+out.headcount+' 人分攤）'+(out.warning?'。'+out.warning:''));await gameReloadQuiet()}),t.confirmedAt&&!changed?'full':'primary full'):null;
 // 帶隊費
 const lead=div('b49-lead');
 if(live)lead.append(btn('帶隊費結算',()=>run(async()=>{const v=await api('gameLeadView',{gameId:g.id,groupId:gr.id});lead.replaceChildren(b49LeadForm(g,gr,v));msg('請勾每位球員有上場的日子')}),'full'));
 return div('',b52Back(g.name,()=>b52Go(g.id)),
  sec(gr.name,div('fee-player-head',el('span',{class:'muted',text:g.name+'　'+b52Days(g)}),el('span',{class:'course-type',text:t.mode||'組別'})),
   (t.partner||gr.rule)?el('p',{class:'muted',text:[t.partner?'併 '+t.partner+'（對方 '+t.partnerCount+' 人）':'',gr.rule].filter(Boolean).join('｜')}):null,
   ...roster,
   el('h3',{text:'報名費'}),changed?el('p',{class:'warn',text:'名單有變動（確定時 '+t.confirmedCount+' 人，現在 '+ok.length+' 人），請重按名單確定。'}):null,el('p',{class:'muted',text:feeLine}),confirm,
   el('h3',{text:'帶隊費'}),el('p',{class:'muted',text:'比完賽再結算，每人每天 '+feeMoney(t.lead??400)+'，只算有上場的日子。'}),lead,
   other.length?fold('不符資格／已取消（'+other.length+'）',...other.map(r=>regRow(r,r.status==='不符資格'&&live?[btn('改為核准',()=>review(r,'核准'))]:null))):null));
}
