'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../training/index.html'),'utf8');
const roster=fs.readFileSync(path.join(__dirname,'../training/training-roster.js'),'utf8');
const sessions=[{id:'fake-am',date:'2027/01/02',slot:'早上'},{id:'fake-pm',date:'2027/01/02',slot:'下午'},{id:'fake-cancel',date:'2027/01/02',slot:'晚上',status:'取消'}];
const p=(id,props={})=>({id,name:'假名'+id,category:'正式球員',status:'尚未登記',...props});
const skip=p('B'),a=p('A'),c=p('C'),coach=p('D',{position:'教練'}),other=p('E',{category:'聯訓球員'}),going=p('F',{status:'出席'});
const lists={'fake-am':[a,skip,c,coach,other,going],'fake-pm':[a,skip,{...c,status:'出席'}],'fake-cancel':[p('Z')]};
const data={sessions,remindSkip:['B'],staff:''};
let admin=true;
const ctx=vm.createContext({data,realAdmin:()=>admin,regRosterOf:id=>({list:lists[id]}),rosterKind:p=>p.category==='正式球員'?'regular':'joint',lineEntry:'https://example.invalid/test',Date});
vm.runInContext(src.slice(src.indexOf('const REG_REMIND_FROM_H='),src.indexOf('function regRemindCard()')),ctx);
const at=x=>Date.parse('2027-01-01T'+x+'+08:00');
for(const t of ['19:59:59','23:59:00','23:59:59'])assert.equal(ctx.regRemindDays(at(t)).length,0,t);
for(const t of ['20:00:00','23:58:59']){const xs=ctx.regRemindDays(at(t));assert.equal(xs.length,1);assert.deepEqual(Array.from(xs[0].miss,m=>m.name),['假名A','假名C']);const text=ctx.regRemindText(xs[0],at(t));assert.match(text,/\n假名A\n假名C（上午）\n/);assert.doesNotMatch(text,/假名[BDEFZ]|\n\d+\. /);}
assert.equal(ctx.regRemindDays(Date.parse('2027-01-02T00:00:00+08:00')).length,0);
admin=false;assert.equal(ctx.regRemindDays(at('20:00:00')).length,0);data.staff='領隊';assert.equal(ctx.regRemindDays(at('20:00:00')).length,1);
data.remindSkip=['A','B','C'];assert.equal(ctx.regRemindDays(at('20:00:00')).length,0);
data.remindSkip=undefined;assert.equal(ctx.regRemindDays(at('20:00:00'))[0].miss.length,3,'legacy server response works');
// Skip is for sharing/reminders only, not the attendance or on-screen state list.
assert.match(roster,/const waiting=record\.list\.filter\([^\n]*regRemindSkip/);
assert.match(roster,/const list=record\.list\.filter\(p=>!selectedFilter/);
assert.doesNotMatch(roster.match(/const list=record\.list\.filter\(p=>!selectedFilter[^;]*;/)[0],/regRemindSkip/);
console.log('PASS: LINE 132 reminder cutoff boundaries, skipped names, no numbering, all skipped, old backend, role and roster isolation');
