'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path'),r=path.join(__dirname,'../training');
const h=fs.readFileSync(r+'/index.html','utf8'),f=fs.readFileSync(r+'/fee-game.js','utf8'),role=fs.readFileSync(r+'/role-perm.js','utf8');
const n=(tag,p={},...kids)=>({tag,p,kids:kids.filter(x=>x!=null),classList:{add(){},toggle(){return true}},setAttribute(k,v){this.p[k]=v},append(...x){this.kids.push(...x.filter(y=>y!=null))}});
const div=(c,...x)=>n('div',{class:c},...x),sec=(t,...x)=>n('section',{title:t},...x),btn=(t,click)=>n('button',{text:t,click}),txt=(t,c)=>n('span',{text:t,class:c});
const list=x=>x&&typeof x==='object'?[x,...(x.kids||[]).flatMap(list)]:[];
const adds=x=>list(x).filter(x=>x.p?.class==='page-add');
const c=vm.createContext({el:n,div,sec,btn,txt,h:t=>n('h2',{text:t}),grid:(count,...x)=>div('grid',...x),fold:sec,roleChip:txt,
adminModuleHeading:(title,help,add)=>n('section',{title},add),pageAdd:(label,click)=>n('button',{class:'page-add',label,click}),
formSlot:(label,build)=>{const s={node:div('slot'),add(){s.node.kids=[build()]},edit(x){s.node.kids=[x]},swap(x){s.node.kids=[x]}};return s},
data:{superAdmin:true},manageMode:()=>true,roleRequestScope:()=>'test',roleInfoScope:'test',roleLoadError:'',roleInfo:{people:[{name:'示範管理員',roles:['管理員'],kids:[],admin:true}],funcs:[],roles:[],log:[]},
moduleHelp:{},ROLE_NOTES:{},roleAssignForm:()=>n('section',{title:'新增人員'}),feeEnter:()=>{},feeData:{charges:[]},feeTab:'收費總覽',feePlanDirty:false,feeOverviewPage:()=>sec('收費總覽'),feeMustangPanel:()=>null,feeAddForm:()=>sec('新增其他費用'),feePlansPage:()=>sec('繳費方式'),
admin:{coaches:[],staffList:[],audits:[]},a:{coaches:[],staffList:[],audits:[]},canEditGlobalRoles:()=>true,hasPerm:()=>false,staffSection:()=>sec('領隊／球隊管理'),
form:(t)=>sec(t),field:()=>({}),dropdown:()=>({}),annTitle:x=>x.title});
vm.runInContext(role.slice(role.indexOf('function rolePeopleSection('),role.indexOf('function roleCard('))+role.slice(role.indexOf('function rolePermPage('))+ 'function roleFuncSection(){return sec("角色功能")} function roleLogSection(){return sec("異動紀錄")}',c);
vm.runInContext(f.slice(f.indexOf('function feeAdminPanel('),f.indexOf('function feeOverviewPage(')),c);
const system=h.slice(h.indexOf("if(module==='系統管理'){"),h.indexOf("\nreturn sec('管理提醒'"));
vm.runInContext('function systemPage(){let module="系統管理";'+system+'}',c);
vm.runInContext(h.slice(h.indexOf('function sharedAnnouncementCard('),h.indexOf('function announcementsPage(')),c);
for(const [func,title,label] of [['rolePermPage','角色與權限','新增人員'],['feeAdminPanel','收費管理','新增其他費用（可勾多位球員）'],['systemPage','系統管理','新增人員']]){
 const tree=vm.runInContext(func+'()',c),plus=adds(tree);assert.equal(plus.length,1,title);assert.equal(tree.kids[0].p.title,title);assert.equal(plus[0].p.label,label);assert(tree.kids[0].kids.includes(plus[0]));plus[0].p.click();assert(tree.kids[1].kids.length,title+' opens');
 if(func==='systemPage'){const picks=list(tree.kids[1]).filter(x=>x.tag==='button');assert.deepEqual(picks.map(x=>x.p.text),['領隊／球隊管理','教練']);picks[1].p.click();assert.equal(tree.kids[1].kids[0].p.title,'新增教練')}
}
c.feeTab='繳費方式';assert.equal(adds(vm.runInContext('feeAdminPanel()',c)).length,0);
c.canEditGlobalRoles=()=>false;assert.equal(adds(vm.runInContext('systemPage()',c)).length,0);
c.x={title:'示範公告',body:'示範內容',date:'2026/12/27',important:true};
let member=vm.runInContext('sharedAnnouncementCard(x)',c),manager=vm.runInContext('sharedAnnouncementCard(x,{collapsed:true,metadata:"管理範圍",alwaysShowMetadata:true,actions:btn("下架",()=>{})})',c);
assert(member.p.class.includes('ann-card important'));assert(manager.p.class.includes('ann-card important folded'));assert.equal(member.kids[0].p.class,manager.kids[0].p.class);assert(list(manager).some(x=>x.p.class==='ann-date muted admin-ann-meta'));assert(list(manager).some(x=>x.p.text==='下架'));
console.log('PASS: first-header sole plus, no add on read-only or unauthorized pages, both personnel choices, shared announcement visual tree and management actions');
