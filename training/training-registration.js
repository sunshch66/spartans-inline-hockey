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

let registrationSave=null;
let registrationReasonDraft=null;
// 第二十九批：儲存依序在背景送出，前一筆沒送完，下一筆排在後面
let registrationQueue=Promise.resolve();

function registrationSaveResult(session,child){
 const result=registrationSave;
 return result?.model===data&&result.sessionId===session.id&&(result.playerId===child.id||result.playerIds?.includes(child.id))?result:null;
}
// 第二十四批：小孩名字可以多選（都亮＝一起登記），取代「兩位一起」
let registrationKids=[];
// 第二十二批：每一場的「看出席名單」（家長、球員不用再切到出席名單頁）
function registrationRosterPeek(session){
 const record=data.roster[session.id];
 if(!record||session.status==='取消')return null;
 const c=record.counts||{};
 const groups=[['出席','登記出席'],['請假','已請假'],['尚未登記','尚未登記']];
 const body=div('reg-roster-body');
 for(const [value,label] of groups){
  const list=record.list.filter(p=>(p.status||'尚未登記')===value);
  if(!list.length)continue;
  body.append(el('h3',{class:'roster-status-heading'},dotFor(value),label+' '+list.length+' 人'));
  for(const category of ['正式球員','合訓球員','臨時試訓']){
   const people=list.filter(p=>catName(p.category)===category);
   if(!people.length)continue;
   body.append(el('p',{class:'reg-roster-cat',text:category+' '+people.length+' 人'}),
    ...people.map(p=>div('roster',txt(p.number||'—','number'),div('',txt(p.name),el('div',{class:'muted',text:p.group||''})),
     statePill(value,p.late&&value==='請假'?'臨時請假':label))));
  }
 }
 if(!body.childNodes.length)body.append(txt('目前沒有可顯示的球員','muted'));
 const attend=(c.attend||0)+(c.trial||0);
 return el('details',{class:'reg-roster'},el('summary',{text:'看出席名單（出席 '+attend+'・請假 '+(c.leave||0)+'・未登記 '+(c.pending||0)+'）'}),body);
}

function restoreRegistrationDraft(){
 const result=registrationSave;
 if(result?.state==='failed'&&result.model===data&&result.sessionId===slot&&result.draft?.status==='請假'){
  choice='請假';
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
   'aria-pressed':String(selected),disabled:saving,click:()=>{slot=session.id;select()}
  },el('span',{class:'training-slot-title'},el('strong',{text:session.slot||'訓練'})),
   el('span',{class:'training-slot-stop',text:'停練'}));
  return el('button',{
   type:'button',class:'training-slot'+(selected?' is-current':'')+(wide?' training-slot-wide':''),
   'aria-pressed':String(selected),disabled:saving,click:()=>{slot=session.id;select()}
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

// 第二十四批：近期訓練和登記合成一個區塊；出席按了就登記，請假才出現備註
function registrationDeadline(){
 if(!sessionsForDay(day).length)return '';
 return new Date(new Date(day.replaceAll('/','-')+'T00:00:00+08:00').getTime()-7200000).toLocaleString('zh-TW',{
  timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
}
function registrationPicked(session){
 const ok=data.bound.filter(k=>!session||currentRecord(session.id,k.id));
 registrationKids=registrationKids.filter(id=>ok.some(k=>k.id===id));
 // 從某個小孩的連結進來（player 已換成別人）就只選那個小孩
 if(!registrationKids.includes(player)&&ok.some(k=>k.id===player))registrationKids=[player];
 if(!registrationKids.length)registrationKids=[ok.some(k=>k.id===player)?player:(ok[0]?.id||player)];
 if(!registrationKids.includes(player))player=registrationKids[0];
 return data.bound.filter(k=>registrationKids.includes(k.id));
}
function registrationStatusOf(session,kid){
 const r=currentRecord(session.id,kid.id);
 return r?.late&&r.status==='請假'?'臨時請假':registrationState(session,r);
}
function registrationCountText(list){
 const n={};list.forEach(x=>{n[x]=(n[x]||0)+1});
 const names=Object.keys(n);
 return names.length===1&&list.length===1?names[0]:names.map(x=>(x==='尚未登記'?'未登記':x)+' '+n[x]).join('、');
}
function reg(){
 const session=current();
 const kids=session?registrationPicked(session):data.bound.filter(k=>k.id===player);
 const child=kids[0]||data.bound.find(p=>p.id===player);
 const familyMember=!!child&&(data.bound.length>1||data.family?.some(link=>link.playerId===child.id&&link.mode));
 const root=div(session?'registration-screen':'registration-screen registration-empty');
 const sessions=sessionsForDay(day);
 const saving=registrationSave?.model===data&&registrationSave.state==='saving';
 const datePicker=dateButtons();
 if(saving)for(const button of datePicker.querySelectorAll('button'))button.disabled=true;
 const deadline=registrationDeadline();
 const block=el('section',{class:'registration-schedule registration-block'},div('registration-schedule-heading',
  el('h2',{text:'近期訓練'}),deadline?el('span',{class:'deadline-note'},deadline+' 截止'):null),datePicker);
 root.append(block);
 if(!sessions.length){block.append(txt('目前沒有場次'));return root}
 // 兩個小孩狀態不同：有的狀態都亮，旁邊寫人數
 const all=session?data.bound.filter(k=>currentRecord(session.id,k.id)):[];
 const now=session?all.map(k=>registrationState(session,currentRecord(session.id,k.id))):[];
 block.append(el('p',{class:'training-status-note date-legend'},
  ...['尚未登記','出席','請假'].map(status=>{const n=now.filter(x=>x===status).length;
   return el('span',{class:'legend-item'+(n?' is-now':''),...(n?{'aria-current':'true'}:{})},dotFor(status),(status==='尚未登記'?'未登記':status)+(n&&all.length>1?' '+n:''))})),
  registrationSlotCards(sessions,familyMember,saving));
 // 第二十七批：教練在自己小孩的訓練登記裡，選到的那一場旁邊可以直接點名
 if(session&&session.status!=='取消'&&data.coach&&hasPerm('點名管理'))block.append(btn('點名：'+session.date.slice(5)+' '+session.slot,()=>showMemberPage('coach'),'full roll-call-go'));
 if(!session||!child)return root;
 if(session.status==='取消'){block.append(stopSessionCard(session));return root}
 const sessionLabel=session.date.slice(5)+' '+session.slot;
 const result=registrationSave?.model===data&&registrationSave.sessionId===session.id?registrationSave:null;
 const records=kids.map(k=>currentRecord(session.id,k.id));
 const lateLeave=!!(session.closed&&session.late&&records.every(Boolean));
 const blocked=(session.closed&&!lateLeave)||!records.every(Boolean);
 const states=kids.map(k=>registrationStatusOf(session,k));
 const same=new Set(records.map(r=>r?.status||'尚未登記'));
 const saved=same.size===1?[...same][0]:'';
 const names=kids.map(k=>k.name).join('、');
 const title=el('div',{class:'registration-title-row'},
  el('h2',{text:familyMember?'替 '+names+' 登記':'出席登記'}),
  el('span',{class:'registration-now',text:sessionLabel+'・'+registrationCountText(states)}));
 const picker=data.bound.length>1?el('div',{class:'player-strip registration-kids',role:'group','aria-label':'選擇要登記的小孩（可以都選）'},
  ...data.bound.map(p=>{const on=registrationKids.includes(p.id),can=!!currentRecord(session.id,p.id);
   return el('button',{type:'button',class:on?'selected':'','aria-pressed':String(on),disabled:saving||!can,text:p.name,
    click:()=>{if(on&&registrationKids.length===1)return;registrationKids=on?registrationKids.filter(x=>x!==p.id):[...registrationKids,p.id];
     player=registrationKids[0];choice='';note=kids.length===1&&!on?'':(currentRecord(session.id,registrationKids[0])?.note||'');render()}})})):null;
 let reason=null;
 if(data.admin&&!blocked){
  if(registrationReasonDraft?.model!==data||registrationReasonDraft.sessionId!==session.id)
   registrationReasonDraft={model:data,sessionId:session.id,value:''};
  const draft=registrationReasonDraft;
  reason=el('input',{type:'text',id:'registration-reason',maxlength:'200',value:draft.value,disabled:saving,
   placeholder:'簡短說明這次代登的原因',input:e=>{draft.value=e.target.value}});
 }
 // 第二十九批：按下去畫面馬上改好並顯示「已儲存」，背景一次把所有孩子送出去；沒存到就改回伺服器上的狀態並清楚提示
 const send=(status,leaveNote)=>{
  const model=data;
  const items=kids.map(k=>{const own=currentRecord(session.id,k.id)?.note||'';
   return {sessionId:session.id,playerId:k.id,status,note:leaveNote==null?own:(kids.length===1||leaveNote.trim()?leaveNote:own)}});
  const extra=reason?{reason:reason.value.trim()}:{};
  const before=items.map(it=>{const r=currentRecord(session.id,it.playerId);return r?{status:r.status,note:r.note,late:r.late}:null});
  items.forEach(it=>updateRegistrationRoster(model,it));
  const attempt={model,sessionId:session.id,playerIds:kids.map(k=>k.id),state:'saved',draft:{status,note:leaveNote??''},
   message:'✓ '+(familyMember?'已替 '+names+' 登記 ':'已登記 ')+sessionLabel+' '+status,short:'✓ 已登記'+status};
  registrationSave=attempt;choice='';if(reason)registrationReasonDraft=null;
  render();toast('✓ 已儲存','ok');
  registrationQueue=registrationQueue.then(async()=>{
   try{
    const res=await api('registerMany',{items,...extra},{keepalive:true});
    const bad=(Array.isArray(res)?res:[]).filter(r=>!r.ok);
    if(!Array.isArray(res)||bad.length)throw Error(Array.isArray(res)?bad.map(r=>(kids.find(k=>k.id===r.playerId)?.name||'')+(r.error?'（'+r.error+'）':'')).join('、'):'伺服器回應看不懂');
    if(data===model)saveStateCache(model);
   }catch(e){
    try{await reloadState()}
    catch{items.forEach((it,i)=>{const r=model.roster[it.sessionId]?.list.find(p=>p.id===it.playerId),b=before[i];
     if(r&&b){updateRegistrationRoster(model,{...it,status:b.status||'尚未登記',note:b.note||''});r.status=b.status;r.late=b.late}})}
    attempt.model=data;attempt.state='failed';attempt.short='沒有存到';
    attempt.message='沒有存到：'+(e.message||'請再試一次')+'。畫面已改回原本的狀態，請再按一次';
    toast('沒有存到，請再按一次','error');
    if(view==='register'){if(registrationSave===attempt)restoreRegistrationDraft();render()}
   }
  });
 };
 const stale=!!window.spartansStale;
 const leaveOpen=choice==='請假';
 const buttons=grid(2,
  btn('出席',()=>{choice='';send('出席',null)},(!leaveOpen&&saved==='出席')?'good':leaveOpen?'choice-dim':'',blocked||saving||lateLeave||stale),
  btn('請假',()=>{choice='請假';note=kids.length===1?(records[0]?.note||''):'';render()},(leaveOpen||saved==='請假')?'bad':'',blocked||saving||stale));
 let leaveBox=null;
 if(leaveOpen&&!blocked){
  const notes=el('textarea',{placeholder:kids.length>1?'個人備註（選填）：寫了會套用到 '+names+'，不寫就保留各自原本的備註':'個人備註（選填，僅本人及管理人員看得到）',
   maxlength:'200',disabled:saving,input:e=>{note=e.target.value}});
  notes.value=note;
  leaveBox=div('registration-leave',notes,
   btn(saving?'儲存中…':(result?.state==='failed'?'重試 · ':'')+'送出請假'+(kids.length>1?'（'+names+'）':''),()=>send('請假',note),'primary full',saving||stale),
   btn('先不要',()=>{choice='';render()},'link',saving));
  setTimeout(()=>notes.focus({preventScroll:true}),0);
 }
 const feedback=result?.message?el('p',{class:'registration-feedback '+(result.state==='saved'?'registration-saved':'registration-failed'),
  role:result.state==='failed'?'alert':'status',text:result.message}):null;
 const blockReason=lateLeave?'已過登記截止時間，只能臨時請假；臨時有事不能來請按「請假」。':session.closed?'已截止，請聯絡管理員':
  !records.every(Boolean)?'選到的小孩不能登記這個場次':'';
 block.append(el('div',{class:'registration-form'},title,picker,
  reason?el('label',{class:'registration-reason',for:'registration-reason'},el('span',{text:'代登記原因（選填）'}),reason):null,
  buttons,leaveBox,blockReason?div('hint',blockReason):null,feedback));
 const peek=registrationRosterPeek(session);
 if(peek)root.append(peek);
 return root;
}
