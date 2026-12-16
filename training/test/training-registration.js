const trainingIcons = {'長桿訓練':'🏒','短桿訓練':'🏑'};

// 訓練項目寫在第一行（長桿、短桿或自訂的短名稱），第二行以後是提醒
function isTrainingItemName(t){return Object.hasOwn(trainingIcons,t)||(!/^(請|提醒|注意|記得|提早|務必|集合|改到)/.test(t)&&Array.from(t).length<=8&&!/[，。、！？!?,.：:；;\s0-9]/.test(t))}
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
 return statePill(status,({出席:'已登記出席',請假:'已請假',尚未登記:'未登記'})[status]||status);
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


let trainingPanelScope, openTrainingRosterId='';
function restoreRegistrationDraft(){} // Shared navigation compatibility; each training panel holds its own draft.
function selectTrainingSession(id){slot=id;select()}
function trainingPanelState(){
 const scope=stgReadScope();
 if(trainingPanelScope?.model!==data||trainingPanelScope?.identity!==scope.identity||trainingPanelScope?.day!==scope.day){
  trainingPanelScope={model:data,identity:scope.identity,day:scope.day,dates:new Map(),drafts:new Map(),payments:new Set(),saving:null};
 }
 return trainingPanelScope;
}
function trainingEnded(session,now=Date.now()){
 const date=String(session.date||'').replaceAll('/','-');
 const range=String(session.time||'').match(/^\s*(\d{1,2})[:：]([0-5]\d)\s*[-‐‑–—~～至到]\s*(\d{1,2})[:：]([0-5]\d)\s*$/);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!range||Number(range[1])>23||Number(range[3])>23)return false;
 const [,startHour,startMin,endHour,endMin]=range;
 if(Number(endHour)*60+Number(endMin)<=Number(startHour)*60+Number(startMin))return false;
 const end=Date.parse(date+'T'+endHour.padStart(2,'0')+':'+endMin+':00+08:00');
 return Number.isFinite(end)&&now>=end;
}
function trainingOpenDefaults(sessions,now=Date.now()){
 return new Set(sessions.filter(s=>s.status!=='取消'&&!trainingEnded(s,now)).slice(0,2).map(s=>s.id));
}
function resetTrainingDateOnEntry(){trainingPanelState().dates.delete(day);}
function trainingPaymentLabel(session,child,fees){
 const rule=session.billing;
 if(rule?.kind==='free')return '不收費';
 const own=child?(fees?.charges||[]).filter(c=>c.playerId===child.id&&c.status!=='作廢'):[];
 const exact=own.filter(c=>c.sessionId===session.id);
 const series=rule?.kind==='series'?new Set((fees?.regs||[]).filter(r=>r.playerId===child?.id&&r.gameId===rule.courseId&&r.status==='已核准'&&r.feeId).map(r=>r.feeId)):new Set();
 const line=(c,prefix)=>['已繳','未繳'].includes(c.status)&&c.amount!=null&&c.amount!==''
  ?prefix+'｜'+c.status+' '+c.amount+' 元':prefix+'｜待確認';
 if(rule?.kind==='series'){
  const rows=own.filter(c=>series.has(c.id));
  return rows.length===1?line(rows[0],'系列費用'):'本堂不另收';
 }
 if(rule?.kind==='single')return exact.length===1?line(exact[0],'次繳'):'次繳｜待確認';
 if(rule?.kind==='regular'){
  const month=String(session.date||'').slice(0,7);
  const monthRows=own.filter(c=>c.period===month&&c.category==='訓練費'&&c.item===month+' 訓練費（月繳）');
  const train=exact.filter(c=>c.category!=='場地費'),venue=exact.filter(c=>c.category==='場地費');
  const out=[];
  if(monthRows.length||child?.trainingPlan==='月繳'){
   const monthBill=monthRows.length===1?monthRows[0]:null;
   out.push(monthBill?.status==='已繳'?'月費已繳':monthBill?.status==='未繳'&&monthBill.amount!=null&&monthBill.amount!==''?'月費未繳':'月費待確認');
  }
  if(train.length===1)out.push(line(train[0],'次繳'));
  else if(train.length>1||(!monthRows.length&&child?.trainingPlan==='次繳'))out.push('次繳｜待確認');
  if(venue.length===1)out.push(line(venue[0],'場地費'));
  else if(venue.length>1)out.push('場地費｜待確認');
  return out.join('／')||'繳費待確認';
 }
 return '收費待確認';
}
function trainingRosterPanel(session,open=false){
 const heading=el('summary',{class:'training-roster-summary',text:'回覆名單'});
 const contents=div('training-inline-roster-content');
 const list=el('details',{class:'training-inline-roster',...(open?{open:''}:{})},heading,contents);
 const sync=()=>{if(list.open&&!contents.childNodes.length)contents.append(roster(true,session));
  else if(!list.open)contents.replaceChildren()};
 list.addEventListener('toggle',()=>{if(list.isConnected)sync()});
 sync();
 return {list,heading};
}
function trainingSessionCard(session,state,openSet,fees){
 const child=data.bound.find(p=>p.id===player),record=child&&currentRecord(session.id,child.id);
 const {item,note:sessionNote}=trainingContent(session);
 const stopped=session.status==='取消',ended=trainingEnded(session);
 const bodyId='training-form-'+session.id;
 const body=el('div',{class:'training-session-body',id:bodyId});
 const summary=el('button',{type:'button',class:'training-session-toggle','aria-controls':bodyId,
  click:()=>{if(openSet.has(session.id))openSet.delete(session.id);else openSet.add(session.id);setOpen()}},
  el('span',{class:'training-session-main'},el('strong',{text:session.slot||'訓練'}),session.time?txt(session.time,'training-session-time'):null,
   !stopped&&item?trainingItemLine(item):null),
  !stopped&&session.location?registrationIconLine('📍',session.location,'training-location'):null,
  stopped?txt('停練','training-slot-stop'):null);
 const meta=div('training-session-meta',
  child&&!stopped?registrationAttendance(session,child):null,
  ended?txt('訓練已結束','training-slot-closed'):session.closed&&!stopped?txt('登記已截止','training-slot-closed'):null);
 const paymentKey=JSON.stringify([session.id,child?.id]);
 const paymentId='training-payment-'+session.id;
 const money=el('p',{class:'training-payment-info'});
 const paymentDetails=el('div',{class:'training-payment-details',id:paymentId},money);
 const paymentButton=el('button',{type:'button',class:'training-payment-button','aria-label':'繳費','aria-controls':paymentId,
  click:()=>{if(state.payments.has(paymentKey))state.payments.delete(paymentKey);else state.payments.add(paymentKey);setPayment()}},el('span',{class:'training-payment-badge',text:'繳費 ›'}));
 const setPayment=()=>{const expanded=state.payments.has(paymentKey);
  paymentButton.setAttribute('aria-expanded',String(expanded));paymentDetails.hidden=!expanded};
 const fillMoney=fees=>{const label=trainingPaymentLabel(session,child,fees);
  money.textContent=label;
 };
 const hasPayment=!stopped&&(!!child||!!session.billing);
 if(hasPayment){meta.append(paymentButton);setPayment();fillMoney(fees)}
 const reminder=!stopped&&sessionNote?el('details',{class:'training-reminder'},
  el('summary',{},el('span',{class:'training-reminder-text',text:'📢 提醒：'+sessionNote}))):null;
 const card=el('article',{class:'training-session-card'},summary,
  meta.childNodes.length?meta:null,hasPayment?paymentDetails:null,reminder,body);
 const setOpen=()=>{const expanded=openSet.has(session.id);
  summary.setAttribute('aria-expanded',String(expanded));body.hidden=!expanded;card.toggleAttribute('data-open',expanded)};
 setOpen();
 if(stopped){body.append(stopSessionCard(session));return {card};}
 if(!child){body.append(trainingRosterPanel(session,openTrainingRosterId===session.id).list);return {card,fillMoney}}
 const key=JSON.stringify([session.id,child.id]);
 if(!state.drafts.has(key))state.drafts.set(key,{choice:'',note:record?.note||'',reason:'',notesOpen:false,showRoster:false});
 const draft=state.drafts.get(key);
 const lateLeave=!!(session.closed&&session.late&&record);
 const blocked=ended||child.canRegister===false||(session.closed&&!lateLeave)||!record;
 const saving=!!state.saving;
 const status=draft.choice||(lateLeave&&record?.status!=='請假'?'':record?.status||'');
 const valid=['出席','請假'].includes(status)&&(!lateLeave||status==='請假');
 const allowed=ended||!!(record&&(['出席','請假'].includes(record.status)))||!blocked&&draft.showRoster||openTrainingRosterId===session.id||(data.admin||data.coach||data.staff);
 const rosterPanel=allowed?trainingRosterPanel(session,draft.showRoster||openTrainingRosterId===session.id):null;
 rosterPanel?.list.addEventListener('toggle',()=>{if(rosterPanel.list.isConnected)draft.showRoster=rosterPanel.list.open});
 const options=grid(2,...['出席','請假'].map(option=>btn(option,()=>{
  draft.choice=option;render();
  document.getElementById('training-choice-'+key+'-'+option)?.focus({preventScroll:true});
 },status===option?(option==='出席'?'good':'bad'):valid?'choice-dim':'',blocked||saving||(lateLeave&&option==='出席'))));
 Array.from(options.children).forEach((button,i)=>button.id='training-choice-'+key+'-'+['出席','請假'][i]);
 const notes=el('textarea',{placeholder:'個人備註（選填，僅本人及管理人員）',maxlength:'200',disabled:blocked||saving,
  input:e=>{draft.note=e.target.value}});notes.value=draft.note;
 const fold=el('details',{class:'registration-notes',...(draft.notesOpen?{open:''}:{})},el('summary',{text:'✏️ 個人備註'+(draft.note?'（已有）':'')}),notes);
 fold.addEventListener('toggle',()=>{if(fold.isConnected)draft.notesOpen=fold.open});
 const reason=data.admin&&!blocked?el('input',{type:'text',maxlength:'200',value:draft.reason,disabled:saving,placeholder:'簡短說明這次代登的原因',
  input:e=>{draft.reason=e.target.value}}):null;
 const blockReason=ended?'本場已結束，仍可查看回覆名單。':child.canRegister===false?'此球員僅供查看，不能代登記。':lateLeave?'已過截止，只能臨時請假。':session.closed?'已截止，請聯絡管理員':!record?'此球員無法登記這個場次':'';
 const feedback=draft.message?el('p',{class:'registration-feedback '+(draft.failed?'registration-failed':'registration-saved'),role:draft.failed?'alert':'status',text:draft.message}):null;
 const save=btn(state.saving===key?'儲存中…':draft.failed?'重試儲存':'確認'+(record?.status&&record.status!=='尚未登記'?'更新':'送出')+'登記',()=>run(async()=>{
  const model=data;
  if(trainingEnded(session)){render();msg('本場訓練已結束，無法再更新登記。',true);return}
  const payload={sessionId:session.id,playerId:child.id,status,note:draft.note,...(reason?{reason:draft.reason.trim()}: {})};
  state.saving=key;msg('');render();
  try{
   await api('register',payload);
  }catch(error){
   draft.failed=true;draft.message='無法確認已儲存，已保留本次填寫內容。'+(error.message?' '+error.message:'');
   state.saving=null;if(data===model&&view==='register')render();msg(draft.message,true);return;
  }
  updateRegistrationRoster(model,payload);
  state.saving=null;
  Object.assign(draft,{failed:false,message:'✓ 已登記'+status,showRoster:true,reason:'',choice:''});
  if(data!==model||view!=='register'||day!==session.date||player!==child.id)return;
  openSet.add(session.id);
  openTrainingRosterId='';
  render();
  const target=document.getElementById('training-roster-'+session.id);
  requestAnimationFrame(()=>{if(!target?.isConnected)return;
   showBars();
   const offset=document.querySelector('.team-header')?.offsetHeight||0;
   target.style.setProperty('--training-sticky-offset',(offset+10)+'px');
   target.querySelector('summary')?.focus({preventScroll:true});
   target.scrollIntoView?.({block:'start',behavior:'auto'});
  });
 }),'primary full',saving||blocked||!valid||!!window.spartansStale);
 body.append(el('section',{class:'registration-form'},options,fold,
  reason?el('label',{class:'registration-reason'},el('span',{text:'代登記原因（選填）'}),reason):null,
  blockReason?div('hint',blockReason):null,feedback,save));
 if(rosterPanel){rosterPanel.list.id='training-roster-'+session.id;body.append(rosterPanel.list)}
 return {card,fillMoney};
}
function reg(){
 const state=trainingPanelState(),sessions=sessionsForDay(day);
 const root=div('registration-screen training-progressive');
 const datePicker=dateButtons();
 if(state.saving)for(const b of datePicker.querySelectorAll('button'))b.disabled=true;
 const deadline=sessions.length?new Date(new Date(day.replaceAll('/','-')+'T00:00:00+08:00').getTime()-7200000):null;
 const dateTime=deadline?.toLocaleString('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const schedule=el('section',{class:'registration-schedule'},div('registration-schedule-heading',el('h2',{text:'近期訓練'}),
  dateTime?el('span',{class:'deadline-note'},dateTime+' 截止'):null),datePicker);
 const picker=data.bound.length>1?el('div',{class:'player-strip',role:'group','aria-label':'選擇代登記對象'},
  ...data.bound.map(p=>el('button',{type:'button',class:p.id===player?'selected':'',
  'aria-pressed':String(p.id===player),disabled:!!state.saving,text:p.name,click:()=>{player=p.id;render()}}))):null;
 if(picker)schedule.append(picker);
 if(hasPerm('場次管理'))schedule.append(btn('管理場次',()=>openAdminCenter('場次管理')));
 root.append(schedule);
 if(!sessions.length){root.append(txt('目前沒有場次'));return root}
 if(!state.dates.has(day))state.dates.set(day,trainingOpenDefaults(sessions));
 const openSet=state.dates.get(day);
 if(openTrainingRosterId&&sessions.some(s=>s.id===openTrainingRosterId))openSet.add(openTrainingRosterId);
 const feeScope=stgReadScope(),cached=stgCached('feeMine');
 const cards=sessions.map(s=>trainingSessionCard(s,state,openSet,cached?.value));
 root.append(div('training-session-list',...cards.map(c=>c.card)));
 if(data.bound.length&&(!cached||Date.now()-cached.time>=15000)){
  stgLoad('feeMine').then(({value})=>{
   if(root.isConnected&&stgReadScope()===feeScope)cards.forEach(c=>c.fillMoney?.(value));
  }).catch(error=>{
   if(root.isConnected&&stgAuthorizedError(error))cards.forEach(c=>c.fillMoney?.(null));
  });
 }
 return root;
}
