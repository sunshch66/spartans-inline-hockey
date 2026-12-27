const rosterFilters=[
 ['','全部'],
 ['出席','登記出席','attend'],
 ['請假','已請假','leave'],
 ['尚未登記','尚未登記','pending']
];
let rosterFilter='';
// 舊資料維持相容鍵；呈現名稱由 rosterDisplayCategory 決定。
function catName(c){return c==='外隊合訓'?'合訓球員':c}
function rosterDisplayCategory(p){
 return rosterKindLabel(rosterDisplayKind(typeof playerInfo==='function'?playerInfo(p):p));
}
function todayTaipei(){return new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Taipei'}).replaceAll('-','/')}
// 第三十九批：場次結束了沒有（過了結束時間才算，例如 09:00-12:00 的早上場，12:00 後才進歷史）；沒寫結束時間就算到當天結束
function sessionEndMs(s){
 const d=String(s&&s.date||'').replaceAll('/','-'),m=String(s&&s.time||'').match(/(\d{1,2}):(\d{2})\s*[-–—~～－至]\s*(\d{1,2}):(\d{2})/);
 const t=Date.parse(d+'T'+(m?String(Math.min(+m[3],23)).padStart(2,'0')+':'+(+m[3]>=24?'59':m[4]):'23:59')+':00+08:00');
 return Number.isFinite(t)?t+(m?0:60000):0;
}
function sessionEnded(s){const t=sessionEndMs(s);return !!t&&Date.now()>=t}
const plannedOrder={出席:0,請假:1,尚未登記:2};
function lineShareLink(text,label='分享到 LINE'){
 return el('a',{class:'button-link line-share',href:'https://line.me/R/share?text='+encodeURIComponent(text),target:'_blank',rel:'noopener',text:label});
}
let rosterCheckIn=null;
// 第十六批：停練場次只顯示說明，不列名單（第十九批：原因單獨一行、深色字）
const STOP_NOTE='已經登記的不用另外請假，這場不收費。';
function stopSessionCard(session){
 const d=String(session.date||'').replaceAll('-','/');
 const w='日一二三四五六'[new Date(d.replaceAll('/','-')+'T12:00:00+08:00').getUTCDay()]||'';
 return div('stop-card',el('strong',{text:'停練'}),
  el('p',{text:d.slice(5)+(w?'（'+w+'）':'')+' '+session.slot+'這場停練。'}),
  session.reason?el('p',{class:'stop-reason',text:'原因：'+session.reason}):null,
  el('p',{class:'stop-note',text:STOP_NOTE}));
}

function attendanceStart(session){
 const time=(session.time||'').match(/^([0-2]\d:[0-5]\d)/)?.[1]||'';
 return {time,started:!!(time&&Date.parse(session.date.replaceAll('/','-')+'T'+time+':00+08:00')<=Date.now())};
}

const rosterHeader=document.querySelector('header');
if(rosterHeader&&typeof ResizeObserver==='function'){
 new ResizeObserver(()=>{
  document.documentElement.style.setProperty('--roster-header-height',rosterHeader.offsetHeight+'px');
 }).observe(rosterHeader);
}

function rosterCheckInSummary(records){
 if(!records.length||!records.some(p=>p.actual))return txt('尚未完成現場點名','muted');
 const choices=[['實到','實到'],['遲到','遲到'],['缺席','缺席'],['請假','現場請假'],['','未點名']];
 return el('ul',{class:'roster-counts'},...choices.map(([value,label])=>
  el('li',{text:label+' '+records.filter(p=>(p.actual||'')===value).length+' 人'})));
}

function rosterCheckInSection(session){
 const {started}=attendanceStart(session);
 if(session.status==='取消')return null;
 if(!started)return div('roster-check-in',el('h3',{text:'出缺狀況'}),txt('場次開始後可查看現場點名','muted'));
 const result=rosterCheckIn?.id===session.id?rosterCheckIn:null;
 const feedback=el('p',{class:'muted',role:'status'});
 const load=btn('載入現場點名',()=>run(async()=>{
  feedback.textContent='載入現場點名中…';
  load.disabled=true;
  try{
   const progress=await api('attendanceView',{sessionId:session.id,includeProgress:true});
   if(view==='roster'&&slot===session.id){
    rosterCheckIn={id:session.id,...progress};
    render();
   }
  }catch(error){
   feedback.textContent='載入失敗：'+error.message+'。可重新載入。';
  }finally{load.disabled=false}
 }));
 return div('roster-check-in',el('h3',{text:'出缺狀況'}),
  result?div('',txt(result.finalized?'本場點名已確認':'待管理員確認','muted'),
   result.records.length?rosterCheckInSummary(result.records):txt('本場沒有應點球員','muted')):div('',load,feedback));
}

function roster(){
 const staff=!data.parentView&&(data.admin||data.coach||!!data.staff);
 const selectedFilter=staff?rosterFilter:'';
 const title='出席名單';
 // 第十四批：當天 2 場、3 場就平分撐滿一整列；只有 1 場不用選，整排拿掉
 const browse=!staff&&data.bound.length>0;
 if(browse)regEnsureAhead();
 const daySessions=browse?regSessionsForDay(day).filter(s=>regVisibleOnSchedule(s)||(s.status!=='取消'&&s.id===slot)):sessionsForDay(day);
 if(daySessions.length===1&&slot!==daySessions[0].id)slot=daySessions[0].id;
 const slotRow=daySessions.length>1?grid(Math.min(daySessions.length,3),...daySessions.map(s=>{
  const c=(browse?regRosterOf(s.id):data.roster[s.id])?.counts;
  // 第十六批：停練的場次留著，灰色只寫「停練」
  return el('button',{type:'button',class:'slot-button'+(s.id===slot?' selected':'')+(s.status==='取消'?' is-stopped':''),
   'aria-pressed':String(s.id===slot),click:()=>{slot=s.id;render()}},
   el('span',{text:s.slot}),
   s.status==='取消'?el('small',{class:'slot-count',text:'停練'}):
   c?el('small',{class:'slot-count',text:'出席 '+((c.attend||0)+(c.trial||0))+' 人'}):null)})):null;
 slotRow?.classList.add('roster-slots');
 const today=browse?el('button',{type:'button',class:'r38-today',hidden:true,'aria-label':'回到最早一個近期場次'},'回近期'):null;
 const root=sec(title,browse?regDateStrip(false,today,true):dateButtons(!staff),slotRow);
 if(browse){
  root.classList.add('roster-browse','r31');
  const heading=root.querySelector('h2');
  if(heading){const row=div('r38-head-left');heading.replaceWith(row);row.append(heading,today)}
 }
 let session=browse?regCurrent():current();
 if(browse&&session?.status==='取消'&&!regVisibleOnSchedule(session)){
  session=daySessions[0]||null;
  if(session)slot=session.id;
 }
 const record=staff?data.roster[slot]:regRosterOf(slot);
 if(!session)return root;
 if(session.status==='取消'){root.append(stopSessionCard(session));return root}
 const {item,note:sessionNote}=trainingContent(session);
 root.append(div('roster-session',item?trainingItemLine(item):null,
  session.time?registrationIconLine('🕒',session.time,'training-time'):null));
 if(!record){
  root.append(txt('目前沒有可顯示的登記名單','muted'));
  return root;
 }
 if(sessionNote)root.append(el('p',{class:'muted training-note training-icon-line'},registrationMetaIcon('📢'),txt(sessionNote)));
 // 球員與家長：與訓練登記共用同一份事前登記名單。
 if(!staff){root.append(registrationRosterPeek(session));return root}
 const counts=record.counts;
 const total=counts.attend+counts.leave+counts.pending;
 const countLabel=(label,key)=>label+(key?' '+counts[key]+' 人':data.admin?' '+total+' 人':'');
 // 第十一批：一般成員不再顯示上方人數小標籤，人數只在下面分組標題出現一次
 root.append(el('h3',{text:'事前登記'}));
 if(staff)root.append(el('div',{class:'roster-filter-grid',role:'group','aria-label':'篩選事前登記'},
    ...rosterFilters.map(([value,label,key])=>el('button',{
     type:'button',class:value===selectedFilter?'selected':'','aria-pressed':String(value===selectedFilter),
     click:()=>{
      rosterFilter=value;
      render();
      document.querySelector('.roster-filter-grid button[aria-pressed="true"]')?.focus({preventScroll:true});
      // 第二十二批：點「尚未登記」等篩選，展開的名單（正式球員那排）自動捲到畫面最上面
      const first=value&&document.querySelector('main .roster-short');
      if(first)scrollToTopOf(first);
     }
    },value?dotFor(value):null,countLabel(label,key)))));
 if(staff){
  const waiting=record.list.filter(p=>p.category!=='臨時試訓'&&(p.status||'尚未登記')==='尚未登記'&&!(typeof regRemindSkip==='function'&&regRemindSkip(p)));
  const copyNote=el('p',{class:'muted',role:'status'});
  const unregisteredText=()=>{
   const deadline=new Date(new Date(session.date.replaceAll('/','-')+'T00:00:00+08:00').getTime()-60000)
    .toLocaleString('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
   return session.date.slice(5)+' '+session.slot+'訓練，還沒登記的有 '+waiting.length+' 位：\n'+
    orderPlayers(waiting).map(p=>(p.number?p.number+' ':'')+p.name).join('、')+
    '\n請在 '+deadline+' 前到 LINE 選單「訓練登記」回覆出席或請假，謝謝！';
  };
  if(waiting.length)root.append(div('roster-copy',btn('📋 複製未登記名單（'+waiting.length+' 人）',async()=>{
   const text=unregisteredText();
   try{await navigator.clipboard.writeText(text);copyNote.textContent='已複製，可以直接貼到 LINE 群組。'}
   catch{const box=el('textarea',{class:'roster-copy-text',readonly:''});box.value=text;
    copyNote.replaceChildren('無法自動複製，請長按下面文字複製：',box);box.select()}
  },'full'),lineShareLink(unregisteredText()),copyNote));
 }
 if(staff&&record.counts.trial)root.append(el('p',{class:'muted',text:'另有 '+record.counts.trial+' 位試訓球員登記出席'}));
 const list=record.list.filter(p=>!selectedFilter||
  (p.category!=='臨時試訓'&&(p.status||'尚未登記')===selectedFilter));
 if(!list.length)root.append(el('p',{class:'muted',text:selectedFilter?'此場次沒有符合篩選的球員':'目前沒有可顯示的球員'}));
 // 2026-12-26 Brian：訓練登記的出席名單改成點名確認後那種短名單（一列四個名字），一人一列只留在點名頁
 const shortBody=div('reg-roster-body r37-roster roster-short');
 const shortGroup=(value,label,members)=>{
  const cls='r37-group is-'+({出席:'yes',請假:'no',尚未登記:'pending'}[value]||'pending');
  const title=[value?dotFor(value):null,label+' '+members.length+' 人',value==='請假'&&members.some(p=>p.late)?el('small',{class:'r39-late-note',text:'橘色＝臨時請假'}):null];
  shortBody.append(el('details',{class:cls,open:''},el('summary',{},...title),el('div',{class:'r37-names'},...orderPlayers(members).map(p=>
   el('span',{class:'r37-name'+(staff&&p.category==='臨時試訓'?' is-trial':'')+(value==='請假'&&p.late?' is-late':''),...(value==='請假'&&p.late?{title:'臨時請假'}:{})},
    el('span',{class:'r37-name-pair'},el('b',{class:'r127-number',text:String(p.number??'').trim()?'#'+String(p.number).trim():'','aria-hidden':String(p.number??'').trim()?null:'true'}),el('span',{class:'r37-player-text'+(String(p.name||'').trim().length>4?' is-long':''),text:String(p.name||'').trim()})))))));
 };
 if(!selectedFilter){
  for(const [value,label] of [rosterFilters[1],rosterFilters[2],rosterFilters[3]]){
   const members=list.filter(p=>(p.status||'尚未登記')===value);
   if(members.length)shortGroup(value,label,members);
  }
  const other=list.filter(p=>p.status&&!rosterFilters.some(([value])=>value===p.status));
  if(other.length)shortGroup('','其他登記狀態',other);
 }else if(list.length)shortGroup(selectedFilter,rosterFilters.find(([v])=>v===selectedFilter)?.[1]||selectedFilter,list);
 if(shortBody.children.length)root.append(shortBody);
 const checkIn=staff?rosterCheckInSection(session):null;
 if(checkIn)root.append(checkIn);
 return root;
}

const attendanceChoices=['實到','遲到','請假','缺席'];

// 第三十九批：只有管理員能確認本場點名；教練存了就是「待管理員確認」。管理員 7 天內可以補確認，前幾天的場次另外載入
let attendanceRecent=null;
const attendanceFoldStates=new Map();
function attendancePastSessions(){
 if(!data.admin)return [];
 if(attendanceRecent?.model!==data){
  attendanceRecent={model:data,list:[],loading:true};
  const mine=attendanceRecent;
  api('attendanceRecent').then(list=>{mine.list=Array.isArray(list)?list:[];mine.loading=false;if(attendanceRecent===mine&&view==='attendance-admin')(mine.refresh||render)()})
   .catch(()=>{mine.loading=false});
 }
 return attendanceRecent.list;
}
function staffAttendance(manage=true){
 if(!canManageAttendance())return sec('點名管理',txt('僅有點名管理權限的管理員可以使用。','muted'));
 manage=true;const title='點名管理';
 const past=manage?attendancePastSessions():[];
 const reviewTag=s=>s.review==='已確認'?'（已確認）':s.marked?'（待管理員確認）':'（未點名）';
 const scope=null;
 const allSessions=[...past,...data.sessions.filter(s=>!past.some(x=>x.id===s.id))].filter(s=>!scope||scope.has(s.id));
 const choices=allSessions.map(s=>[s.id,s.date+' '+s.slot+(past.includes(s)?reviewTag(s):'')]);
 const selected=dropdown('選擇場次',choices,slot);
 const content=div('');
 // 2026-12-26 Brian：拿掉「載入本場名單」，選了場次就自動帶出名單
 const loadButton={disabled:false};
 const selectInput=selected.node.querySelector('select');
 selectInput.classList.add('attendance-session-select');
 selected.node.classList.add('attendance-session-field');
 if(typeof attendanceWant==='string'&&attendanceWant&&selected.get()===attendanceWant)attendanceWant='';
 const root=div('staff-attendance',sec(title,fold('使用說明',txt('選擇場次後自動帶入名單；開訓後由管理員點名並確認實際教練，7 天內可確認或修正。次繳球員實到、遲到才收費；已收付款須依帳務保護規則更正。','module-help')),selected.node),content);
 // 前幾天的場次晚一點才載入：只補下拉選單，不重畫，正在點的名單和未存的勾選都保留
 if(manage&&attendanceRecent)attendanceRecent.refresh=()=>{
  if(!root.isConnected||!choices.length){render();return}
  const cur=selectInput.value;
  attendanceRecent.list.slice().reverse().forEach(s=>{
   past.push(s);
   const label=s.date+' '+s.slot+reviewTag(s);
   const i=allSessions.findIndex(x=>x.id===s.id);
   if(i>=0){allSessions[i]=s;const o=[...selectInput.options].find(o=>o.value===s.id);if(o)o.textContent=label}
   else{allSessions.unshift(s);selectInput.insertBefore(new Option(label,s.id),selectInput.firstChild)}
  });
  // 從歷史訓練按「開啟點名」：前幾天的場次晚一點才進選單，進來了就幫忙選好並帶出名單
  if(typeof attendanceWant==='string'&&attendanceWant&&[...selectInput.options].some(o=>o.value===attendanceWant)){
   const want=attendanceWant;attendanceWant='';
   if(cur!==want){selectInput.value=want;selectInput.dispatchEvent(new Event('change',{bubbles:true}));return}
  }
  selectInput.value=cur;
 };
 function lockControls(locked){
  loadButton.disabled=locked;
  selectInput.disabled=locked;
 }
 if(!choices.length){
  loadButton.disabled=true;
  content.append(txt('目前沒有場次','muted'));
  return root;
 }
 function load(){
  const sid=selected.get();
  const session=allSessions.find(s=>s.id===sid);
  return run(async()=>{
   msg('');
   lockControls(true);
   content.replaceChildren(el('p',{class:'muted',role:'status',text:'正在載入場次名單…'}));
   try{
    if(!session)throw Error('請先選擇場次');
    if(session.status==='取消'){
     content.replaceChildren(stopSessionCard(session));
     return;
    }
    const result=await api('attendanceView',{sessionId:sid,includeProgress:true});
    if(root.isConnected&&selected.get()===sid)showSession(session,result);
   }catch(error){
    if(root.isConnected)content.replaceChildren(el('p',{class:'muted',role:'alert',
     text:'載入名單失敗：'+error.message}),btn('重新載入名單',load,'full'));
   }finally{lockControls(false)}
  });
 }
  function showSession(session,res,unlocked=false,priorMarks=null,priorActual=null,correction=null){
  let {records,finalized,started,startTime,review,canConfirm,canDraft,reviewOnly,waitingForCoach}=res||{};
  records=records||[];
  const start=attendanceStart(session);
  const hasStarted=started??start.started;
  if(hasStarted&&!correction){
   session.review=finalized?'已確認':(review||'');
   session.marked=records.filter(p=>p.actual).length;
   const opt=[...selectInput.options].find(o=>o.value===session.id);
   if(opt)opt.textContent=session.date+' '+session.slot+reviewTag(session);
  }
  const time=startTime??start.time;
  const changes=new Map();
  if(priorMarks&&priorActual)for(const p of records)if(priorActual.has(p.id)&&priorActual.get(p.id)===(p.actual||'')&&priorMarks.has(p.id))changes.set(p.id,priorMarks.get(p.id));
  const statusOf=p=>changes.get(p.id)||p.actual;
  const pending=()=>records.reduce((n,p)=>n+Number(!statusOf(p)),0);
  const summary=div('checkin-compact-counts');
  const progress=el('p',{role:'status',class:'checkin-progress'});
  const badge=el('span',{class:'checkin-pending-badge'});
  const list=div('');
  // 2026-12-25 Brian：拿掉「只看缺席」和搜尋；確認後縮成短名單，按「修改點名」才展開
  const search=null;
  {const rank=new Map(orderPlayers(records).map((p,i)=>[p,i]));records=[...records].sort((a,b)=>(plannedOrder[a.planned||'尚未登記']??3)-(plannedOrder[b.planned||'尚未登記']??3)||rank.get(a)-rank.get(b));}
  const sessionCoach=String(res?.actualCoach||'').trim().slice(0,12);
  const coachV1=res?.coachConfirmationV1===true;
  const coachRecorded=res?.coachRecorded===true;
  const presetCoach=sessionCoach||(coachRecorded?'__attendance_no_coach':String(session.coach||session.coaching?.actualName||session.coaching?.plannedName||'').trim());
  const coachField=coachV1?sessionCoachField58(presetCoach,true):null;
  if(correction&&coachField)coachField.node.querySelectorAll("select,input,button").forEach(e=>e.disabled=true);
  const parseCoach=field=>{const p=field?.peek();return p==='__attendance_no_coach'?'':typeof p==='string'&&p.trim()&&[...p.trim()].length<=12?p.trim():null};
  let approvedCoach=parseCoach(coachField),coachDraftOpen=false;
  const pickedCoach=()=>saved?approvedCoach:parseCoach(coachField);
  const coachChanged=()=>pickedCoach()!==null&&(pickedCoach()!==sessionCoach||!coachRecorded);
  const admin=!!data.admin;
  const confirmAllowed=canConfirm??admin;
  const draftAllowed=canDraft??true;
  const lastDay=admin?new Date(Date.parse(session.date.replaceAll('/','-')+'T12:00:00Z')+7*86400000).toISOString().slice(0,10).replaceAll('-','/'):session.date;
  const expired=todayTaipei()>lastDay;
  const canEdit0=hasStarted&&!expired&&(admin||!finalized)&&(draftAllowed||confirmAllowed);
  // 點名鎖定：存過的場次打開時先鎖住，按「修改點名」才能改，避免滑動時誤按影響費用
  const saved=!!finalized||review==='草稿'||records.some(p=>p.actual);
  const locked=canEdit0&&saved&&!unlocked;
  const canEdit=canEdit0&&!locked;
  const unlockBtn=locked?btn('修改點名',()=>{
   if(root.isConnected&&selected.get()===session.id)showSession(session,res,true);
  },'checkin-unlock full'):null;
  const stillHere=()=>root.isConnected&&selected.get()===session.id&&!content.inert;
  const onlyAbsent=false;
  const short=!!finalized&&!unlocked;
  const fillAll=canEdit?btn('一鍵帶入未點名',()=>run(async()=>{
   const count=pending();if(!count)return;
   if(saved&&!await askConfirm('確定帶入尚未點名的 '+count+' 人？不變更已點名狀態。',{ok:'確認',cancel:'取消'}))return;
   if(!stillHere())return;
   for(const p of records)if(!statusOf(p))changes.set(p.id,p.planned==='請假'?'請假':p.planned==='出席'?'實到':'缺席');
   drawPlayers();updateProgress();
  }),'checkin-fill full'):null;
  const fillHelp=canEdit?el('p',{class:'module-help',text:'依登記帶入實到、請假、缺席；遲到者再調整。'}):null;
  const save=btn(admin&&finalized?'儲存修正':'儲存已點名',()=>commit(finalized?'confirm':'draft'),'primary full',true);
  const confirm=confirmAllowed&&canEdit0&&!finalized?btn('確認本場點名',()=>commit('confirm'),'primary full',true):null;
  const waiting=!finalized&&(review==='草稿'||records.some(p=>p.actual));
  function updateProgress(){
   const left=pending();
   progress.textContent=waitingForCoach&&hasStarted?'點名權限尚未更新，請重新載入。':!records.length?'本場沒有應點球員':expired&&hasStarted?(finalized?'本場點名已確認，已過可修改的期限':'已過可點名的期限，點名已鎖定'):!hasStarted
    ?(time?'本場 '+time+' 開始，目前可查看名單，開訓後可儲存點名。':'本場未設定有效開始時間，目前可查看名單。')
    :locked?(finalized?'本場點名已確認，已鎖定；要改請按「修改點名」':'本場點名已存好，已鎖定；要改請按「修改點名」'+(confirm&&!left?'，或直接按「確認本場點名」':''))
    :finalized?'本場點名已確認':left?'還有 '+left+' 人待點名':admin?'本場已點齊，請按「確認本場點名」':waiting&&!changes.size?'已存好，待管理員確認':'本場已點齊，按「儲存已點名」後交給管理員確認';
   badge.textContent=finalized?'已確認':hasStarted&&left>0?'待點名 '+left+' 人':'';
   badge.hidden=!badge.textContent;
   progress.hidden=hasStarted&&!finalized&&left>0&&!locked&&!expired&&!waitingForCoach;
   if(hasStarted&&records.some(p=>statusOf(p)))summary.replaceChildren(...['實到','遲到','請假','缺席'].map(st=>el('span',{text:st+' '+records.filter(p=>statusOf(p)===st).length})));else summary.replaceChildren();
   save.disabled=coachDraftOpen||(!changes.size&&!(finalized&&coachChanged()))||(finalized&&pickedCoach()===null);
   if(confirm)confirm.disabled=coachDraftOpen||left>0||!records.length||pickedCoach()===null||!coachV1;
  }
  function drawPlayers(){
   const query=search?.value.trim().toLowerCase()||'';
   const matches=records.filter(p=>(!onlyAbsent||statusOf(p)==='缺席')&&(!query||String(p.name).toLowerCase().includes(query)||String(p.number||'').includes(query)));
   list.replaceChildren(...matches.map(p=>{
    const buttons=attendanceChoices.map((status,i)=>el('button',{type:'button',text:status,disabled:!canEdit,
     class:'checkin-choice tone-'+['attend','late','leave','absent'][i]+(statusOf(p)===status?' selected':''),'aria-pressed':String(statusOf(p)===status),
     click:()=>run(async()=>{
      const before=statusOf(p)||'';if(!canEdit||before===status||!stillHere())return;
      if(saved&&!await askConfirm('確定修改點名？\n'+p.name+'\n原本：'+(before||'未點名')+'\n變更：'+status,{ok:'確認',cancel:'取消'}))return;
      if(!stillHere()||(statusOf(p)||'')!==before)return;
      if(status===p.actual)changes.delete(p.id);else changes.set(p.id,status);
      buttons.forEach((b,j)=>{b.classList.toggle('selected',j===i);b.setAttribute('aria-pressed',String(j===i))});
      updateProgress();
     })}));
    return div('card checkin-player'+(statusOf(p)?'':' checkin-pending'),el('strong',{text:(String(p.number??'').trim()?'#'+String(p.number).trim().replace(/^#/,'')+' ':'')+p.name}),
     el('span',{class:'checkin-planned'},dotFor(p.planned||'尚未登記'),'事前：'+(p.planned==='尚未登記'||!p.planned?'未登記':p.planned)),
     hasStarted?grid(4,...buttons):null);
   }));
   if(records.length&&!matches.length)list.append(txt(onlyAbsent?'目前沒有缺席的人 ✓':'沒有符合的球員','muted'));
   // 這堂的上課教練：排最下面、標「教練」，不用點名，不算缺席
  }
  function commit(mode){
   return run(async()=>{
    const items=records.filter(p=>mode==='confirm'||changes.has(p.id))
     .map(p=>({id:p.id,status:statusOf(p),previous:p.actual||''}));
    if(!root.isConnected||content.inert||selected.get()!==session.id||!(mode==='confirm'?confirmAllowed&&canEdit0:draftAllowed&&!reviewOnly&&canEdit)||(!items.length&&mode!=='confirm'))return;
    if(coachDraftOpen||mode==='confirm'&&(pending()||!records.length||!coachV1||pickedCoach()===null))return;
    if(mode==='confirm'){
     const coach=pickedCoach()||'本場無上課教練';
     const detail=finalized?'本場異動 '+changes.size+' 人'+(coachChanged()?'，含實際教練更正':'')+'。可能影響本場費用，已收付仍受保護。':'名單 '+records.length+' 人，教練：'+coach+'。將依本場點名產生相關費用。';
     if(!await askConfirm((finalized?'確定儲存修正？':'確定本場點名？')+'\n'+detail,{ok:'確認',cancel:'取消'}))return;
     if(!stillHere()||coachDraftOpen)return;
    }
    lockControls(true);
    content.inert=true;
    try{
     let receipt, feeNotice, coachFeeWarning;
     try {
      const chosen=pickedCoach();
      if(mode==='confirm'&&!saved)coachField?.get();
      if(mode==='confirm'&&!correction&&coachChanged()){
       const before=new Map(records.map(p=>[p.id,p.actual||'']));const marks=new Map(changes);
       const coachReceipt=await api('sessionCoachSave',{sessionId:session.id,coach:chosen,expectedCoach:sessionCoach,fromAttendance:true,coachCorrectionV1:true,includeAttendanceProgress:true});
       if(coachReceipt?.requiresCoachReconfirm===true){
        const proposed=coachReceipt.progress;
        if(coachReceipt.sessionId!==session.id||coachReceipt.coach!==chosen||coachReceipt.expectedCoach!==sessionCoach||typeof coachReceipt.correctionToken!=='string'||!coachReceipt.correctionToken||proposed?.coachConfirmationV1!==true||proposed.actualCoach!==chosen||!Array.isArray(proposed.records))throw Error('名冊更正預覽未能確認');
        if(root.isConnected&&selected.get()===session.id){showSession(session,proposed,true,marks,before,{token:coachReceipt.correctionToken,before:sessionCoach});msg('請核對異動球員後確認本場，尚未更動正式資料。');}
        return;
       }
       if(coachReceipt?.saved!==true||coachReceipt.sessionId!==session.id||coachReceipt.coach!==chosen)throw Error('上課教練更新未能確認');
       session.coach=chosen;sessionCoachPatch58(session.id,chosen);
       const feeWarning=coachFeeWarning=coachFeeWarning58(coachReceipt);
       const supplied=coachReceipt.progress;
       const fresh=supplied?.coachConfirmationV1===true&&supplied.actualCoach===chosen&&Array.isArray(supplied.records)?supplied:await api('attendanceView',{sessionId:session.id,includeProgress:true});
       if(fresh?.coachConfirmationV1!==true||fresh.actualCoach!==chosen||!Array.isArray(fresh.records))throw Error('上課教練或名單已變更');
       const same=fresh.records.length===records.length&&new Set(fresh.records.map(p=>p.id)).size===records.length&&fresh.records.every(p=>before.has(p.id)&&before.get(p.id)===(p.actual||''));
       if(!same||feeWarning){
        if(root.isConnected&&selected.get()===session.id){showSession(session,fresh,true,marks,before);if(feeWarning)content.prepend(el('p',{role:'alert',text:feeWarning}));msg(feeWarning||'已更新實際教練與名單；請核對異動球員後確認點名。',!!feeWarning);}
        return;
       }
      }
      receipt=await api('attendanceSave',{sessionId:session.id,mode,items,includeSavedProgress:true,...(mode==='confirm'?{includeBillingHint:true,expectedAttendanceCoach:chosen,...(correction?{coachCorrectionToken:correction.token,coachCorrectionBefore:correction.before}:{})}:{})});
      feeNotice=attendanceReceiptNotice_(mode,receipt);
      if(correction){session.coach=chosen;sessionCoachPatch58(session.id,chosen);}
     } catch(error) {
      // A timeout or incomplete response can occur after the write. Do not
      // expose the same editable draft until the current roster is reloaded.
      const note=(coachFeeWarning?coachFeeWarning+' 本次點名尚未送出；名單更新失敗，請重新載入。':'點名結果未能確認，請重新載入名單再核對，不要重送。')+(error?.message?' '+error.message:'');
      if(root.isConnected&&selected.get()===session.id){
       content.replaceChildren(el('p',{role:'alert',text:note}),btn('重新載入名單',load,'full'));
       msg(note);
      }
      return;
     }
     rosterCheckIn=null;
     if(typeof feeLockCache!=='undefined')feeLockCache=null;
     const okText=mode==='confirm'?'本場點名已確認':admin?'已儲存本次點名':'已儲存，待管理員確認';

     const success=okText+(feeNotice==='needs_review'?'；費用未完整同步，請核對帳務，不必重送點名。':
      feeNotice==='unverified'?'；費用同步未能確認，請先核對帳務，不必重送點名。':'');
     try{
      let updated=confirmedAttendanceProgress_(receipt,session.id,mode,records,items);
      if(mode==='confirm'&&updated&&(!updated.coachConfirmationV1||!updated.coachRecorded||updated.actualCoach!==pickedCoach()))updated=null;
      if(!updated)updated=await api('attendanceView',{sessionId:session.id,includeProgress:true});
      if(root.isConnected&&selected.get()===session.id){
       showSession(session,updated);
       if(feeNotice==='needs_review'||feeNotice==='unverified')content.prepend(el('p',{role:'status',text:success}));
      }
      msg(success);
     }catch{
      const note=feeNotice==='needs_review'||feeNotice==='unverified'?success+' 名單更新失敗，可重新載入。':success+'；名單更新失敗，不必再送出。';
      if(root.isConnected&&selected.get()===session.id)content.replaceChildren(
       el('p',{role:'status',text:note}),btn('重新載入名單',load,'full'));
      msg(note);
     }
    }finally{content.inert=false;lockControls(false)}
   });
  }
  if(coachField)coachField.node.addEventListener('input',updateProgress);
  if(coachField)coachField.node.addEventListener('change',updateProgress);
  updateProgress();
  drawPlayers();
  const foldKey=(typeof stateCacheKey==='string'?stateCacheKey:'')+'|'+(manage?'admin':'coach')+'|'+session.id;
  const shortList=()=>{
   const groups=[['實到','is-yes'],['遲到','is-yes'],['請假','is-no'],['缺席','is-pending']];
   const body=div('reg-roster-body r37-roster checkin-short');
   for(const [st,cls] of groups){
    const ps=records.filter(p=>statusOf(p)===st);
    const title=[dotFor(st==='實到'||st==='遲到'?'出席':st==='請假'?'請假':'尚未登記'),st+' '+ps.length+' 人'];
    if(!ps.length){body.append(div('r37-group '+cls,div('r37-empty-title',...title)));continue}
    body.append(el('details',{class:'r37-group '+cls,open:''},el('summary',{},...title),el('div',{class:'r37-names'},...orderPlayers(ps).map(p=>el('span',{class:'r37-name'},
     el('span',{class:'r37-name-pair'},el('b',{class:'r127-number',text:String(p.number??'').trim()?'#'+String(p.number).trim():'','aria-hidden':String(p.number??'').trim()?null:'true'}),el('span',{class:'r37-player-text'+(String(p.name||'').trim().length>4?' is-long':''),text:String(p.name||'').trim()})))))));
   }
   return body;
  };
  if(short&&records.length)list.replaceChildren(shortList());
  const rosterBody=manage&&records.length?el('details',{class:'attendance-list-fold'},el('summary',{text:'球員點名名單（'+records.length+' 人）'}),list):list;
  if(rosterBody!==list){
   rosterBody.open=attendanceFoldStates.get(foldKey)!==false;
   rosterBody.addEventListener('toggle',()=>{if(rosterBody.isConnected)attendanceFoldStates.set(foldKey,rosterBody.open)});
  }
  const coachBox=div('checkin-coach-protected');
  function drawCoach(){
   if(coachField&&canEdit&&!saved&&!correction){coachBox.replaceChildren(coachField.node);return;}
   const current=pickedCoach();
   coachBox.replaceChildren(div('checkin-coach-read',txt('實際上課教練','muted'),txt(coachV1?(current===null?'未指定':current||'本場無上課教練'):'請重新載入教練資料')));
   if(!coachField||!canEdit||!saved||correction)return;
   const open=btn('修改教練',()=>{if(!stillHere())return;coachDraftOpen=true;drawCoach();updateProgress();});
   if(!coachDraftOpen){coachBox.append(open);return;}
   const draft=sessionCoachField58(current===null?'':current||'__attendance_no_coach',true);
   coachBox.append(draft.node,div('checkin-tools',btn('取消',()=>{coachDraftOpen=false;drawCoach();updateProgress()}),btn('確認教練更正',()=>run(async()=>{
    const next=parseCoach(draft),old=pickedCoach();if(next===null)throw Error('請先選擇教練');
    if(next!==old&&!await askConfirm('確定修改上課教練？\n原本：'+(old||'未指定')+'\n變更：'+(next||'本場無上課教練')+'\n將於確認點名時儲存。',{ok:'確認',cancel:'取消'}))return;
    if(!stillHere())return;
    draft.get();approvedCoach=next;coachDraftOpen=false;drawCoach();updateProgress();
   }))));
  }
  drawCoach();
  const correctionNotice=correction?div('checkin-tools',txt('教練更正尚未儲存，請核對異動球員再一起確認。','muted'),btn('取消更正',load,'full')):null;
  const onsite=res?.onsiteV1===true?onsiteAttendancePanel(session,res.onsiteRows||[],hasStarted&&!expired&&!correction&&admin):null;
  const panel=el('section',{class:'checkin-compact-panel'},div('checkin-compact-heading',el('h2',{text:'出缺狀況'}),badge),coachBox,correctionNotice,progress,summary,
   unlockBtn,saved&&canEdit?txt('更正模式：每筆異動需先確認，最後再儲存。','module-help'):null,hasStarted&&records.length&&fillAll?div('checkin-tools',fillAll):null,fillHelp,rosterBody,onsite,
   canEdit&&(draftAllowed||finalized&&confirmAllowed)&&(!reviewOnly||finalized)?save:null,confirm);
  content.replaceChildren(panel);
 }
 selected.node.addEventListener('change',load);
 queueMicrotask(()=>{if(root.isConnected&&selected.get())load()});
 return root;
}


function onsiteAttendancePanel(session,initial,editable){
 const panel=div('onsite-panel'),list=div('onsite-list'),form=div('onsite-form');
 let rows=initial,opened=false,busy=false,requestId='';
 const title=div('onsite-heading',el('h3',{text:'現場登記'}),editable?pageAdd('新增現場登記',()=>{if(busy)return;opened=!opened;drawForm()}):null);
 const help=txt('只記本場臨時球員及收款，不加入名冊、不產生確認單。','module-help');
 const name=el('input',{placeholder:'姓名',maxlength:'40',enterkeyhint:'next','aria-label':'現場球員姓名'}),amount=el('input',{type:'number',min:'0',max:'1000000',step:'1',inputmode:'numeric',placeholder:'費用',enterkeyhint:'done','aria-label':'現場登記費用'});
 name.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();amount.focus()}});
 amount.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();amount.blur()}});
 const refresh=()=>{list.replaceChildren(...rows.map(r=>{
  const paid=r.status==='已收款',free=r.status==='免收';
  const pay=editable&&!paid&&!free?el('button',{type:'button',class:'onsite-pay','aria-label':'確認收款',click:()=>run(async()=>{if(busy)return;if(!await askConfirm('確認已收到「'+r.name+'」NT$ '+r.amount+' 的現場登記費？'))return;await mutate('onsitePay',{id:r.id,amount:r.amount,confirmReceived:true});})},el('span',{text:'收款'})):el('span',{'aria-hidden':'true'});
  const remove=editable&&!paid?el('button',{type:'button',class:'onsite-cancel',text:'取消','aria-label':'取消登記',click:()=>run(async()=>{if(busy)return;if(!await askConfirm('取消「'+r.name+'」NT$ '+r.amount+' 的現場登記？'))return;await mutate('onsiteVoid',{id:r.id,confirmVoid:true});})}):el('span',{'aria-hidden':'true'});
  return div('onsite-row',el('strong',{text:r.name}),txt('NT$ '+Number(r.amount).toLocaleString('zh-TW'),'onsite-amount'),txt(r.status,'onsite-status '+(paid?'good-text':'muted')),pay,remove);
 }));if(!rows.length)list.append(txt('本場尚無現場登記','muted'));};
 async function mutate(action,params){
  if(busy||!editable||!panel.isConnected)return false;
  busy=true;panel.inert=true;
  try{const out=await api(action,{sessionId:session.id,...params});if(out?.ok!==true||out.sessionId!==session.id||!Array.isArray(out.rows))throw Error('結果未能確認，請重新載入本場');rows=out.rows;refresh();if(typeof feeLockCache!=='undefined')feeLockCache=null;if(typeof feeReadEpoch!=='undefined')feeReadEpoch++;if(typeof feeStale!=='undefined')feeStale=true;msg('現場登記已更新');return true}
  finally{busy=false;panel.inert=false}
 }
 function drawForm(){
  form.replaceChildren();if(!opened)return;
  form.append(div('onsite-fields',name,amount),btn('儲存',()=>run(async()=>{
   name.blur();amount.blur();const n=name.value.trim(),a=amount.value;
   if(!n||a===''||!Number.isSafeInteger(Number(a))||Number(a)<0)throw Error('請填姓名及有效費用');
   if(!requestId)requestId=crypto.randomUUID();
   if(await mutate('onsiteAdd',{id:requestId,name:n,amount:Number(a)})){opened=false;requestId='';name.value='';amount.value='';drawForm();}
  }),'primary'),btn('收合',()=>{opened=false;drawForm()}));
 }
 panel.append(title,help,form,list);refresh();return panel;
}

function previewAttendance(action,p,demo,record){
 const records=record.list.map(x=>({...x,planned:x.status||'尚未登記',actual:x.actual||''}));
 const {started,time:startTime}=attendanceStart(demo.sessions.find(s=>s.id===p.sessionId));
 if(action==='attendanceView')return p.includeProgress?{records,finalized:!!record.finalized,started,startTime}:records;
 if(!started)throw Error('尚未開始訓練，無法儲存點名');
 if(record.finalized&&!demo.admin)throw Error('本場已確認，請由管理員修正');
 if(p.mode==='confirm'&&!demo.admin)throw Error('只有管理員可以確認本場點名');
 const items=new Map(p.items.map(x=>[x.id,x.status]));
 if(p.mode==='confirm'&&!records.every(x=>items.has(x.id)||x.actual))throw Error('請先完成全部球員點名');
 record.list.forEach(x=>{if(items.has(x.id))x.actual=items.get(x.id)});
 if(p.mode==='confirm')record.finalized=true;
 return true;
}

// A legacy true result confirms attendance only, never the fee calculation.
function attendanceReceiptNotice_(mode,receipt){
 if(receipt!==true&&receipt?.attendanceSaved!==true)throw Error('點名結果未能確認，請先重新載入名單再核對，不要重送。');
 if(mode!=='confirm')return '';
 return receipt?.attendanceSaved===true&&['none','needs_review','unverified'].includes(receipt.feeNotice)?receipt.feeNotice:'unverified';
}

// The same locked save may return the authoritative attendance view.
// Never infer completion from the submitted selection alone; fall back to a read.
function confirmedAttendanceProgress_(receipt,sid,mode,prior,items){
 const view=receipt?.progress;
 if(receipt?.attendanceSaved!==true||receipt.sessionId!==sid||!view||!Array.isArray(view.records)||
  typeof view.finalized!=='boolean'||typeof view.started!=='boolean'||typeof view.canDraft!=='boolean'||typeof view.canConfirm!=='boolean'||
  (mode==='confirm'&&!view.finalized))return null;
 const ids=new Set(prior.map(p=>p.id)),actual=new Map();
 if(view.records.length!==ids.size)return null;
 for(const row of view.records){
  if(!ids.has(row?.id)||actual.has(row.id)||!['','實到','遲到','請假','缺席'].includes(row.actual))return null;
  actual.set(row.id,row.actual);
 }
 if(!items.every(p=>actual.get(p.id)===p.status))return null;
 return view;
}
