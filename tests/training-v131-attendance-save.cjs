'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(require('node:path').join(__dirname,'../training/training-roster.js'),'utf8');
const commit=src.slice(src.indexOf('  function commit(mode){'),src.indexOf('\n  if(coachField)coachField.node.addEventListener',src.indexOf('  function commit(mode){')));
const helpers=src.slice(src.indexOf('function attendanceReceiptNotice_'));
const prior=[{id:'fake-a',actual:'',planned:'出席'},{id:'fake-b',actual:'',planned:'請假'}];
const changes=new Map([['fake-a','實到'],['fake-b','請假']]);
let calls=[],rendered=[],notices=[],reply,readFails=false,saveFails=false,selection='fake-session';
let hold,holdSave=false;
const content={inert:false,replaceChildren:(...x)=>rendered.push(x),prepend:(...x)=>rendered.push(x)};
const c=vm.createContext({coachDraftOpen:false,saved:false,finalized:false,askConfirm:async()=>true,stillHere:()=>selection==='fake-session'&&!content.inert,records:prior,changes,statusOf:p=>changes.get(p.id)||p.actual,session:{id:'fake-session'},
 selected:{get:()=>selection},root:{isConnected:true},content,admin:true,canEdit0:true,canEdit:true,confirmAllowed:true,draftAllowed:true,reviewOnly:false,
 correction:null,coachV1:true,coachField:{get:()=> '假教練'},pickedCoach:()=> '假教練',coachChanged:()=>false,
 pending:()=>prior.filter(p=>!(changes.get(p.id)||p.actual)).length,run:f=>f(),lockControls:()=>{},msg:x=>notices.push(x),
 btn:(text,fn)=>({text,fn}),el:(tag,attrs)=>attrs,load:()=>{},rosterCheckIn:{},
 showSession:(s,v)=>rendered.push(v),api:async(action,p)=>{
  calls.push([action,p]);if(action==='attendanceSave'){if(holdSave)await new Promise(r=>hold=r);if(saveFails)throw Error('fake timeout');return reply;}
  if(readFails)throw Error('fake read failed');return {records:prior,finalized:true};}});
vm.runInContext(commit+'\n'+helpers,c);
const good={attendanceSaved:true,sessionId:'fake-session',feeNotice:'none',progress:{finalized:true,started:true,canDraft:false,canConfirm:true,coachConfirmationV1:true,coachRecorded:true,actualCoach:'假教練',records:prior.map(p=>({id:p.id,actual:changes.get(p.id)}))}};
function reset(){calls=[];rendered=[];notices=[];reply=good;saveFails=false;readFails=false;holdSave=false;selection='fake-session';content.inert=false;c.confirmAllowed=true;c.draftAllowed=true;c.reviewOnly=false;}
(async()=>{
 reset();await c.commit('confirm');assert.equal(calls.length,1);assert.equal(calls[0][1].expectedAttendanceCoach,'假教練');assert.equal(rendered[0],good.progress);
 assert.equal(c.attendanceReceiptNotice_('confirm',true),'unverified');assert.throws(()=>c.attendanceReceiptNotice_('confirm',null));
 for(const bad of [{...good,sessionId:'wrong'},{...good,progress:{...good.progress,records:[...good.progress.records.slice(0,1),good.progress.records[0]]}},{...good,progress:{...good.progress,records:[{id:'fake-a'},good.progress.records[1]]}},{...good,progress:{...good.progress,finalized:false}},{...good,progress:{...good.progress,records:[{id:'fake-a',actual:'缺席'},good.progress.records[1]]}}]){
  reset();reply=bad;await c.commit('confirm');assert.deepEqual(calls.map(x=>x[0]),['attendanceSave','attendanceView']);
 }
 reset();c.confirmAllowed=false;await c.commit('confirm');assert.equal(calls.length,0);
 reset();c.draftAllowed=false;await c.commit('draft');assert.equal(calls.length,0);
 reset();c.reviewOnly=true;await c.commit('draft');assert.equal(calls.length,0);
 reset();selection='other';await c.commit('confirm');assert.equal(calls.length,0);
 reset();changes.delete('fake-b');await c.commit('confirm');assert.equal(calls.length,0);changes.set('fake-b','請假');
 reset();holdSave=true;let p=c.commit('confirm');await c.commit('confirm');assert.equal(calls.length,1);hold();await p;
 for(const fail of ['timeout','uncertain','read']){
  reset();if(fail==='timeout')saveFails=true;else if(fail==='uncertain')reply={attendanceSaved:false};else {reply=true;readFails=true;}
  await c.commit('confirm');assert.match(rendered[0][0].text,/不要重送|不必再送出|不必重送/);assert.equal(rendered[0][1].text,'重新載入名單');assert.equal(content.inert,false);
 }
 console.log('PASS: attendance role/session/pending guard, concurrent submit, verified receipt identity/records, uncertain save and failed reload require re-read');
})().catch(e=>{console.error(e);process.exitCode=1});
