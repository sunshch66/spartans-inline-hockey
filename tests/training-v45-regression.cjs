const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'../training',f),'utf8');
const chunk=(s,a,b)=>{let i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i);return s.slice(i,j)};
const node=(t,...kids)=>({t,kids,children:kids,isConnected:true,closest:()=>null,replaceChildren(...n){this.kids=n;this.children=n},remove(){this.isConnected=false}});
const el=(t,a,...kids)=>node(a?.text??t,...kids);
const txt=n=>n==null?'':typeof n==='string'?n:[n.t,...(n.kids||[]).map(txt)].join(' ');
const tick=()=>new Promise(r=>setImmediate(r));
const html=read('index.html'), fee=read('fee-game.js'), reg=read('training-registration.js'), roster=read('training-roster.js');
const base={catName:x=>x,pendingCourseCount:()=>0,statsTrialNote62:()=>null,roleRequestScope:()=> 'fake-A',roleScopeError:()=>Error('scope'),verifiedAuthScope:'fake-A',archivedMemberGameIds:()=>new Set(),el,h:node,div:node,sec:node,txt:node,btn:node,cardTraining:()=>null,cardGame:()=>null,cardRow:node,playerGroups:()=>null,canSeeFees:()=>true,showMemberPage:()=>{},setTimeout:()=>0,clearTimeout:()=>{},render:()=>{},serviceRange:'month'};
async function main(){
 let c=vm.createContext({...base,data:{bound:[{id:'A',name:'假球員'}]},feeMemberData:null,readFeeOnce:async()=>{throw Error('mock offline')},api:async()=>{throw Error('mock offline')}});
 vm.runInContext(chunk(html,'function playerCardSection(){','// 第十六批：首頁最上面')+'\nglobalThis.card=playerCardSection()',c);
 vm.runInContext(chunk(html,'function attendanceHistory(){','// 我的費用：')+'\nglobalThis.history=attendanceHistory()',c);
 await tick(); assert.match(txt(c.card),/暫時無法載入/);assert.doesNotMatch(txt(c.card),/都繳清|沒有報名/);
 assert.equal(c.history.isConnected,true);assert.match(txt(c.history),/重新載入/);
 c.api=async()=>[];vm.runInContext('globalThis.empty=attendanceHistory()',Object.assign(c,{emptyState:node}));await tick();assert.match(txt(c.empty),/沒有已確認/);
 let calls=[];
 c=vm.createContext({...base,feeData:null,feeLoading:null,feeMemberData:null,stateCacheKey:'fake-A',localStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},todayTaipei:()=> '2026/12/27',view:'admin',module:'收費管理',msg:()=>{},
  api:async name=>{calls.push(name);throw Error('mock read failed')},render:()=>vm.runInContext('feeEnter()',c)});
 vm.runInContext(chunk(fee,'let feeReadEpoch=','let feeShowedUpdating=')+'\nlet feeShowedUpdating=false; feeEnter(); readFeeOnce("feeAdmin").catch(()=>{});',c);
 await tick();assert.deepEqual(calls,['feeAdmin']);assert.match(c.feeData.error,/mock/);
 vm.runInContext('feeStale=true; feeEnter()',c);await tick();assert.equal(calls.length,2);
 await vm.runInContext('reloadAfterFeeWrite()',c);await tick();assert.equal(calls.length,3);assert.match(c.feeData.error,/不必再次送出/);
 let writes=0,status=[],content=node('body');
 c=vm.createContext({...base,records:[{id:'A',actual:'實到'}],canEdit:true,changes:new Map(),pending:()=>0,statusOf:p=>p.actual,content,
 confirmAllowed:true,canEdit0:true,draftAllowed:true,reviewOnly:false,coachDraftOpen:false,coachV1:true,pickedCoach:()=>'',finalized:false,askConfirm:async()=>true,stillHere:()=>true,saved:true,correction:null,coachChanged:()=>false,attendanceReceiptNotice_:()=>'',confirmedAttendanceProgress_:()=>null,lockControls:()=>{},root:{isConnected:true},selected:{get:()=>1},session:{id:1},showSession:()=>{},msg:s=>status.push(s),load:()=>{},run:f=>f(),
 api:async name=>{if(name==='attendanceSave'){writes++;return true}throw Error('mock read failed')}});
 await vm.runInContext(chunk(roster,'  function commit(mode){','  if(coachField)coachField.node.addEventListener')+'\ncommit("confirm")',c);
 assert.equal(writes,1);assert.match(status[0],/點名已確認.*名單更新失敗/);assert.match(txt(content),/重新載入名單/);
 const attempts=[{sessionId:'A',playerId:'P',status:'出席'},{sessionId:'B',playerId:'P',status:'請假'}];
 for(const [responses,expected,applied] of [[[ {ok:true} ],/已儲存 1 場.*未能確認.*B/,['A']],[[{ok:true},{ok:false,error:'截止'}],/未儲存.*截止/,['A']],[[{ok:true},{ok:true}],/✓ 已儲存/,['A','B']],['throw',/未能確認.*A.*B/,[]]]){
  calls=[];c=vm.createContext({...base,registrationSave:null,view:'register',data:{},regCal:{q:{x:attempts[0],y:attempts[1]},busy:{}},regRecord:()=>({}),regSessionsAll:()=>[],regExtra:()=>({}),saveStateCache:()=>{},regApply:i=>calls.push(i.sessionId),
   api:async()=>{if(responses==='throw')throw Error('mock timeout');return responses.map((r,i)=>({...attempts[i],...r}))}});
  vm.runInContext(chunk(reg,'function regApplyResults','function regStatusLine')+chunk(reg,'async function regCalFlush(){','if(typeof document'),c);
  await vm.runInContext('regCalFlush()',c);assert.match(c.regCal.msg.text,expected);assert.deepEqual(calls,applied);
  calls=[];c.attempts=attempts;await vm.runInContext('regSend(attempts)',c);assert.match(c.registrationSave.message,expected);assert.deepEqual(calls,applied);
 }
 status=[];content=node('form');
 c=vm.createContext({...base, panel:content,msg:s=>status.push(s),toast:()=>{},quietReload:0});
 await vm.runInContext(chunk(html,'async function afterTrainingWrite','async function readTrainingAdmin')+'\nafterTrainingWrite("已新增場次",panel,async()=>{throw Error("offline")})',c);
 assert.match(txt(content),/重新載入/);assert.equal(status[0],'已新增場次');assert.match(status.at(-1),/已新增場次.*不必再送出/);
 const css=read('home-overview.css');
 assert.match(css,/\.tabbar\{[^}]*border-top:0/s);assert.doesNotMatch(css,/\.tab\.is-current::before/);
 assert.match(css,/\.tab\.is-current \.tab-icon\{background/);
 console.log('PASS: fee failure, request coalescing, retry, saved vs refresh errors, attendance history, partial/failed/full registration, schedule recovery, tab bar CSS');
}
main().catch(e=>{console.error(e);process.exitCode=1});
