'use strict';
// 收費（只記帳）與比賽報名。管理員：管理中心「收費管理」「比賽報名」；家長：球隊服務「我的費用」「比賽報名」。
let feeData=null,feeLoading=null,feeTab='收費總覽',feeFilter='未繳',feePlayer='',feeRemindPreview=null,feeMemberData=null;
const FEE_VENUE=['未設定','季繳','次繳','不收'],FEE_TRAIN=['未設定','月繳','次繳','不收'];
const feeMoney=n=>n===null||n===undefined||n===''?'金額待定':'$'+Number(n).toLocaleString('en-US');
const feeSum=list=>list.reduce((s,c)=>s+(Number(c.amount)||0),0);
const feeStatusPill=s=>txt(s,'pill fee-pill '+({'已繳':'att','未繳':'leave','作廢':'neutral','已核准':'att','待審核':'pending','不符資格':'leave','已取消':'neutral'}[s]||'neutral'));
const feeToDateInput=d=>String(d||'').replaceAll('/','-');
function feeInput(label,value='',type='text',attrs={}){const n=el('input',{type,...attrs});n.value=value??'';return {node:el('label',{},label,n),input:n,get:()=>n.value}}
async function feeReload(){feeData=await api('feeAdmin');render()}
// 進入收費／比賽頁：有上次資料先顯示，背景再更新；資料有變才重畫
let feeStale=false;
function feeLoad(){
 if(feeLoading)return;
 feeLoading=api('feeAdmin').then(d=>{const changed=JSON.stringify(d)!==JSON.stringify(feeData);feeData=d;return changed})
  .catch(e=>{if(!feeData||feeData.error){feeData={error:e.message};return true}msg(e.message,true);return false})
  .then(changed=>{feeLoading=null;if(changed&&view==='admin'&&['收費管理','比賽報名'].includes(module))render()});
}
function feeEnter(){if(feeStale||!feeData||feeData.error){feeStale=false;if(feeData?.error)feeData=null;feeLoad()}}
function feePlayerName(id){const p=feeData?.players.find(x=>x.id===id);return p?(p.number?'#'+p.number+' ':'')+p.name:id}
function feeSortedPlayers(all=false){const order={'正式球員':0,'合訓球員':1,'臨時試訓':2};return (feeData.players||[]).filter(p=>all||p.active).slice().sort((a,b)=>(order[catName(a.category)]??3)-(order[catName(b.category)]??3)||(Number(a.number)||999)-(Number(b.number)||999)||a.name.localeCompare(b.name,'zh-Hant'))}

// ===== 管理員：收費管理 =====
function feeAdminPanel(){
 feeEnter();
 if(!feeData){return sec('收費管理',el('p',{class:'muted',role:'status',text:'正在載入收費資料…'}))}
 if(feeData.error)return sec('收費管理',el('p',{class:'warn',text:feeData.error}),btn('重新載入',()=>{feeData=null;feeStale=true;render()}));
 const tabs=grid(3,...['收費總覽','繳費方式','收費標準'].map(t=>el('button',{type:'button',class:feeTab===t?'selected':'','aria-pressed':String(feeTab===t),text:t,click:()=>{feeTab=t;render()}})));
 tabs.classList.add('fee-tabs');
 const warn=feeData.sync?.warning?el('p',{class:'warn',text:feeData.sync.warning}):null;
 const body=feeTab==='繳費方式'?feePlansPage():feeTab==='收費標準'?feeRatesPage():feeOverviewPage();
 return div('fee-admin',tabs,warn,body);
}
function feeOverviewPage(){
 const all=feeData.charges,live=all.filter(c=>c.status!=='作廢'),unpaid=live.filter(c=>c.status==='未繳');
 const month=todayTaipei().slice(0,7);
 const paidMonth=live.filter(c=>c.status==='已繳'&&String(c.paidAt).startsWith(month));
 const pending=unpaid.filter(c=>c.amount===null).length;
 const summary=sec('收費總覽',grid(3,
  div('card center',txt(feeMoney(feeSum(unpaid)),'big fee-big'),el('div',{text:'未繳金額'})),
  div('card center',txt(String(unpaid.length),'big fee-big'),el('div',{text:'未繳筆數'})),
  div('card center',txt(feeMoney(feeSum(paidMonth)),'big fee-big'),el('div',{text:'本月已收'}))),
  pending?el('p',{class:'hint',text:pending+' 筆比賽費金額還沒定，請到「比賽報名」修改組別報名費，或在下方點那筆費用改金額。'}):null,
  grid(2,btn('發繳費提醒',feeRemindPreviewRun,'primary'),btn('匯出 Excel',()=>feeExport())),
  feeRemindBox());
 const add=formSlot('新增其他費用（球衣、雜支等）',feeAddForm);
 const filters=grid(3,...[['未繳','未繳'],['已繳','已繳'],['全部','全部（含作廢）']].map(([k,t])=>el('button',{type:'button',class:feeFilter===k?'selected':'','aria-pressed':String(feeFilter===k),text:t,click:()=>{feeFilter=k;render()}})));
 const who=el('select',{'aria-label':'選擇球員',change:e=>{feePlayer=e.target.value;render()}},el('option',{value:'',text:'全部球員'}),...feeSortedPlayers(true).filter(p=>all.some(c=>c.playerId===p.id)).map(p=>el('option',{value:p.id,text:feePlayerName(p.id)})));
 who.value=feePlayer;
 const shown=all.filter(c=>(feeFilter==='全部'||c.status===feeFilter)&&(!feePlayer||c.playerId===feePlayer));
 const byPlayer=new Map();shown.forEach(c=>{if(!byPlayer.has(c.playerId))byPlayer.set(c.playerId,[]);byPlayer.get(c.playerId).push(c)});
 const order=feeSortedPlayers(true).map(p=>p.id);
 const cards=[...byPlayer.entries()].sort((a,b)=>(order.indexOf(a[0])+1||999)-(order.indexOf(b[0])+1||999)).map(([pid,list])=>{
  list.sort((x,y)=>String(y.period).localeCompare(String(x.period)));
  const due=feeSum(list.filter(c=>c.status==='未繳'));
  return div('card fee-player',div('fee-player-head',el('strong',{text:feePlayerName(pid)}),due?txt('未繳 '+feeMoney(due),'fee-due'):null),...list.map(feeChargeRow));
 });
 return div('',summary,add.node,sec('費用明細',filters,el('label',{},'球員',who),...(cards.length?cards:[txt(feeFilter==='未繳'?'目前沒有未繳的費用':'沒有符合的費用','muted')])));
}
function feeChargeRow(c){
 const meta=[c.category,c.status==='已繳'?'已付 '+String(c.paidAt).slice(0,10)+(c.method?'（'+c.method+'）':''):'',c.reminded?'已提醒':'',c.note].filter(Boolean).join('｜');
 const pay=method=>run(async()=>{await api('feePay',{id:c.id,paid:true,method});msg(c.player+' '+c.item+' 已勾已付');await feeReload()});
 const actions=c.status==='未繳'?div('fee-actions',btn('已付（現金）',()=>pay('現金'),'good',c.amount===null),btn('已付（轉帳）',()=>pay('轉帳'),'good',c.amount===null))
  :c.status==='已繳'?div('fee-actions',btn('改回未繳',()=>run(async()=>{if(!confirm('把「'+c.item+'」改回未繳？'))return;await api('feePay',{id:c.id,paid:false});msg('已改回未繳');await feeReload()})))
  :div('fee-actions',btn('恢復這筆費用',()=>run(async()=>{await api('feeEdit',{id:c.id,void:false});msg('已恢復');await feeReload()})));
 const edit=c.status==='未繳'?(()=>{
  const amount=feeInput('金額',c.amount??'','number',{inputmode:'numeric',min:'0',step:'1'}),note=feeInput('備註',c.note||'');
  return fold('改金額、備註或作廢',amount.node,note.node,
   btn('儲存修改',()=>run(async()=>{await api('feeEdit',{id:c.id,amount:amount.get(),note:note.get()});msg('已修改');await feeReload()}),'primary full'),
   btn('作廢這筆費用',()=>run(async()=>{if(!confirm('作廢「'+c.player+' '+c.item+'」？作廢後家長看不到這筆。'))return;await api('feeEdit',{id:c.id,void:true});msg('已作廢');await feeReload()}),'full danger'));
 })():null;
 return div('fee-row'+(c.status==='作廢'?' fee-void':''),
  div('fee-line',div('fee-item',el('span',{text:c.item}),el('small',{class:'muted',text:meta})),div('fee-amount',el('b',{text:feeMoney(c.amount)}),feeStatusPill(c.status))),
  actions,edit);
}
function feeAddForm(){
 const ps=feeSortedPlayers().map(p=>[p.id,feePlayerName(p.id)]);
 const f={playerId:dropdown('球員',ps),category:dropdown('類別',['其他','比賽費','場地費','訓練費']),item:field('項目（例如：球衣、護具）'),amount:feeInput('金額','','number',{inputmode:'numeric',min:'0',step:'1'}),date:feeInput('日期',feeToDateInput(todayTaipei()),'date'),note:field('備註（選填）')};
 return sec('新增其他費用',...Object.values(f).map(x=>x.node),btn('確認新增',()=>run(async()=>{await api('feeAdd',Object.fromEntries(Object.entries(f).map(([k,v])=>[k,v.get()])));msg('已新增費用');await feeReload()}),'primary full'));
}
async function feeRemindPreviewRun(){
 await run(async()=>{feeRemindPreview=await api('feeRemind',{mode:'preview'});msg(feeRemindPreview.accounts?'請確認提醒內容':'目前沒有需要提醒的費用');render()});
}
function feeRemindBox(){
 const p=feeRemindPreview;if(!p)return null;
 const close=btn('先不要',()=>{feeRemindPreview=null;render()});
 if(!p.accounts)return div('card fee-remind',el('p',{text:'目前沒有需要提醒的費用。每一筆費用只會提醒一次，已提醒過的不會再發。'}),p.unreachable?.length?el('p',{class:'muted',text:'這些球員沒有綁定 LINE，收不到提醒：'+p.unreachable.join('、')}):null,close);
 const quota=p.quota?'本月 LINE 剩餘額度 '+p.quota.remaining+' 則，發送後剩 '+(p.quota.remaining-p.accounts)+' 則。':'';
 return div('card fee-remind',
  el('p',{},'會發給 ',el('b',{text:String(p.accounts)}),' 個 LINE 帳號，共 ',el('b',{text:String(p.charges)}),' 筆未繳費用。每筆只提醒這一次。'),
  quota?el('p',{class:'muted',text:quota}):null,
  p.stg?el('p',{class:'hint',text:'測試版不會真的發 LINE，按確認後只會把這些費用標成「已提醒」。'}):null,
  el('p',{class:'muted',text:'範例（第一位家長收到的內容）：'}),el('pre',{class:'fee-sample',text:p.sample}),
  p.unreachable?.length?el('p',{class:'muted',text:'沒有綁定 LINE、收不到的：'+p.unreachable.join('、')}):null,
  p.blocked?el('p',{class:'warn',text:'LINE 額度不足（要保留 50 則緊急用），不能發送。'}):null,
  grid(2,close,btn('確認發送',()=>run(async()=>{const r=await api('feeRemind',{mode:'send',nonce:p.nonce});feeRemindPreview=null;msg(r.stg?'測試版：已標成已提醒（沒有真的發 LINE）':'已發送 '+r.sent+' 則繳費提醒');await feeReload()}),'primary',!!p.blocked)));
}
function feePlansPage(){
 const r=feeData.rates,std='標準：場地費 季繳 '+feeMoney(r['場地費季繳']||null)+'、次繳 '+feeMoney(r['場地費次繳']||null)+'；訓練費 月繳 '+feeMoney(r['訓練費月繳']||null)+'、次繳 '+feeMoney(r['訓練費次繳']||null)+'。';
 const plans=new Map(feeData.plans.map(x=>[x.playerId,x]));
 const changes=new Map();
 const save=btn('儲存全部變更',()=>run(async()=>{
  const items=[...changes.values()];if(!items.length)return;
  const out=await api('feePlans',{items});msg('已儲存 '+items.length+' 位'+(out?.created?'，新增 '+out.created+' 筆費用':''));await feeReload()}),'primary full',true);
 const mark=()=>{save.disabled=!changes.size;save.textContent=changes.size?'儲存全部變更（'+changes.size+' 位）':'儲存全部變更'};
 const rows=feeSortedPlayers().map(p=>{
  const cur=plans.get(p.id)||{venue:'未設定',train:'未設定',venueAmount:null,trainAmount:null};
  const v=el('select',{'aria-label':p.name+' 場地費'},...FEE_VENUE.map(x=>el('option',{value:x,text:x})));v.value=cur.venue;
  const t=el('select',{'aria-label':p.name+' 訓練費'},...FEE_TRAIN.map(x=>el('option',{value:x,text:x})));t.value=cur.train;
  const va=el('input',{type:'number',inputmode:'numeric',min:'0',step:'1',placeholder:'標準','aria-label':p.name+' 場地費自訂金額'});va.value=cur.venueAmount??'';
  const ta=el('input',{type:'number',inputmode:'numeric',min:'0',step:'1',placeholder:'標準','aria-label':p.name+' 訓練費自訂金額'});ta.value=cur.trainAmount??'';
  const row=div('fee-plan-row');
  const upd=()=>{const same=v.value===cur.venue&&t.value===cur.train&&va.value===String(cur.venueAmount??'')&&ta.value===String(cur.trainAmount??'');
   if(same)changes.delete(p.id);else changes.set(p.id,{playerId:p.id,venue:v.value,venueAmount:va.value,train:t.value,trainAmount:ta.value});
   row.classList.toggle('changed',!same);mark()};
  [v,t,va,ta].forEach(n=>{n.addEventListener('change',upd);n.addEventListener('input',upd)});
  row.append(div('fee-plan-name',el('strong',{text:feePlayerName(p.id)}),el('small',{class:'muted',text:catName(p.category)+(cur.since?'｜'+cur.since+' 起':'')})),
   div('fee-plan-grid',el('label',{},'場地費',v),el('label',{},'自訂金額',va),el('label',{},'訓練費',t),el('label',{},'自訂金額',ta)));
  row._set=(venue,train)=>{if(venue)v.value=venue;if(train)t.value=train;upd()};row._unset=()=>cur.venue==='未設定'&&cur.train==='未設定';
  return row;
 });
 const bv=el('select',{'aria-label':'一次設定場地費'},...FEE_VENUE.slice(1).map(x=>el('option',{value:x,text:'場地費 '+x})));
 const bt=el('select',{'aria-label':'一次設定訓練費'},...FEE_TRAIN.slice(1).map(x=>el('option',{value:x,text:'訓練費 '+x})));
 const bulk=fold('一次設定還沒設定的球員',grid(2,bv,bt),btn('套用到「未設定」的球員',()=>{rows.filter(r=>r._unset()).forEach(r=>r._set(bv.value,bt.value))},'full'),el('p',{class:'muted',text:'套用後還要按下方「儲存全部變更」才會存。'}));
 return div('',sec('每位球員的繳費方式',el('p',{class:'module-help',text:std+'自訂金額空白就用標準金額。改了繳法從今天起算：季繳、月繳會馬上記本期費用（整期收）；次繳要等點名確認「實到／遲到」才記，請假、缺席不收；未設定、不收都不會記帳。'}),bulk,...rows),div('action fee-save',save));
}
function feeRatesPage(){
 const r=feeData.rates;
 const num=(k,l)=>feeInput(l,r[k],'number',{inputmode:'numeric',min:'0',step:'1'});
 const f={'場地費季繳':num('場地費季繳','場地費・季繳（每季）'),'場地費次繳':num('場地費次繳','場地費・次繳（每次出席）'),'訓練費月繳':num('訓練費月繳','訓練費・月繳（每月）'),'訓練費次繳':num('訓練費次繳','訓練費・次繳（每次出席）'),
  '收費起算日':feeInput('收費起算日（這天以前的點名、月份都不收）',feeToDateInput(r['收費起算日']),'date')};
 const info=el('textarea',{'aria-label':'繳費方式說明',placeholder:'例如：現金交給管理員，或轉帳到 XX 銀行 XXX-XXX（請備註球員姓名）'});info.value=r['繳費說明']||'';
 return sec('收費標準',el('p',{class:'module-help',text:'季繳按季（1–3 月、4–6 月、7–9 月、10–12 月）。改金額只影響之後新記的費用，已經記好的不會變；要改某一筆請到「收費總覽」點那筆修改。'}),...Object.values(f).map(x=>x.node),el('label',{},'繳費方式說明（家長頁面和繳費提醒都會顯示）',info),
  btn('確認儲存',()=>run(async()=>{const rates=Object.fromEntries(Object.entries(f).map(([k,v])=>[k,v.get()]));rates['繳費說明']=info.value;await api('feeRates',{rates});msg('已儲存收費標準');await feeReload()}),'primary full'));
}

// ===== 匯出 Excel =====
function feeLoadXlsx(){
 if(window.XLSX)return Promise.resolve(window.XLSX);
 const load=src=>new Promise((ok,no)=>{const s=el('script',{src});s.onload=()=>window.XLSX?ok(window.XLSX):no(Error('載入失敗'));s.onerror=()=>no(Error('載入失敗'));document.head.append(s)});
 return load('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js').catch(()=>load('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'));
}
function feeExportSheets(){
 const d=feeData,num=n=>n===null||n===undefined?'':Number(n);
 const charges=[['球員','背號','類別','項目','日期或期間','金額','狀態','付款日','付款方式','備註','已提醒']].concat(d.charges.map(c=>{const p=d.players.find(x=>x.id===c.playerId)||{};return [c.player,p.number||'',c.category,c.item,c.period,num(c.amount),c.status,String(c.paidAt||'').slice(0,10),c.method||'',c.note||'',c.reminded?'是':'']}));
 const sum=[['球員','背號','未繳筆數','未繳金額','已繳金額','金額待定筆數']].concat(feeSortedPlayers(true).map(p=>{const l=d.charges.filter(c=>c.playerId===p.id&&c.status!=='作廢');if(!l.length)return null;const u=l.filter(c=>c.status==='未繳');return [p.name,p.number||'',u.length,feeSum(u),feeSum(l.filter(c=>c.status==='已繳')),u.filter(c=>c.amount===null).length]}).filter(Boolean));
 const plans=[['球員','背號','分類','場地費繳法','場地費自訂金額','訓練費繳法','訓練費自訂金額','生效日期']].concat(d.plans.map(x=>{const p=d.players.find(y=>y.id===x.playerId)||{};return [p.name,p.number||'',catName(p.category||''),x.venue,num(x.venueAmount),x.train,num(x.trainAmount),x.since]}));
 const regs=[['比賽','比賽日期','組別','球員','狀態','報名時間','報名人','備註']].concat(d.regs.map(r=>{const g=d.games.find(x=>x.id===r.gameId)||{};return [g.name||'',g.date||'',r.group,r.player,r.status,r.time,r.byName||'',r.note||'']}));
 return [['費用明細',charges],['每人統計',sum],['繳費方式',plans],['比賽報名',regs]];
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

// ===== 管理員：比賽報名 =====
let gameSlot=null;
function gameAdminPanel(){
 feeEnter();
 if(!feeData){return sec('比賽報名',el('p',{class:'muted',role:'status',text:'正在載入比賽資料…'}))}
 if(feeData.error)return sec('比賽報名',el('p',{class:'warn',text:feeData.error}),btn('重新載入',()=>{feeData=null;feeStale=true;render()}));
 gameSlot=formSlot('新增比賽',()=>gameForm());
 const games=feeData.games;
 return div('',gameSlot.node,sec('比賽（'+games.length+' 場）',...(games.length?games.map(gameCard):[txt('還沒有比賽。按上方「＋新增比賽」建立，設定組別和報名費。','muted')])));
}
function gameForm(g){
 const f={name:feeInput('比賽名稱',g?.name||''),date:feeInput('比賽日期',feeToDateInput(g?.date),'date'),deadline:feeInput('報名截止日（這天晚上 12 點前可報名）',feeToDateInput(g?.deadline),'date'),location:feeInput('地點',g?.location||'')};
 const status=dropdown('狀態',['報名中','截止報名','已結束','已取消'],g?.status||'報名中');
 const note=el('textarea',{'aria-label':'比賽說明',placeholder:'賽程、集合時間、注意事項（選填）'});note.value=g?.note||'';
 const regs=g?feeData.regs.filter(r=>r.gameId===g.id&&['待審核','已核准'].includes(r.status)):[];
 const list=div('game-groups');
 const addRow=(x={})=>{
  const used=x.id&&regs.some(r=>r.groupId===x.id);
  const name=el('input',{placeholder:'組別名稱（例如女子組）','aria-label':'組別名稱'});name.value=x.name||'';
  const fee=el('input',{type:'number',inputmode:'numeric',min:'0',step:'1',placeholder:'報名費（還不知道可空白）','aria-label':'報名費'});fee.value=x.fee??'';
  const rule=el('input',{placeholder:'資格說明（例如 2010 年後出生）','aria-label':'資格說明'});rule.value=x.rule||'';
  const row=div('card game-group-row',grid(2,name,fee),rule,used?el('small',{class:'muted',text:'已經有人報名，不能刪除'}):btn('刪除這個組別',()=>row.remove(),'danger'));
  row._get=()=>({id:x.id||'',name:name.value,fee:fee.value,rule:rule.value});
  list.append(row);
 };
 (g?.groups?.length?g.groups:[{}]).forEach(addRow);
 return sec(g?'修改比賽':'新增比賽',...Object.values(f).map(x=>x.node),g?status.node:null,el('label',{},'說明',note),
  el('h3',{text:'組別與報名費'}),el('p',{class:'muted',text:'每個組別各收一次報名費。家長可以幫小孩勾好幾組，每組算一筆報名、一筆比賽費。'}),list,
  btn('＋ 新增組別',()=>addRow(),'full'),
  btn(g?'儲存修改':'確認新增比賽',()=>run(async()=>{await api('gameSave',{id:g?.id||'',...Object.fromEntries(Object.entries(f).map(([k,v])=>[k,v.get()])),status:g?status.get():'報名中',note:note.value,groups:[...list.children].map(r=>r._get())});msg(g?'已修改比賽':'已新增比賽');await feeReload()}),'primary full'));
}
function gameCard(g){
 const regs=feeData.regs.filter(r=>r.gameId===g.id);
 const count=(gid,s)=>regs.filter(r=>r.groupId===gid&&r.status===s).length;
 const pending=regs.filter(r=>r.status==='待審核'),ok=regs.filter(r=>r.status==='已核准'),other=regs.filter(r=>!['待審核','已核准'].includes(r.status));
 const review=(r,decision,q)=>run(async()=>{if(q&&!confirm(q))return;const out=await api('gameReview',{id:r.id,decision});msg(out?.warning||(r.player+' '+r.group+'：'+decision));await feeReload()});
 const regRow=(r,actions)=>div('game-reg',div('fee-item',el('span',{text:r.player+'｜'+r.group}),el('small',{class:'muted',text:[r.byName?'報名人 '+r.byName:'',String(r.time).slice(5,16),r.note].filter(Boolean).join('｜')})),feeStatusPill(r.status),actions?div('fee-actions',...actions):null);
 const meta=[g.date,g.location,g.deadline?'報名截止 '+g.deadline:''].filter(Boolean).join('｜');
 return div('card game-card',
  div('fee-player-head',el('h3',{text:g.name}),feeStatusPill(g.status)),
  el('p',{class:'muted',text:meta}),g.note?el('p',{class:'game-note',text:g.note}):null,
  el('ul',{class:'game-group-list'},...g.groups.filter(x=>x.active).map(x=>el('li',{text:x.name+'　'+feeMoney(x.fee)+(x.rule?'　'+x.rule:'')+'：已核准 '+count(x.id,'已核准')+'、待審核 '+count(x.id,'待審核')}))),
  pending.length?div('game-section',el('h3',{text:'待審核（'+pending.length+'）'}),el('p',{class:'muted',text:'名冊沒有生日、性別，請確認資格再核准。核准後會記一筆比賽費。'}),...pending.map(r=>regRow(r,[btn('核准',()=>review(r,'核准'),'good'),btn('不符資格',()=>review(r,'不符資格','確定「'+r.player+' '+r.group+'」不符資格？'),'bad')]))):null,
  ok.length?fold('已核准（'+ok.length+'）',...ok.map(r=>regRow(r,[btn('取消報名',()=>review(r,'取消','取消「'+r.player+' '+r.group+'」的報名？還沒繳的報名費會作廢。'))]))):null,
  other.length?fold('不符資格／已取消（'+other.length+'）',...other.map(r=>regRow(r,r.status==='不符資格'?[btn('改為核准',()=>review(r,'核准'))]:null))):null,
  g.status!=='已取消'?fold('代為報名',gameRegisterForm(g,feeSortedPlayers().map(p=>({id:p.id,name:feePlayerName(p.id)})),regs,async()=>{await feeReload()},'管理員代報名會直接核准並記比賽費。')):null,
  btn('修改比賽',()=>gameSlot.edit(gameForm(g)),'full'));
}
// 勾組別報名（家長、管理員共用）
function gameRegisterForm(g,players,regs,after,help=''){
 if(!players.length)return txt('沒有可以報名的球員','muted');
 const who=el('select',{'aria-label':'報名球員'},...players.map(p=>el('option',{value:p.id,text:p.name})));
 const boxes=div('game-checks');
 const draw=()=>{boxes.replaceChildren(...g.groups.filter(x=>x.active).map(x=>{
  const mine=regs.find(r=>r.playerId===who.value&&r.groupId===x.id&&['待審核','已核准'].includes(r.status));
  const box=el('input',{type:'checkbox',value:x.id,disabled:!!mine});
  return el('label',{class:'game-check'+(mine?' done':'')},box,el('span',{},el('b',{text:x.name}),'　'+feeMoney(x.fee),x.rule?el('small',{class:'muted',text:'　'+x.rule}):null),mine?feeStatusPill(mine.status):null);
 }))};
 who.addEventListener('change',draw);draw();
 const note=el('input',{placeholder:'備註（選填）','aria-label':'報名備註'});
 return div('game-register',players.length>1?el('label',{},'球員',who):el('p',{},el('b',{text:players[0].name})),boxes,note,help?el('p',{class:'muted',text:help}):null,
  btn('送出報名',()=>run(async()=>{const groupIds=[...boxes.querySelectorAll('input:checked')].map(b=>b.value);if(!groupIds.length)throw Error('請至少勾一個組別');
   const out=await api('gameRegister',{gameId:g.id,playerId:who.value,groupIds,note:note.value});msg('已報名：'+out.groups.join('、'));await after()}),'primary full'));
}

// ===== 家長：我的費用、比賽報名 =====
function feeMemberSections(){
 const feeBox=sec('我的費用',el('p',{class:'muted',role:'status',text:'正在載入費用…'}));
 const gameBox=sec('比賽報名',el('p',{class:'muted',role:'status',text:'正在載入比賽…'}));
 gameBox.hidden=!feeMemberData;
 const fill=d=>{feeMemberData=d;feeBox.replaceChildren(...feeMineBody(d));gameBox.replaceChildren(...gameMineBody(d));gameBox.hidden=!(d.games.length||d.regs.length)};
 if(feeMemberData)fill(feeMemberData);
 api('feeMine').then(fill).catch(e=>{if(!feeMemberData){feeBox.replaceChildren(el('h2',{text:'我的費用'}),el('p',{class:'muted',text:'費用載入失敗，請稍後再試。'}),btn('重新載入',()=>render()));gameBox.hidden=true}});
 return [feeBox,gameBox];
}
function feeMineBody(d){
 const out=[el('h2',{text:'我的費用'})];
 if(!d.charges.length){out.push(emptyState('🧾','目前沒有費用紀錄'));return out}
 d.players.forEach(p=>{
  const list=d.charges.filter(c=>c.playerId===p.id);if(!list.length)return;
  const unpaid=list.filter(c=>c.status==='未繳'),paid=list.filter(c=>c.status==='已繳');
  const line=c=>div('fee-line',div('fee-item',el('span',{text:c.item}),c.status==='已繳'?el('small',{class:'muted',text:'已付 '+String(c.paidAt).slice(0,10)}):c.note?el('small',{class:'muted',text:c.note}):null),div('fee-amount',el('b',{text:feeMoney(c.amount)}),feeStatusPill(c.status)));
  out.push(div('card fee-player',div('fee-player-head',el('strong',{text:p.name}),unpaid.length?txt('未繳 '+feeMoney(feeSum(unpaid)),'fee-due'):txt('都繳清了','fee-clear')),
   ...unpaid.map(line),paid.length?fold('已繳紀錄（'+paid.length+' 筆）',...paid.map(line)):null));
 });
 if(d.payInfo)out.push(el('p',{class:'hint',text:'繳費方式：'+d.payInfo}));
 return out;
}
function gameMineBody(d){
 const out=[el('h2',{text:'比賽報名'})];
 const ps=d.players.filter(p=>p.canRegister).map(p=>({id:p.id,name:(p.number?'#'+p.number+' ':'')+p.name}));
 d.games.forEach(g=>{
  const regs=d.regs.filter(r=>r.gameId===g.id);
  const meta=[g.date,g.location,g.deadline?'報名截止 '+g.deadline:''].filter(Boolean).join('｜');
  const mine=regs.filter(r=>r.status!=='已取消').map(r=>div('game-reg',div('fee-item',el('span',{text:r.player+'｜'+r.group})),feeStatusPill(r.status),
   r.status==='待審核'?div('fee-actions',btn('取消報名',()=>run(async()=>{if(!confirm('取消「'+r.player+' '+r.group+'」的報名？'))return;await api('gameCancel',{id:r.id});msg('已取消報名');feeMemberData=await api('feeMine');render()}))):null));
  out.push(div('card game-card',div('fee-player-head',el('h3',{text:g.name}),feeStatusPill(g.open?'報名中':g.status==='報名中'?'截止報名':g.status)),
   el('p',{class:'muted',text:meta}),g.note?el('p',{class:'game-note',text:g.note}):null,
   mine.length?div('game-section',el('h3',{text:'我的報名'}),...mine):null,
   g.open?gameRegisterForm(g,ps,regs,async()=>{feeMemberData=await api('feeMine');render()},'可以勾好幾組，每組各收一次報名費。管理員確認資格後才算報名成功。'):el('p',{class:'muted',text:'已截止報名，要更改請聯絡管理員。'})));
 });
 return out;
}
