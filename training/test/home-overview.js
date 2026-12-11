function teamHome({data, go, entry, assets, loadDetails, openTraining, openAdmin, openAnnouncement, visitor = data === null, openVisitorService}) {
 const member=data!==null;
 const model=data||{bound:[],sessions:[],roster:{},announcements:[]};
 const clubSite=assets+'../';
 const visitorLink=(label,route)=>openVisitorService
  ?btn(label,()=>openVisitorService(route))
  :el('a',{href:entry+'?view='+route,text:label});
 const publicSection=(label,id)=>el('a',{href:clubSite+'?section='+id+'#'+id,target:'_blank',rel:'noopener',text:label});
 const menu=visitor?el('nav',{class:'home-links','aria-label':'球隊首頁'},
  publicSection('球隊介紹','why'),
  publicSection('賽事成果','achievements'),
  publicSection('球隊花絮','gallery'),
  visitorLink('預約試訓','trial'),
  visitorLink('聯絡球隊','contact'),
  visitorLink('隊員綁定','bind'))
 :el('nav',{class:'home-links','aria-label':'球隊首頁'},
  member?btn('訓練登記',()=>go('register')):el('a',{href:entry+'?view=register',text:'訓練登記'}),
  member?btn('出席名單',()=>go('roster')):el('a',{href:entry+'?view=roster',text:'出席名單'}),
  btn('球隊公告',()=>go('announcements')),
  btn('賽事行程',()=>go('events')),
  el('a',{href:'https://line.me/R/oaMessage/%40438aofpc/',target:'_blank',rel:'noopener',text:'聯絡球隊'}),
  el('a',{href:assets+'../',target:'_blank',rel:'noopener',text:'球隊官網'}));
 const artwork=el('img',{class:'home-art',src:assets+'menu/'+(visitor?'visitor-spartans.jpg':'member-spartans.png'),alt:''});
 const showArtwork=()=>menu.classList.add('art-ready');
 artwork.addEventListener('load',showArtwork);
 if(artwork.complete&&artwork.naturalWidth) showArtwork();
 menu.prepend(artwork);

 const overview=div('home-overview');
 const next=member&&(model.bound.length||model.coach||model.admin||model.staff)?nextTrainingCard(model,openTraining):null;
 const detailsRegion=div('home-details');
 const root=div('',menu,overview,el('footer',{class:'home-foot',text:'SPARTANS INLINE HOCKEY'}));
 const showDetails=(details,status)=>{
  const cards=[];
  if(member&&model.admin) cards.push(homeAdminCard(details,openAdmin));
  if(member&&!model.admin&&model.bound.length&&details?.history) cards.push(homeHistoryCard(details.history));
  if(!member){
   cards.push(sec('球隊服務',el('p',{text:'登入 LINE 後可查看隊員功能與訓練資訊。'}),
    el('a',{href:entry+'?view=home',text:'隊員登入'})));
  }
  if(status==='loading') cards.push(el('p',{class:'muted',role:'status',text:'正在載入最新資訊…'}));
  if(status==='error') cards.push(sec('最新資訊暫時無法載入',btn('重試',load)));
  const announcements=details?.announcements||model.announcements||[];
  cards.push(homeAnnouncementsCard(announcements,go,openAnnouncement));
  cards.push(homeEventsCard(details?.events||model.sessions.filter(s=>s.type==='比賽'),go));
  detailsRegion.replaceChildren(...cards);
 };
 const load=async()=>{
  showDetails(null,'loading');
  try {showDetails(await loadDetails(),null)}
  catch {showDetails(null,'error')}
 };
 if(next) overview.append(next);
 overview.append(detailsRegion);
 if(loadDetails) load();
 else showDetails(null,null);
 return root;
}

function nextTrainingCard(model,openTraining) {
 const now=Date.now();
 const upcoming=model.sessions.filter(s=>{
  const start=(s.time||'').match(/^([0-2]\d:[0-5]\d)/)?.[1];
  return s.type!=='比賽'&&s.status!=='取消'&&start&&Date.parse(s.date.replaceAll('/','-')+'T'+start+':00+08:00')>now;
 }).sort((a,b)=>(a.date+' '+a.time).localeCompare(b.date+' '+b.time));
 const next=upcoming[0];
 if(!next) return sec('下一次訓練',el('p',{class:'muted',text:'目前沒有已排定的訓練。'}));
 const roster=model.roster[next.id];
 const panel=sec('下一次訓練',
  el('p',{},el('strong',{text:[next.date,next.slot,next.time].filter(Boolean).join('　')})),
  el('p',{text:next.location||'地點待公布'}));
 const deadline=new Date(Date.parse(next.date.replaceAll('/','-')+'T00:00:00+08:00')-7200000);
 if(Number.isFinite(deadline.getTime())) panel.append(el('p',{class:'muted',text:'登記截止 '+deadline.toLocaleString('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})+(next.closed?' · 已截止':'')}));
 if(model.admin||model.coach||model.staff){
  const counts=roster?.counts;
  const all=btn('查看出席名單',()=>openTraining(next,null,'roster'));
  if(counts) {
   panel.append(div('roster-filter-grid home-roster-actions',
    ...[['登記出席','attend','出席'],['請假','leave','請假'],['未回覆','pending','尚未登記']].map(
     ([label,key,filter])=>btn(label+' '+counts[key]+' 人',()=>openTraining(next,null,'roster',filter))),all));
   if(counts.trial) panel.append(el('p',{class:'muted',text:'另有 '+counts.trial+' 位試訓球員登記出席'}));
  } else {
   panel.append(all);
  }
 } else {
  const lines=div('home-lines',...model.bound.map(player=>{
   const record=roster?.list.find(item=>item.id===player.id);
   const pending=upcoming.filter(session=>!session.closed&&model.roster[session.id]?.list.some(item=>item.id===player.id&&item.status==='尚未登記'));
   const status=registrationState(next,record);
   return div('home-line',div('',el('strong',{text:player.name}),el('p',{text:(record?.late&&status==='請假'?'臨時請假':status)+(player.canRegister===false?' · 僅查看':'')}),
    player.canRegister!==false&&pending.length?el('p',{class:'muted',text:'近期有 '+pending.length+' 場可登記但尚未回覆'}):null),
    record||pending.length?btn(player.canRegister===false?'查看':pending.length?'去登記':'查看登記',
     ()=>openTraining(player.canRegister!==false&&pending.length?pending[0]:next,player,'register'),
     player.canRegister!==false&&pending.length?'primary':''):null);
  }));
  panel.append(lines);
 }
 return panel;
}
function homeAdminCard(details,openAdmin) {
 const pending=details?.pending;
 const actual=details?.actual;
 return sec('管理總覽',
  div('home-lines',
   div('home-line',el('span',{text:'訓練出席與點名'}),btn('點名管理',()=>openAdmin('點名'),'primary')),
   div('home-line',el('span',{text:'訓練場次與時間'}),btn('管理場次',()=>openAdmin('場次管理')))),
  pending?div('home-lines',
   div('home-line',el('span',{text:'待審核試訓 '+pending.trials+' 件'}),btn('查看試訓',()=>openAdmin('試訓審核'))),
   div('home-line',el('span',{text:'待審核家庭綁定 '+pending.family+' 件'}),btn('查看綁定',()=>openAdmin('家庭綁定')))):null,
  actual?el('p',{text:'最近完成點名 '+actual.date+' '+actual.slot+'｜實到 '+actual.present+'、遲到 '+actual.late+'、缺席 '+actual.absent+'、請假 '+actual.leave}):null);
}
function homeHistoryCard(history) {
 return sec('近期出席紀錄',...history.map(player=>div('home-line',div('',el('strong',{text:player.name}),
  ...(player.records.length?player.records.map(record=>el('p',{text:record.date+' '+record.slot+'｜'+record.status})):
   [el('p',{class:'muted',text:'目前沒有點名紀錄。'})])))));
}
// 公告標題前帶類別標籤，例如【訓練異動】
function annTitle(x){return (x&&x.category?'【'+x.category+'】':'')+(x?.title||'')}
function homeAnnouncementsCard(announcements,go,openAnnouncement) {
 const latest=[...announcements].reverse().sort((a,b)=>(b.date||'').localeCompare(a.date||'')).slice(0,3);
 return sec('最新球隊公告',...(latest.length?latest.map(item=>div('home-line',
  btn(annTitle(item),()=>openAnnouncement(item)),item.date?el('time',{text:item.date.slice(0,10)}):null)):
  [el('p',{class:'muted',text:'目前沒有公告。'})]),btn('查看全部公告',()=>go('announcements')));
}
function homeEventsCard(events,go) {
 const upcoming=events.filter(s=>s.status!=='取消').slice(0,3);
 return sec('近期賽事',...(upcoming.length?upcoming.map(s=>div('home-line',div('',
  el('strong',{text:s.title||s.type||'比賽'}),el('p',{text:[s.date,s.time||s.slot,s.location].filter(Boolean).join('　')})))):
  [el('p',{class:'muted',text:'目前沒有已公布的賽事。'})]),btn('查看賽事行程',()=>go('events')));
}
