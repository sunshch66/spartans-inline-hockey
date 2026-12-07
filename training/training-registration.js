const registrationTrainingIcons = {'長桿訓練':'🏒','短桿訓練':'🏑'};

function registrationTrainingContent(session) {
 const note=(session.note||'').trim();
 const [firstLine,...rest]=note.split(/\r?\n/);
 const legacyItem=firstLine.trim();
 const item=Object.hasOwn(registrationTrainingIcons,session.item)?session.item:
  Object.hasOwn(registrationTrainingIcons,legacyItem)?legacyItem:'';
 return {item,note:item&&item===legacyItem?rest.join('\n').trim():note};
}

function registrationIconLine(icon,text,className) {
 return el('span',{class:'training-icon-line '+className},
  el('span',{'aria-hidden':'true',text:icon}),txt(text));
}

function registrationAttendance(session,child) {
 const status=registrationState(session,currentRecord(session.id,child.id));
 const pill=statePill(status);
 pill.textContent=({出席:'✓ 已登記出席',請假:'已登記請假',尚未登記:'○ 尚未登記'})[status]||status;
 return pill;
}

function registrationSlotCards(sessions,showNames) {
 const items=sessions.map(session=>{
  const {item,note}=registrationTrainingContent(session);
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
  return el('button',{
   type:'button',class:'training-slot'+(selected?' is-current':'')+(wide?' training-slot-wide':''),
   'aria-pressed':String(selected), click:()=>{slot=session.id;select()}
  },
   el('span',{class:'training-slot-title'},
    el('strong',{text:session.slot||'訓練'}),
    item?registrationIconLine(registrationTrainingIcons[item],item,'training-item'):
     session.type?txt(session.type,'training-item'):null),
   session.time?registrationIconLine('🕒',session.time,'training-time'):null,
   session.location?registrationIconLine('📍',session.location,'training-location'):null,
   note?el('span',{class:'training-note'},el('b',{text:'備註：'}),note):null,
   el('span',{class:'training-slot-footer'},
    ...children.map(child=>el('span',{class:'training-attendance'},
     showNames?el('span',{class:'training-child'},el('b',{text:child.name}),
      child.canRegister===false?txt('僅查看','training-view-only'):null):null,
     registrationAttendance(session,child))),
    txt('出席 '+((counts?.attend||0)+(counts?.trial||0))+' 人','training-slot-count'),
    session.closed&&session.status!=='取消'?txt('已截止','danger'):null)
  );
 }));
}

function reg(){
 const session=current();
 const child=data.bound.find(p=>p.id===player);
 const familyMember=!!child&&(data.bound.length>1||
  data.family?.some(link=>link.playerId===child.id&&link.mode)||child.canRegister===false);
 const root=div(session?'registration-screen':'registration-screen registration-empty');
 const sessions=sessionsForDay(day);
 const deadline=sessions.length
  ?new Date(new Date(day.replaceAll('/','-')+'T00:00:00+08:00').getTime()-7200000):null;
 const dateTime=deadline?.toLocaleString('zh-TW',{
  timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
 });
 const schedule=el('section',{class:'registration-schedule'},div('registration-schedule-heading',
  el('h2',{text:'近期訓練'}),dateTime?txt('截止 '+dateTime,'hint'):null),dateButtons());
 if(sessions.length){
  schedule.append(el('p',{class:'training-status-note date-legend'},
   el('span',{class:'date-dot attendance-pending'}),'未登記',
   el('span',{class:'date-dot attendance-yes'}),'出席',
   el('span',{class:'date-dot attendance-leave'}),'請假'),registrationSlotCards(sessions,familyMember));
 }else schedule.append(txt('目前沒有場次'));
 root.append(schedule);
 if(!session||!child)return root;
 const sessionLabel=session.date.slice(5)+' '+session.slot;
 const record=currentRecord();
 const summary=el('p',{class:'training-summary',
  text:sessionLabel+'｜目前：'+registrationState(session,record)});
 const picker=data.bound.length>1?el('div',{class:'player-strip','role':'group','aria-label':'選擇代登記對象'},
  ...data.bound.map(p=>el('button',{type:'button',class:p.id===player?'selected':'',
   'aria-pressed':String(p.id===player),text:p.name+(p.canRegister===false?'（僅查看）':''),
   click:()=>{player=p.id;select()}}))):null;
 const heading=el('h2',{text:familyMember?'替 '+child.name+' 登記':'出席登記'});
 if(child.canRegister===false){
  heading.textContent=child.name+'｜僅查看';
  root.append(el('section',{class:'registration-form'},heading,picker,summary));
  return root;
 }
 const saved=record?.status||'尚未登記';
 const status=choice||saved;
 const blocked=session.closed||session.status==='取消'||!record;
 const validStatus=['出席','請假'].includes(status);
 const saveLabel=familyMember
  ?'確認替 '+child.name+' 登記 '+sessionLabel+(validStatus?' '+status:'')
  :saved==='尚未登記'?'確認送出登記':'確認更新登記';
 const save=btn(saveLabel,()=>run(async()=>{
  await api('register',{sessionId:session.id,playerId:child.id,status,note});
  await refresh();
  msg('登記成功');
 }),'primary full',blocked||!validStatus);
 const notes=el('textarea',{placeholder:'個人備註（選填，僅本人及管理人員）',maxlength:'200',
  disabled:blocked,input:e=>note=e.target.value});
 notes.value=note;
 const blockReason=session.status==='取消'?('訓練取消'+(session.reason?'：'+session.reason:'')):
  session.closed?'已截止，請聯絡管理員':!record?'此球員無法登記這個場次':'';
 root.append(el('section',{class:'registration-form'},heading,picker,summary,
  grid(2,...['出席','請假'].map(option=>btn(option,()=>{choice=option;render()},
   status===option?(option==='出席'?'good':'bad'):'',blocked))),
  el('details',{class:'registration-notes'},el('summary',{text:'個人備註'+(note?'（已有）':'')}),notes),
  blockReason?div('hint',blockReason):null,save));
 return root;
}
