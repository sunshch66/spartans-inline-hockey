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
 if(!started)return div('roster-check-in',el('h3',{text:'現場點名'}),txt('場次開始後可查看現場點名','muted'));
 const result=rosterCheckIn?.id===session.id?rosterCheckIn.records:null;
 return div('roster-check-in',el('h3',{text:'現場點名'}),
  result?rosterCheckInSummary(result):btn('載入現場點名',()=>run(async()=>{
   msg('');
   const records=await api('attendanceView',{sessionId:session.id});
   if(view==='roster'&&slot===session.id){
    rosterCheckIn={id:session.id,records};
    render();
   }
  })));
}

function roster(){
 const session=current();
 const record=data.roster[slot];
 const staff=data.admin||data.coach;
 const selectedFilter=staff?rosterFilter:'';
 const title=data.admin&&selectedFilter==='尚未登記'?'未登名單':'出席名單';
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
