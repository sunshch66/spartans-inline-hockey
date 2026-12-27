const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(require('node:path').join(__dirname,'../training/training-roster.js'),'utf8');
let questions=[],answers=[],writes=[],tasks=[],coachFields=[];
function n(tag,p={},...kids){
 const o={tag,p,kids:kids.flat().filter(x=>x!==null&&x!==undefined&&x!==false),isConnected:true,inert:false,disabled:!!p.disabled,hidden:false,value:p.value||'',listeners:{},open:false,
 append(...x){this.kids.push(...x.flat().filter(Boolean))},prepend(...x){this.kids.unshift(...x)},replaceChildren(...x){this.kids=x.flat().filter(Boolean)},addEventListener(t,f){this.listeners[t]=f},setAttribute(k,v){this.p[k]=v},querySelector(t){return all(this).find(x=>x.tag===t)},querySelectorAll(){return []}};
 o.classList={add(k){this.toggle(k,true)},toggle(k,v){let a=String(o.p.class||'').split(' ').filter(Boolean);if(v&&!a.includes(k))a.push(k);if(!v)a=a.filter(x=>x!==k);o.p.class=a.join(' ');}};
 return o;
}
const all=x=>x&&typeof x==='object'?[x,...(x.kids||[]).flatMap(all)]:[];
const div=(cl,...children)=>n('div',{class:cl},...children),txt=(t,cl)=>n('span',{text:t,class:cl}),btn=(t,click,cl,disabled)=>n('button',{text:t,click,class:cl,disabled}),grid=(c,...k)=>div('grid',...k);
let draft={records:[{id:'a',name:'測試甲',number:'1',actual:'實到',planned:'出席'},{id:'b',name:'測試乙',number:'2',actual:'',planned:'出席'}],finalized:false,started:true,review:'草稿',canConfirm:true,canDraft:true,coachConfirmationV1:true,coachRecorded:true,actualCoach:'測試教練'};
const session={id:'fake-session',date:'2026/12/27',slot:'早上',time:'09:00',status:'開放'};
const context={canManageAttendance:()=>true,attendancePastSessions:()=>[],data:{admin:true,sessions:[session]},slot:session.id,attendanceRecent:null,attendanceWant:'',dropdown:(label,opts)=>{const select=n('select',{value:opts[0][0]});select.options=opts.map(([value,textContent])=>({value,textContent}));return{node:n('label',{},select),get:()=>select.value}},div,txt,btn,grid,el:n,sec:(t,...x)=>div('sec',...x),fold:(t,...x)=>div('fold',...x),run:async f=>f(),msg:()=>{},queueMicrotask:f=>tasks.push(f),api:async(action,p)=>{if(action==='attendanceView')return structuredClone(draft);writes.push([action,p]);return {}},askConfirm:async(s)=>{questions.push(s);return answers.shift()??false},attendanceStart:()=>({started:true,time:'09:00'}),orderPlayers:x=>x,plannedOrder:{出席:0,請假:1,尚未登記:2},todayTaipei:()=> '2026/12/27',attendanceChoices:['實到','遲到','請假','缺席'],attendanceFoldStates:new Map(),dotFor:()=>n('span'),sessionCoachField58:value=>{const obj={node:n('label'),value,peek(){return this.value},get(){return this.value}};coachFields.push(obj);return obj;},confirmedAttendanceProgress_:()=>null,attendanceReceiptNotice_:()=>'',structuredClone,Map,Set,Date};
const ctx=vm.createContext(context);
vm.runInContext(source.slice(source.indexOf('function staffAttendance('),source.indexOf('function onsiteAttendancePanel(')),ctx);
const view=vm.runInContext('staffAttendance()',ctx);
async function settle(){while(tasks.length)await tasks.shift()();await new Promise(r=>setImmediate(r))}
const button=(name,scope=view)=>all(scope).find(x=>x.tag==='button'&&x.p.text===name);
const card=(name)=>all(view).find(x=>String(x.p.class||'').includes('checkin-player')&&all(x).some(y=>y.tag==='strong'&&y.p.text?.includes(name)));
const selected=(name,status)=>String(button(status,card(name)).p.class).includes('selected');
(async()=>{
 await settle();if(!card('測試甲'))console.log(all(view).map(x=>x.p?.text).filter(Boolean));assert(button('缺席',card('測試甲')).disabled);
 await button('修改點名').p.click();assert.equal(questions.length,0);
 answers.push(false);await button('缺席',card('測試甲')).p.click();assert(selected('測試甲','實到'));assert(questions.at(-1).includes('原本：實到')&&questions.at(-1).includes('變更：缺席'));assert.equal(writes.length,0);
 answers.push(true);await button('缺席',card('測試甲')).p.click();assert(selected('測試甲','缺席'));assert.equal(writes.length,0);
 let n=questions.length;await button('缺席',card('測試甲')).p.click();assert.equal(questions.length,n);
 answers.push(false);await button('一鍵帶入未點名').p.click();assert(!selected('測試乙','實到'));
 answers.push(true);await button('一鍵帶入未點名').p.click();assert(selected('測試乙','實到'));assert.equal(writes.length,0);
 await button('修改教練').p.click();coachFields.at(-1).value='新測試教練';
 answers.push(false);await button('確認教練更正').p.click();assert(questions.at(-1).includes('新測試教練'));assert.equal(writes.length,0);
 await button('取消',all(view).find(x=>x.p.class==='checkin-coach-protected')).p.click();assert.equal(writes.length,0);
 answers.push(false);await button('確認本場點名').p.click();assert(questions.at(-1).includes('名單 2 人'));assert.equal(writes.length,0);
 answers.push(true);await button('確認本場點名').p.click();assert.equal(writes.length,1);assert.equal(writes[0][0],'attendanceSave');assert.equal(writes[0][1].items[0].status,'缺席');
 console.log('PASS: saved read-only, per-player change/cancel/no-op, batch fill confirm, isolated coach draft, cancel final no server write, final confirm single write.');
})().catch(e=>{console.error(e);process.exitCode=1});
