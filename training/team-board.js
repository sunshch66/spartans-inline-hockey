'use strict';
// 第十五批：本週總覽、比賽報名名單（領隊、教練）、一般球員的出席名單（自己報名的課程）。
// 每次打開都向後端重讀；第三十一批起先顯示同一身分上次的結果（依身分分開存，換身分看不到別人的資料）。

// 第三十一批：同一個身分（同一支手機、同一個登入、同一個模式）先顯示上次的結果，背景再更新；換身分就是另一份
function boardScopeKey(action){
 if(typeof stateCacheKey!=='string'||!stateCacheKey||!data||(typeof previewAs==='function'&&previewAs()))return '';
 const bound=Array.isArray(data.bound)?data.bound:[];
 const privileged=!!(data.superAdmin||data.admin||data.coach||data.staff)&&!data.parentView&&!(typeof previewAs==='function'&&previewAs());
 const internalOnly=bound.length>0&&bound.every(p=>p.category==='正式球員'&&!p.externalKind);
 // Restricted and preview views only render fresh server-scoped results.
 if(!privileged&&!internalOnly)return '';
 return 'spartans-board:v2:'+action+':'+stateCacheKey;
}
function boardCached(key){try{if(!key)return null;const c=JSON.parse(localStorage.getItem(key)||'null');return c&&c.day===todayTaipei()&&Date.now()-c.t<12*3600000?c.data:null}catch{return null}}
function boardLoad(title,action,body,empty){
 const key=boardScopeKey(action), requestStateKey=stateCacheKey;
 const cached=boardCached(key);
 let shown=null;try{shown=cached?body(cached):null}catch{shown=null}
 const box=shown?sec(title,...shown,el('p',{class:'muted board-refresh',role:'status',text:'更新中…'})):sec(title,el('p',{class:'muted',role:'status',text:'正在載入…'}));
 api(action).then(d=>{
  if(requestStateKey!==stateCacheKey||key!==boardScopeKey(action))return;
  try{if(key)localStorage.setItem(key,JSON.stringify({t:Date.now(),day:todayTaipei(),data:d}))}catch{}
  if(box.isConnected)box.replaceChildren(h(title),...body(d));
 }).catch(e=>{
  if(!box.isConnected)return;
  if(shown){const n=box.querySelector('.board-refresh');if(n)n.replaceWith(el('p',{class:'warn',text:'更新沒有成功，顯示的是剛才的資料：'+e.message}));return}
  box.replaceChildren(h(title),el('p',{class:'warn',text:(empty||title)+'載入失敗：'+e.message}),btn('重新載入',()=>render()));
 });
 return box;
}
const boardWeekday=d=>'日一二三四五六'[new Date(String(d).replaceAll('/','-')+'T00:00:00Z').getUTCDay()];
const boardDate=d=>d?String(d).slice(5)+'（'+boardWeekday(d)+'）':'';
const boardMoney=n=>'$'+Number(n||0).toLocaleString('en-US');
function boardStat(value,label){return div('member-stat',el('b',{text:value}),el('small',{text:label}))}
function boardRegPill(s){return s==='待審核'?el('small',{class:'muted',text:'待審核'}):null}

// ===== 本週總覽（上方按鈕）=====
function weekPage(){return boardLoad('本週總覽','weekOverview',weekBody)}
function weekBody(d){
 const out=[el('p',{class:'muted',text:'本週 '+boardDate(d.from)+' ～ '+boardDate(d.to)})];
 if(d.team){
  const t=d.team,att=t.attendance||{};
  out.push(el('h3',{text:'全隊'}),div('member-stats',
   boardStat(boardMoney(t.unpaid),'未繳總額（'+t.unpaidCount+' 筆）'),
   boardStat(att.rate===null||att.rate===undefined?'—':att.rate+'%','本月出席率'),
   boardStat(String(att.sessions||0),'本月已點名場次')));
  if(t.tbd)out.push(el('p',{class:'muted',text:'另有 '+t.tbd+' 筆金額待定，沒有算在未繳總額裡。'}));
  out.push(btn('看收費管理',()=>openAdminCenter('收費管理'),'full'));
 }
 if(d.mine&&d.mine.length){
  out.push(el('h3',{text:d.mine.length>1?'我的球員':'我的資料'}));
  d.mine.forEach(p=>{
   const fee=p.unpaid?'未繳 '+boardMoney(p.unpaid):p.tbd?'':'費用都繳清了';
   out.push(div('card',el('strong',{text:p.name}),
    d.general?null:el('p',{text:'本月出席 '+p.attend+' 次'+(p.total?'（已點名 '+p.total+' 場）':'')}),
    el('p',{text:[fee,p.tbd?'金額待定 '+p.tbd+' 筆':''].filter(Boolean).join('、')})));
  });
  out.push(btn('看我的費用',()=>showMemberPage('fees'),'full'));
 }
 if(!d.general){
  out.push(el('h3',{text:'本週訓練'}));
  if(!d.week.length)out.push(el('p',{class:'muted',text:'本週沒有訓練場次。'}));
  d.week.forEach(s=>{
   const c=s.counts;
   const reason=data.sessions.find(x=>x.id===s.id)?.reason;
   const line=s.status==='取消'?'停練'+(reason?'：'+reason:''):'出席 '+c.attend+'、請假 '+c.leave+'、未回覆 '+c.pending+(c.trial?'、試訓 '+c.trial:'');
   const open=data.sessions.some(x=>x.id===s.id);
   out.push(div('home-line',div('',el('strong',{text:boardDate(s.date)+' '+s.slot+(s.time?' '+s.time:'')}),el('p',{class:s.status==='取消'?'muted':'',text:line})),
    open&&s.status!=='取消'?btn('名單',()=>{day=s.date;slot=s.id;showMemberPage('roster')}):null));
  });
 }
 out.push(el('h3',{text:d.general?'接下來的課程和比賽':'接下來的比賽'}));
 if(!d.matches.length)out.push(el('p',{class:'muted',text:'目前沒有已公布的'+(d.general?'課程或比賽':'比賽')+'。'}));
 d.matches.forEach(m=>{
  const due=m.open?'報名截止 '+(m.deadline?boardDate(m.deadline):'未定'):m.deadline?'已截止報名':'';
  out.push(div('home-line',div('',el('strong',{text:m.name}),el('p',{text:[boardDate(m.date),m.location].filter(Boolean).join('　')}),due?el('p',{class:m.open?'':'muted',text:due}):null)));
 });
 return out;
}

// ===== 比賽報名名單（領隊、教練）=====
function gamesBoardPage(){return boardLoad('比賽報名','matchBoard',gamesBoardBody,'比賽')}
function gamesBoardBody(d){
 const out=[el('p',{class:'muted',text:'各場比賽的報名名單。球員報名在「報名專區」，由家長送出、管理員審核。'})];
 if(d.canRegister)out.push(btn('幫我的球員報名',()=>showMemberPage('courses'),'full'));
 if(!d.games.length)out.push(emptyState('🏆','目前沒有接下來的比賽'));
 d.games.forEach(g=>{
  const meta=[g.date,g.location,g.deadline?'報名截止 '+g.deadline:''].filter(Boolean).join('｜');
  out.push(div('card game-card',
   div('fee-player-head',el('h3',{text:g.name}),feeStatusPill(g.open?'報名中':g.status==='報名中'?'截止報名':g.status)),
   meta?el('p',{class:'muted',text:meta}):null,
   g.note?el('p',{class:'game-note',text:g.note}):null,
   ...g.groups.map(x=>div('game-roster',el('h4',{text:x.name+'（'+x.players.length+' 人）'}),
    x.rule?el('small',{class:'muted',text:x.rule}):null,
    x.players.length?el('ul',{class:'game-roster-list'},...x.players.map(p=>el('li',{},el('span',{text:p.name}),boardRegPill(p.status))))
     :el('p',{class:'muted',text:'還沒有人報名。'})))));
 });
 return out;
}

// ===== 一般球員的出席名單：自己報名的課程 =====
function courseRosterPage(){return boardLoad('出席名單','courseRoster',courseRosterBody,'課程名單')}
function courseRosterBody(d){
 if(!d.courses.length)return [emptyState('📋','還沒有報名課程'),btn('去報名專區',()=>showMemberPage('courses'),'primary full')];
 const out=[el('p',{class:'muted',text:'這裡是你報名的課程，同一班的名單。'})];
 d.courses.forEach(c=>{
  const meta=[c.date,c.location].filter(Boolean).join('｜');
  out.push(div('card game-card',
   div('fee-player-head',el('h3',{},txt(c.type||'課程','course-type'),c.name),feeStatusPill(c.status)),
   meta?el('p',{class:'muted',text:meta}):null,
   ...c.groups.map(x=>div('game-roster',el('h4',{text:x.name+'（'+x.players.length+' 人）'}),
    el('p',{text:'我的報名：'+x.mine.map(r=>r.name+(r.status==='待審核'?'（待審核）':'')).join('、')}),
    el('ul',{class:'game-roster-list'},...x.players.map(p=>el('li',{},el('span',{text:p.name}),boardRegPill(p.status))))))));
 });
 return out;
}
