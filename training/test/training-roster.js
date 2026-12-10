const rosterFilters=[
 ['','全部'],
 ['出席','登記出席','attend'],
 ['請假','已請假','leave'],
 ['尚未登記','尚未登記','pending']
];
let rosterFilter='';
let rosterCheckIn=null;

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
  result?div('',txt(result.finalized?'本場點名已確認':'本場點名尚未確認','muted'),
   result.records.length?rosterCheckInSummary(result.records):txt('本場沒有應點球員','muted')):div('',load,feedback));
}

function roster(){
 const session=current();
 const record=data.roster[slot];
 const staff=data.admin||data.coach;
 const selectedFilter=staff?rosterFilter:'';
 const title='出席名單';
 const root=sec(title,dateButtons(!staff),grid(3,...sessionsForDay(day).map(s=>
  el('button',{type:'button',text:s.slot,class:s.id===slot?'selected':'',
   'aria-pressed':String(s.id===slot),click:()=>{slot=s.id;render()}}))));
 if(!session)return root;
 const {item,note:sessionNote}=trainingContent(session);
 root.append(div('roster-session',item?trainingItemLine(item):null,
  session.time?registrationIconLine('🕒',session.time,'training-time'):null));
 if(!record){
  root.append(txt('目前沒有可顯示的登記名單','muted'));
  return root;
 }
 if(sessionNote)root.append(el('p',{class:'muted training-note training-icon-line'},el('span',{class:'line-icon','aria-hidden':'true',text:'📢'}),txt(sessionNote)));
 const counts=record.counts;
 const total=counts.attend+counts.leave+counts.pending;
 const countLabel=(label,key)=>label+(key?' '+counts[key]+' 人':data.admin?' '+total+' 人':'');
 root.append(el('h3',{text:'事前登記'}),staff
  ?el('div',{class:'roster-filter-grid',role:'group','aria-label':'篩選事前登記'},
    ...rosterFilters.map(([value,label,key])=>el('button',{
     type:'button',class:value===selectedFilter?'selected':'','aria-pressed':String(value===selectedFilter),
     click:()=>{
      rosterFilter=value;
      render();
      document.querySelector('.roster-filter-grid button[aria-pressed="true"]')?.focus({preventScroll:true});
     }
    },value?dotFor(value):null,countLabel(label,key))))
  :el('ul',{class:'roster-counts roster-pills'},...rosterFilters.slice(1).map(([value,,key])=>el('li',{class:'roster-pill'},dotFor(value),countLabel({出席:'出席',請假:'請假',尚未登記:'未登記'}[value],key)))));
 if(staff){
  const waiting=record.list.filter(p=>p.category!=='臨時試訓'&&(p.status||'尚未登記')==='尚未登記');
  const copyNote=el('p',{class:'muted',role:'status'});
  if(waiting.length)root.append(div('roster-copy',btn('📋 複製未登記名單（'+waiting.length+' 人）',async()=>{
   const deadline=new Date(new Date(session.date.replaceAll('/','-')+'T00:00:00+08:00').getTime()-7200000)
    .toLocaleString('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
   const text=session.date.slice(5)+' '+session.slot+'訓練，還沒登記的有 '+waiting.length+' 位：\n'+
    waiting.map(p=>(p.number?p.number+' ':'')+p.name).join('、')+
    '\n請在 '+deadline+' 前到 LINE 選單「訓練登記」回覆出席或請假，謝謝！';
   try{await navigator.clipboard.writeText(text);copyNote.textContent='已複製，可以直接貼到 LINE 群組。'}
   catch{const box=el('textarea',{class:'roster-copy-text',readonly:''});box.value=text;
    copyNote.replaceChildren('無法自動複製，請長按下面文字複製：',box);box.select()}
  },'full'),copyNote));
 }
 if(record.counts.trial)root.append(el('p',{class:'muted',text:'另有 '+record.counts.trial+' 位試訓球員登記出席'}));
 const actual=rosterCheckIn?.id===session.id?new Map(rosterCheckIn.records.map(p=>[p.id,p.actual])):null;
 const list=record.list.filter(p=>!selectedFilter||
  (p.category!=='臨時試訓'&&(p.status||'尚未登記')===selectedFilter));
 if(!list.length)root.append(el('p',{class:'muted',text:selectedFilter?'此場次沒有符合篩選的球員':'目前沒有可顯示的球員'}));
 const renderPlayers=(entries,headingTag)=>{
  for(const category of ['正式球員','外隊合訓','臨時試訓']){
   const players=entries.filter(p=>p.category===category);
   if(!players.length)continue;
   const group=el('details',{class:'roster-group',open:''},
    el('summary',{class:'roster-category'},category+' '+players.length+' 人'));
   root.append(group);
   for(const p of players){
    const status=p.status||'尚未登記';
    const badge=statePill(status,rosterFilters.find(([value])=>value===status)?.[1]||status);
    group.append(div('roster',txt(p.number||'—','number'),
     div('',txt(p.name),el('div',{class:'muted',text:p.group})),
     div('roster-player-status',badge,staff&&actual?
      txt('點名 '+(actual.get(p.id)||'未點名'),'muted'):null)));
   }
  }
 };
 if(!selectedFilter){
  for(const [value,label] of [rosterFilters[3],rosterFilters[1],rosterFilters[2]]){
   const members=list.filter(p=>(p.status||'尚未登記')===value);
   if(!members.length)continue;
   root.append(el('h3',{class:'roster-status-heading'},dotFor(value),label+' '+members.length+' 人'));
   renderPlayers(members,'h4');
  }
  const other=list.filter(p=>p.status&&!rosterFilters.some(([value])=>value===p.status));
  if(other.length){
   root.append(el('h3',{class:'roster-status-heading',text:'其他登記狀態'}));
   renderPlayers(other,'h4');
  }
 }else renderPlayers(list,'h3');
 const checkIn=staff?rosterCheckInSection(session):null;
 if(checkIn)root.append(checkIn);
 return root;
}

const attendanceChoices=['實到','遲到','請假','缺席'];

function staffAttendance(manage=false){
 const title=manage?'出缺管理':'教練點名';
 const choices=data.sessions.map(s=>[s.id,s.date+' '+s.slot]);
 const selected=dropdown('選擇場次',choices,slot);
 const content=div('');
 const loadButton=btn('載入本場名單',load,'primary full');
 const selectInput=selected.node.querySelector('select');
 const root=sec(title,selected.node,loadButton,content);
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
  const session=data.sessions.find(s=>s.id===sid);
  return run(async()=>{
   msg('');
   lockControls(true);
   content.replaceChildren(el('p',{class:'muted',role:'status',text:'正在載入場次名單…'}));
   try{
    if(!session)throw Error('請先選擇場次');
    if(session.status==='取消'){
     content.replaceChildren(txt('此場次已取消','muted'));
     return;
    }
    const result=await api('attendanceView',{sessionId:sid,includeProgress:true});
    if(root.isConnected&&selected.get()===sid)showSession(session,result);
   }catch(error){
    if(root.isConnected)content.replaceChildren(el('p',{class:'muted',role:'alert',
     text:'載入名單失敗：'+error.message+'。可重新載入。'}));
   }finally{lockControls(false)}
  });
 }
 function showSession(session,{records,finalized,started,startTime}){
  const start=attendanceStart(session);
  const hasStarted=started??start.started;
  const time=startTime??start.time;
  const changes=new Map();
  const statusOf=p=>changes.get(p.id)||p.actual;
  const pending=()=>records.reduce((n,p)=>n+Number(!statusOf(p)),0);
  const summary=div('');
  const progress=el('p',{role:'status'});
  const list=div('');
  const search=manage?el('input',{type:'search',placeholder:'搜尋球員姓名或背號','aria-label':'搜尋球員姓名或背號',
   input:()=>drawPlayers()}):null;
  const canEdit=hasStarted&&(manage||!finalized);
  let onlyPending=false;
  const pendingToggle=el('button',{type:'button',class:'checkin-filter','aria-pressed':'false',text:'只看未點名',
   click:()=>{onlyPending=!onlyPending;pendingToggle.setAttribute('aria-pressed',String(onlyPending));
    pendingToggle.classList.toggle('selected',onlyPending);drawPlayers()}});
  const fillAll=canEdit?btn('一鍵帶入未點名（實到；事前請假帶入請假）',()=>{
   for(const p of records)if(!statusOf(p))changes.set(p.id,p.planned==='請假'?'請假':'實到');
   drawPlayers();updateProgress();
  },'checkin-fill full'):null;
  const save=btn(manage&&finalized?'儲存修正':'儲存已點名',()=>commit(finalized?'confirm':'draft'),'primary full',true);
  const confirm=manage&&canEdit&&!finalized?btn('確認本場點名',()=>commit('confirm'),'primary full',true):null;
  function updateProgress(){
   const left=pending();
   progress.textContent=!records.length?'本場沒有應點球員':!hasStarted
    ?(time?'本場 '+time+' 開始，目前可查看名單，開訓後可儲存點名。':'本場未設定有效開始時間，目前可查看名單。')
    :finalized?'本場點名已確認':left?'還有 '+left+' 人待點名':'本場已點齊，待管理員確認';
   if(hasStarted&&records.length)summary.replaceChildren(rosterCheckInSummary(records.map(p=>({actual:statusOf(p)}))));
   save.disabled=!changes.size;
   if(confirm)confirm.disabled=left>0||!records.length;
  }
  function drawPlayers(){
   const query=search?.value.trim().toLowerCase()||'';
   const matches=records.filter(p=>(!onlyPending||!statusOf(p))&&(!query||String(p.name).toLowerCase().includes(query)||String(p.number||'').includes(query)));
   list.replaceChildren(...matches.map(p=>{
    const buttons=attendanceChoices.map((status,i)=>el('button',{type:'button',text:status,disabled:!canEdit,
     class:statusOf(p)===status?'selected':'','aria-pressed':String(statusOf(p)===status),
     click:()=>{
      if(status===p.actual)changes.delete(p.id);else changes.set(p.id,status);
      buttons.forEach((b,j)=>{b.className=j===i?'selected':'';b.setAttribute('aria-pressed',String(j===i))});
      updateProgress();
     }}));
    return div('card'+(statusOf(p)?'':' checkin-pending'),el('strong',{text:(p.number?p.number+' ':'')+p.name}),
     el('span',{class:'checkin-planned'},dotFor(p.planned||'尚未登記'),'事前：'+(p.planned||'尚未登記')),
     hasStarted?grid(4,...buttons):null);
   }));
   if(records.length&&!matches.length)list.append(txt(onlyPending?'全部都點完了 ✓':'沒有符合的球員','muted'));
  }
  function commit(mode){
   return run(async()=>{
    const items=records.filter(p=>mode==='confirm'||changes.has(p.id))
     .map(p=>({id:p.id,status:statusOf(p),previous:p.actual||''}));
    if(!canEdit||(!items.length&&mode!=='confirm'))return;
    if(mode==='confirm'&&(pending()||!records.length))return;
    lockControls(true);
    content.inert=true;
    try{
     await api('attendanceSave',{sessionId:session.id,mode,items});
     rosterCheckIn=null;
     const updated=await api('attendanceView',{sessionId:session.id,includeProgress:true});
     if(root.isConnected&&selected.get()===session.id){
      showSession(session,updated);
      msg(mode==='confirm'?'本場點名已確認':'已儲存本次點名');
     }
    }finally{content.inert=false;lockControls(false)}
   });
  }
  updateProgress();
  drawPlayers();
  content.replaceChildren(sec('出缺狀況',txt(session.date+' '+session.slot),progress,summary,
   hasStarted&&records.length?div('checkin-tools',pendingToggle,fillAll):null,search,list,
   canEdit?save:null,confirm));
 }
 selected.node.addEventListener('change',load);
 if(manage&&slot&&selected.get()===slot)queueMicrotask(()=>{if(root.isConnected)load()});
 return root;
}

function previewAttendance(action,p,demo,record){
 const records=record.list.map(x=>({...x,planned:x.status||'尚未登記',actual:x.actual||''}));
 const {started,time:startTime}=attendanceStart(demo.sessions.find(s=>s.id===p.sessionId));
 if(action==='attendanceView')return p.includeProgress?{records,finalized:!!record.finalized,started,startTime}:records;
 if(!started)throw Error('尚未開始訓練，無法儲存點名');
 if(record.finalized&&!demo.admin)throw Error('本場已確認，請由管理員修正');
 if(p.mode==='confirm'&&!demo.admin)throw Error('僅管理員可以確認本場點名');
 const items=new Map(p.items.map(x=>[x.id,x.status]));
 if(p.mode==='confirm'&&!records.every(x=>items.has(x.id)||x.actual))throw Error('請先完成全部球員點名');
 record.list.forEach(x=>{if(items.has(x.id))x.actual=items.get(x.id)});
 if(p.mode==='confirm')record.finalized=true;
 return true;
}
