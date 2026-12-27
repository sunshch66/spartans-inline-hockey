const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../training/index.html'),'utf8');
const a=html.indexOf('function servicePage(){'),b=html.indexOf('// 第二十五批：首頁',a);
let last='';
const c=vm.createContext({data:{admin:true,bound:[{id:'fake1'},{id:'fake2'}]},manageMode:()=>true,hasPerm:()=>true,extraManager:()=>false,trialOnlyBound:()=>false,generalOnlyBound:()=>false,handbookAllowed:()=>false,TEAM_SITE:'https://example.test',OA_CHAT:'https://example.test',serviceRow:(icon,label,note,run)=>({label,run}),appearanceServiceRow:()=>({label:"顯示外觀"}),div:(_, ...rows)=>rows,sec:(_,rows)=>rows,openAdminCenter:m=>last=m,showMemberPage:m=>last=m});
vm.runInContext(html.slice(a,b),c);
let rows=c.servicePage();assert.equal(rows.at(-1).label,'顯示外觀');const full=rows.find(r=>r.label==='全隊出席紀錄');assert(full);assert(!rows.some(r=>r.label==='出席紀錄'));full.run();assert.equal(last,'數據統計');
c.hasPerm=()=>false;assert(!c.servicePage().some(r=>r.label.includes('出席紀錄')));
c.data={admin:false,parentView:true,bound:[{id:'fake1'},{id:'fake2'}]};c.manageMode=()=>false;rows=c.servicePage();const own=rows.find(r=>r.label==='出席紀錄');assert(own);assert(!rows.some(r=>r.label==='全隊出席紀錄'));own.run();assert.equal(last,'card');
assert.match(html,/\.filter\(\(\[k\]\)=>k==='regular'\|\|totals.has\(k\)\)/);
console.log('PASS: admin uses existing team stats; parent uses own history; no stats permission yields no shortcut; zero roster categories still hide');
const taskContext=vm.createContext({el:(tag,p)=>({...p}),btn:(label,go)=>({label,go,classList:{add(){}}}),div:(cls,...children)=>({cls,children})});
vm.runInContext(html.slice(html.indexOf('function homeTodoRow'),html.indexOf('function adminOverviewCards')),taskContext);
for(const label of ['看收費','去綁定','去審核']){const row=taskContext.homeTodoRow('零',label,()=>{},false,label==='看收費');assert.equal(row.row.children[1].hidden,label!=='看收費');row.update('有',true);assert.equal(row.row.children[1].hidden,false);}
assert.deepEqual(JSON.parse(JSON.stringify(taskContext.homeReviewTasks(2,3,true,true))).map(x=>x.target),['試訓審核','報名管理']);assert.equal(taskContext.homeReviewTasks(2,3,false,true)[0].target,'報名管理');assert.equal(taskContext.homeReviewTasks(0,0,true,true).length,0);
const history=html.slice(html.indexOf('function attendanceHistory(){'),html.indexOf('// 我的費用：只有費用'));
assert.match(history,/\['出席',attend\],\['遲到',late\],\['請假',leave\],\['缺席',absent\]/);assert.match(history,/\(attend\+late\)\/total\*100/);
console.log('PASS: shared rows, pending visibility, permission destinations, four uncombined attendance statuses and original rate formula');
