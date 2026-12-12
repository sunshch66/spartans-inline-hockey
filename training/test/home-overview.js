function teamHome({data, go, entry, assets, loadDetails, openTraining, openAdmin, openAnnouncement, visitor = data === null, openVisitorService, act}) {
 const member=data!==null;
 const model=data||{bound:[],sessions:[],roster:{},announcements:[]};
 const clubSite=assets+'../';
 const visitorLink=(label,route)=>openVisitorService
  ?btn(label,()=>openVisitorService(route))
  :el('a',{href:entry+'?view='+route,text:label});
 const publicSection=(label,id)=>el('a',{href:clubSite+'?section='+id+'#'+id,target:'_blank',rel:'noopener',text:label});
 // 第十批：首頁宮格依身分 6／9／12 格，每格同一種圖示風格，一排固定 3 格
 const ext=(label,icon,href)=>({label,icon,href});
 const tile=(label,icon,run,badge=0)=>({label,icon,run,badge});
 const site=ext('球隊官網','site',assets+'../');
 const contact=ext('聯絡球隊','contact','https://line.me/R/oaMessage/%40438aofpc/');
 const kind=homeRoleKind(model,visitor);
 const A=act||{};
 const b=model.badges||{};
 const sets={
  visitor:[
   ext('球隊介紹','intro',clubSite+'?section=why#why'),
   ext('賽事成果','medal',clubSite+'?section=achievements#achievements'),
   A.service?tile('課程資訊','course',()=>A.service('my-courses')):ext('課程資訊','course',entry+'?view=courses'),
   openVisitorService?tile('預約試訓','trial',()=>openVisitorService('trial')):ext('預約試訓','trial',entry+'?view=trial'),
   openVisitorService?tile('隊員綁定','bind',()=>openVisitorService('bind')):ext('隊員綁定','bind',entry+'?view=bind'),
   contact],
  member:[
   tile('訓練登記','register',()=>go('register')),
   tile('出席名單','roster',()=>go('roster')),
   tile('課程報名','course',()=>A.service('my-courses')),
   tile('我的費用','fee',()=>A.service('my-fees'),b.unpaid),
   tile('球員卡','card',()=>A.service('my-card')),
   tile('賽事行程','trophy',()=>go('events'))],
  general:[
   tile('課程報名','course',()=>A.service('my-courses')),
   tile('我的費用','fee',()=>A.service('my-fees'),b.unpaid),
   tile('球員卡','card',()=>A.service('my-card')),
   tile('賽事行程','trophy',()=>go('events')),
   tile('球隊公告','announce',()=>go('announcements')),
   contact],
  staff:model.bound.length?[
   tile('發公告','compose',()=>A.admin('球隊公告')),
   tile('全隊出席','roster',()=>go('roster')),
   tile('球隊公告','announce',()=>go('announcements')),
   tile('訓練登記','register',()=>go('register')),
   tile('課程報名','course',()=>A.service('my-courses')),
   tile('我的費用','fee',()=>A.service('my-fees'),b.unpaid),
   tile('球員卡','card',()=>A.service('my-card')),
   tile('賽事行程','trophy',()=>go('events')),
   contact]:[
   tile('發公告','compose',()=>A.admin('球隊公告')),
   tile('全隊出席','roster',()=>go('roster')),
   tile('球隊公告','announce',()=>go('announcements')),
   tile('賽事行程','trophy',()=>go('events')),
   tile('課程資訊','course',()=>A.service('my-courses')),
   tile('綁定球員','bind',()=>openVisitorService?openVisitorService('bind'):go('public')),
   ext('賽事成果','medal',clubSite+'?section=achievements#achievements'),
   contact,site],
  coach:[
   tile('點名','rollcall',()=>A.go('coach')),
   tile('出席名單','roster',()=>go('roster')),
   tile('訓練項目','sessions',()=>A.admin('場次管理')),
   tile('發公告','compose',()=>A.admin('球隊公告')),
   tile('球隊公告','announce',()=>go('announcements')),
   tile('賽事行程','trophy',()=>go('events')),
   tile('課程資訊','course',()=>A.service('my-courses')),
   contact,site],
  admin:[
   tile('點名','rollcall',()=>A.admin('點名')),
   tile('待審核','pending',()=>A.admin(b.pendingModule||'家庭綁定'),b.pending),
   tile('收費管理','fee',()=>A.admin('收費管理')),
   tile('課程報名','course',()=>A.admin('課程報名'),b.course),
   tile('場次管理','sessions',()=>A.admin('場次管理')),
   tile('球員名冊','players',()=>A.admin('球員名冊')),
   tile('發公告','compose',()=>A.admin('球隊公告')),
   tile('出席名單','roster',()=>go('roster')),
   tile('代為登記','proxy',()=>A.admin('代為登記')),
   tile('數據統計','stats',()=>A.admin('數據統計')),
   tile('訊息通知','notify',()=>A.admin('訊息通知')),
   tile('系統管理','system',()=>A.admin('系統管理'))]
 };
 const list=sets[kind]||sets.member;
 const menu=el('nav',{class:'home-tiles','aria-label':'球隊首頁',style:'--rows:'+Math.ceil(list.length/3)});
 list.forEach((t,i)=>{
  const inner=[homeIcon(t.icon),el('span',{class:'tile-label',text:t.label}),t.badge?el('span',{class:'tile-badge','aria-label':t.badge+' 件',text:t.badge>99?'99+':String(t.badge)}):null];
  const cls='home-tile '+(((i%3)+Math.floor(i/3))%2?'tile-mint':'tile-cream');
  menu.append(t.href?el('a',{class:cls,'data-tile':t.label,href:t.href,target:'_blank',rel:'noopener'},...inner):el('button',{type:'button',class:cls,'data-tile':t.label,click:t.run},...inner));
 });

 const overview=div('home-overview');
 const generalOnly=model.bound.length&&model.bound.every(p=>p.category==='一般球員')&&!model.coach&&!model.admin&&!model.staff;
 const next=member&&!generalOnly&&(model.bound.length||model.coach||model.admin||model.staff)?nextTrainingCard(model,openTraining):null;
 const detailsRegion=div('home-details');
 const newsRegion=div('home-details');
 const root=div('',menu,overview,el('footer',{class:'home-foot',text:'SPARTANS INLINE HOCKEY'}));
 const showDetails=(details,status)=>{
  const cards=[];
  const announcements=details?.announcements||model.announcements||[];
  newsRegion.replaceChildren(homeAnnouncementsCard(announcements,go,openAnnouncement));
  if(member&&model.admin) cards.push(homeAdminCard(details,openAdmin));
  if(member&&!model.admin&&model.bound.length&&details?.history) cards.push(homeHistoryCard(details.history));
  if(!member){
   cards.push(sec('球隊服務',el('p',{text:'登入 LINE 後可查看隊員功能與訓練資訊。'}),
    el('a',{href:entry+'?view=home',text:'隊員登入'})));
  }
  if(status==='loading') cards.push(el('p',{class:'muted',role:'status',text:'正在載入最新資訊…'}));
  if(status==='error') cards.push(sec('最新資訊暫時無法載入',btn('重試',load)));
  cards.push(homeEventsCard(homeUpcomingEvents(details?.events||model.sessions.filter(s=>s.type==='比賽'),model.courses),go));
  detailsRegion.replaceChildren(...cards);
 };
 const load=async()=>{
  showDetails(null,'loading');
  try {showDetails(await loadDetails(),null)}
  catch {showDetails(null,'error')}
 };
 overview.append(newsRegion);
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
   return div('home-line',div('',el('strong',{text:player.name}),el('p',{text:(record?.late&&status==='請假'?'臨時請假':status)}),
    pending.length?el('p',{class:'muted',text:'近期有 '+pending.length+' 場可登記但尚未回覆'}):null),
    record||pending.length?btn(pending.length?'去登記':'查看登記',
     ()=>openTraining(pending.length?pending[0]:next,player,'register'),
     pending.length?'primary':''):null);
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
// 公告放在宮格下方：重要的最新幾則先顯示內容，其他的列在下面
function homeAnnouncementsCard(announcements,go,openAnnouncement) {
 const byDate=(a,b)=>String(b.date||'').localeCompare(String(a.date||''));
 const all=[...announcements].sort((a,b)=>(b.important?1:0)-(a.important?1:0)||byDate(a,b));
 const top=all.slice(0,2),rest=all.slice(2,7);
 const fresh=x=>x.date&&Date.now()-Date.parse(String(x.date).slice(0,10).replaceAll('/','-')+'T00:00:00+08:00')<7*86400000;
 const lead=x=>div('home-news'+(x.important?' important':''),
  el('h3',{},x.important?txt('重要','news-tag'):fresh(x)?txt('新','news-tag new'):null,annTitle(x)),
  x.date?el('time',{text:String(x.date).slice(0,10)}):null,
  el('p',{class:'news-body',text:x.body||''}),
  x.body&&x.body.length>80?btn('看全文',()=>openAnnouncement(x)):null);
 return sec('球隊公告',...(all.length?[...top.map(lead),
  rest.length?div('home-news-more',...rest.map(x=>div('home-line',btn(annTitle(x),()=>openAnnouncement(x)),x.date?el('time',{text:String(x.date).slice(0,10)}):null))):null]:
  [el('p',{class:'muted',text:'目前沒有公告。'})]),btn('查看全部公告',()=>go('announcements')));
}
// 近期賽事：訓練場次裡的比賽＋課程報名裡的比賽，依日期排
function homeUpcomingEvents(sessions,courses){
 const t=new Date(Date.now()+8*3600000).toISOString().slice(0,10).replaceAll('-','/');
 const a=(sessions||[]).filter(s=>s.status!=='取消').map(s=>({title:s.title||s.type||'比賽',date:s.date,when:s.time||s.slot,location:s.location}));
 const b=(courses||[]).filter(c=>c.type==='比賽'&&(!c.date||c.date>=t)).map(c=>({title:c.name,date:c.date,when:c.signup?'報名中':'',location:c.location}));
 return [...a,...b].sort((x,y)=>String(x.date).localeCompare(String(y.date)));
}
function homeEventsCard(events,go) {
 const upcoming=events.slice(0,3);
 return sec('近期賽事',...(upcoming.length?upcoming.map(s=>div('home-line',div('',
  el('strong',{text:s.title}),el('p',{text:[s.date,s.when,s.location].filter(Boolean).join('　')})))):
  [el('p',{class:'muted',text:'目前沒有已公布的賽事。'})]),btn('查看賽事行程',()=>go('events')));
}

// 首頁要顯示哪一組宮格
function homeRoleKind(model,visitor){
 if(visitor)return 'visitor';
 if(model.admin)return 'admin';
 if(model.coach)return 'coach';
 if(model.staff)return 'staff';
 if(model.bound.length&&model.bound.every(p=>p.category==='一般球員'))return 'general';
 if(model.bound.length)return 'member';
 return 'visitor';
}

// 首頁宮格圖示：同一種風格（深綠粗外框、綠／金／米色平塗），跟原本六宮格的畫風一致
const HOME_ICON_COLORS={D:'#16422a',G:'#2a7a46',L:'#7dbb83',Y:'#f2b705',C:'#fdf6e2',K:'#2b2f2c'};
const HOME_ICONS={
 register:'<circle cx="19" cy="19" r="11" fill="D"/><path d="M13.5 19l4 4 7.5-8" fill="none" stroke="C" stroke-width="3.6"/><path d="M50 5l6 4-26 38-6-4z" fill="G"/><path d="M24 43l6 4q-2 8-11 8H8q-4 0-4-4.5T8 46h12z" fill="Y"/><ellipse cx="49" cy="52" rx="9" ry="4.5" fill="K"/>',
 roster:'<circle cx="17" cy="15" r="6" fill="Y"/><circle cx="47" cy="15" r="6" fill="Y"/><circle cx="32" cy="11" r="7" fill="Y"/><path d="M5 38q0-14 12-14t12 14zM35 38q0-14 12-14t12 14z" fill="G"/><rect x="18" y="24" width="28" height="34" rx="4" fill="C"/><rect x="26" y="20" width="12" height="7" rx="2" fill="Y"/><path d="M23 34l2.5 2.5 4-4.5M23 44l2.5 2.5 4-4.5M33 35h8M33 45h8" fill="none" stroke-width="3"/>',
 announce:'<path d="M8 27h12l24-13v38L20 39H8q-4 0-4-6t4-6z" fill="G"/><path d="M20 27l24-13v38L20 39z" fill="Y"/><path d="M13 39l4 14h7l-3-14z" fill="Y"/><path d="M51 22l7-5M52 33h8M51 44l7 5" fill="none" stroke="Y" stroke-width="4"/>',
 compose:'<path d="M6 27h11l20-11v32L17 37H6q-3 0-3-5t3-5z" fill="G"/><path d="M17 27l20-11v32L17 37z" fill="Y"/><path d="M11 37l3 12h6l-2-12z" fill="Y"/><circle cx="49" cy="45" r="12" fill="G"/><path d="M49 39v12M43 45h12" fill="none" stroke="C" stroke-width="4"/>',
 trophy:'<path d="M18 8h28v14q0 16-14 16T18 22z" fill="Y"/><path d="M18 13H9q0 13 11 15M46 13h9q0 13-11 15" fill="none"/><path d="M27 37h10v8H27z" fill="G"/><rect x="18" y="45" width="28" height="11" rx="3" fill="G"/><path d="M26 16l3 0" fill="none" stroke="C" stroke-width="3"/>',
 calendar:'<rect x="7" y="12" width="50" height="45" rx="6" fill="C"/><path d="M7 18q0-6 6-6h38q6 0 6 6v8H7z" fill="G"/><rect x="18" y="6" width="5" height="12" rx="2.5" fill="Y"/><rect x="41" y="6" width="5" height="12" rx="2.5" fill="Y"/><g stroke="none" fill="G"><rect x="14" y="31" width="8" height="6" rx="1.5"/><rect x="28" y="31" width="8" height="6" rx="1.5"/><rect x="42" y="31" width="8" height="6" rx="1.5"/><rect x="14" y="43" width="8" height="6" rx="1.5"/><rect x="42" y="43" width="8" height="6" rx="1.5"/></g><rect x="28" y="43" width="8" height="6" rx="1.5" fill="Y" stroke="none"/>',
 contact:'<path d="M28 22q16 0 16 12t-14 12l2 9-9-8q-11-2-11-13t16-12z" fill="L"/><path d="M26 8q20 0 20 14T27 37h-2l-12 9 2-11Q5 32 5 22T26 8z" fill="G"/><g fill="C" stroke="none"><circle cx="16" cy="22" r="3"/><circle cx="26" cy="22" r="3"/><circle cx="36" cy="22" r="3"/></g>',
 site:'<circle cx="32" cy="32" r="25" fill="G"/><path d="M32 7q-14 12-14 25t14 25q14-12 14-25T32 7zM7 32h50M11 19h42M11 45h42M32 7v50" fill="none"/><path d="M18 32q0-13 14-25-14 3-21 12-4 6-4 13z" fill="Y" stroke="none" opacity=".9"/><path d="M46 32q0 13-14 25 14-3 21-12 4-6 4-13z" fill="Y" stroke="none" opacity=".9"/><circle cx="32" cy="32" r="25" fill="none"/>',
 course:'<path d="M32 6L47 50H17z" fill="Y"/><path d="M25.5 25h13l3 9h-19zM21 40h22" fill="G"/><path d="M21 40h22l2 6H19z" fill="G"/><rect x="9" y="50" width="46" height="8" rx="3" fill="G"/>',
 fee:'<rect x="5" y="16" width="46" height="38" rx="6" fill="G"/><path d="M5 22q0-6 6-6h30l4-6h6v6" fill="none"/><rect x="36" y="28" width="16" height="14" rx="4" fill="L"/><circle cx="44" cy="35" r="3" fill="C"/><circle cx="21" cy="12" r="10" fill="Y"/><path d="M21 7v10M18 9.5h5q2 0 2 2t-2 2h-4q-2 0-2 2t2 2h5" fill="none" stroke-width="2.4"/>',
 card:'<rect x="5" y="12" width="54" height="40" rx="6" fill="C"/><path d="M5 18q0-6 6-6h42q6 0 6 6v4H5z" fill="G"/><rect x="11" y="27" width="17" height="19" rx="3" fill="L"/><circle cx="19.5" cy="33" r="4" fill="Y"/><path d="M13 45q0-7 6.5-7t6.5 7" fill="Y"/><path d="M34 30h18M34 37h18M34 44h11" fill="none" stroke="G" stroke-width="3.5"/>',
 rollcall:'<rect x="10" y="10" width="44" height="48" rx="5" fill="C"/><rect x="23" y="5" width="18" height="10" rx="3" fill="Y"/><g fill="none" stroke-width="3.5"><path d="M17 25l3 3 6-6M17 37l3 3 6-6" stroke="G"/><path d="M31 25h16M31 37h16M31 49h16"/><path d="M18 49h7" stroke="#c2410c"/></g>',
 sessions:'<rect x="5" y="10" width="40" height="38" rx="5" fill="C"/><path d="M5 15q0-5 5-5h30q5 0 5 5v6H5z" fill="G"/><rect x="13" y="5" width="4" height="10" rx="2" fill="Y"/><rect x="33" y="5" width="4" height="10" rx="2" fill="Y"/><g stroke="none" fill="G"><rect x="11" y="27" width="7" height="5" rx="1"/><rect x="22" y="27" width="7" height="5" rx="1"/><rect x="11" y="37" width="7" height="5" rx="1"/></g><circle cx="45" cy="44" r="14" fill="Y"/><path d="M45 36v8l6 4" fill="none" stroke-width="3.5"/>',
 players:'<path d="M20 8l-14 8 5 12 6-3v31h30V25l6 3 5-12-14-8q-3 6-12 6T20 8z" fill="G"/><path d="M27 31h10M32 31v16" fill="none" stroke="Y" stroke-width="4.5"/>',
 family:'<path d="M32 6L5 29h7v27h40V29h7z" fill="G"/><path d="M32 24q4-6 9-2.5t-1 10.5l-8 8-8-8q-6-7-1-10.5t9 2.5z" fill="Y"/><rect x="27" y="44" width="10" height="12" fill="C"/>',
 stats:'<path d="M6 56h52" fill="none"/><rect x="10" y="34" width="10" height="22" rx="2" fill="L"/><rect x="27" y="22" width="10" height="34" rx="2" fill="G"/><rect x="44" y="10" width="10" height="46" rx="2" fill="Y"/>',
 notify:'<path d="M32 6q3 0 3 4 13 3 13 18v12l6 8H10l6-8V28q0-15 13-18 0-4 3-4z" fill="Y"/><path d="M25 52q0 7 7 7t7-7z" fill="G"/><path d="M50 12q6 5 7 13M14 12q-6 5-7 13" fill="none" stroke="G"/>',
 system:'<path d="M28 5h8l1.5 7 5 2 6-4 6 6-4 6 2 5 7 1.5v8l-7 1.5-2 5 4 6-6 6-6-4-5 2L36 59h-8l-1.5-7-5-2-6 4-6-6 4-6-2-5L5 36v-8l7-1.5 2-5-4-6 6-6 6 4 5-2z" fill="G"/><circle cx="32" cy="32" r="9" fill="Y"/>',
 pending:'<path d="M6 36l9-24h34l9 24v18q0 4-4 4H10q-4 0-4-4z" fill="C"/><path d="M6 36h15l3 7h16l3-7h15v18q0 4-4 4H10q-4 0-4-4z" fill="G"/><path d="M32 16v15M25 24l7 7 7-7" fill="none" stroke="Y" stroke-width="4"/>',
 proxy:'<rect x="7" y="9" width="36" height="46" rx="5" fill="C"/><path d="M14 21h20M14 30h20M14 39h11" fill="none" stroke="G" stroke-width="3.5"/><path d="M51 18l7 7-22 22-10 3 3-10z" fill="Y"/><path d="M46 23l7 7" fill="none"/>',
 intro:'<path d="M32 5l23 8v17q0 18-23 29Q9 48 9 30V13z" fill="G"/><path d="M32 17l4 9 9.5 1-7 6.5 2 9.5-8.5-5-8.5 5 2-9.5-7-6.5 9.5-1z" fill="Y"/>',
 trial:'<path d="M14 6h15v20l18 7q7 3 7 10v5H10z" fill="G"/><path d="M29 22h-7M29 15h-7" fill="none" stroke="Y" stroke-width="3"/><path d="M8 48h48" fill="none"/><g fill="Y"><circle cx="16" cy="54" r="5"/><circle cx="30" cy="54" r="5"/><circle cx="44" cy="54" r="5"/></g>',
 bind:'<rect x="5" y="22" width="30" height="20" rx="10" fill="G"/><rect x="29" y="22" width="30" height="20" rx="10" fill="Y"/><rect x="13" y="28" width="14" height="8" rx="4" fill="C"/><rect x="37" y="28" width="14" height="8" rx="4" fill="C"/>',
 medal:'<path d="M18 4h11l7 22H25zM46 4H35l-7 22h11z" fill="G"/><circle cx="32" cy="42" r="17" fill="Y"/><path d="M32 33l3 6.5 7 .7-5.2 4.7 1.5 7-6.3-3.6-6.3 3.6 1.5-7L22 40.2l7-.7z" fill="G" stroke-width="2"/>'
};
function homeIcon(name){
 const body=(HOME_ICONS[name]||HOME_ICONS.site).replace(/(fill|stroke)="([A-Z])"/g,(m,k,c)=>k+'="'+(HOME_ICON_COLORS[c]||c)+'"');
 const svg='<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" stroke="#16422a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">'+body+'</svg>';
 const span=document.createElement('span');span.className='tile-icon';span.innerHTML=svg;return span;
}

// 宮格右上角的數字（待審核、未繳），資料晚到時再補上
function setTileBadge(label,n){
 document.querySelectorAll('.home-tile[data-tile="'+label+'"]').forEach(t=>{
  t.querySelector('.tile-badge')?.remove();
  if(n>0)t.append(el('span',{class:'tile-badge','aria-label':n+' 件',text:n>99?'99+':String(n)}));
 });
}
