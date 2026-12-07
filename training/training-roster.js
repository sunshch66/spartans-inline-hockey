const rosterFilters=[
 ['','全部'],
 ['出席','登記出席','attend'],
 ['請假','已請假','leave'],
 ['尚未登記','尚未登記','pending']
];
let rosterFilter='';
let rosterCheckIn=null;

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
 const start=(session.time||'').match(/^([0-2]\d:[0-5]\d)/)?.[1];
 const started=start&&Date.parse(session.date.replaceAll('/','-')+'T'+start+':00+08:00')<=Date.now();
 if(session.status==='取消')return null;
 if(!started)return div('roster-check-in',el('h3',{text:'出缺狀況'}),txt('場次開始後可查看現場點名','muted'));
 const result=rosterCheckIn?.id===session.id?rosterCheckIn:null;
 return div('roster-check-in',el('h3',{text:'出缺狀況'}),
  result?div('',txt(result.finalized?'本場點名已確認':'本場點名尚未確認','muted'),
   rosterCheckInSummary(result.records)):btn('載入現場點名',()=>run(async()=>{
   msg('');
   const progress=await api('attendanceView',{sessionId:session.id,includeProgress:true});
   if(view==='roster'&&slot===session.id){
    rosterCheckIn={id:session.id,...progress};
    render();
   }
  })));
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
 const activeLabel=rosterFilters.find(([value])=>value===selectedFilter)?.[1]||'全部';
 root.append(el('p',{class:'hint roster-context',text:session.date.slice(5)+' '+session.slot+'・'+activeLabel}));
 if(!record){
  root.append(txt('目前沒有可顯示的登記名單','muted'));
  return root;
 }
 if(session.note)root.append(el('p',{class:'muted',text:session.note}));
 const counts=record.counts;
 const total=counts.attend+counts.leave+counts.pending;
 const countLabel=(label,key)=>label+(key?' '+counts[key]+' 人':data.admin?' '+total+' 人':'');
 root.append(el('h3',{text:'事前登記'}),staff
  ?el('div',{class:'roster-filter-grid',role:'group','aria-label':'篩選事前登記'},
    ...rosterFilters.map(([value,label,key])=>el('button',{
     type:'button',class:value===selectedFilter?'selected':'','aria-pressed':String(value===selectedFilter),
     text:countLabel(label,key),click:()=>{
      rosterFilter=value;
      render();
      document.querySelector('.roster-filter-grid button[aria-pressed="true"]')?.focus({preventScroll:true});
     }
    })))
  :el('ul',{class:'roster-counts'},...rosterFilters.slice(1).map(([,label,key])=>el('li',{text:countLabel(label,key)}))));
 if(record.counts.trial)root.append(el('p',{class:'muted',text:'另有 '+record.counts.trial+' 位試訓球員登記出席'}));
 const actual=rosterCheckIn?.id===session.id?new Map(rosterCheckIn.records.map(p=>[p.id,p.actual])):null;
 const list=record.list.filter(p=>!selectedFilter||
  (p.category!=='臨時試訓'&&(p.status||'尚未登記')===selectedFilter));
 if(!list.length)root.append(el('p',{class:'muted',text:selectedFilter?'此場次沒有符合篩選的球員':'目前沒有可顯示的球員'}));
 const renderPlayers=(entries,headingTag)=>{
  for(const category of ['正式球員','外隊合訓','臨時試訓']){
   const players=entries.filter(p=>p.category===category);
   if(!players.length)continue;
   root.append(el(headingTag,{text:category}));
   for(const p of players){
    const status=p.status||'尚未登記';
    const badge=statePill(status);
    badge.textContent=rosterFilters.find(([value])=>value===status)?.[1]||status;
    root.append(div('roster',txt(p.number||'—','number'),
     div('',txt(p.name),el('div',{class:'muted',text:p.group})),
     div('roster-player-status',badge,staff&&actual?
      txt('點名 '+(actual.get(p.id)||'未點名'),'muted'):null)));
   }
  }
 };
 if(data.admin&&!selectedFilter){
  const regular=list.filter(p=>p.category!=='臨時試訓');
  for(const [value,label] of rosterFilters.slice(1)){
   const members=regular.filter(p=>(p.status||'尚未登記')===value);
   root.append(el('h3',{text:label+' '+members.length+' 人'}));
   renderPlayers(members,'h4');
  }
  const other=regular.filter(p=>p.status&&!rosterFilters.some(([value])=>value===p.status));
  if(other.length){
   root.append(el('h3',{text:'其他登記狀態'}));
   renderPlayers(other,'h4');
  }
  renderPlayers(list.filter(p=>p.category==='臨時試訓'),'h3');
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
 const root=sec(title,selected.node,content);
 if(!choices.length){
  content.append(txt('目前沒有場次','muted'));
  return root;
 }
 function load(){
  const sid=selected.get();
  const session=data.sessions.find(s=>s.id===sid);
  return run(async()=>{
   msg('');
   const start=(session?.time||'').match(/^([0-2]\d:[0-5]\d)/)?.[1];
   if(!session||!start||session.status==='取消'||
      Date.parse(session.date.replaceAll('/','-')+'T'+start+':00+08:00')>Date.now()){
    content.replaceChildren(txt('場次開始後即可點名。請選擇已開始的場次。','muted'));
    return;
   }
   const result=await api('attendanceView',{sessionId:sid,includeProgress:true});
   if(root.isConnected&&selected.get()===sid)showSession(session,result);
  });
 }
 function showSession(session,{records,finalized}){
  const changes=new Map();
  const statusOf=p=>changes.get(p.id)||p.actual;
  const pending=()=>records.reduce((n,p)=>n+Number(!statusOf(p)),0);
  const summary=div('');
  const progress=el('p',{role:'status'});
  const list=div('');
  const search=manage?el('input',{type:'search',placeholder:'搜尋球員姓名或背號','aria-label':'搜尋球員姓名或背號',
   input:()=>drawPlayers()}):null;
  const canEdit=manage||!finalized;
  const save=btn(manage&&finalized?'儲存修正':'儲存已點名',()=>commit(finalized?'confirm':'draft'),'primary full',true);
  const confirm=manage&&!finalized?btn('確認本場點名',()=>commit('confirm'),'primary full',true):null;
  function updateProgress(){
   const left=pending();
   progress.textContent=finalized?'本場點名已確認':left?'還有 '+left+' 人待點名':'本場已點齊，待管理員確認';
   summary.replaceChildren(rosterCheckInSummary(records.map(p=>({actual:statusOf(p)}))));
   save.disabled=!changes.size;
   if(confirm)confirm.disabled=left>0||!records.length;
  }
  function drawPlayers(){
   const query=search?.value.trim().toLowerCase()||'';
   const matches=records.filter(p=>!query||String(p.name).toLowerCase().includes(query)||String(p.number||'').includes(query));
   list.replaceChildren(...matches.map(p=>{
    const buttons=attendanceChoices.map((status,i)=>el('button',{type:'button',text:status,disabled:!canEdit,
     class:statusOf(p)===status?'selected':'','aria-pressed':String(statusOf(p)===status),
     click:()=>{
      if(status===p.actual)changes.delete(p.id);else changes.set(p.id,status);
      buttons.forEach((b,j)=>{b.className=j===i?'selected':'';b.setAttribute('aria-pressed',String(j===i))});
      updateProgress();
     }}));
    return div('card',el('strong',{text:p.name}),txt('｜事前：'+p.planned),
     grid(4,...buttons));
   }));
   if(!matches.length)list.append(txt(records.length?'沒有符合的球員':'本場沒有應點球員','muted'));
  }
  function commit(mode){
   return run(async()=>{
    const items=records.filter(p=>mode==='confirm'||changes.has(p.id))
     .map(p=>({id:p.id,status:statusOf(p),previous:p.actual||''}));
    if(!items.length&&mode!=='confirm')return;
    if(mode==='confirm'&&(pending()||!records.length))return;
    content.inert=true;
    try{
     await api('attendanceSave',{sessionId:session.id,mode,items});
     rosterCheckIn=null;
     const updated=await api('attendanceView',{sessionId:session.id,includeProgress:true});
     if(root.isConnected&&selected.get()===session.id){
      showSession(session,updated);
      msg(mode==='confirm'?'本場點名已確認':'已儲存本次點名');
     }
    }finally{content.inert=false}
   });
  }
  updateProgress();
  drawPlayers();
  content.replaceChildren(sec('出缺狀況',txt(session.date+' '+session.slot),progress,summary,search,list,
   canEdit?save:null,confirm));
 }
 selected.node.addEventListener('change',load);
 root.insertBefore(btn('載入本場名單',load,'primary full'),content);
 if(manage&&slot&&selected.get()===slot)queueMicrotask(()=>{if(root.isConnected)load()});
 return root;
}

function previewAttendance(action,p,demo,record){
 const records=record.list.map(x=>({...x,planned:x.status||'尚未登記',actual:x.actual||''}));
 if(action==='attendanceView')return p.includeProgress?{records,finalized:!!record.finalized}:records;
 if(record.finalized&&!demo.admin)throw Error('本場已確認，請由管理員修正');
 if(p.mode==='confirm'&&!demo.admin)throw Error('僅管理員可以確認本場點名');
 const items=new Map(p.items.map(x=>[x.id,x.status]));
 if(p.mode==='confirm'&&!records.every(x=>items.has(x.id)||x.actual))throw Error('請先完成全部球員點名');
 record.list.forEach(x=>{if(items.has(x.id))x.actual=items.get(x.id)});
 if(p.mode==='confirm')record.finalized=true;
 return true;
}
