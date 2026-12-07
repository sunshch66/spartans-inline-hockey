/** Spartans v7 — deploy on a COPY first. All HTTP operations authenticated by LINE ID token. */
const TZ='Asia/Taipei';
const SCHEMA={
 '訓練場次':['場次ID','訓練日期','時段','場次分類','時間','地點','訓練備註','狀態','是否假日','取消原因'],
 '登記紀錄':['最後更新時間','場次ID','場次名稱','登記人LINE_ID','登記人暱稱','背號','球員姓名','組別','擔任位置','出席狀態','個人備註','球員ID'],
 '球員名冊':['背號','球員姓名','主組別','兼任組別','固定位置','身分分類','球員ID','資格','生效日期'],
 '家庭綁定':['家庭代號','家庭名稱','綁定球員(逗號分隔)','家長姓名參考','綁定LINE_User_ID(逗號分隔)','權限角色','球員ID清單'],
 '家長邀請':['一次性代碼','球員ID','到期毫秒','建立者'],
 '家長權限':['綁定ID','家長LINE_ID','家長姓名','球員ID','球員姓名','生效權限','申請權限','狀態','邀請代碼','更新時間','已接管舊權限'],
 '管理員白名單':['管理員LINE_User_ID','管理員姓名','備註'],
 '教練白名單':['LINE_ID','姓名'],
 '點名紀錄':['場次ID','球員ID','狀態','時間','操作人'],
 '場次名冊':['場次ID','球員ID','姓名','背號','組別','分類'],
 '試訓申請':['申請ID','LINE_ID','姓名','年齡','聯絡人','電話','經驗','裝備','希望日期','狀態','核准場次','球員ID','時間'],
 '球隊公告':['公告ID','標題','內容','公開範圍','狀態','時間'],
 '異動紀錄':['時間','操作人','動作','內容'],
 '通知紀錄':['時間','操作人','類型','人數','內容','結果']};
const P=()=>PropertiesService.getScriptProperties();
const now=()=>Utilities.formatDate(new Date(),TZ,'yyyy/MM/dd HH:mm:ss');
const today=()=>now().slice(0,10);
const id=()=>Utilities.getUuid();
const split=v=>String(v||'').split(/[,，、\s]+/).filter(Boolean);
function fail(s){throw new Error(s)}
function need(b,s){if(!b)fail(s)}
function text(v,n=200){v=String(v||'').trim();need(v.length<=n,'文字過長');return v}
function cell(v){return typeof v==='string'&&/^[=+\-@]/.test(v)?"'"+v:v}
function book(){const k=P().getProperty('SPREADSHEET_ID');need(k,'尚未設定資料庫');return SpreadsheetApp.openById(k)}
function rows(n){return book().getSheetByName(n).getDataRange().getDisplayValues().slice(1).map((r,i)=>({r,i:i+2})).filter(x=>x.r.some(Boolean))}
function append(n,r){book().getSheetByName(n).appendRow(r.map(cell))}
function write(n,i,r){book().getSheetByName(n).getRange(i,1,1,r.length).setValues([r.map(cell)])}
function audit(u,a,d){append('異動紀錄',[now(),u,a,JSON.stringify(d)])}
function locked(fn){const l=LockService.getScriptLock();l.waitLock(25000);try{return fn()}finally{l.releaseLock()}}
function onOpen(){SpreadsheetApp.getUi().createMenu('斯巴達 v7').addItem('備份及升級資料庫','migrateV7').addItem('啟用家庭綁定','setupFamilyBinding').addItem('產生近期訓練','generateSessions').addItem('安裝每日排程（不推播）','installSchedule').addToUi()}
function migrateV7(){return locked(()=>{const ss=SpreadsheetApp.getActiveSpreadsheet();need(ss,'請從試算表執行');P().deleteProperty('SCHEMA_READY');DriveApp.getFileById(ss.getId()).makeCopy('Spartans 備份 '+now().replace(/\//g,'-'));P().setProperty('SPREADSHEET_ID',ss.getId());Object.entries(SCHEMA).forEach(([n,h])=>{let s=ss.getSheetByName(n);if(!s)s=ss.insertSheet(n);const old=s.getLastRow()?s.getRange(1,1,1,Math.max(s.getLastColumn(),1)).getDisplayValues()[0]:[];need(old.every((v,i)=>!v||v===h[i]),'欄位不符：'+n);s.getRange(1,1,1,h.length).setValues([h]).setBackground('#EBF3EE').setFontWeight('bold');s.setFrozenRows(1)});const ps=rows('球員名冊');const map={};ps.forEach(({r,i})=>{r[6]=r[6]||id();r[7]=r[7]||'有效';r[8]=r[8]||'';if(r[5]==='正式隊員')r[5]='正式球員';write('球員名冊',i,r);(map[r[1]] || (map[r[1]] = [])).push(r[6])});rows('家庭綁定').forEach(({r,i})=>{if(!r[6]){const names=split(r[2]);need(names.every(n=>map[n]?.length===1),'家庭姓名無法唯一對應，請先人工核對：'+r[0]);r[6]=names.map(n=>map[n][0]).join(',');write('家庭綁定',i,r)}});rows('登記紀錄').forEach(({r,i})=>{if(!r[11]&&map[r[6]]?.length===1){r[11]=map[r[6]][0];write('登記紀錄',i,r)}});P().setProperty('SCHEMA_READY','1');return '完成'})}
function verify(token){need(P().getProperty('SCHEMA_READY')==='1','尚未完成資料庫升級');need(typeof token==='string'&&token.length>20,'請重新登入 LINE');const client=P().getProperty('LINE_LOGIN_CHANNEL_ID');need(client,'尚未設定 LINE Login Channel ID');const res=UrlFetchApp.fetch('https://api.line.me/oauth2/v2.1/verify',{method:'post',payload:{id_token:token,client_id:client},muteHttpExceptions:true});need(res.getResponseCode()===200,'LINE 登入已失效');const v=JSON.parse(res.getContentText());need(v.sub&&String(v.aud)===client&&v.exp*1000>Date.now(),'身分驗證失敗');return {uid:v.sub,name:v.name||''}}
function players(){return rows('球員名冊').map(({r,i})=>({row:i,id:r[6],name:r[1],number:r[0],group:r[2],subGroup:r[3],position:r[4],category:r[5],active:r[7]==='有效',since:r[8]}))}
const FAMILY_MODES=['查看','代登'];
function familyEnabled(){return P().getProperty('FAMILY_BINDING_READY')==='1'}
function setupFamilyBinding(){
 return locked(()=>{
  need(P().getProperty('SCHEMA_READY')==='1','請先完成 v7 資料庫升級');
  const ss=book();
  for(const name of ['家長邀請','家長權限']){
   const sheet=ss.getSheetByName(name)||ss.insertSheet(name);
   const headers=SCHEMA[name], range=sheet.getRange(1,1,1,headers.length);
   need(range.getDisplayValues()[0].every((value,i)=>!value||value===headers[i]),'欄位不符：'+name);
   range.setValues([headers]);
   sheet.setFrozenRows(1);
  }
  P().setProperty('FAMILY_BINDING_READY','1');
 });
}
function familyState(a){
 if(!familyEnabled())return null;
 return rows('家長權限').filter(({r})=>a.admin||r[1]===a.uid).map(({r})=>({
  id:r[0],uid:a.admin?r[1]:undefined,parent:r[2],playerId:r[3],player:r[4],
  mode:r[5],requested:r[6],status:r[7]
 }));
}
function familyAction(a,p){
 need(familyEnabled(),'家庭綁定尚未啟用');
 const action=p.action, members=players().filter(x=>x.active);
 const lookup=playerId=>members.find(x=>x.id===playerId);
 const links=rows('家長權限');
 const pair=(uid,playerId)=>links.find(({r})=>r[1]===uid&&r[3]===playerId);
 const mode=(value)=>{need(FAMILY_MODES.includes(value),'請選擇綁定權限');return value};
 const record=(old,r)=>{
  old?write('家長權限',old.i,r):append('家長權限',r);
  audit(a.uid,action,{id:r[0],playerId:r[3],mode:r[5],requested:r[6],status:r[7]});
  return true;
 };
 if(action==='familyLookup'||action==='familyRequest'){
  const code=text(p.code,80).toLowerCase();
  const invite=rows('家長邀請').find(({r})=>r[0]===code&&Number(r[2])>Date.now());
  const child=invite&&lookup(invite.r[1]);
  need(child&&!links.some(({r})=>r[8]===code),'綁定碼無效、已使用或已過期');
  if(action==='familyLookup')return {name:child.name,number:child.number};
  need(!pair(a.uid,child.id),'已有綁定紀錄，請從我的家庭綁定操作');
  return record(null,[id(),a.uid,a.name,child.id,child.name,'',mode(p.mode),'待審核',code,now()]);
 }
 if(action==='familyInvite'||action==='familySet'){
  need(a.admin,'僅管理員可操作');
  const child=lookup(p.playerId);
  need(child,'找不到有效球員');
  if(action==='familyInvite'){
   const code=id().toLowerCase();
   append('家長邀請',[code,child.id,Date.now()+24*60*60*1000,a.uid]);
   audit(a.uid,action,{playerId:child.id});
   return {code,name:child.name};
  }
  const uid=text(p.uid,40);
  need(/^U[0-9a-f]{32}$/i.test(uid),'請輸入有效的家長 LINE 專屬代碼');
  const old=pair(uid,child.id);
  return record(old,[old?.r[0]||id(),uid,old?.r[2]||text(p.parent,60),child.id,child.name,
   mode(p.mode),'','已核准',old?.r[8]||'',now(),'是']);
 }
 const old=links.find(({r})=>r[0]===p.id);
 need(old&&(a.admin||old.r[1]===a.uid),'找不到可操作的綁定');
 const r=old.r.slice();
 if(action==='familyReview'){
  need(a.admin&&r[7]==='待審核','沒有待審核的申請或無權限');
  need(typeof p.approve==='boolean','請選擇審核結果');
  if(p.approve){need(lookup(r[3]),'球員已停用');r[5]=mode(r[6]);r[10]='是';}
  r[6]='';r[7]=r[5]?'已核准':'已退回';
 }else if(action==='familyRemove'){
  r[5]='';r[6]='';r[7]='已解除';
 }else if(action==='familyUpgrade'){
  need(r[1]===a.uid&&r[5]==='查看'&&r[7]==='已核准'&&lookup(r[3]),'無法申請代登');
  r[6]='代登';r[7]='待審核';
 }else if(action==='familyReapply'){
  need(r[1]===a.uid&&['已退回','已解除'].includes(r[7])&&lookup(r[3]),'無法再次申請');
  r[6]=mode(p.mode);r[7]='待審核';
 }else fail('不支援的家庭綁定操作');
 r[9]=now();
 return record(old,r);
}
function access(u){
 const ps=players();
 const legacy=new Set(rows('家庭綁定').filter(x=>split(x.r[4]).includes(u.uid)).flatMap(x=>split(x.r[6])));
 const links=familyEnabled()?rows('家長權限').filter(({r})=>r[1]===u.uid):[];
 links.filter(({r})=>r[10]==='是').forEach(({r})=>legacy.delete(r[3]));
 const family=new Map(links.filter(({r})=>FAMILY_MODES.includes(r[5])).map(({r})=>[r[3],r[5]]));
 const bound=ps.filter(p=>p.active&&(legacy.has(p.id)||family.has(p.id))).map(p=>({
  ...p,canRegister:legacy.has(p.id)||family.get(p.id)==='代登'
 }));
 const admin=rows('管理員白名單').some(x=>x.r[0]===u.uid);
 const coach=admin||rows('教練白名單').some(x=>x.r[0]===u.uid);
 return {...u,admin,coach,bound,full:coach||bound.some(p=>p.category==='正式球員'&&legacy.has(p.id))};
}
function dateKey(s){return String(s).slice(0,10).replace(/-/g,'/')}
function dateMs(s){const d=dateKey(s);need(/^\d{4}\/\d{2}\/\d{2}$/.test(d),'日期格式錯誤');const t=Date.parse(d.replace(/\//g,'-')+'T00:00:00+08:00');need(Number.isFinite(t)&&Utilities.formatDate(new Date(t),TZ,'yyyy/MM/dd')===d,'日期無效');return t}
function cutoff(s){return dateMs(s)-2*3600000}
function sessions(){return rows('訓練場次').map(({r,i})=>({row:i,id:r[0],date:dateKey(r[1]),slot:r[2],type:r[3],time:r[4],location:r[5],note:r[6],status:r[7],reason:r[9],closed:Date.now()>=cutoff(r[1])||!['開放','OPEN'].includes(r[7])})).sort((a,b)=>a.date.localeCompare(b.date)||['早上','下午','晚上'].indexOf(a.slot)-['早上','下午','晚上'].indexOf(b.slot))}
function trialAllowed(p,s){return p.category!=='臨時試訓'||rows('試訓申請').some(x=>x.r[9]==='核准'&&x.r[10]===s.id&&x.r[11]===p.id)}
function registrations(){const m=new Map();rows('登記紀錄').forEach(({r,i})=>{if(r[11])m.set(r[1]+'|'+r[11],{row:i,sessionId:r[1],playerId:r[11],status:r[9],note:r[10],name:r[6]})});return m}
function eligible(ps,s){const saved=rows('場次名冊').filter(x=>x.r[0]===s.id);if(saved.length)return saved.map(({r})=>({id:r[1],name:r[2],number:r[3],group:r[4],category:r[5]}));return ps.filter(p=>p.active&&(!p.since||dateKey(p.since)<=s.date)&&trialAllowed(p,s))}
function snapshot(ps,s){if(!rows('場次名冊').some(x=>x.r[0]===s.id))eligible(ps,s).forEach(p=>append('場次名冊',[s.id,p.id,p.name,p.number,p.group,p.category]))}
function state(a){const ps=players(),reg=registrations(),ss=sessions(),allowed=a.bound.length||a.coach;const dates=[...new Set(ss.filter(s=>s.date>=today()).map(s=>s.date))].slice(0,4);const visible=allowed?ss.filter(s=>dates.includes(s.date)&&(a.coach||a.bound.some(p=>trialAllowed(p,s)))):[];const roster={};visible.forEach(s=>{const list=eligible(ps,s).map(p=>{const r=reg.get(s.id+'|'+p.id);return {...p,status:r?.status||'尚未登記',note:a.coach||a.bound.some(b=>b.id===p.id&&b.canRegister)?r?.note||'':''}});const fixed=list.filter(p=>p.category!=='臨時試訓');roster[s.id]={counts:{attend:fixed.filter(p=>p.status==='出席').length,leave:fixed.filter(p=>p.status==='請假').length,pending:fixed.filter(p=>p.status==='尚未登記').length,trial:list.filter(p=>p.category==='臨時試訓'&&p.status==='出席').length},list:list.filter(p=>a.full||a.bound.some(b=>b.id===p.id))}});return {uid:a.uid,name:a.name,admin:a.admin,coach:a.coach,bound:a.bound,family:familyEnabled()?familyState({...a,admin:false}):null,sessions:visible,roster,announcements:publishedAnnouncements(allowed),trials:rows('試訓申請').filter(x=>x.r[1]===a.uid).map(x=>({id:x.r[0],name:x.r[2],status:x.r[9]}))}}
function adminData(a){need(a.admin,'無管理權限');return {players:players(),sessions:sessions().slice(-250),families:rows('家庭綁定'),family:familyState(a),trials:rows('試訓申請'),announcements:rows('球隊公告'),coaches:rows('教練白名單'),audits:rows('異動紀錄').slice(-30),stats:stats()}}
function stats(){const ss=new Map(sessions().map(s=>[s.id,s]));const out={};const att=rows('點名紀錄');const expected=rows('場次名冊');const groups={};expected.forEach(({r})=>(groups[r[0]] || (groups[r[0]] = [])).push(r));Object.entries(groups).forEach(([sid,list])=>{const s=ss.get(sid);if(!s||s.status==='取消'||s.date>today())return;const m=new Map(att.filter(x=>x.r[0]===sid).map(x=>[x.r[1],x.r[2]]));if(!list.every(r=>m.has(r[1])))return;list.filter(r=>r[5]!=='臨時試訓').forEach(r=>{const k=r[1]+'|'+s.date.slice(0,7);const v=out[k] || (out[k] = {name:r[2],month:s.date.slice(0,7),total:0,實到:0,遲到:0,缺席:0,請假:0});v.total++;v[m.get(r[1])]++})});return Object.values(out)}
function publishedAnnouncements(member) {
  return rows('球隊公告')
    .filter(({r}) => r[4] === '發布' && (r[3] === '公開' || member))
    .map(({r}) => ({title:r[1],body:r[2],date:r[5]}));
}
function homeSessionTime(s) {
  const time=String(s.time).match(/^([01]\d|2[0-3]):([0-5]\d)/);
  return time?dateMs(s.date)+(+time[1]*60+ +time[2])*60000:0;
}
function homeDetails(a) {
  const member=Boolean(a.coach||a.bound.length);
  const result={announcements:publishedAnnouncements(member),events:[],history:[]};
  if(!member) return {...result,events:publicEvents()};
  const sessionList=sessions();
  result.events=sessionList.filter(s=>s.type==='比賽'&&s.date>=today()&&['開放','OPEN','取消'].includes(s.status)&&
    (a.coach||a.bound.some(player=>trialAllowed(player,s))))
    .map(({date,slot,time,location,status,type})=>({date,slot,time,location,status,type}));
  const ids=new Set(a.bound.map(player=>player.id));
  const past=new Map(sessionList.filter(s=>s.status!=='取消'&&homeSessionTime(s)>0&&homeSessionTime(s)<=Date.now()).map(s=>[s.id,s]));
  const seen=new Map();
  if(ids.size||a.admin){
    for(const {r} of rows('點名紀錄')){
      if(!past.has(r[0])||!['實到','遲到','缺席','請假'].includes(r[2])) continue;
      if(!seen.has(r[0])) seen.set(r[0],new Map());
      seen.get(r[0]).set(r[1],r[2]);
    }
  }
  const pastSessions=[...past.values()].sort((a,b)=>homeSessionTime(b)-homeSessionTime(a));
  result.history=a.bound.filter(player=>ids.has(player.id)).map(player=>({
    name:player.name,
    records:pastSessions.filter(s=>seen.get(s.id)?.has(player.id)).slice(0,3)
      .map(s=>({date:s.date,slot:s.slot,status:seen.get(s.id).get(player.id)}))
  }));
  if(a.admin){
    result.pending={
      trials:rows('試訓申請').filter(({r})=>r[9]==='待審核').length,
      family:familyEnabled()?rows('家長權限').filter(({r})=>r[7]==='待審核').length:0
    };
    const expected=new Map();
    for(const {r} of rows('場次名冊')){
      if(!past.has(r[0])) continue;
      if(!expected.has(r[0])) expected.set(r[0],[]);
      expected.get(r[0]).push(r[1]);
    }
    const completed=pastSessions.find(s=>s.type!=='比賽'&&expected.get(s.id)?.length&&expected.get(s.id).every(id=>seen.get(s.id)?.has(id)));
    if(completed){
      const statuses=expected.get(completed.id).map(id=>seen.get(completed.id).get(id));
      result.actual={date:completed.date,slot:completed.slot,
        present:statuses.filter(x=>x==='實到').length,late:statuses.filter(x=>x==='遲到').length,
        absent:statuses.filter(x=>x==='缺席').length,leave:statuses.filter(x=>x==='請假').length};
    }
  }
  return result;
}
function publicEvents() {
  const publishedIds=new Set((P().getProperty('PUBLIC_MATCH_SESSION_IDS')||'').split(/[\s,]+/).filter(Boolean));
  if(!publishedIds.size) return [];
  const date=today();
  return sessions().filter(s=>publishedIds.has(s.id)&&s.type==='比賽'&&s.date>=date&&['開放','OPEN','取消'].includes(s.status))
    .map(({date,slot,time,location,status,type})=>({date,slot,time,location,status,type}));
}
function doGet(e) {
  const view = e && e.parameter && e.parameter.public;
  try {
    if(view==='announcements') return response({ok:true,data:{announcements:publishedAnnouncements(false)}});
    if(view==='events') return response({ok:true,data:{sessions:publicEvents()}});
    return response({ok:false,error:'請由 LINE 登入'});
  } catch (error) {
    console.error('公開球隊資訊讀取失敗', error.message);
    return response({ok:false,error:'暫時無法載入球隊資訊，請稍後再試。'});
  }
}
function response(o){return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON)}
function doPost(e){try{const p=JSON.parse(e.postData.contents);const u=verify(p.token);return response({ok:true,data:locked(()=>dispatch(access(u),p))})}catch(e){return response({ok:false,error:String(e.message||e)})}}
function dispatch(a,p){const act=p.action;if(typeof act==='string'&&act.startsWith('family'))return familyAction(a,p);if(act==='state')return state(a);if(act==='homeDetails')return homeDetails(a);if(act==='admin')return adminData(a);if(act==='trial'){need(p.consent===true,'請同意個資用途');const name=text(p.name,60),age=text(p.age,30),contact=text(p.contact,60),phone=text(p.phone,30);need(name&&age&&contact&&phone,'請填寫必要資料');need(!rows('試訓申請').some(x=>x.r[1]===a.uid&&x.r[2]===name&&['待審核','核准'].includes(x.r[9])),'已有申請');append('試訓申請',[id(),a.uid,name,age,contact,phone,text(p.experience),text(p.equipment),text(p.date,30),'待審核','','',now()]);return true}
 const ps=players(),ss=sessions(),s=ss.find(x=>x.id===p.sessionId),pl=ps.find(x=>x.id===p.playerId);
 if(act==='register'){need(s&&pl&&pl.active,'場次或球員不存在');need(s.status!=='取消','場次取消');need(a.admin||(!s.closed&&a.bound.some(x=>x.id===pl.id&&x.canRegister)&&eligible(ps,s).some(x=>x.id===pl.id)),'無權限或已截止');need(['出席','請假'].includes(p.status),'狀態錯誤');if(a.admin)need(text(p.reason),'請填寫代登記原因');const old=registrations().get(s.id+'|'+pl.id);const r=[now(),s.id,s.date+' '+s.slot,a.uid,a.name,pl.number,pl.name,pl.group,pl.position,p.status,text(p.note),pl.id];audit(a.uid,act,{before:old||null,after:r,reason:text(p.reason)});old?write('登記紀錄',old.row,r):append('登記紀錄',r);return true}
 if(act==='attendanceView'||act==='attendanceSave'){need(a.coach&&s,'無點名權限');need(s.status!=='取消'&&s.date<=today(),'尚未到訓練日期或已取消');const start=String(s.time).match(/^([0-2]\d):([0-5]\d)/);need(start&&Date.now()>=dateMs(s.date)+(+start[1]*60+ +start[2])*60000,'尚未開始訓練');snapshot(ps,s);const list=eligible(ps,s);const old=rows('點名紀錄').filter(x=>x.r[0]===s.id);if(act==='attendanceView')return list.map(x=>({...x,actual:old.find(y=>y.r[1]===x.id)?.r[2]||'',planned:registrations().get(s.id+'|'+x.id)?.status||'尚未登記'}));need(a.admin||!old.length,'已完成點名，僅管理員可修改');need(Array.isArray(p.items)&&p.items.length===list.length&&new Set(p.items.map(x=>x.id)).size===list.length&&list.every(x=>p.items.some(y=>y.id===x.id&&['實到','遲到','缺席','請假'].includes(y.status))),'請完成全部點名');audit(a.uid,act,{session:s.id,old,items:p.items});p.items.forEach(x=>{const r=[s.id,x.id,x.status,now(),a.uid],o=old.find(y=>y.r[1]===x.id);o?write('點名紀錄',o.i,r):append('點名紀錄',r)});return true}
 need(a.admin,'僅管理員可操作');
 if(act==='saveSession'){const d=dateKey(p.date);dateMs(d);need(['早上','下午','晚上'].includes(p.slot),'時段錯誤');const t=text(p.time,30);const match=t.match(/^([01]\d|2[0-3]):([0-5]\d)\s*[-–]\s*([01]\d|2[0-3]):([0-5]\d)$/);need(match&&(+match[1]*60+ +match[2])<(+match[3]*60+ +match[4]),'時間格式錯誤');const old=ss.find(x=>x.id===p.id);need(!p.id||old,'場次不存在');need(!ss.some(x=>x.id!==p.id&&x.date===d&&x.slot===p.slot),'同日同時段已存在');need(['開放','關閉','取消'].includes(p.status),'狀態錯誤');if(p.status==='取消')need(text(p.reason),'請填取消原因');if(old&&rows('場次名冊').some(x=>x.r[0]===old.id))need(old.date===d&&old.slot===p.slot,'已建立點名名冊，不可變更日期及時段');const r=[old?.id||id(),d,p.slot,text(p.type)||'球隊訓練',t,text(p.location)||'大坪頂曲棍球場',text(p.note)||'長桿訓練',p.status,'',text(p.reason)];audit(a.uid,act,{old,r});old?write('訓練場次',old.row,r):append('訓練場次',r);return true}
 if(act==='savePlayer'){const old=ps.find(x=>x.id===p.id);need(!p.id||old,'球員不存在');need(['正式球員','外隊合訓','臨時試訓'].includes(p.category)&&['有效','停用'].includes(p.active),'分類錯誤');need(text(p.name,60),'姓名必填');const r=[text(p.number,10),text(p.name,60),text(p.group,30),text(p.subGroup,30),text(p.position,30)||'球員',p.category,old?.id||id(),p.active,old?.since||today()];audit(a.uid,act,{old,r});old?write('球員名冊',old.row,r):append('球員名冊',r);return true}
 if(act==='bind'){need(/^U[0-9a-f]{32}$/i.test(p.uid)&&pl,'請填有效 LINE 代碼及球員');append('家庭綁定',[id(),pl.name,pl.name,'',p.uid,pl.category,pl.id]);audit(a.uid,act,{player:pl.id,uid:p.uid});return true}
 if(act==='unbind'){const old=rows('家庭綁定').find(x=>x.r[0]===p.id);need(old,'綁定不存在');audit(a.uid,act,old.r);old.r[4]='';write('家庭綁定',old.i,old.r);return true}
 if(act==='reviewTrial'){const old=rows('試訓申請').find(x=>x.r[0]===p.id);need(old&&['待審核','核准'].includes(old.r[9]),'申請不存在或已結案');need(['核准','拒絕','結案','轉正式'].includes(p.status),'狀態錯誤');const r=old.r;if(p.status==='核准'){need(s&&s.date>=today()&&s.status==='開放','請選有效場次');if(!r[11]){r[11]=id();append('球員名冊',['',r[2],'臨時試訓','','球員','臨時試訓',r[11],'有效',today()]);append('家庭綁定',[id(),r[2],r[2],r[4],r[1],'臨時試訓',r[11]])}r[10]=s.id}else if(r[11]){const player=rows('球員名冊').find(x=>x.r[6]===r[11]);if(player){if(p.status==='轉正式'){player.r[5]='正式球員';player.r[2]='待分組'}else player.r[7]='停用';write('球員名冊',player.i,player.r)}}r[9]=p.status;audit(a.uid,act,r);write('試訓申請',old.i,r);return true}
 if(act==='announcement'){need(text(p.title,100)&&text(p.body,2000),'標題及內容必填');need(['公開','隊員'].includes(p.scope),'範圍錯誤');append('球隊公告',[id(),p.title,p.body,p.scope,'發布',now()]);return true}
 if(act==='hideAnnouncement'){const old=rows('球隊公告').find(x=>x.r[0]===p.id);need(old,'公告不存在');old.r[4]='下架';write('球隊公告',old.i,old.r);return true}
 if(act==='addCoach'){need(/^U[0-9a-f]{32}$/i.test(p.uid),'LINE ID 格式錯誤');append('教練白名單',[p.uid,text(p.name,60)]);audit(a.uid,act,p.uid);return true}
 if(act==='quota')return quota();
 if(act==='previewNotice'||act==='sendNotice')return notice(a,p);
 if(act==='syncMenu'){const uid=text(p.uid,40);need(/^U[0-9a-f]{32}$/i.test(uid),'LINE ID 格式錯誤');const target=access({uid});const menu=P().getProperty(target.bound.length||target.coach?'MEMBER_RICH_MENU_ID':'VISITOR_RICH_MENU_ID');need(menu,'尚未設定圖文選單 ID');line('/v2/bot/user/'+uid+'/richmenu/'+menu,'post');return true}
 fail('未知操作')}
function line(path,method='get',body){const token=P().getProperty('LINE_CHANNEL_ACCESS_TOKEN');need(token,'尚未設定 Messaging API');const opts={method,headers:{Authorization:'Bearer '+token},muteHttpExceptions:true};if(body){opts.contentType='application/json';opts.payload=JSON.stringify(body)}const res=UrlFetchApp.fetch('https://api.line.me'+path,opts);need(res.getResponseCode()>=200&&res.getResponseCode()<300,'LINE API 操作失敗：'+res.getResponseCode());return JSON.parse(res.getContentText()||'{}')}
function quota(){const q=line('/v2/bot/message/quota'),c=line('/v2/bot/message/quota/consumption');need(q.type==='limited'&&Number.isFinite(q.value)&&Number.isFinite(c.totalUsage),'無法確認有限額度，禁止發送');const limit=Math.min(200,q.value);const floor=Number(P().getProperty('NOTICE_FLOOR_'+today().slice(0,7))||0);const used=Math.max(c.totalUsage,floor);return {limit,used,remaining:Math.max(0,limit-used)}}
function notice(a,p){const msg=text(p.message,1000);need(msg,'請輸入訊息');need(['一般','緊急'].includes(p.kind),'通知類型錯誤');const uidList=[...new Set(rows('家庭綁定').flatMap(x=>split(x.r[4])).concat(familyEnabled()?rows('家長權限').filter(({r})=>FAMILY_MODES.includes(r[5])).map(({r})=>r[1]):[]))].filter(uid=>/^U[0-9a-f]{32}$/i.test(uid)&&access({uid}).bound.some(b=>b.category!=='臨時試訓'));need(uidList.length&&uidList.length<=500,'沒有有效對象或對象過多');const q=quota(),after=q.remaining-uidList.length,blocked=after<0||(p.kind==='一般'&&after<50);if(p.action==='previewNotice'){const nonce=id();CacheService.getScriptCache().put('notice:'+a.uid,JSON.stringify({nonce,msg,kind:p.kind,uidList}),180);return {...q,count:uidList.length,after,blocked,nonce}}need(!blocked,'額度不足或將動用緊急保留，禁止發送');const draft=JSON.parse(CacheService.getScriptCache().get('notice:'+a.uid)||'null');need(draft&&draft.nonce===p.nonce&&draft.msg===msg&&draft.kind===p.kind&&JSON.stringify(draft.uidList)===JSON.stringify(uidList)&&p.confirm===true,'請重新預覽及二次確認');if(p.kind==='緊急')need(text(p.reason),'請填緊急原因');CacheService.getScriptCache().remove('notice:'+a.uid);append('通知紀錄',[now(),a.uid,p.kind,uidList.length,msg,'送出前已確認']);P().setProperty('NOTICE_FLOOR_'+today().slice(0,7),String(q.used+uidList.length));line('/v2/bot/message/multicast','post',{to:uidList,messages:[{type:'text',text:msg}]});append('通知紀錄',[now(),a.uid,p.kind,uidList.length,msg,'LINE 已接受']);return true}
function generateSessions(){return locked(()=>{const ss=sessions();for(let offset=0;offset<=35;offset++){const d=new Date(dateMs(today())+offset*86400000),key=Utilities.formatDate(d,TZ,'yyyy/MM/dd'),dow=new Date(d.getTime()+8*3600000).getUTCDay();if(![0,6].includes(dow)&&!TW_HOLIDAYS[key])continue;[['早上','09:00 - 12:00'],['下午','14:00 - 17:00']].forEach(([slot,time])=>{if(!ss.some(s=>s.date===key&&s.slot===slot))append('訓練場次',[id(),key,slot,'球隊訓練',time,'大坪頂曲棍球場','長桿訓練','開放','是',''])})}})}
function installSchedule(){ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='generateSessions').forEach(t=>ScriptApp.deleteTrigger(t));ScriptApp.newTrigger('generateSessions').timeBased().everyDays(1).atHour(3).inTimezone(TZ).create()}
const TW_HOLIDAYS = {
  '2026/01/01': '元旦',
  '2026/02/16': '小年夜',
  '2026/02/17': '春節初一',
  '2026/02/18': '春節初二',
  '2026/02/19': '春節初三',
  '2026/02/20': '春節初四',
  '2026/02/28': '和平紀念日',
  '2026/04/03': '兒童節補假',
  '2026/04/04': '兒童節',
  '2026/04/05': '清明節',
  '2026/04/06': '清明節補假',
  '2026/05/01': '勞動節',
  '2026/06/19': '端午節',
  '2026/09/25': '中秋節',
  '2026/10/09': '國慶日補假',
  '2026/10/10': '國慶日',
  '2027/01/01': '元旦',
  '2027/02/05': '小年夜',
  '2027/02/06': '春節初一',
  '2027/02/07': '春節初二',
  '2027/02/08': '春節初三',
  '2027/02/09': '春節初四',
  '2027/02/28': '和平紀念日',
  '2027/03/01': '和平紀念日補假',
  '2027/04/04': '兒童節',
  '2027/04/05': '清明節',
  '2027/05/01': '勞動節',
  '2027/06/09': '端午節',
  '2027/09/15': '中秋節',
  '2027/10/10': '國慶日',
  '2027/10/11': '國慶日補假'
};


function prepareV7Test(){
 const ss=SpreadsheetApp.getActiveSpreadsheet();
 if(!ss || ss.getId()!=='1PN_D0UbjBb8mVjz2eEn4Dhe31IsXW1iV_v8pzAzaTeY')throw new Error('只允許在已建立的測試副本執行');
 const problems=[];
 Object.entries(SCHEMA).forEach(([name,headers])=>{const s=ss.getSheetByName(name);if(!s)return;const old=s.getRange(1,1,1,Math.max(1,s.getLastColumn())).getDisplayValues()[0];if(old.some((v,i)=>v&&v!==headers[i])&&s.getLastRow()>1)problems.push({sheet:name,rows:s.getLastRow(),headers:old});});
 if(problems.length)throw new Error('需核對舊資料欄位：'+JSON.stringify(problems));
 ss.setSpreadsheetTimeZone('Asia/Taipei');
 Object.entries(SCHEMA).forEach(([name,headers])=>{const s=ss.getSheetByName(name);if(s&&s.getLastRow()<=1){s.getRange(1,1,1,Math.max(s.getLastColumn(),headers.length)).clearContent();s.getRange(1,1,1,headers.length).setValues([headers]);}});
 P().setProperty('LINE_LOGIN_CHANNEL_ID','2012985625');
 console.log(migrateV7());
}


function migrateLegacyV2Test(){
 const ss=SpreadsheetApp.getActiveSpreadsheet();if(!ss||ss.getId()!=='1PN_D0UbjBb8mVjz2eEn4Dhe31IsXW1iV_v8pzAzaTeY')throw Error('僅限測試副本');
 const aliases={'訓練備註':'說明','登記人LINE_ID':'LINE_User_ID','登記人暱稱':'LINE暱稱','擔任位置':'位置','個人備註':'備註'};
 const changes=[];
 ['訓練場次','登記紀錄'].forEach(name=>{const s=ss.getSheetByName(name);const vals=s.getDataRange().getValues();const old=vals[0].map(String),heads=SCHEMA[name];if(heads.every((h,i)=>old[i]===h))return;const known=new Set(heads.concat(Object.values(aliases)));if(old.some(h=>h&&!known.has(h)))throw Error('無法辨識舊欄位 '+name);const body=vals.slice(1).map(r=>heads.map(h=>{let i=old.indexOf(h);if(i<0)i=old.indexOf(aliases[h]);let v=i>=0?r[i]:'';if(v instanceof Date)v=Utilities.formatDate(v,'Asia/Taipei',h==='訓練日期'?'yyyy/MM/dd':'yyyy/MM/dd HH:mm:ss');return cell(v);}));changes.push({s,heads,body});});
 DriveApp.getFileById(ss.getId()).makeCopy('Spartans v2 欄位轉換前備份 '+Utilities.formatDate(new Date(),'Asia/Taipei','yyyyMMdd-HHmmss'));
 changes.forEach(x=>{x.s.getDataRange().clearContent();x.s.getRange(1,1,1,x.heads.length).setValues([x.heads]);if(x.body.length)x.s.getRange(2,1,x.body.length,x.heads.length).setValues(x.body);console.log(x.s.getName()+' 保留 '+x.body.length+' 筆');});
 prepareV7Test();console.log('未映射球員ID的歷史登記：'+rows('登記紀錄').filter(x=>!x.r[11]).length);
}


function configureTestService(){
 if(book().getId()!=='1PN_D0UbjBb8mVjz2eEn4Dhe31IsXW1iV_v8pzAzaTeY')throw Error('僅限測試副本');
 generateSessions();const count=sessions().length;generateSessions();if(sessions().length!==count)throw Error('場次重複');
 const get=JSON.parse(doGet().getContent());if(get.ok!==false)throw Error('未登入GET應拒絕');
 const post=JSON.parse(doPost({postData:{contents:JSON.stringify({action:'state',token:''})}}).getContent());if(post.ok!==false)throw Error('缺少Token應拒絕');
 if(cutoff('2026/12/20')!==Date.parse('2026-12-19T22:00:00+08:00'))throw Error('截止時間錯誤');
 console.log(JSON.stringify({schemaReady:P().getProperty('SCHEMA_READY'),sessionCount:count,legacyRecords:rows('登記紀錄').length,unmappedRecords:rows('登記紀錄').filter(x=>!x.r[11]).length,players:players().length,admins:rows('管理員白名單').length,checks:'缺少Token拒絕、GET拒絕、22點截止、重複產生場次皆通過'}));
}
