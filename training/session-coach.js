'use strict';
// This UI calls the dedicated coach-only API only when the backend advertises v1.
function sessionCoachV1(d){
 return d?.capabilities?.sessionCoachV1===true;
}
function sessionCoachText(session,ended=false){
 const c=session?.coaching;
 // 第五十八批：有填上課教練時，卡片只在時間那一行顯示「教練：姓名」，不重複
 if(!c||session.status==='取消'||typeof sessionCoachLabel58==='function')return '';
 const clean=s=>typeof s==='string'?s.trim().slice(0,48):'';
 const actual=ended?clean(c.actualName):'';
 if(actual)return '實際教練｜'+actual;
 const planned=clean(c.plannedName);
 if(!planned)return '';
 return (ended?'原排教練｜':c.substitute===true?'代課教練｜':'教練｜')+planned;
}
function sessionCoachRow(s,forName){
 const label=sessionCoachText(s);
 return label||forName?div('r36-assignment',
  forName?el('span',{class:'r36-for',text:'替 '+forName+' 登記'}):null,
  label?el('span',{class:'r36-assignment-coach',text:label}):null):null;
}
function validCoachSnapshot(r,id){
 return !!(r&&r.sessionId===id&&Number.isSafeInteger(r.revision)&&r.revision>=0&&
  ['planned','actual'].includes(r.editable)&&Array.isArray(r.options)&&
  r.options.every(x=>typeof x?.id==='string'&&x.id.length>0&&typeof x?.label==='string')&&
  new Set(r.options.map(x=>x.id)).size===r.options.length&&
  typeof r.selectedId==='string'&&(!r.selectedId||r.options.some(x=>x.id===r.selectedId)));
}
function coachEditPayload(snapshot,value){
 if(!validCoachSnapshot(snapshot,snapshot?.sessionId)||typeof snapshot.sessionId!=='string'||
  !snapshot.sessionId||typeof value!=='string'||value===snapshot.selectedId||
  (value&&!snapshot.options.some(c=>c.id===value)))return null;
 return {sessionId:snapshot.sessionId,field:snapshot.editable,coachId:value,expectedRevision:snapshot.revision};
}
function coachWriteConfirmed(saved,command){
 return !!(saved&&saved.sessionId===command.sessionId&&saved.field===command.field&&
  saved.coachId===command.coachId&&Number.isSafeInteger(saved.revision)&&saved.revision>command.expectedRevision);
}
function coachAdminAllowed(){
 return !!(sessionCoachV1(data)&&manageMode()&&hasPerm('場次管理'));
}
function sessionCoachEditor(s,initial){
 if(!coachAdminAllowed()||!s?.id||s.status==='取消')return null;
 const body=div('coach-edit-body');
 const hint=el('p',{class:'module-help',text:'這一堂的教練可以先留空，確定後再補。只改教練，不修改出席、點名、繳費或教練費。'});
 const panel=div('coach-edit',hint,body);
 const err=(message,action,button)=>body.replaceChildren(el('p',{class:'muted',role:'alert',text:message}),btn(button,action,'link'));
 let generation=0;
 async function load(){
  const gen=++generation;
  body.replaceChildren(el('p',{class:'muted',role:'status',text:'載入教練資料…'}));
  try{
   const state=await api('sessionCoachGet',{sessionId:s.id});
   if(!panel.isConnected||gen!==generation||!coachAdminAllowed())return;
   display(state);
  }catch{
   if(panel.isConnected&&gen===generation)err('教練資料暫時無法載入。',load,'重試');
  }
 }
 function display(state){
   if(!validCoachSnapshot(state,s.id)){err('目前無法確認該場可編輯的教練資料。',load,'重試');return}
   const field=dropdown(state.editable==='actual'?'實際執教（選填）':'教練（選填）',
    [['','尚未指定'],...state.options.map(x=>[x.id,x.label])],state.selectedId);
   const select=field.node.querySelector('select');
   const status=el('p',{class:'muted',role:'status'});
   let pending=false,unknown=false;
   const save=btn('只儲存教練',async()=>{
    if(pending||unknown||!coachAdminAllowed())return;
    const cmd=coachEditPayload(state,select.value);if(!cmd)return;
    pending=true;select.disabled=true;save.disabled=true;status.textContent='儲存中…';
    try{
     const saved=await api('sessionCoachSet',cmd);
     if(!coachWriteConfirmed(saved,cmd))throw Error('unknown result');
     state.revision=saved.revision;state.selectedId=saved.coachId;
     status.textContent=saved.coachId?'已儲存這一堂的教練。':'已清除這一堂的教練。';
     // Only clear stale session data after a committed coach edit. No automatic retry of a write.
     try {await reloadState()} catch {status.textContent+=' 其他頁面資料暫時無法刷新，重開後確認，不必再送出。'}
    }catch{
     unknown=true;
     status.textContent='未能確認儲存結果，請先重新讀取這一堂再決定是否重送。';
    }finally{pending=false;select.disabled=unknown;save.disabled=unknown||!coachEditPayload(state,select.value)}
   },'primary full',true);
   select.addEventListener('change',()=>{save.disabled=pending||unknown||!coachEditPayload(state,select.value)});
   body.replaceChildren(field.node,save,status,btn('重新讀取這一堂',()=>{if(!pending)load()},'link'));
 }
 if(initial?.snapshot)display(initial.snapshot);
 else if(initial?.failed)err('教練資料暫時無法載入。',load,'重試');
 else queueMicrotask(load);
 return panel;
}
function sessionCoachPastPanel(){
 if(!coachAdminAllowed())return null;
 const area=div('coach-edit-body');
 const date=field('訓練日期','','date');
 const runLookup=async()=>{
  if(!coachAdminAllowed())return;
  const chosen=date.get();
  if(!chosen){area.replaceChildren(txt('請先選日期。','muted'));return}
  area.replaceChildren(txt('載入場次…','muted'));
  try{
   const rows=await api('sessionCoachCalendarDay',{date:chosen});
   if(!area.isConnected||!coachAdminAllowed()||chosen!==date.get())return;
   const complete=(Array.isArray(rows)?rows:[]).filter(s=>s?.id&&s.status!=='取消'&&s.ended===true&&String(s.date).replaceAll('/','-')===chosen);
   area.replaceChildren(...(complete.length?complete.map(s=>fold(s.slot+'｜'+(s.time||'訓練'),sessionCoachEditor(s))):[txt('這一天沒有可補登的已結束訓練。','muted')]));
  }catch{if(area.isConnected&&chosen===date.get())area.replaceChildren(txt('暫時無法載入場次，請重試。','muted'))}
 };
 return fold('補登實際執教',date.node,btn('查詢當天訓練',runLookup,'full'),area);
}
