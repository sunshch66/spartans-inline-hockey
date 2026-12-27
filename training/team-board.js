'use strict';
// 第十五批：本週總覽、比賽報名名單（領隊、教練）、一般球員的出席名單（自己報名的課程）。
// 每次打開都向後端重讀；第三十一批起先顯示同一身分上次的結果（依身分分開存，換身分看不到別人的資料）。

// 敏感總覽只顯示本次伺服器回傳，不讀取舊版 localStorage 快取。
// 已驗證的角色、帳號及請求世代相同時，僅共用同時進行的請求。
const boardReads_=new Map();
function boardScopeKey(action){
 if(typeof stateCacheKey!=='string'||!stateCacheKey||typeof verifiedAuthScope!=='string'||!verifiedAuthScope.startsWith(stateCacheKey+'|')||!data)return '';
 return JSON.stringify([action,verifiedAuthScope,roleRequestScope()]);
}
function boardReadOnce_(action,key){
 if(!key)return api(action);
 if(boardReads_.has(key))return boardReads_.get(key);
 const pending=api(action).finally(()=>{if(boardReads_.get(key)===pending)boardReads_.delete(key)});
 boardReads_.set(key,pending);
 return pending;
}
function boardLoad(title,action,body,empty){
 const key=boardScopeKey(action),requestScope=roleRequestScope();
 const box=sec(title,el('p',{class:'muted',role:'status',text:'正在載入…'}));
 const current=()=>box.isConnected&&requestScope===roleRequestScope()&&key===boardScopeKey(action);
 boardReadOnce_(action,key).then(d=>{
  if(current())box.replaceChildren(h(title),...body(d));
 }).catch(e=>{
  if(current())box.replaceChildren(h(title),el('p',{class:'warn',text:(empty||title)+'載入失敗：'+e.message}),btn('重新載入',()=>render()));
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
function weekManagementVisible(d){return !!(d&&!d.parentView&&!parentView()&&(d.admin||d.staff||d.coach||d.finance))}
function weekBody(d){
 const management=weekManagementVisible(data);
 const out=[el('p',{class:'muted',text:'本週 '+boardDate(d.from)+' ～ '+boardDate(d.to)})];
 if(management&&d.team){
  const t=d.team,att=t.attendance||{};
  out.push(el('h3',{text:'全隊'}),div('member-stats',
   boardStat(boardMoney(t.unpaid),'未繳總額（'+t.unpaidCount+' 筆）'),
   boardStat(att.rate===null||att.rate===undefined?'—':att.rate+'%','本月出席率'),
   boardStat(String(att.sessions||0),'本月已點名場次')));
  if(typeof statsTrialNote62==='function'){const n=statsTrialNote62();if(n)out.push(n)}
  if(t.tbd)out.push(el('p',{class:'muted',text:'另有 '+t.tbd+' 筆金額待定，沒有算在未繳總額裡。'}));
  out.push(btn('看收費管理',()=>openAdminCenter('收費管理'),'full'));
 }
 if(d.mine&&d.mine.length){
  out.push(el('h3',{text:d.mine.length>1?'我的球員':'我的資料'}));
  d.mine.forEach(p=>{
   const fee=p.unpaid?'未繳 '+boardMoney(p.unpaid):p.tbd?'':'目前沒有未繳費用';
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
   const line=s.status==='取消'?'停練'+(reason?'：'+reason:''):management?'出席 '+(c?.attend||0)+'、請假 '+(c?.leave||0)+'、未回覆 '+(c?.pending||0)+(c?.trial?'、試訓 '+c.trial:''):'';
   const open=data.sessions.some(x=>x.id===s.id);
   out.push(div('home-line',div('',el('strong',{text:boardDate(s.date)+' '+s.slot+(s.time?' '+s.time:'')}),line?el('p',{class:s.status==='取消'?'muted':'',text:line}):null),
    management&&open&&s.status!=='取消'?btn('名單',()=>{day=s.date;slot=s.id;showMemberPage('roster')}):null));
  });
 }
 out.push(el('h3',{text:d.general?'接下來的課程和比賽':'接下來的比賽'}));
 const matches=d.matches.filter(m=>!archivedMemberGame(m));if(!matches.length)out.push(el('p',{class:'muted',text:'目前沒有已公布的'+(d.general?'課程或比賽':'比賽')+'。'}));
 matches.forEach(m=>{
  const due=m.open?'報名截止 '+(m.deadline?boardDate(m.deadline):'未定'):m.deadline?'已截止報名':'';
  out.push(div('home-line',div('',el('strong',{},txt(m.type&&m.type!=='比賽'?'課程':'比賽','course-type'),' '+m.name),el('p',{text:[boardDate(m.date),m.location].filter(Boolean).join('　')}),due?el('p',{class:m.open?'':'muted',text:due}):null)));
 });
 return out;
}

// ===== 比賽報名名單（領隊、教練）=====
function gamesBoardPage(){return boardLoad('比賽報名','matchBoard',gamesBoardBody,'比賽')}
function gamesBoardBody(d){
 const out=[el('p',{class:'muted',text:'各場比賽的報名名單。球員報名在「報名專區」，由家長送出、管理員審核。'})];
 if(d.canRegister)out.push(btn('幫我的球員報名',()=>showMemberPage('courses'),'full'));
 const games=d.games.filter(g=>!archivedMemberGame(g));if(!games.length)out.push(emptyState('🏆','目前沒有接下來的比賽'));
 games.forEach(g=>{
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
