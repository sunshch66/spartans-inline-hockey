'use strict';
// 第五十七批：教練鐘點費（球隊付給教練，跟球員收費分開）
// 管理員確認點名後，點名的教練每堂一筆「待付」；管理員按「已付」→ 教練按「確認收到」才結清
const CP_SLOTS=['早上','下午','晚上'];
const cpMoney=n=>'$'+Number(n||0).toLocaleString('en-US');
const cpDate=d=>{const s=String(d||'');const w='日一二三四五六'[new Date(s.replaceAll('/','-')+'T00:00:00Z').getUTCDay()];return s.slice(5)+(w?'（'+w+'）':'')};
const cpPill=s=>txt(s,'pill '+({'待付':'leave','待教練確認':'pending','已結清':'att','作廢':'neutral'}[s]||'neutral'));
const cpSum=L=>L.reduce((s,x)=>s+(x.amount||0),0);
let cpShowAll=false;
function coachPayPage(){
 const title=data.admin?'教練鐘點費':'我的鐘點費';
 const box=sec(title,el('p',{class:'muted',role:'status',text:'正在載入…'}));
 api('coachPayView').then(d=>{if(box.isConnected)box.replaceChildren(h(title),...(d.admin?cpAdminBody(d):cpCoachBody(d)))})
  .catch(e=>{if(box.isConnected)box.replaceChildren(h(title),el('p',{class:'warn',text:'載入失敗：'+e.message}),btn('重新載入',()=>render()))});
 return box;
}
async function cpAct(action,ids,ask,done){
 if(ask&&!(await askConfirm(ask)))return;
 try{await api(action,{ids});toast(done);render()}catch(e){msg(e.message,true)}
}
function cpLine(x,admin){
 const info=[cpDate(x.date)+' '+x.slot,cpMoney(x.amount)];
 const sub=x.status==='已結清'?'教練已確認收到 '+String(x.confirmedAt||'').slice(5,16)+(x.payer?'｜'+x.payer+' 付':'')
  :x.status==='待教練確認'?(admin?'已付，待教練確認':'管理員已付')+(x.paidAt?' '+String(x.paidAt).slice(5,16):'')+(x.payer?'｜'+x.payer:''):'';
 const acts=[];
 if(admin&&x.status==='待付'){acts.push(btn('已付',()=>cpAct('coachPayPaid',[x.id],x.coach+' '+cpDate(x.date)+' '+x.slot+' '+cpMoney(x.amount)+' 標成已付？\n教練會看到確認單。','已標已付，等教練確認'),'primary'));acts.push(btn('作廢',()=>cpAct('coachPayVoid',[x.id],'這一堂不用付，作廢？','已作廢')))}
 if(admin&&x.status==='待教練確認')acts.push(btn('改回待付',()=>cpAct('coachPayUndo',[x.id],'改回待付？教練那邊的確認單會收回。','已改回待付')));
 if(!admin&&x.status==='待教練確認')acts.push(btn('確認收到',()=>cpAct('coachPayConfirm',[x.id],'確認收到 '+cpDate(x.date)+' '+x.slot+' '+cpMoney(x.amount)+'？','已確認收到'),'primary'));
 return div('cp-line',div('cp-line-main',el('b',{text:info.join('｜')}),cpPill(x.status)),sub?el('small',{class:'muted',text:sub}):null,acts.length?div('cp-line-acts',...acts):null);
}
function cpLines(L,admin){
 const open=L.filter(x=>x.status==='待付'||x.status==='待教練確認');
 const done=L.filter(x=>x.status==='已結清'||x.status==='作廢');
 const shown=cpShowAll?done:done.slice(0,10);
 return [...open.map(x=>cpLine(x,admin)),...shown.map(x=>cpLine(x,admin)),
  done.length>shown.length?btn('顯示更早的 '+(done.length-shown.length)+' 堂',()=>{cpShowAll=true;render()},'full'):null];
}
function cpAdminBody(d){
 const L=d.lines.filter(x=>x.status!=='作廢'||cpShowAll);
 const due=d.lines.filter(x=>x.status==='待付'),wait=d.lines.filter(x=>x.status==='待教練確認');
 const out=[el('p',{class:'muted',text:'球隊付給教練的鐘點費，跟球員收費分開。管理員確認點名後，有點名的教練每堂記一筆待付。'}),
  div('member-stats',div('member-stat',el('b',{text:cpMoney(cpSum(due))}),el('small',{text:'待付（'+due.length+' 堂）'})),div('member-stat',el('b',{text:String(wait.length)}),el('small',{text:'待教練確認（堂）'})))];
 const by=new Map();L.forEach(x=>{if(!by.has(x.uid))by.set(x.uid,[]);by.get(x.uid).push(x)});
 if(!by.size)out.push(emptyState('👛','還沒有鐘點費紀錄。設定好教練、管理員確認點名後就會出現。'));
 by.forEach(list=>{
  const due1=list.filter(x=>x.status==='待付');
  out.push(div('card cp-coach',div('cp-coach-head',el('h3',{text:list[0].coach}),due1.length?el('small',{class:'muted',text:'待付 '+due1.length+' 堂 '+cpMoney(cpSum(due1))}):null),
   due1.length>1?btn('全部 '+due1.length+' 堂標已付（'+cpMoney(cpSum(due1))+'）',()=>cpAct('coachPayPaid',due1.map(x=>x.id),list[0].coach+' 待付 '+due1.length+' 堂共 '+cpMoney(cpSum(due1))+' 標成已付？\n教練會看到確認單。','已標已付，等教練確認'),'full'):null,
   ...cpLines(list,true)));
 });
 out.push(cpSettings(d));
 return out;
}
function cpSettings(d){
 const from=el('input',{type:'date',value:String(d.from||'').replaceAll('/','-'),'aria-label':'起算日'});
 const rows=(d.settings||[]).map(s=>{
  const on=el('input',{type:'checkbox'});on.checked=!!s.active;
  const amt=el('input',{type:'number',inputmode:'numeric',min:'0',step:'50',value:s.amount??d.defaultAmount,'aria-label':s.name+' 每堂鐘點費'});
  return {s,on,amt,node:div('cp-set-row',el('label',{class:'cp-set-name'},on,txt(s.name||'（沒有名字）')),el('label',{class:'cp-set-amt'},txt('每堂'),amt,txt('元')))};
 });
 const save=async()=>{
  try{await api('coachPaySettings',{from:from.value.replaceAll('-','/'),items:rows.map(r=>({uid:r.s.uid,name:r.s.name,active:r.on.checked,amount:r.amt.value}))});toast('鐘點費設定已儲存');render()}
  catch(e){msg(e.message,true)}
 };
 return div('card cp-settings',el('h3',{text:'鐘點費設定'}),
  el('p',{class:'muted',text:'勾選要付鐘點費的教練、填每堂金額。早上、下午各算一堂；起算日以前的場次不記。'}),
  el('label',{class:'cp-set-from'},txt('起算日'),from),
  rows.length?div('cp-set-list',...rows.map(r=>r.node)):el('p',{class:'muted',text:'教練名單是空的，教練綁定後會出現在這裡。'}),
  rows.length?btn('儲存設定',save,'primary full'):null);
}
function cpCoachBody(d){
 const wait=d.lines.filter(x=>x.status==='待教練確認');
 const out=[el('p',{class:'muted',text:'你點名、管理員確認後，每堂會記一筆鐘點費。管理員付了之後，請在這裡按「確認收到」。'})];
 if(wait.length)out.push(div('card cp-receipt',el('h3',{text:'鐘點費確認單'}),
  el('p',{text:'管理員已付 '+wait.length+' 堂，共 '+cpMoney(cpSum(wait))+'。'}),
  btn('全部確認收到',()=>cpAct('coachPayConfirm',wait.map(x=>x.id),'確認收到 '+wait.length+' 堂共 '+cpMoney(cpSum(wait))+'？','已確認收到'),'primary full')));
 const L=d.lines.filter(x=>x.status!=='作廢');
 if(!L.length)out.push(emptyState('👛','還沒有鐘點費紀錄。'));
 else out.push(div('card cp-coach',...cpLines(L,false)));
 return out;
}
// 教練首頁：有待確認的鐘點費才出現
function coachPayHomeCard(){
 const p=data&&data.coachPayPending;
 if(!p||!p.n||data.admin||!data.coach)return null;
 return div('card cp-receipt cp-home',el('b',{text:'鐘點費確認單'}),
  el('small',{class:'muted',text:'管理員已付 '+p.n+' 堂，共 '+cpMoney(p.total)+'，請確認收到。'}),
  btn('去確認',()=>showMemberPage('coachpay'),'primary full'));
}
