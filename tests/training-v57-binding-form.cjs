const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),root=require('node:path').join(__dirname,'../training');
const s=fs.readFileSync(root+'/index.html','utf8'),a=s.indexOf('function b40BindPage(){'),b=s.indexOf('\n}',a)+2;
const c=vm.createContext({data:{bound:[],uid:'DO-NOT-RENDER'},b40Form:(_,t)=>t,el:(t,p)=>p.text,div:(c,...items)=>items,sec:(...x)=>({children:x,append(...y){this.children.push(...y)}}),fold:(...x)=>x,childLabel:x=>x.name,b40AppLine:()=>'申請資料'});
vm.runInContext(s.slice(a,b),c);
for(const [bound,bindApply,want] of [[[],null,'申請綁定'],[[],{status:'待審核'},'等管理員審核'],[[],{status:'已退回'},'重新填寫'],[[{name:'假資料'}],null,'我已綁定的球員']]){
 c.data.bound=bound;c.data.bindApply=bindApply;
 const out=JSON.stringify(vm.runInContext('b40BindPage()',c));
 assert(out.includes(want));
 assert.doesNotMatch(out,/DO-NOT-RENDER|LINE 代碼|工作人員/);
}
const roles=fs.readFileSync(root+'/role-perm.js','utf8');
assert.match(roles,/api\('roleAssign'/);assert.doesNotMatch(roles,/複製我的 LINE 代碼/);
console.log('PASS: application, pending, returned, and bound states; no staff code; managed role assignment unchanged');
