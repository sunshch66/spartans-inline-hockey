'use strict';
// 第五十七批：教練鐘點費（球隊付給教練，跟球員收費分開）
// 管理員確認點名後，每堂一筆「待付」給上課教練（場次沒填才算點名的教練）；管理員按「已付」→ 教練按「確認收到」才結清
const CP_SLOTS=['早上','下午','晚上'];
const cpMoney=n=>'$'+Number(n||0).toLocaleString('en-US');
const cpDate=d=>{const s=String(d||'');const w='日一二三四五六'[new Date(s.replaceAll('/','-')+'T00:00:00Z').getUTCDay()];return s.slice(5)+(w?'（'+w+'）':'')};
const cpPill=s=>txt(s,'pill '+({'待付':'leave','待教練確認':'pending','已結清':'att','作廢':'neutral'}[s]||'neutral'));
const cpSum=L=>L.reduce((s,x)=>s+(x.amount||0),0);
let cpShowAll=false;
function coachPayPage(){
 const title=data.admin?'教練鐘點費':'我的鐘點費';
 const help=data.admin?'球隊付給教練的鐘點費與球員收費分開。按＋新增鐘點費設定，填教練姓名與每堂金額再儲存，不會新增教練帳號權限。管理員確認點名後依實際上課教練記費；標成已付後由教練確認收到。':'查看自己的鐘點費。管理員標成已付後，實際收到款項再按確認收到。';
 const box=div('',adminModuleHeading(title,help),el('section',{},el('p',{class:'muted',role:'status',text:'正在載入…'})));
 api('coachPayView').then(d=>{if(box.isConnected){const settings=d.admin?cpSettings(d):null;
  const add=d.admin&&manageMode()?pageAdd('新增教練鐘點費設定',()=>settings.openAdd()):null;
  box.replaceChildren(adminModuleHeading(title,help,add),el('section',{},...(d.admin?cpAdminBody(d,settings):cpCoachBody(d))))}})
  .catch(e=>{if(box.isConnected)box.replaceChildren(adminModuleHeading(title,help),el('section',{},el('p',{class:'warn',text:'載入失敗：'+e.message}),btn('重新載入',()=>render())))});
 return box;
}
let cpWriting=false;
async function cpAct(action,ids,ask,done){
 if(cpWriting)return;cpWriting=true;
 const scope=roleRequestScope();
 try{
  if(!ask||!await askConfirm(ask,{ok:'確認',cancel:'取消'}))return;
  if(scope!==roleRequestScope()||parentView()||previewAs())return;
  await api(action,{ids});toast(done);render();
 }catch(e){msg(e.message,true)}finally{cpWriting=false}
}
function cpLine(x,admin){
 const info=[cpDate(x.date)+' '+x.slot,cpMoney(x.amount)];
 const sub=x.status==='已結清'?'教練已確認收到 '+String(x.confirmedAt||'').slice(5,16)+(x.payer?'｜'+x.payer+' 付':'')
  :x.status==='待教練確認'?(admin?'已付，待教練確認':'管理員已付')+(x.paidAt?' '+String(x.paidAt).slice(5,16):'')+(x.payer?'｜'+x.payer:''):'';
 const acts=[];
 if(admin&&x.status==='待付'){acts.push(btn('已付',()=>cpAct('coachPayPaid',[x.id],x.coach+' '+cpDate(x.date)+' '+x.slot+' '+cpMoney(x.amount)+' 標成已付？\n教練會看到確認單。','已標已付，等教練確認'),'primary'));acts.push(btn('作廢',()=>cpAct('coachPayVoid',[x.id],x.coach+' '+info.join('｜')+'｜待付 → 作廢？','已作廢')))}
 if(admin&&x.status==='待教練確認')acts.push(btn('改回待付',()=>cpAct('coachPayUndo',[x.id],x.coach+' '+info.join('｜')+'｜待教練確認 → 待付？教練確認單會收回。','已改回待付')));
 if(!admin&&x.status==='待教練確認')acts.push(btn('確認收到',()=>cpAct('coachPayConfirm',[x.id],x.coach+' 確認收到 '+cpDate(x.date)+' '+x.slot+' '+cpMoney(x.amount)+'？','已確認收到'),'primary'));
 return div('cp-line',div('cp-line-main',el('b',{text:info.join('｜')}),cpPill(x.status)),sub?el('small',{class:'muted',text:sub}):null,acts.length?div('cp-line-acts',...acts):null);
}
function cpLines(L,admin){
 const open=L.filter(x=>x.status==='待付'||x.status==='待教練確認');
 const done=L.filter(x=>x.status==='已結清'||x.status==='作廢');
 const shown=cpShowAll?done:done.slice(0,10);
 return [...open.map(x=>cpLine(x,admin)),...shown.map(x=>cpLine(x,admin)),
  done.length>shown.length?btn('顯示更早的 '+(done.length-shown.length)+' 堂',()=>{cpShowAll=true;render()},'full'):null];
}
function cpAdminBody(d,settings=cpSettings(d)){
 const L=d.lines.filter(x=>x.status!=='作廢'||cpShowAll);
 const due=d.lines.filter(x=>x.status==='待付'),wait=d.lines.filter(x=>x.status==='待教練確認');
 const out=[el('p',{class:'muted',text:'球隊付給教練的鐘點費，跟球員收費分開。管理員確認點名後，每堂記一筆待付給場次填的上課教練；請填實際上課教練，不以點名管理員推算。'}),
  div('member-stats',div('member-stat',el('b',{text:cpMoney(cpSum(due))}),el('small',{text:'待付（'+due.length+' 堂）'})),div('member-stat',el('b',{text:String(wait.length)}),el('small',{text:'待教練確認（堂）'})))];
 const by=new Map();L.forEach(x=>{const k=x.coach||x.uid;if(!by.has(k))by.set(k,[]);by.get(k).push(x)});
 if(!by.size)out.push(emptyState('👛','還沒有鐘點費紀錄。設定好教練、管理員確認點名後就會出現。'));
 by.forEach(list=>{
  const due1=list.filter(x=>x.status==='待付');
  out.push(div('card cp-coach',div('cp-coach-head',el('h3',{text:list[0].coach}),due1.length?el('small',{class:'muted',text:'待付 '+due1.length+' 堂 '+cpMoney(cpSum(due1))}):null),
   due1.length>1?btn('全部 '+due1.length+' 堂標已付（'+cpMoney(cpSum(due1))+'）',()=>cpAct('coachPayPaid',due1.map(x=>x.id),list[0].coach+' 待付 '+due1.length+' 堂共 '+cpMoney(cpSum(due1))+' 標成已付？\n'+due1.map(x=>cpDate(x.date)+' '+x.slot+' '+cpMoney(x.amount)).join('\n')+'\n教練會看到確認單。','已標已付，等教練確認'),'full'):null,
   ...cpLines(list,true)));
 });
 out.push(sessionCoachPastPanel58());
 out.push(settings);
 return out;
}
function cpSettings(d){
 const from=el('input',{type:'date',value:String(d.from||'').replaceAll('/','-'),'aria-label':'起算日'});
 const list=div('cp-set-list');
 const rows=[];
 const addRow=s=>{
  const on=el('input',{type:'checkbox'});on.checked=!!s.active;
  const amt=el('input',{type:'number',inputmode:'numeric',min:'0',step:'50',value:s.amount??d.defaultAmount,'aria-label':s.name+' 每堂鐘點費'});
  const r={s,on,amt,node:div('cp-set-row',el('label',{class:'cp-set-name'},on,txt(s.name||'（沒有名字）'),s.bound?null:el('small',{class:'muted',text:'未綁 LINE'})),el('label',{class:'cp-set-amt'},txt('每堂'),amt,txt('元')))};
  rows.push(r);list.append(r.node);return r;
 };
 (d.settings||[]).forEach(addRow);
 const newName=el('input',{type:'text',maxlength:'12',placeholder:'教練姓名','aria-label':'新增教練姓名'});
 const add=btn('新增',()=>{
  const n=newName.value.trim();
  if(!n){msg('請輸入教練姓名',true);return}
  if(rows.some(r=>r.s.name===n)){msg(n+' 已經在名單裡了',true);return}
  addRow({uid:'',name:n,amount:d.defaultAmount,active:true,bound:false});newName.value='';addPanel.hidden=true;
 });
 const save=async()=>{
  if(cpWriting)return;cpWriting=true;
  const scope=roleRequestScope(),date=from.value.replaceAll('-','/'),items=rows.map(r=>({uid:r.s.uid||'',name:r.s.name,active:r.on.checked,amount:r.amt.value}));
  const summary=items.flatMap(r=>{const old=(d.settings||[]).find(s=>s.name===r.name);const show=x=>(x.active?'啟用':'停用')+' NT$ '+x.amount+'/堂';return !old?[r.name+'：新增 '+show(r)]:!!old.active===r.active&&Number(old.amount??d.defaultAmount)===Number(r.amount)?[]:[r.name+'：'+show({...old,amount:old.amount??d.defaultAmount})+' → '+show(r)]});
  if(String(d.from||'').replaceAll('-','/')!==date)summary.push('起算日：'+(d.from||'未設定')+' → '+date);
  try{if(!await askConfirm('確認鐘點費設定？\n'+(summary.join('\n')||'沒有變動'),{ok:'確認',cancel:'取消'}))return;if(scope!==roleRequestScope()||!manageMode()||parentView()||previewAs())return;await api('coachPaySettings',{from:date,items});toast('鐘點費設定已儲存');render()}
  catch(e){msg(e.message,true)}finally{cpWriting=false}
 };
 const addPanel=div('cp-set-add',newName,add);addPanel.hidden=true;
 const card=div('card cp-settings',el('h3',{text:'鐘點費設定'}),
  el('p',{class:'muted',text:'勾選要付鐘點費的教練、填每位的每堂金額。早上、下午各算一堂；起算日以前的場次不記。教練不用先綁 LINE 也能加；要在 App 看自己的鐘點費、按確認收到，才需要綁定。'}),
  d.settingsSaved===false?el('p',{class:'warn',text:'設定還沒儲存，按「儲存設定」後才會開始記鐘點費。'}):null,
  el('label',{class:'cp-set-from'},txt('起算日'),from),
  list,
  addPanel,
  btn('儲存設定',save,'primary full'));
 // 存過鐘點費設定就鎖住，按「修改」才能改
 let bar=null;if(typeof settingsLockBar==='function'&&d.settingsSaved!==false){bar=settingsLockBar(card,'鐘點費設定已存好，要改請按「修改」。');card.insertBefore(bar,card.children[2]||null);bar.lockNow()}
 card.openAdd=()=>{bar?.unlockNow?.();addPanel.hidden=false;card.scrollIntoView({behavior:'smooth',block:'start'});newName.focus({preventScroll:true})};
 return card;
}
// 第五十八批：上課教練（管理員填，一堂一位）
// 跟原本「教練（單場代理）」合成這一欄：選單＝教練＋單場代理＋寫過的名字＋自訂；
// 選到的人如果是可以點名的帳號，同時設成這堂的點名代理；鐘點費照這欄算
const SC_PROXY_TAG='（單場代理）';
function sessionCoachChoices58(){
 return (typeof data!=='undefined'&&data&&data.sessionCoachChoices)||(typeof admin!=='undefined'&&admin&&admin.sessionCoachChoices)||null;
}
function sessionCoachCan58(){return !!sessionCoachChoices58()}
function sessionCoachField58(value,attendanceConfirm=false){
 const c=sessionCoachChoices58()||{fixed:[],proxies:[],used:[]};
 const fixed=[...new Set(c.fixed||[])],proxies=[...new Set(c.proxies||[])].filter(n=>!fixed.includes(n));
 const known=new Set([...fixed,...proxies]);
 // 自己寫過的名字（伺服器記的次數＋這支手機記的），常用的排前面，最多 3 個
 const count=new Map();(c.used||[]).forEach(n=>{if(n&&!known.has(n))count.set(n,(count.get(n)||0)+1)});
 Object.entries(choiceMemory('上課教練')).forEach(([n,k])=>{if(n&&!known.has(n)&&[...n].length<=12)count.set(n,(count.get(n)||0)+(Number(k)||0)+0.5)});
 const custom=[...count].sort((x,y)=>y[1]-x[1]).map(x=>x[0]).slice(0,3);
 // 沒選時空白、灰字「選擇教練」；最下面「清除」只在已選教練時出現
 const ph=el('option',{value:'',text:'選擇教練',disabled:true});
 const clear=el('option',{value:'__clear',text:'清除'});
 const select=el('select',{'aria-label':attendanceConfirm?'實際上課教練':'上課教練'},ph,
  ...fixed.map(n=>el('option',{value:n,text:n})),
  ...proxies.map(n=>el('option',{value:n,text:n+SC_PROXY_TAG})),
  ...custom.map(n=>el('option',{value:n,text:n})),
  el('option',{value:'__other',text:CHOICE_CUSTOM}),attendanceConfirm?el('option',{value:'__attendance_no_coach',text:'本場無上課教練'}):null);
 const other=el('input',{type:'text',placeholder:'輸入教練姓名',maxlength:'12',hidden:''});
 const all=new Set([...known,...custom]);
 const paint=()=>{
  select.classList.toggle('sc-empty',select.value==='');
  if(attendanceConfirm||select.value===''){if(clear.parentNode)clear.remove()}else if(!clear.parentNode)select.append(clear);
 };
 if(attendanceConfirm&&value==='__attendance_no_coach')select.value=value;else if(value&&!all.has(value)){select.value='__other';other.value=value;other.hidden=false}else select.value=value||'';
 paint();
 select.addEventListener('change',()=>{
  if(select.value==='__clear'){select.value='';other.value=''}
  other.hidden=select.value!=='__other';paint();if(!other.hidden)other.focus()});
 let kept='';
 return {node:el('label',{},attendanceConfirm?'實際上課教練':'上課教練（選填）',select,other),peek:()=>select.value==='__other'?other.value.trim():select.value,get:()=>{
  if(select.value==='__clear')return '';
  if(select.value!=='__other')return select.value;
  const v=other.value.trim();if(v&&v!==kept){choiceRemember('上課教練',v);kept=v}return v}};
}
function sessionCoachLabel58(s){
 if(!s||s.status==='取消')return '';
 const c=s.coaching||{},clean=v=>typeof v==='string'?v.trim().slice(0,12):'';
 const n=Object.prototype.hasOwnProperty.call(s,'coach')?clean(s.coach):clean(c.actualName)||clean(c.plannedName);
 return n?'教練：'+n:'';
}
// 選到的人如果在原本的點名代理名單裡，就同時設成這堂的點名代理；選別人或不填就取消原本的代理
async function sessionCoachDotSync58(sessionId,coach){
 if(!sessionId||typeof coachAdminAllowed!=='function'||!coachAdminAllowed())return;
 const snap=await api('sessionCoachGet',{sessionId});
 if(typeof validCoachSnapshot!=='function'||!validCoachSnapshot(snap,sessionId))throw Error('點名代理資料讀不到');
 const clean=l=>String(l||'').replace(/\s*[（(]單場代理[）)]\s*$/,'').trim();
 const hit=coach?snap.options.find(o=>clean(o.label)===coach):null;
 const target=hit?hit.id:'';
 if(target===snap.selectedId)return;
 await api('sessionCoachSet',{sessionId,field:snap.editable,coachId:target,expectedRevision:snap.revision});
}
function coachFeeWarning58(receipt){return ['needs_review','unverified'].includes(receipt?.feeNotice)?'上課教練已儲存；費用同步未能確認，請先核對帳務，再確認點名，不必重送教練。':''}
async function sessionCoachSave58(target,coach,before){
 if(coach===(before||''))return null;
 const date=String(target.date||'').replaceAll('-','/');
 const r=await api('sessionCoachSave',target.id?{sessionId:target.id,coach}:{date,slot:target.slot,coach});
 try{await sessionCoachDotSync58(r&&r.sessionId||target.id,coach)}
 catch(e){msg('上課教練已存；教練安排細項未更新，請重新載入。',true)}
 return r;
}
// 兩處（修改場次、補填上課教練）讀寫同一欄；存完把手上已載入的場次一起改，切頁不會看到舊的
function sessionCoachPatch58(id,coach){
 const fix=list=>{(list||[]).forEach(x=>{if(x&&x.id===id)x.coach=coach})};
 try{fix(data&&data.sessions)}catch{}
 try{if(typeof admin!=='undefined'&&admin)fix(admin.sessions)}catch{}
}
// 已上完的課也能補填／改上課教練：選日期，改那一天的場次
function sessionCoachPastPanel58(){
 const date=el('input',{type:'date','aria-label':'訓練日期'});
 const area=div('cp-past');
 const look=async()=>{
  if(!date.value){area.replaceChildren(txt('請先選日期。','muted'));return}
  area.replaceChildren(txt('載入場次…','muted'));
  try{
   const r=await api('sessionCoachDay',{date:date.value.replaceAll('-','/')});
   if(!area.isConnected)return;
   const list=(r.sessions||[]).filter(s=>s.status!=='取消');
   if(!list.length){area.replaceChildren(txt('這一天沒有訓練場次。','muted'));return}
   area.replaceChildren(...list.map(s=>{
    const f=sessionCoachField58(s.coach);
    const save=btn('儲存',async()=>{
     try{const v=f.get();const receipt=await sessionCoachSave58({id:s.id},v,s.coach);const warning=coachFeeWarning58(receipt);s.coach=v;sessionCoachPatch58(s.id,v);try{await reloadState()}catch{}await look();if(warning){area.prepend(el('p',{role:'alert',text:warning}));msg(warning,true)}else toast('已儲存上課教練')}
     catch(e){msg(e.message,true)}
    },'primary');
    const lockNote=typeof feeLockGuard==='function'?feeLockGuard(s.id,[f.node,save]):null;
    return div('cp-past-row',el('b',{text:cpDate(s.date)+' '+s.slot+(s.time?' '+s.time:'')}),lockNote,f.node,save);
   }));
  }catch(e){area.replaceChildren(el('p',{class:'warn',text:'載入失敗：'+e.message}))}
 };
 date.addEventListener('change',look);
 return div('card cp-settings',el('h3',{text:'補填上課教練'}),
  el('p',{class:'muted',text:'已上完的課也能補填或修改。點名已確認的堂數會照新的教練重算：還沒付的那筆會改給新教練，不會重複。'}),
  el('label',{class:'cp-set-from'},txt('訓練日期'),date),area);
}
function cpCoachBody(d){
 const wait=d.lines.filter(x=>x.status==='待教練確認');
 const out=[el('p',{class:'muted',text:'管理員確認點名後，你上的每一堂會記一筆鐘點費。管理員付了之後，請在這裡按「確認收到」。'})];
 if(wait.length)out.push(div('card cp-receipt',el('h3',{text:'鐘點費確認單'}),
  el('p',{text:'管理員已付 '+wait.length+' 堂，共 '+cpMoney(cpSum(wait))+'。'}),
  btn('全部確認收到',()=>cpAct('coachPayConfirm',wait.map(x=>x.id),(wait[0]?.coach||'教練')+' 確認收到 '+wait.length+' 堂共 '+cpMoney(cpSum(wait))+'？\n'+wait.map(x=>cpDate(x.date)+' '+x.slot+' '+cpMoney(x.amount)).join('\n'),'已確認收到'),'primary full')));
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
