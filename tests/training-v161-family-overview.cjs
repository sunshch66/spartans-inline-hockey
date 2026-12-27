'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path');
const read=f=>fs.readFileSync(path.join(__dirname,'../training',f),'utf8');
const board=read('team-board.js'),fee=read('fee-game.js');
const node=(tag,props={},...children)=>({tag,props,children});
const c=vm.createContext({el:node,div:(cls,...ch)=>node('div',{class:cls},...ch),btn:(text)=>node('button',{text}),txt:t=>t,
 parentView:()=>false,boardDate:x=>x,boardMoney:x=>'$'+x,boardStat:(value,label)=>node('stat',{text:label+value}),archivedMemberGame:()=>false,
 feeExternalTrainingCounts:()=>new Map(),todayTaipei:()=> '2026/12/27',emptyState:(i,t)=>node('p',{text:t}),
 feeDueTag:()=>null,campMemberFees:()=>[],feeServiceGroups:()=>[],campDetailAmount:r=>node('b',{text:String(r.amount)}),fold:()=>null,
 data:{parentView:true,admin:true,staff:'管理員',bound:[{id:'A',name:'示範甲'},{id:'B',name:'示範乙'}],sessions:[{id:'s'}]}});
vm.runInContext(board.slice(board.indexOf('function weekManagementVisible'),board.indexOf('// ===== 比賽報名名單')),c);
vm.runInContext(fee.slice(fee.indexOf('function feeMineBody(d){'),fee.indexOf('// 第二十二批：「報名專區」')),c);
const result={from:'2026/12/27',to:'2027/01/02',team:{unpaid:999,unpaidCount:3,attendance:{rate:99,sessions:2}},mine:[],week:[{id:'s',date:'2026/12/27',slot:'早上',counts:{attend:15,leave:3,pending:1,trial:2}}],matches:[]};
let str=JSON.stringify(c.weekBody(result));
assert.match(str,/本週訓練/);assert.match(str,/早上/);assert.doesNotMatch(str,/全隊|未繳總額|出席 15|試訓 2|看收費管理|名單/);
c.data.parentView=false;str=JSON.stringify(c.weekBody(result));assert.match(str,/全隊/);assert.match(str,/出席 15/);assert.match(str,/名單/);
c.data={bound:[{id:'A',name:'示範甲'},{id:'B',name:'示範乙'},{id:'C',name:'示範丙'}],sessions:[]};
const d={players:[{id:'A',name:'示範甲'},{id:'B',name:'示範乙'},{id:'X',name:'不可見'}],charges:[],games:[{id:'camp',name:'示範課程',mode:'外部報名'}],regs:[{playerId:'A',gameId:'camp',group:'測試',status:'已核准',amount:900,feeStatus:'待確認收款'}]};
str=JSON.stringify(c.feeMineBody(d));assert.match(str,/示範甲/);assert.match(str,/900/);assert.match(str,/示範乙/);assert.match(str,/目前沒有費用紀錄/);assert.match(str,/示範丙/);assert.match(str,/費用資料尚未取得/);assert.doesNotMatch(str,/不可見/);
console.log('PASS: parent scope hides staff-only weekly data; staff retains controls; all bound players shown including zero and unavailable fees; unrelated player excluded');
