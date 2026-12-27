'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),p=require('node:path');
const read=f=>fs.readFileSync(p.join(__dirname,'../training',f),'utf8');
const h=read('index.html'),f=read('fee-game.js'),tr=read('training-registration.js');
const cut=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+a.length));
const c=vm.createContext({catName:x=>x,rosterKindLabel:k=>k});
vm.runInContext(cut(h,'function rosterDisplayKind(','function rosterKindLabel(')+cut(h,'function roleLabel(','// 第十七批：功能開關')+cut(f,'function memberCourseGroupLabel(','const courseDefaultOpen='),c);
for(const [category,externalKind,externalTeamName,kind] of [['正式球員','','','regular'],['合訓球員','mustang','野馬','joint'],['合訓球員','joint','示範外隊','external'],['一般球員','','','external'],['臨時試訓','','','trial']]){
 const child={category,externalKind,externalTeamName};assert.equal(c.rosterDisplayKind(child),kind);
 assert.equal(c.roleLabel({bound:[child]}),'球員');assert.equal(c.roleLabel({bound:[{...child,relation:'家長'}]}),'家長');
 assert.equal(c.memberCourseGroupLabel(category),'報名項目');
}
assert.equal(c.roleLabel({admin:true,superAdmin:true,bound:[]}),'總管理員');
assert.equal(c.memberCourseGroupLabel('國中菁英組'),'國中菁英組');
const member=cut(f,'function gameMineBody(','// ===== 第二十四批：杯賽 =====');
assert.doesNotMatch(member,/可報名：|open\.join\('、'\)/);
assert.match(member,/open\.includes\(catName\(p.category\)\)/);
assert.match(f,/catName\(pp.category\)===x.name/);
assert.match(h,/childLabel\(child\)\}\)\)\):null/);
assert.doesNotMatch(cut(h,'function playerCardSection(','// 第十六批：首頁最上面'),/playerGroups\(child\)|試訓中，試訓結束/);
assert.doesNotMatch(cut(tr,'function registrationRosterPeek(','function reg'),/is-trial/);
assert.match(f,/amount:r.amount,status:r.feeStatus==='已收款'\?'已繳':'未繳'/);
console.log('PASS: neutral member identity, admin classification, hidden eligibility wording, raw qualification and fees preserved');
