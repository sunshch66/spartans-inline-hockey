'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const dir=require('node:path').join(__dirname,'../training');
const src=fs.readFileSync(dir+'/training-roster.js','utf8'),coach=fs.readFileSync(dir+'/coach-pay.js','utf8');
const commit=src.slice(src.indexOf('  function commit(mode){'),src.indexOf('\n  if(coachField)coachField.node.addEventListener',src.indexOf('  function commit(mode){')));
const helpers=src.slice(src.indexOf('function attendanceReceiptNotice_'));
const warning=coach.slice(coach.indexOf('function coachFeeWarning58'),coach.indexOf('async function sessionCoachSave58'));
const records=[{id:'fake-a',actual:'實到'},{id:'fake-b',actual:'請假'}];
let calls=[],rendered=[],notices=[],feeNotice='none',supplied=true,failRead=false,changed=false,selection='fake-session';
const changes=new Map([['fake-a','缺席']]);
const fresh=()=>({coachConfirmationV1:true,coachRecorded:true,actualCoach:'假教練',finalized:true,records:changed?[records[0]]:records});
const content={inert:false,replaceChildren:(...x)=>rendered.push(x),prepend:(...x)=>rendered.push(x)};
const c=vm.createContext({coachDraftOpen:false,saved:false,finalized:false,askConfirm:async()=>true,stillHere:()=>selection==='fake-session'&&!content.inert,records,changes,statusOf:p=>changes.get(p.id)||p.actual,session:{id:'fake-session'},sessionCoach:'舊教練',selected:{get:()=>selection},root:{isConnected:true},content,admin:true,canEdit0:true,canEdit:true,confirmAllowed:true,draftAllowed:true,reviewOnly:false,correction:null,coachV1:true,coachField:{get:()=> '假教練'},pickedCoach:()=> '假教練',coachChanged:()=>true,sessionCoachPatch58:()=>{},pending:()=>0,run:f=>f(),lockControls:()=>{},msg:x=>notices.push(x),btn:(text,fn)=>({text,fn}),el:(tag,attrs)=>attrs,load:()=>{},rosterCheckIn:{},showSession:(...args)=>rendered.push(args),api:async(action,p)=>{calls.push(action);if(action==='sessionCoachSave')return {saved:true,sessionId:'fake-session',coach:'假教練',feeNotice,...(supplied?{progress:fresh()}:{})};if(action==='attendanceView'){if(failRead)throw Error('fake read failure');return fresh();}return {attendanceSaved:true,sessionId:'fake-session',feeNotice:'none',progress:{...fresh(),records:records.map(p=>({...p,actual:changes.get(p.id)||p.actual}))}};}});
vm.runInContext(commit+'\n'+helpers+'\n'+warning,c);
function reset(){calls=[];rendered=[];notices=[];feeNotice='none';supplied=true;failRead=false;changed=false;selection='fake-session';content.inert=false;}
(async()=>{let count=0;for(const notice of ['needs_review','unverified'])for(const different of [false,true]){reset();feeNotice=notice;changed=different;await c.commit('confirm');assert.deepEqual(calls,['sessionCoachSave']);assert.equal(rendered[0][3].get('fake-a'),'缺席');assert.match(notices[0],/教練已儲存.*帳務/);assert.equal(content.inert,false);count++;}
reset();feeNotice='needs_review';supplied=false;failRead=true;await c.commit('confirm');assert.deepEqual(calls,['sessionCoachSave','attendanceView']);assert.match(notices[0],/本次點名尚未送出/);assert.equal(rendered[0][1].text,'重新載入名單');count++;
reset();await c.commit('confirm');assert.deepEqual(calls.slice(0,2),['sessionCoachSave','attendanceSave']);assert.equal(calls.filter(x=>x==='attendanceSave').length,1);count++;
reset();changed=true;await c.commit('confirm');assert.deepEqual(calls,['sessionCoachSave']);assert.match(notices[0],/核對異動球員/);count++;
console.log(`PASS: ${count} coach-fee warning cases; preserves marks and blocks automatic attendance submission`);})().catch(e=>{console.error(e);process.exitCode=1});
