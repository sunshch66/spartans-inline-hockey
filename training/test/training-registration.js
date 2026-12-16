const trainingIcons = {'長桿訓練':'🏒','短桿訓練':'🏑'};

// 訓練項目寫在第一行（長桿、短桿或自訂的短名稱），第二行以後是提醒
function isTrainingItemName(t){return Object.hasOwn(trainingIcons,t)||(Array.from(t).length<=8&&!/[，。、！？!?,.：:；;\s0-9]/.test(t))}
function trainingContent(session) {
 const note=(session.note||'').trim();
 const [firstLine,...rest]=note.split(/\r?\n/);
 const legacyItem=firstLine.trim();
 if(Object.hasOwn(trainingIcons,session.item))return {item:session.item,note};
 if(legacyItem&&isTrainingItemName(legacyItem))return {item:legacyItem,note:rest.join('\n').trim()};
 return {item:'',note};
}

function registrationIconLine(icon,text,className) {
 return el('span',{class:'training-icon-line '+className},
  el('span',{class:'line-icon','aria-hidden':'true',text:icon}),txt(text));
}

function trainingItemLine(item) {
 return registrationIconLine(trainingIcons[item]||'🎯',item,'training-item '+(item==='短桿訓練'?'item-short':'item-long'));
}

function registrationAttendance(session,child) {
 const record=currentRecord(session.id,child.id);
 const status=registrationState(session,record);
 return statePill(status,({出席:'已出席',請假:'已請假',尚未登記:'未登記'})[status]||status);
}

let openTrainingRosterId='';
function selectTrainingSession(id){
 if(slot!==id){rosterFilter='';rosterCheckIn=null}
 slot=id;openTrainingRosterId=id;
 select();
 const currentButton=document.querySelector('.registration-slots .is-current');
 currentButton?.focus({preventScroll:true});
}
function appendTrainingRoster(root,session){
 const isOpen=openTrainingRosterId===session.id;
 const list=el('details',{class:'training-inline-roster',...(isOpen?{open:''}:{})},
  el('summary',{id:'training-roster-summary',text:'回覆名單'}));
 const contents=div('training-inline-roster-content');
 list.append(contents);
 const sync=()=>{
  if(list.open){
   openTrainingRosterId=session.id;
   if(!contents.childNodes.length)contents.append(roster(true));
  }else{
   if(openTrainingRosterId===session.id)openTrainingRosterId='';
   contents.replaceChildren();
  }
 };
 list.addEventListener('toggle',()=>{if(list.isConnected)sync()});
 root.append(list);sync();
}
let registrationSave=null;
let registrationReasonDraft=null;

function registrationSaveResult(session,child){
 const result=registrationSave;
 return result?.model===data&&result.sessionId===session.id&&result.playerId===child.id?result:null;
}

function restoreRegistrationDraft(){
 const result=registrationSave;
 if(result?.state==='failed'&&result.model===data&&result.sessionId===slot&&result.playerId===player){
  choice=result.draft.status;
  note=result.draft.note;
 }
}

function updateRegistrationRoster(model,{sessionId,playerId,status,note}){
 const roster=model.roster[sessionId];
 const record=roster?.list.find(p=>p.id===playerId);
 if(!record)return;
 // The preview API can update the same record before it returns.
 if(record.status!==status&&roster.counts){
  const keys=record.category==='臨時試訓'?{出席:'trial'}:
   {出席:'attend',請假:'leave',尚未登記:'pending'};
  const before=keys[record.status||'尚未登記'];
  const after=keys[status];
  if(before)roster.counts[before]=Math.max(0,(roster.counts[before]||0)-1);
  if(after)roster.counts[after]=(roster.counts[after]||0)+1;
 }
 record.status=status;
 record.note=note.trim();
 if(status==='請假'&&model.sessions.find(s=>s.id===sessionId)?.closed)record.late=true;
}

function registrationSlotCards(sessions,showNames,saving) {
 const items=sessions.map(session=>{
  const {item,note}=trainingContent(session);
  return {session,item,note,wide:note.includes('\n')||Array.from(note).length>24};
 });
 // Only pair neighboring cards so reading and focus order stay chronological.
 for(let index=0;index<items.length;index++){
  if(items[index].wide)continue;
  const next=items[index+1];
  if(next&&!next.wide)index++;
  else items[index].wide=true;
 }
 return el('div',{class:'training-slots registration-slots'},...items.map(({session,item,note,wide})=>{
  const counts=data.roster[session.id]?.counts;
  const selected=session.id===slot;
  const children=showNames?data.bound:data.bound.filter(child=>child.id===player);
  const successful=children.find(child=>registrationSaveResult(session,child)?.state==='saved');
  // 第十六批：停練場次灰色、只寫「停練」，不能登記
  if(session.status==='取消')return el('button',{
   type:'button',class:'training-slot is-stopped'+(selected?' is-current':'')+(wide?' training-slot-wide':''),
   'aria-pressed':String(selected),disabled:saving,click:()=>selectTrainingSession(session.id)
  },el('span',{class:'training-slot-title'},el('strong',{text:session.slot||'訓練'})),
   el('span',{class:'training-slot-stop',text:'停練'}));
  return el('button',{
   type:'button',class:'training-slot'+(selected?' is-current':'')+(wide?' training-slot-wide':''),
   'aria-pressed':String(selected),disabled:saving,click:()=>selectTrainingSession(session.id)
  },
   el('span',{class:'training-slot-title'},
    el('strong',{text:session.slot||'訓練'}),
    item?trainingItemLine(item):
     session.type?txt(session.type,'training-item'):null),
   session.time?registrationIconLine('🕒',session.time,'training-time'):null,
   session.location?registrationIconLine('📍',session.location,'training-location'):null,
   note?el('span',{class:'training-note training-icon-line'},el('span',{class:'line-icon','aria-hidden':'true',text:'📢'}),el('span',{},el('b',{class:'visually-hidden',text:'提醒：'}),note)):null,
   // 第十一批：狀態一行、人數和截止一行，不再擠在一起
   el('span',{class:'training-slot-footer'},
    el('span',{class:'training-slot-status'},
     ...children.map(child=>el('span',{class:'training-attendance'},
      showNames?el('span',{class:'training-child'},el('b',{text:child.name})):null,
      registrationAttendance(session,child))),
     successful?txt(registrationSave.short||'✓ 已登記','registration-feedback registration-saved'):null),
    el('span',{class:'training-slot-meta'},
     txt('出席'+((counts?.attend||0)+(counts?.trial||0))+'・請假'+(counts?.leave||0),'training-slot-count'),
     session.closed&&session.status!=='取消'?txt('已截止','danger training-slot-closed'):null))
  );
 }));
}

function reg(){
 const session=current();
 const child=data.bound.find(p=>p.id===player);
 const familyMember=!!child&&(data.bound.length>1||
  data.family?.some(link=>link.playerId===child.id&&link.mode));
 const root=div(session?'registration-screen':'registration-screen registration-empty');
 const sessions=sessionsForDay(day);
 const result=session&&child?registrationSaveResult(session,child):null;
 const saving=registrationSave?.model===data&&registrationSave.state==='saving';
 const datePicker=dateButtons();
 if(saving)for(const button of datePicker.querySelectorAll('button'))button.disabled=true;
 const deadline=sessions.length
  ?new Date(new Date(day.replaceAll('/','-')+'T00:00:00+08:00').getTime()-7200000):null;
 const dateTime=deadline?.toLocaleString('zh-TW',{
  timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
 });
 const schedule=el('section',{class:'registration-schedule'},div('registration-schedule-heading',
  el('h2',{text:'近期訓練'}),dateTime?el('span',{class:'deadline-note'},dateTime+' 截止'):null),datePicker);
 if(sessions.length){
  const now=session&&child?registrationState(session,currentRecord()):'';
  schedule.append(el('p',{class:'training-status-note date-legend'},
   ...['尚未登記','出席','請假'].map(status=>el('span',{class:'legend-item'+(status===now?' is-now':''),
    ...(status===now?{'aria-current':'true'}:{})},dotFor(status),status==='尚未登記'?'未登記':status))),
   registrationSlotCards(sessions,familyMember,saving));
 }else schedule.append(txt('目前沒有場次'));
 if(hasPerm('場次管理'))schedule.append(btn('管理場次',()=>openAdminCenter('場次管理')));
 root.append(schedule);
 if(!session)return root;
 if(session.status==='取消'){root.append(stopSessionCard(session));return root}
 if(!child){appendTrainingRoster(root,session);return root}
 const sessionLabel=session.date.slice(5)+' '+session.slot;
 const record=currentRecord();
 const summary=el('p',{class:'training-summary',
  text:sessionLabel+'｜目前：'+(record?.late&&record.status==='請假'?'臨時請假':registrationState(session,record))});
 const picker=data.bound.length>1?el('div',{class:'player-strip','role':'group','aria-label':'選擇代登記對象'},
  ...data.bound.map(p=>el('button',{type:'button',class:p.id===player?'selected':'',
   'aria-pressed':String(p.id===player),disabled:saving,text:p.name,
   click:()=>{player=p.id;select()}}))):null;
 const heading=el('h2',{text:familyMember?'替 '+child.name+' 登記':'出席登記'});
 const saved=record?.status||'尚未登記';
 const lateLeave=!!(session.closed&&session.late&&session.status!=='取消'&&record);
 const status=choice||(lateLeave&&saved!=='請假'?'':saved);
 const blocked=child.canRegister===false||(session.closed&&!lateLeave)||session.status==='取消'||!record;
 const validStatus=lateLeave?status==='請假':['出席','請假'].includes(status);
 let reason=null;
 if(data.admin&&!blocked){
  if(registrationReasonDraft?.model!==data||registrationReasonDraft.sessionId!==session.id||
     registrationReasonDraft.playerId!==child.id){
   registrationReasonDraft={model:data,sessionId:session.id,playerId:child.id,value:''};
  }
  const draft=registrationReasonDraft;
  reason=el('input',{type:'text',id:'registration-reason',maxlength:'200',
   value:draft.value,disabled:saving,placeholder:'簡短說明這次代登的原因',
   input:e=>{draft.value=e.target.value}});
 }

 const savedLabel=familyMember
  ?'確認替 '+child.name+' 登記 '+sessionLabel+(validStatus?' '+status:'')
  :saved==='尚未登記'?'確認送出登記':'確認更新登記';
 const saveLabel=saving?'儲存中…':result?.state==='failed'?'重試 · '+savedLabel:savedLabel;
 const save=btn(saveLabel,()=>run(async()=>{
  const model=data;
  const registrationReason=reason?.value.trim();
  const payload={sessionId:session.id,playerId:child.id,status,note,
   ...(reason?{reason:registrationReason}:{})};
  const attempt={model,sessionId:session.id,playerId:child.id,state:'saving',
   notesOpen:notes.closest('details').open,draft:payload};
  registrationSave=attempt;
  render();
  try{
   await api('register',payload);
  }catch(error){
   attempt.state='failed';
   attempt.message='無法確認已儲存，已保留本次填寫內容。'+(error.message?' '+error.message:'');
   if(data===model&&view==='register')render();
   return;
  }
  if(reason)registrationReasonDraft=null;
  updateRegistrationRoster(model,payload);
  attempt.state='saved';
  attempt.message='✓ '+(familyMember?'已替 '+child.name+' 登記 ':'已登記 ')+sessionLabel+' '+status;
  attempt.short='✓ 已登記'+status;
  if(data===model&&view==='register'&&slot===session.id){
   openTrainingRosterId=session.id;
   render();
   document.getElementById('training-roster-summary')?.focus({preventScroll:true});
  }
 }),'primary full',saving||blocked||!validStatus||!!window.spartansStale);
 const feedback=result?.message?el('p',{
  class:'registration-feedback '+(result.state==='saved'?'registration-saved':'registration-failed'),
  role:result.state==='failed'?'alert':'status',text:result.message
 }):null;
 const notes=el('textarea',{placeholder:'個人備註（選填，僅本人及管理人員）',maxlength:'200',
  disabled:blocked||saving,input:e=>{
   note=e.target.value;
   if(result?.state==='failed')result.draft.note=note;
  }});
 notes.value=note;
 const blockReason=session.status==='取消'?('訓練取消'+(session.reason?'：'+session.reason:'')):
  child.canRegister===false?'此球員僅供查看，不能代登記。':lateLeave?'已過登記截止時間，只能臨時請假；臨時有事不能來請按「請假」。':session.closed?'已截止，請聯絡管理員':!record?'此球員無法登記這個場次':'';
 root.append(el('section',{class:'registration-form'},heading,picker,summary,
  grid(2,...['出席','請假'].map(option=>btn(option,()=>{choice=option;
   if(result?.state==='failed'){
    result.draft.status=option;
    result.notesOpen=notes.closest('details').open;
   }
   render()},
   status===option?(option==='出席'?'good':'bad'):validStatus?'choice-dim':'',blocked||saving||(lateLeave&&option==='出席')))),
  el('details',result?.notesOpen?{class:'registration-notes',open:''}:{class:'registration-notes'},el('summary',{text:'✏️ 個人備註'+(note?'（已有）':'')}),notes),
  reason?el('label',{class:'registration-reason',for:'registration-reason'},
   el('span',{text:'代登記原因（選填）'}),reason):null,
  blockReason?div('hint',blockReason):null,feedback,save));
 appendTrainingRoster(root,session);
 return root;
}
