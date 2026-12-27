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

function registrationMetaIcon(icon){
 const symbol={'🕒':'clock','📍':'pin','📢':'megaphone'}[icon];
 return el('span',{class:'line-icon'+(symbol?' training-meta-icon icon-'+symbol:''),'aria-hidden':'true',text:symbol?'':icon});
}
function registrationIconLine(icon,text,className) {
 return el('span',{class:'training-icon-line '+className},registrationMetaIcon(icon),txt(text));
}

function trainingItemLine(item) {
 return registrationIconLine(trainingIcons[item]||'🎯',item,'training-item '+(item==='短桿訓練'?'item-short':'item-long'));
}

// ===== 第三十、三十一批（2026-12-19）=====
// 1. 一次只登記一個孩子（單孩、多孩家長同一套），上方切換孩子；場次卡片上仍看得到每個孩子的狀態
// 2. 出席、請假按下去就存；等後端確認寫入才顯示「已儲存」，提示放在按鈕正上方；請假原因保留、選填
// 3. 日期列左右滑、往後滑會再載入後面的日期；滑離今天時左邊出現「今天」
// 4. 「多選」打開月曆（iOS 行事曆的樣子）：點一天在下面直接按出席／請假；多選模式點幾天、剔掉某個半天，一次存目前的孩子
let registrationSave=null;
let registrationReasonDraft=null;
let registrationKids=[];
let registrationQueue=Promise.resolve();
let regNoteDraft=null;
const regStripPosition={register:{left:0,day:''},roster:{left:0,day:''},staff:{left:0,day:''}};
let regCal={open:false,month:'',sel:[],q:{},busy:{},sending:false,msg:null,note:'',key:''};
let regCalTimer=0;
let regCalSwipeAt=0;
// 請假原因只對目前的孩子、目前的日子；有動過欄位才算數（清空也算）
function regNoteReset(){regCal.note='';regCal.noteSet=false}
let regMore={key:'',sessions:[],roster:{},loaded:[],loading:{},ahead:'',ended:false,months:{}};
function regKey(){return (typeof stateCacheKey==='string'?stateCacheKey:'')+'|'+todayTaipei()}
function regStore(){if(regMore.key!==regKey())regMore={key:regKey(),sessions:[],roster:{},loaded:[],loading:{},ahead:'',ended:false,months:{}};return regMore}
function regSessionsAll(){const m=regStore(),ids=new Set(data.sessions.map(s=>s.id));return [...data.sessions,...m.sessions.filter(s=>!ids.has(s.id))]}
function regRosterOf(id){return data.roster[id]||regStore().roster[id]||null}
function regRecord(sid,pid=player){return regRosterOf(sid)?.list.find(p=>p.id===pid)}
const REG_ORDER={早上:0,下午:1,晚上:2};
// 同日場次結束後仍保留到台灣午夜；是否可登記另外判斷。
function regVisibleOnSchedule(s,td=todayTaipei()){
 const day=String(s?.date||'').replaceAll('-','/');
 return /^\d{4}\/\d{2}\/\d{2}$/.test(day)&&day>=td;
}
function regLiveForDay(d){return regSessionsForDay(d).filter(s=>regVisibleOnSchedule(s))}
function regSessionsForDay(d){return regSessionsAll().filter(s=>s.date===d).sort((a,b)=>(REG_ORDER[a.slot]??9)-(REG_ORDER[b.slot]??9))}
// 第三十九批：過了結束時間的場次不再列（進歷史）
function regDates(){const td=todayTaipei();return [...new Set(regSessionsAll().filter(s=>s.date>=td&&regVisibleOnSchedule(s,td)).map(s=>s.date))].sort()}
function regCurrent(){return regSessionsAll().find(s=>s.id===slot)}
function regAddDays(d,n){const t=new Date(d.replaceAll('/','-')+'T00:00:00Z').getTime()+n*86400000;const x=new Date(t);return x.getUTCFullYear()+'/'+String(x.getUTCMonth()+1).padStart(2,'0')+'/'+String(x.getUTCDate()).padStart(2,'0')}
function regLoad(from,to){
 const m=regStore(),k=from+'~'+to;
 if(m.loaded.includes(k))return Promise.resolve(true);
 if(m.loading[k])return m.loading[k];
 return m.loading[k]=api('regRange',{from,to}).then(d=>{
  if(m!==regStore())return false;
  const at=new Map(m.sessions.map((s,i)=>[s.id,i]));
  (d.sessions||[]).forEach(s=>{if(at.has(s.id))m.sessions[at.get(s.id)]=s;else m.sessions.push(s)});
  Object.assign(m.roster,d.roster||{});
  m.loaded.push(k);
  return (d.sessions||[]).length>0;
 }).finally(()=>{delete m.loading[k]});
}
function regRerender(){
 if(typeof editOpenPending!=='undefined'&&editOpenPending)return;
 if(!data||(view!=='register'&&!(view==='roster'&&document.querySelector('.roster-browse'))))return;
 const a=document.activeElement;
 if(a&&['INPUT','TEXTAREA'].includes(a.tagName)&&a.closest('#app'))return;
 render();
}
// 往後的日期：先載入今天起 62 天，滑到最右邊再往後載
function regEnsureAhead(){
 const m=regStore();
 if(m.ahead||m.ended||m.paging||m.loadError)return;
 return regLoadMore();
}
function regLoadMore(){
 const m=regStore();
 if(m.ended||m.paging||Object.keys(m.loading).length)return;
 const limit=regAddDays(todayTaipei(),180);
 m.paging=true;m.loadError=false;
 return (async()=>{
  try{
   while(m===regStore()&&!m.ended){
    const from=m.ahead?regAddDays(m.ahead,1):todayTaipei();
    if(from>limit){m.ended=true;break}
    const to=[regAddDays(from,62),limit].sort()[0];
    const any=await regLoad(from,to);
    if(m!==regStore())return;
    m.ahead=to;m.ended=to>=limit;
    if(any&&regDates().length>=4)break;
    // Empty or sparse ranges can still have subsequent dates; continue until four visible dates or the cap.
   }
  }catch{if(m===regStore())m.loadError=true;}
  finally{
   m.paging=false;
   if(m===regStore())regRerender();
  }
 })();
}

function registrationAttendance(session,child,memberCard=false) {
 const record=regRecord(session.id,child.id);
 const status=registrationState(session,record);
 const label=memberCard?(status==='不可登記'?'不適用':status==='請假'&&record?.late?'臨時請假':status):(({出席:'已出席',請假:'已請假',尚未登記:'未登記'})[status]||status);
 return statePill(status,label);
}
function registrationSaveResult(session,child){
 const r=registrationSave;
 return r?.model===data&&r.items?.some(it=>it.sessionId===session.id&&it.playerId===child.id)?r:null;
}
// 第二十二批：每一場的「看出席名單」（家長、球員不用再切到出席名單頁）
// A background refresh redraws #app. Snapshot the live details elements before that
// happens, so even a just-tapped summary keeps its state without waiting for toggle.
let regRosterUiScope='';
const regRosterUiStates=new Map(),regRosterUiOwners=new WeakMap();
function registrationRosterUi(sessionId){
 const key=regKey();
 if(regRosterUiScope!==key){regRosterUiScope=key;regRosterUiStates.clear()}
 let state=regRosterUiStates.get(sessionId);
 if(!state){state=new Map();regRosterUiStates.set(sessionId,state)}
 return state;
}
function captureRegistrationRosterOpen(root){
 const key=regKey();
 if(key!==regRosterUiScope)return;
 for(const element of root.querySelectorAll('details.reg-roster, details.r37-group')){
  const owner=regRosterUiOwners.get(element);
  if(owner?.key===key&&(!owner.autoFit||owner.state.has(owner.part)))owner.state.set(owner.part,element.open);
 }
}
function registrationRosterDetail(element,state,part,initial,autoFit=false){
 element.open=state.get(part)??initial;
 regRosterUiOwners.set(element,{key:regRosterUiScope,state,part,autoFit});
 // A deliberate click (including keyboard activation) overrides the default for this session.
 if(autoFit)element.querySelector('summary')?.addEventListener('click',()=>state.set(part,!element.open));
 return element;
}
function regLeaveFits(viewport,bottom){return viewport>0&&bottom>0&&bottom+12<=viewport}
function fitRegistrationLeaveRoster(box){
 if(!box?.isConnected||!box.open)return;
 const leave=box.querySelector('details.r37-group.is-no');
 const owner=leave&&regRosterUiOwners.get(leave);
 if(!owner?.autoFit||owner.state.has(owner.part))return;
 // Measure the real expanded content before painting, including all four-column rows.
 leave.open=true;
 const nav=document.getElementById('tabbar'),navTop=nav?.getBoundingClientRect().top;
 const viewport=Math.min(window.innerHeight,window.visualViewport?.height??window.innerHeight,navTop>0?navTop:Infinity);
 const bottom=box.getBoundingClientRect().bottom+window.scrollY;
 leave.open=regLeaveFits(viewport,bottom);
}
window.addEventListener?.('resize',()=>document.querySelectorAll('details.reg-roster').forEach(fitRegistrationLeaveRoster));
function registrationRosterPeek(session,autoFit=false){
 const record=regRosterOf(session.id);
 if(!record||session.status==='取消')return null;
 const c=record.counts||{}, ui=registrationRosterUi(session.id);
 // 已出席展開、請假只有完整放入可視空間才展開；未登記維持收合。
 const groups=[['出席','已出席',true],['請假','請假',false],['尚未登記','未登記',false]];
 const body=div('reg-roster-body r37-roster');
 for(const [value,label,open] of groups){
  const list=record.list.filter(p=>(p.status||'尚未登記')===value);
  // 第三十九批：一行四個；臨時請假（截止後才請假）不寫字，名字改橘色
  const cls='r37-group is-'+({出席:'yes',請假:'no',尚未登記:'pending'}[value]);
  const title=[dotFor(value),label+' '+list.length+' 人',value==='請假'&&list.some(p=>p.late)?el('small',{class:'r39-late-note',text:'橘色＝臨時請假'}):null];
  if(!list.length){body.append(div(cls,div('r37-empty-title',...title)));continue}
  const names=el('div',{class:'r37-names'},...list.map(p=>el('span',{class:'r37-name'+(catName(p.category)==='臨時試訓'?' is-trial':'')+(value==='請假'&&p.late?' is-late':''),
   ...(value==='請假'&&p.late?{title:'臨時請假'}:{})},
   el('span',{class:'r37-name-pair'},el('b',{class:'r127-number',text:String(p.number??'').trim()?'#'+String(p.number).trim():'','aria-hidden':String(p.number??'').trim()?null:'true'}),el('span',{class:'r37-player-text'+(String(p.name||'').trim().length>4?' is-long':''),text:String(p.name||'').trim()})))));
  const d=el('details',{class:cls},el('summary',{},...title),names);
  body.append(registrationRosterDetail(d,ui,value,open,autoFit&&value==='請假'));
 }
 const attend=(c.attend||0)+(c.trial||0);
 const box=el('details',{class:'reg-roster'},el('summary',{text:'出席名單（出席 '+attend+'・請假 '+(c.leave||0)+'・未登記 '+(c.pending||0)+'）'}),body);
 registrationRosterDetail(box,ui,'roster',true);
 if(autoFit)queueMicrotask(()=>fitRegistrationLeaveRoster(box));
 return box;
}
function restoreRegistrationDraft(){}
// 存好之後，把畫面上的人數和狀態改成新的（正式資料和往後日期的資料都改）
function regApply({sessionId,playerId,status,note}){
 [data.roster[sessionId],regStore().roster[sessionId]].forEach(roster=>{
  const record=roster?.list.find(p=>p.id===playerId);
  if(!record)return;
  if(record.status!==status&&roster.counts){
   const keys=record.category==='臨時試訓'?{出席:'trial'}:{出席:'attend',請假:'leave',尚未登記:'pending'};
   const before=keys[record.status||'尚未登記'],after=keys[status];
   if(before)roster.counts[before]=Math.max(0,(roster.counts[before]||0)-1);
   if(after)roster.counts[after]=(roster.counts[after]||0)+1;
  }
  record.status=status;record.note=String(note||'').trim();
  const s=regSessionsAll().find(x=>x.id===sessionId);
  record.late=status==='請假'&&!!s?.closed;
 });
}
function updateRegistrationRoster(model,it){regApply(it)}

function registrationSlotCards(sessions,showNames,saving) {
 const items=sessions.map(session=>{
  const {item,note}=trainingContent(session);
  return {session,item,note,wide:note.includes('\n')||Array.from(note).length>24};
 });
 for(let index=0;index<items.length;index++){
  if(items[index].wide)continue;
  const next=items[index+1];
  if(next&&!next.wide)index++;
  else items[index].wide=true;
 }
 return el('div',{class:'training-slots registration-slots'},...items.map(({session,item,note,wide})=>{
  const counts=regRosterOf(session.id)?.counts;
  const selected=session.id===slot;
  const children=showNames?data.bound:data.bound.filter(child=>child.id===player);
  if(session.status==='取消')return el('button',{
   type:'button',class:'training-slot is-stopped'+(selected?' is-current':'')+(wide?' training-slot-wide':''),
   'aria-pressed':String(selected),disabled:saving,click:()=>{slot=session.id;regNoteDraft=null;render()}
  },el('span',{class:'training-slot-title'},el('strong',{text:session.slot||'訓練'})),
   el('span',{class:'training-slot-stop',text:'停練'}));
  return el('button',{
   type:'button',class:'training-slot'+(selected?' is-current':'')+(wide?' training-slot-wide':''),
   'aria-pressed':String(selected),disabled:saving,click:()=>{slot=session.id;regNoteDraft=null;render()}
  },
   el('span',{class:'training-slot-title'},
    el('strong',{text:session.slot||'訓練'}),
    item?trainingItemLine(item):session.type?txt(session.type,'training-item'):null),
   session.time?registrationIconLine('🕒',session.time,'training-time'):null,
   session.location?registrationIconLine('📍',session.location,'training-location'):null,
   note?el('span',{class:'training-note training-icon-line'},registrationMetaIcon('📢'),el('span',{},el('b',{class:'visually-hidden',text:'提醒：'}),note)):null,
   el('span',{class:'training-slot-footer'},
    el('span',{class:'training-slot-status'},
     ...children.map(child=>el('span',{class:'training-attendance'+(child.id===player?' is-me':'')},
      showNames?el('span',{class:'training-child'},el('b',{text:child.name})):null,
      registrationAttendance(session,child)))),
    el('span',{class:'training-slot-meta'},
     txt('出席'+((counts?.attend||0)+(counts?.trial||0))+'・請假'+(counts?.leave||0),'training-slot-count'),
     session.closed&&session.status!=='取消'?txt('已截止','danger training-slot-closed'):null))
  );
 }));
}

// 2026-12-26 Brian：登記截止改成訓練前一天 23:59（原本 22:00）
// 第三十九批：還沒截止寫「12/19 23:59 截止」，過了截止時間寫「已截止」
function registrationDeadline(sessions=regSessionsForDay(day)){
 if(!sessions.length)return '';
 const t=new Date(day.replaceAll('/','-')+'T00:00:00+08:00').getTime()-60000;
 if(Date.now()>=t)return '已截止';
 return new Date(t).toLocaleString('zh-TW',{
  timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})+' 截止';
}
// 這一場這個孩子能不能按：可以出席、可以請假（截止後只剩臨時請假）
function regCan(session,kidId=player){
 const r=regRecord(session.id,kidId);
 if(!r||session.status==='取消'||sessionEnded(session))return {attend:false,leave:false,record:r};
 if(!session.closed)return {attend:true,leave:true,record:r};
 return {attend:false,leave:!!session.late,record:r,lateOnly:!!session.late};
}
// 第三十四批：日期列和月曆同一套記號（目前這個孩子，一場一個）
function regDots(date){
 const ss=regSessionsForDay(date);
 return el('span',{class:'r34-marks r32-marks'+(ss.length>2?' n3':''),'aria-hidden':'true'},...regCalMarks(ss));
}
function regDateStrip(saving,today,readOnly=false,staffSessions=null){
 const ds=staffSessions?[...new Set(staffSessions.map(s=>s.date))]:regDates();
 const position=regStripPosition[staffSessions?'staff':readOnly?'roster':'register'];
 const pick=date=>{
  day=date;slot=(staffSessions?staffSessions.find(s=>s.date===date):regLiveForDay(date)[0])?.id||'';
  if(!readOnly){regNoteDraft=null;regNoteReset()}
  render();
 };
 const strip=el('div',{class:'r31-strip',role:'group','aria-label':'選擇日期（左右滑動）'},...ds.map(date=>{
  const weekday='日一二三四五六'[trainingWeekday(date)];
  return el('button',{type:'button',class:'training-date r31-date'+(date===day?' selected':'')+(isTrainingHoliday(date)?' is-holiday':''),'aria-pressed':String(date===day),disabled:saving,
   'aria-label':date+' 星期'+weekday,click:()=>pick(date)},
   el('span',{class:'date-label'},date.slice(5),el('span',{class:isTrainingHoliday(date)?'date-holiday':''},'（',el('b',{class:'date-weekday',text:weekday}),'）')));
 }));
 if(today){
  // Make visibility correct immediately when the selected date changes;
  // the scroll callback only refines it after layout.
  today.hidden=!ds.length||(day===ds[0]&&(position.left||0)<40);
  today.onclick=()=>{if(ds[0]){position.left=0;pick(ds[0])}};
 }
 const sync=()=>{
  position.left=strip.scrollLeft;
  if(today)today.hidden=!ds.length||(strip.scrollLeft<40&&day===ds[0]);
  if(!staffSessions&&!regStore().loadError&&((ds.length<4&&!!regStore().ahead)||(strip.scrollLeft>0&&strip.scrollWidth>strip.clientWidth&&strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-60)))regLoadMore();
 };
 strip.addEventListener('scroll',sync,{passive:true});
 requestAnimationFrame(()=>{
  if(!strip.isConnected)return;
  strip.scrollLeft=position.left;
  const sel=strip.querySelector('.selected');
  if(sel&&position.day!==day&&(sel.offsetLeft<strip.scrollLeft||sel.offsetLeft+sel.offsetWidth>strip.scrollLeft+strip.clientWidth))strip.scrollLeft=sel.offsetLeft-8;
  position.day=day;
  sync();
 });
 return div('r31-strip-wrap',strip);
}
function regKidSwitch(saving,kids=data.bound){
 if(kids.length<2)return null;
 return el('div',{class:'player-strip registration-kids r31-kids',role:'group','aria-label':'選擇孩子'},
  ...kids.map(p=>el('button',{type:'button',class:p.id===player?'selected':'','aria-pressed':String(p.id===player),disabled:saving,text:p.name,
   click:()=>{if(p.id===player)return;player=p.id;regNoteDraft=null;registrationSave=null;regNoteReset();render()}})));
}
// ---- 送出（等後端逐筆確認才算存好）----
function regApplyResults(part,res,onOk,onUnknown,onFailed){
 if(!Array.isArray(res))throw Error('伺服器回應看不懂');
 const pair=x=>x&&typeof x.sessionId==='string'&&x.sessionId&&typeof x.playerId==='string'&&x.playerId?JSON.stringify([x.sessionId,x.playerId]):null;
 const byPair=new Map(),duplicates=new Set();
 for(const r of res){const key=pair(r);if(!key)continue;if(byPair.has(key))duplicates.add(key);else byPair.set(key,r)}
 const requested=new Map();
 for(const it of part){const k=pair(it);if(k)requested.set(k,(requested.get(k)||0)+1)}
 part.forEach(it=>{
  const key=pair(it),r=key?byPair.get(key):null;
  if(!key||requested.get(key)!==1||duplicates.has(key)){onUnknown(it);return}
  if(r?.ok===true){regApply(it);onOk(it)}
  else if(r?.ok===false)onFailed(it,r.error);
  else onUnknown(it);
 });
}
function regSaveMessage(ok,bad,unknown){
 const parts=[ok?'已儲存 '+ok+' 場':'',bad.length?'未儲存：'+bad.join('、'):'',unknown.length?'未能確認：'+unknown.join('、')+'，請先重新整理確認':''].filter(Boolean);
 if(bad.length&&!unknown.length)parts.push('請重試未儲存的場次');
 return parts.join('；');
}
function regAttemptName(it){
 const s=regSessionsAll().find(x=>x.id===it.sessionId);
 return s?((s.date||'').slice(5)+' '+(s.slot||'')).trim()||it.sessionId:it.sessionId;
}
function regSaving(){return (registrationSave?.model===data&&registrationSave.state==='saving')||regCal.sending||Object.keys(regCal.q).length>0}
async function regSend(items,extra={},label=''){
 if(regSaving()||!items.length)return;
 const model=data;const scope=roleRequestScope();
 const attempt={model,items,state:'saving',status:items[0].status,label,message:'處理中…'};
 registrationSave=attempt;render();
 const bad=[],unknown=[];let okN=0;
 for(let i=0;i<items.length;i+=20){
  const part=items.slice(i,i+20);
  if(data!==model||scope!==roleRequestScope()){part.forEach(it=>unknown.push(regAttemptName(it)));continue}
  try{
   const res=await api('registerMany',{items:part,...extra},{keepalive:true});
   if(data!==model||scope!==roleRequestScope()){part.forEach(it=>unknown.push(regAttemptName(it)));continue}
   regApplyResults(part,res,()=>okN++,it=>unknown.push(regAttemptName(it)),(it,error)=>bad.push(regAttemptName(it)+(error?'（'+error+'）':'')));
  }catch{part.forEach(it=>unknown.push(regAttemptName(it)))}
 }
 if(data!==model||scope!==roleRequestScope()){if(registrationSave===attempt)registrationSave=null;return}
 // Confirmed in-memory registration state is already updated by regApplyResults; do not persist private state.
 const partial=bad.length||unknown.length;
 attempt.state=partial?'failed':'saved';
 attempt.message=partial?regSaveMessage(okN,bad,unknown):'✓ 已儲存'+(items.length>1?' '+items.length+' 場':'')+(label?'（'+label+'）':'');
 attempt.model=data;
 if(registrationSave===attempt&&view==='register')render();
}
function regStatusLine(match){
 const r=registrationSave;
 if(!r||r.model!==data||!match(r))return el('p',{class:'r31-status r31-empty','aria-hidden':'true'});
 return el('p',{class:'r31-status '+(r.state==='saved'?'is-saved':r.state==='failed'?'is-failed':'is-saving'),role:r.state==='failed'?'alert':'status'},
  r.state==='saving'?el('span',{class:'btn-spinner','aria-hidden':'true'}):null,r.message);
}
function regBigButtons(session,saving,noteKey){
 const c=regCan(session),rec=c.record;
 const r=registrationSave,mine=r?.model===data&&r.items.length===1&&r.items[0].sessionId===session.id&&r.items[0].playerId===player;
 const busy=(st)=>saving&&mine&&r.status===st;
 const now=rec?.status||'尚未登記';
 const stale=!!window.spartansStale;
 const nk=noteKey||session.id+'|'+player;
 const noteText=()=>regNoteDraft&&regNoteDraft.key===nk?regNoteDraft.value:(noteKey?'':(rec?.note||''));
 const mk=(st,cls)=>{
  const b=el('button',{type:'button',class:'r31-big'+(now===st?' is-now '+cls:''),disabled:saving||stale||(st==='出席'?!c.attend:!c.leave),
   click:()=>regSend([{sessionId:session.id,playerId:player,status:st,note:st==='請假'?noteText():(rec?.note||'')}],regExtra())});
  if(busy(st))b.append(el('span',{class:'btn-spinner','aria-hidden':'true'}),'處理中…');
  else b.append(now===st?'✓ ':'',st==='請假'&&c.lateOnly?'臨時請假':st);
  return b;
 };
 return grid(2,mk('出席','good'),mk('請假','bad'));
}
function regExtra(){const v=registrationReasonDraft?.model===data?registrationReasonDraft.value.trim():'';return data.admin&&v?{reason:v}:{}}
function regNoteBox(session,saving,noteKey){
 const c=regCan(session);if(!c.leave)return null;
 const rec=noteKey?null:c.record,key=noteKey||session.id+'|'+player;
 if(!regNoteDraft||regNoteDraft.key!==key)regNoteDraft={key,value:rec?.note||''};
 const d=regNoteDraft;
 const input=el('input',{type:'text',class:'r31-note',maxlength:'200',value:d.value,disabled:saving,
  placeholder:'請假原因（選填，想寫再寫）','aria-label':'請假原因（選填）'});
 const upd=btn('更新原因',()=>regSend([{sessionId:session.id,playerId:player,status:'請假',note:d.value}],regExtra()),'r31-note-save',saving);
 const show=()=>{upd.hidden=!(rec?.status==='請假'&&d.value.trim()!==(rec?.note||'').trim())};
 input.addEventListener('input',e=>{d.value=e.target.value;show()});
 show();
 return div('r31-note-row',input,upd);
}
function trainingFamilyAdd(d=data){
 return familyQuickCan('training',null,d)?pageAdd('新增場次',()=>familyQuickOpen('training'),'training-inline-add'):null;
}
function reg(){
 regStore();regEnsureAhead();
 if(regCal.key!==regKey()){regCal.key=regKey();regCal.sel=[];regCal.msg=null;regNoteReset()}
 if(!data.bound.some(k=>k.id===player))player=data.bound[0]?.id||'';
 const ds=regDates();
 if(!ds.includes(day))day=ds[0]||'';
 let sessions=regLiveForDay(day);
 if(!sessions.some(s=>s.id===slot))slot=sessions[0]?.id||'';
 const session=regCurrent();
 const child=data.bound.find(p=>p.id===player);
 const familyMember=!!child&&(data.bound.length>1||data.family?.some(link=>link.playerId===child.id&&link.mode));
 const saving=registrationSave?.model===data&&registrationSave.state==='saving';
 const root=div(session?'registration-screen r31':'registration-screen registration-empty r31');
 const inlineAdd=trainingFamilyAdd();
 const deadline=registrationDeadline();
 const todayBtn=el('button',{type:'button',class:'r38-today nav-left',hidden:true,'aria-label':'回到最早一個近期場次'},'回近期訓練');
 const head=div('registration-schedule-heading',
  el('span',{class:'r38-head-left'},el('h2',{text:'近期訓練'}),todayBtn),
  el('span',{class:'r31-head-right'},deadline?el('span',{class:'deadline-note'+(deadline==='已截止'?' is-closed':'')},deadline):null,
   btn(regCal.open?'✕ 關閉月曆':'多選',()=>{regCal.open=!regCal.open;if(regCal.open){regCal.month=(day||todayTaipei()).slice(0,7);regCal.sel=day&&regSessionsForDay(day).length?[day]:[];regCal.msg=null;regNoteReset()}else regCalFlushNow();render()},'r31-cal-toggle'+(regCal.open?' is-on':''),saving),inlineAdd));
 const kidSwitch=regKidSwitch(saving);
 const withdraw=!regCal.open&&session?registrationWithdrawButton(session):null;
 const block=el('section',{class:'registration-schedule registration-block'},head,
  withdraw?div('registration-kid-actions',kidSwitch,withdraw):kidSwitch);
 root.append(block);
 if(regCal.open){block.append(regCalendar(saving));return root}
 block.append(regDateStrip(saving,todayBtn));
 if(!sessions.length){const m=regStore();block.append(m.loadError?btn('重新載入場次',()=>regLoadMore()):txt(m.paging||Object.keys(m.loading).length?'載入中…':'目前沒有場次'));return root}
 if(regStore().loadError)block.append(btn('重新載入後續場次',()=>regLoadMore(),'link'));
 // 第三十六批：一次一張場次卡片（佔滿寬度），左右滑換場；✓ ✗ 放在卡片裡，只管這一場
 const td=todayTaipei();
 const all=regSessionsAll().filter(s=>s.date>=td&&regVisibleOnSchedule(s,td))
  .sort((a,b)=>a.date.localeCompare(b.date)||(REG_ORDER[a.slot]??9)-(REG_ORDER[b.slot]??9));
 const dayDots=regDayDots();
 block.append(div('r138-carousel-stack',regCarousel(all,familyMember),dayDots));
 if(!session||!child)return root;
 const c0=regCan(session);
 if(data.admin&&(c0.attend||c0.leave)){
  if(registrationReasonDraft?.model!==data)registrationReasonDraft={model:data,value:''};
  const draft=registrationReasonDraft;
  block.append(el('label',{class:'registration-reason'},el('span',{text:'代登記原因（選填）'}),
   el('input',{type:'text',maxlength:'200',value:draft.value,placeholder:'簡短說明這次代登的原因',input:e=>{draft.value=e.target.value}})));
 }
 const peek=registrationRosterPeek(session,true);
 if(peek)root.append(peek);
 return root;
}
function regSlotTone(slot){
 switch(slot){
  case '早上':return ' is-morning';
  case '下午':return ' is-afternoon';
  case '晚上':return ' is-evening';
  default:return '';
 }
}
let withdrawBusy=null;
function registrationWithdrawButton(s){
 const pid=player,key=s.id+'|'+pid,record=regRecord(s.id,pid);
 if(data.parentView!==true||previewAs()||!data.withdrawRsvp?.playerIds?.includes(pid)||
   !['出席','請假'].includes(record?.status)||s.status==='取消')return null;
 const time=String(s.time||'').match(/^([01]\d|2[0-3]):[0-5]\d\s*[-–—－～~〜至]/);
 const start=time&&Date.parse(s.date.replaceAll('/','-')+'T'+time[0].slice(0,5)+':00+08:00');
 const child=data.bound.find(p=>p.id===pid);
 if(!child||!Number.isFinite(start)||start<=Date.now())return null;
 const locked=()=>!!(withdrawBusy||window.spartansStale||regCal.busy[key]||regCal.q[key]);
 return btn('撤回登記',async()=>{
  if(locked()||pid!==player||s.id!==regCurrent()?.id)return;
  const model=data;
  withdrawBusy=key;render();
  let submitting=false;
  try{
   const target={sessionId:s.id,playerId:pid};
   const check=await api('withdrawTrainingRsvpCheck',target);
   if(!check?.eligible||typeof check.revision!=='string'||!check.revision)throw Error('無法撤回');
   if(data!==model||pid!==player||s.id!==regCurrent()?.id||view!=='register')return;
   if(!await askConfirm('將 '+child.name+' 在 '+s.date+' '+s.slot+' 的登記改回尚未登記？'))return;
   submitting=true;
   const result=await api('withdrawTrainingRsvp',{...target,confirm:true,expectedRevision:check.revision});
   if(result?.withdrawn!==true||result.status!=='尚未登記'||result.sessionId!==s.id||result.playerId!==pid)throw Error('未取得確認');
   if(data===model){regApply({...target,status:'尚未登記',note:''});regCal.msg=null;msg('已改回尚未登記');}
  }catch{
   if(data===model)msg(submitting?'未能確認撤回結果，請重新整理後查看。':'目前無法撤回，請重新整理後查看。',true);
  }finally{withdrawBusy=null;if(data===model&&view==='register')render()}
 },'link reg-withdraw',locked());
}
// 第 123 版：會員訓練卡的全隊計數靠左、教練靠右，僅顯示後端已提供的計數。
function regCardMeta123(s,coachTag){
 const counts=regRosterOf(s.id)?.counts;
 const hasCounts=counts&&typeof counts==='object'&&!Array.isArray(counts);
 if(!hasCounts&&!coachTag)return null;
 const number=v=>Number.isFinite(Number(v))?Math.max(0,Number(v)):0;
 return div('r123-card-meta',hasCounts?el('span',{class:'r36-count',text:'出席 '+(number(counts.attend)+number(counts.trial))+'・請假 '+number(counts.leave)}):null,
  coachTag?el('span',{class:'r58-coach',text:coachTag}):null);
}
function regShowClosedHint(session,c,now=Date.now()){
 if(c.attend||c.leave)return false;
 const d=String(session?.date||'').replaceAll('/','-');
 const cutoff=new Date(d+'T00:00:00+08:00').getTime()-60000;
 return !Number.isFinite(cutoff)||now<cutoff;
}
function regSlideCard(s,showNames,isCur,staff=null){
 const {item,note}=trainingContent(s);
 const w='日一二三四五六'[trainingWeekday(s.date)];
 const itemLabel=item?trainingItemLine(item):s.type?txt(s.type,'training-item'):null;
 const quick=typeof familyQuickCan==='function'&&familyQuickCan('training',s);
 const itemControl=staff||quick?el('button',{type:'button',class:'r64-training-edit','aria-label':'修改訓練：'+s.date+' '+s.slot,click:()=>staff?staff.edit(s):familyQuickOpen('training',s)},
  itemLabel||txt('訓練','training-item'),el('span',{class:'r64-training-dots','aria-hidden':'true',text:'⋯'})):itemLabel;
 // 126：會員模式的訓練名稱固定靠時段左側，獨立 ⋯ 在右側，不把名稱一起推右。
 const memberItem=txt(item||s.type||'訓練','training-item r126-item');
 const memberEdit=quick?el('button',{type:'button',class:'r126-member-edit','aria-label':'修改訓練：'+s.date+' '+s.slot,text:'⋯',click:()=>familyQuickOpen('training',s)}):null;
 const parts=[div('r36-head'+(!staff?' r126-member-head':''),
  el('span',{class:'r36-date'+(isTrainingHoliday(s.date)?' is-holiday':'')},s.date.slice(5)+'（'+w+'）'),
  el('strong',{class:'r36-slot'+regSlotTone(s.slot),text:s.slot||'訓練'}),
  ...(staff?[itemControl]:[memberItem,memberEdit]))];
 if(s.status==='取消'){parts.push(stopSessionCard(s));return div('r36-card is-stopped'+(isCur?' is-current':''),...parts)}
 // 第五十八批：上課教練顯示在時間那一行右邊，沒填不顯示
 const coachTag=typeof sessionCoachLabel58==='function'?sessionCoachLabel58(s):'';
 if(staff){
  if(s.time||coachTag)parts.push(div('r58-time-row',s.time?registrationIconLine('🕒',s.time,'training-time'):el('span'),coachTag?el('span',{class:'r58-coach',text:coachTag}):null));
 }else if(s.time)parts.push(registrationIconLine('🕒',s.time,'training-time'));
 if(s.location)parts.push(registrationIconLine('📍',s.location,'training-location'));
 if(note)parts.push(el('div',{class:'training-note training-icon-line r36-note'},registrationMetaIcon('📢'),el('span',{text:note})));
 const kids=staff?staff.kids:showNames?data.bound:data.bound.filter(k=>k.id===player);
 if(kids.length)parts.push(div('r36-status',
  el('span',{class:'r36-kids'},...kids.map(k=>el('span',{class:'training-attendance'+(k.id===player?' is-me':'')},showNames?el('b',{class:'training-child',text:k.name}):null,registrationAttendance(s,k,!staff))))));
 if(staff){parts.push(sessionCoachRow(s,''));return div('r36-card'+(isCur?' is-current':''),...parts);}
 const meta=regCardMeta123(s,coachTag);if(meta)parts.push(meta);
 const card=div('r36-card r124-member-card'+(isCur?' is-current':''),...parts);
 const c=regCan(s);
 if(c.record){
  const k=s.id+'|'+player,shown=regCalShown(s),busy=regCal.busy[k]||regCal.q[k]?.status,stale=!!window.spartansStale;
  const mk=st=>{const on=shown===st,can=st==='出席'?c.attend:c.leave;
   const b=el('button',{type:'button',class:'r36-btn '+(st==='出席'?'is-yes':'is-no')+(on?' is-on':''),disabled:!can||stale||!!withdrawBusy,'aria-pressed':String(on),click:()=>regCalTap(s,st,120)});
   if(busy===st)b.append(el('span',{class:'btn-spinner','aria-hidden':'true'}),'處理中');else b.append((on?'✓ ':'')+(st==='請假'&&c.lateOnly?'臨時請假':st));
   return b};
  // iOS 一樣：資訊卡與操作鈕分開；保留真實失敗、選中效果以及截止權限，不顯示重複的成功框或替誰登記文字。
  const actions=div('r36-act'+(!c.attend&&!c.leave?' is-closed':''),
   isCur&&regCal.msg?.state==='failed'?regCalStatus():null,
   isCur&&regCal.msg?.state==='saved'?el('span',{class:'r124-sr-status',role:'status',text:regCal.msg.text}):null,
   div('r36-pair',mk('出席'),mk('請假')),
   regShowClosedHint(s,c)?el('p',{class:'r36-hint',text:'這場已截止，不能再改。'}):null);
  return div('r124-member-slide',card,actions);
 }
 return div('r124-member-slide',card,el('p',{class:'r36-hint',text:'這個孩子不能登記這個場次'}));
}

function regCarousel(all,showNames,staff=null){
 const idx=Math.max(0,all.findIndex(s=>s.id===slot));
 const track=el('div',{class:'r36-track',role:'group','aria-label':'場次卡片（左右滑動換場）'},
  ...all.map((s,i)=>div('r36-slide',regSlideCard(s,showNames,i===idx,staff))));
 let t=0;
 track.addEventListener('scroll',()=>{clearTimeout(t);t=setTimeout(()=>{
  if(!track.isConnected||!track.clientWidth)return;
  const i=Math.round(track.scrollLeft/track.clientWidth),s=all[i];
  if(!staff&&i>=all.length-2)regLoadMore();
  fit(i);
  if(s&&s.id!==slot){slot=s.id;day=s.date;render()}
 },140)},{passive:true});
 // 第六十六批：卡片區高度跟著「目前這張」走（沒有備註就短、有備註才拉長），下面的出席名單直接接上來；
 // 滑動時取左右兩張較高的那張，避免被切掉，停下來再縮回新的那張
 const slides=[...track.children];
 const fit=(a,b=a)=>{const h=Math.max(slides[a]?.offsetHeight||0,slides[b]?.offsetHeight||0);if(h)track.style.height=h+'px'};
 track.addEventListener('scroll',()=>{if(!track.clientWidth)return;const x=track.scrollLeft/track.clientWidth;fit(Math.floor(x),Math.ceil(x))},{passive:true});
 if(typeof ResizeObserver==='function'){const ro=new ResizeObserver(()=>{if(!track.isConnected){ro.disconnect();return}if(!track.clientWidth)return;fit(Math.round(track.scrollLeft/track.clientWidth))});slides.forEach(s=>ro.observe(s))}
 requestAnimationFrame(()=>{if(track.isConnected&&track.clientWidth)track.scrollLeft=idx*track.clientWidth;fit(idx)});
 return track;
}
// 卡片下方小點：這天第幾場
function regDayDots(ss=regLiveForDay(day)){
 if(ss.length<2)return null;
 return el('div',{class:'r36-dots',role:'group','aria-label':'這天的場次'},...ss.map(s=>el('button',{type:'button',class:'r36-dot'+(s.id===slot?' is-on':''),'aria-label':s.slot,'aria-pressed':String(s.id===slot),click:()=>{slot=s.id;render()}})));
}
// ---- 月曆：點日子加到下面的列表，每一列直接按 ✓ 出席、✗ 請假（第三十二批）----
function regMonthDays(ym){
 const [y,m]=ym.split('/').map(Number);
 const first=new Date(Date.UTC(y,m-1,1)),days=new Date(Date.UTC(y,m,0)).getUTCDate();
 const out=[];for(let i=0;i<first.getUTCDay();i++)out.push('');
 for(let d=1;d<=days;d++)out.push(ym+'/'+String(d).padStart(2,'0'));
 return out;
}
function regMonthShift(ym,n){const [y,m]=ym.split('/').map(Number);const d=new Date(Date.UTC(y,m-1+n,1));return d.getUTCFullYear()+'/'+String(d.getUTCMonth()+1).padStart(2,'0')}
function regMonthLoad(ym){
 const m=regStore();
 if(m.months?.[ym])return Promise.resolve(true);
 m.months=m.months||{};m.months[ym]='loading';
 const td=todayTaipei();
 let from=ym+'/01';const to=regMonthDays(ym).filter(Boolean).pop();
 const min=regAddDays(td,-60);if(from<min)from=min;
 if(from>to){m.months[ym]='done';return Promise.resolve(false)}
 return regLoad(from,to).then(x=>{m.months[ym]='done';return x},e=>{m.months[ym]='error';throw e});
}
// 畫面上顯示的狀態：還沒送出或正在存的，先顯示按下去的那個
function regCalShown(s,pid=player){const k=s.id+'|'+pid;return regCal.q[k]?.status||regCal.busy[k]||registrationState(s,regRecord(s.id,pid))}
function regCalTap(s,st,delay=500){
 const c=regCan(s);if(st==='出席'?!c.attend:!c.leave)return;
 if(registrationSave?.model===data&&registrationSave.state==='saving')return;
 const k=s.id+'|'+player;
 const noteChanged=st==='請假'&&!!regCal.noteSet&&regCal.note.trim()!==(c.record?.note||'').trim();
 if(regCalShown(s)===st&&!(noteChanged&&!regCal.q[k]&&!regCal.busy[k]))return;
 if(registrationState(s,c.record)===st&&!regCal.busy[k]&&!noteChanged){delete regCal.q[k]}
 else regCal.q[k]={sessionId:s.id,playerId:player,status:st};
 regCal.msg={state:'saving',text:'儲存中…'};
 clearTimeout(regCalTimer);regCalTimer=setTimeout(regCalFlush,delay);
 if(!Object.keys(regCal.q).length&&!regCal.sending)regCal.msg=null;
 render();
}
function regCalFlushNow(){clearTimeout(regCalTimer);regCalFlush()}
async function regCalFlush(){
 if(regCal.sending||!Object.keys(regCal.q).length)return;
 const model=data;const scope=roleRequestScope();
 const items=Object.values(regCal.q).map(it=>{const rec=regRecord(it.sessionId,it.playerId);
  return {...it,note:it.status==='請假'?(regCal.noteSet?regCal.note.trim():(rec?.note||'')):(rec?.note||'')}});
 regCal.q={};items.forEach(it=>{regCal.busy[it.sessionId+'|'+it.playerId]=it.status});
 regCal.sending=true;regCal.msg={state:'saving',text:'儲存中…'};
 if(view==='register')render();
 const bad=[],unknown=[];let ok=0;
 for(let i=0;i<items.length;i+=20){
  const part=items.slice(i,i+20);
  if(data!==model||scope!==roleRequestScope()){part.forEach(it=>unknown.push(regAttemptName(it)));continue}
  try{
   const res=await api('registerMany',{items:part,...regExtra()},{keepalive:true});
   if(data!==model||scope!==roleRequestScope()){part.forEach(it=>unknown.push(regAttemptName(it)));continue}
   regApplyResults(part,res,()=>ok++,it=>unknown.push(regAttemptName(it)),(it,error)=>bad.push(regAttemptName(it)+(error?'（'+error+'）':'')));
  }catch{part.forEach(it=>unknown.push(regAttemptName(it)))}
 }
 items.forEach(it=>{delete regCal.busy[it.sessionId+'|'+it.playerId]});
 regCal.sending=false;
 if(data!==model||scope!==roleRequestScope()){regCal.msg=null;return}
 // Confirmed in-memory registration state is already updated by regApplyResults; do not persist private state.
 if(bad.length||unknown.length)regCal.msg={state:'failed',text:regSaveMessage(ok,bad,unknown)};
 else regCal.msg={state:'saved',text:'✓ 已儲存'+(ok>1?' '+ok+' 場':''),at:Date.now()};
 if(Object.keys(regCal.q).length){regCal.msg={state:'saving',text:'儲存中…'};regCalFlush();return}
 if(view==='register')render();
}
if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{if(document.hidden&&Object.keys(regCal.q).length)regCalFlushNow()});
// 第三十三批：有幾場就放幾個記號（兩場都出席也是兩個綠勾）
function regCalMarks(ss){
 const one=st=>st==='出席'?el('span',{class:'r32-m is-yes',text:'✓'}):st==='請假'?el('span',{class:'r32-m is-no',text:'✗'}):st==='停'?el('span',{class:'r32-m is-stop',text:'停'}):el('span',{class:'r32-m is-dot'});
 return ss.map(s=>one(s.status==='取消'?'停':regCalShown(s)));
}
function regCalendar(saving){
 const td=todayTaipei(),ym=regCal.month||td.slice(0,7);
 const m=regStore();
 if(!m.months?.[ym])regMonthLoad(ym).then(()=>regRerender()).catch(e=>{toast('月曆載入失敗：'+e.message,'error');regRerender()});
 const minYm=td.slice(0,7),maxYm=regMonthShift(minYm,2);
 const wrap=div('r31-cal r32-cal');
 wrap.append(div('r31-cal-head',
  el('button',{type:'button',class:'r31-cal-nav nav-left','aria-label':'上個月',disabled:ym<=minYm,click:()=>{regCal.month=regMonthShift(ym,-1);render()}}),
  el('strong',{text:ym.slice(0,4)+' 年 '+Number(ym.slice(5))+' 月'}),
  el('button',{type:'button',class:'r31-cal-nav nav-right','aria-label':'下個月',disabled:ym>=maxYm,click:()=>{regCal.month=regMonthShift(ym,1);render()}})));
 const grid7=div('r31-cal-grid');
 '日一二三四五六'.split('').forEach((w,i)=>grid7.append(el('span',{class:'r31-cal-w'+(i===0||i===6?' is-weekend':''),text:w})));
 regMonthDays(ym).forEach(d=>{
  if(!d){grid7.append(el('span',{class:'r31-cal-cell is-blank'}));return}
  const ss=regSessionsForDay(d),picked=regCal.sel.includes(d);
  const cell=el('button',{type:'button',class:'r32-cell'+(ss.length?' is-train':' is-off')+(d===td?' is-today':'')+(d<td?' is-past':'')+(picked?' is-picked':''),
   disabled:!ss.length,'aria-pressed':String(picked),
   'aria-label':d+(ss.length?'，'+ss.map(s=>s.slot+' '+(s.status==='取消'?'停練':regCalShown(s))).join('，'):'，沒有場次'),
   click:()=>{if(Date.now()-regCalSwipeAt<500)return;regCal.sel=picked?regCal.sel.filter(x=>x!==d):[...regCal.sel,d].sort();render()}},
   el('span',{class:'r32-num'+(isTrainingHoliday(d)?' is-holiday':''),text:String(Number(d.slice(8)))}),
   ss.length?el('span',{class:'r32-marks'+(ss.length>2?' n3':''),'aria-hidden':'true'},...regCalMarks(ss)):null);
  grid7.append(cell);
 });
 // 第三十九批：月曆左右滑換月（和箭頭一樣，最多到箭頭能到的月份）；滑動不會點到日子，上下捲動照常
 let sx=0,sy=0,st=0;
 grid7.addEventListener('touchstart',e=>{const t=e.touches[0];sx=t.clientX;sy=t.clientY;st=Date.now()},{passive:true});
 grid7.addEventListener('touchend',e=>{
  const t=e.changedTouches[0],dx=t.clientX-sx,dy=t.clientY-sy;
  if(Date.now()-st>800||Math.abs(dx)<50||Math.abs(dx)<Math.abs(dy)*1.5)return;
  const next=regMonthShift(ym,dx<0?1:-1);
  if(next<minYm||next>maxYm)return;
  regCalSwipeAt=Date.now();regCal.month=next;render();
 },{passive:true});
 wrap.append(grid7,el('p',{class:'r31-cal-legend r32-legend'},
  el('span',{},el('i',{class:'r32-m is-yes',text:'✓'}),'出席'),el('span',{},el('i',{class:'r32-m is-no',text:'✗'}),'請假'),
  el('span',{},el('i',{class:'r32-m is-dot'}),'未登記'),el('span',{},el('i',{class:'r32-m is-stop',text:'停'}),'停練')));
 if(m.months?.[ym]==='loading')wrap.append(el('p',{class:'muted',text:'載入中…'}));
 if(m.months?.[ym]==='error')wrap.append(el('p',{class:'warn'},'這個月沒有載入成功。',btn('重新載入',()=>{delete m.months[ym];render()},'link')));
 wrap.append(regCalList());
 return wrap;
}
function regCalSlot(s){
 const name=el('span',{class:'r32-slot-name',text:s.slot});
 if(s.status==='取消')return div('r32-slot is-stop',name,el('span',{class:'r33-tag is-stop',text:'停'}));
 const c=regCan(s);
 if(!c.record)return div('r32-slot',name,el('span',{class:'r33-tag',text:'不可登記'}));
 const k=s.id+'|'+player,shown=regCalShown(s),busy=regCal.busy[k]||regCal.q[k]?.status;
 const stale=!!window.spartansStale;
 const mk=st=>{const on=shown===st,can=st==='出席'?c.attend:c.leave;
  const b=el('button',{type:'button',class:'r32-mark '+(st==='出席'?'is-yes':'is-no')+(on?' is-on':''),disabled:!can||stale,
   'aria-pressed':String(on),'aria-label':s.date.slice(5)+' '+s.slot+(st==='出席'?' 出席':(c.lateOnly?' 臨時請假':' 請假')),click:()=>regCalTap(s,st)});
  if(busy===st)b.append(el('span',{class:'btn-spinner','aria-hidden':'true'}));else b.append(st==='出席'?'✓':'✗');
  return b};
 const note=c.lateOnly?'只能請假':!c.attend&&!c.leave?'已截止':'';
 return div('r32-slot',name,div('r32-pair',mk('出席'),mk('請假')),note?el('small',{class:'r32-late',text:note}):null);
}
function regDayRow(d){
 const ss=regSessionsForDay(d);
 const w='日一二三四五六'[trainingWeekday(d)];
 return div('r32-row',
  el('div',{class:'r32-date'+(isTrainingHoliday(d)?' is-holiday':'')},el('strong',{text:d.slice(5)}),el('small',{class:isTrainingHoliday(d)?'is-holiday':'',text:'（'+w+'）'})),
  ss.length?el('div',{class:'r32-slots n'+Math.min(ss.length,3),style:'--n:'+ss.length},...ss.map(regCalSlot)):el('span',{class:'muted',text:'這天沒有場次'}));
}
// 第三十八批：儲存中只在按下的那顆鈕顯示「處理中」；存好浮在按鈕上方約 2 秒就淡出，不佔版面；沒存到才留在原地寫原因
const REG_SAVED_MS=2000;
function regCalStatus(){
 const msg=regCal.msg;
 if(msg?.state==='failed')return el('p',{class:'r31-status is-failed',role:'alert'},msg.text);
 if(msg?.state==='saved'){
  const gone=Date.now()-(msg.at||0);
  if(gone<REG_SAVED_MS)return el('p',{class:'r38-saved',role:'status',style:'animation-delay:-'+gone+'ms'},msg.text);
 }
 return null;
}
function regCalList(){
 const kid=data.bound.find(k=>k.id===player);
 const box=div('r32-list',regCalStatus());
 if(!regCal.sel.length){box.append(el('p',{class:'muted r31-cal-tip',text:'點月曆上的日子，那天會加到下面；再點一次就拿掉。'}));return box}
 if(data.bound.length>1&&kid)box.append(el('p',{class:'r32-for',text:'替 '+kid.name+' 登記'}));
 box.append(div('r32-head',el('span',{text:'日期'}),el('span',{text:'✓ 出席　✗ 請假'})));
 regCal.sel.forEach(d=>box.append(regDayRow(d)));
 return box;
}
