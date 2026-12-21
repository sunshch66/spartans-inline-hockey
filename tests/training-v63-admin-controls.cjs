const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const h=fs.readFileSync(require('path').join(__dirname,'../training/index.html'),'utf8');
const cut=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)+a.length));
const node=(tag,attrs={},...children)=>({tag,attrs,children,open:false,append(...p){this.children.push(...p)}});
const n=node('button');n.parentElement={classList:{toggle:(name,on)=>{n.classValue=on}}};
n.setAttribute=(k,v)=>n.attrs[k]=v;
let calls=[];
const c=vm.createContext({data:{},view:'home',module:'',adminHub:false,hasPerm:(p,d)=>d.perms?.includes(p),manageMode:d=>!!d.admin&&!d.parentView,
 openAnnouncementIntent:x=>calls.push(x),$:(id)=>n,
 el:node,div:(cls,...kids)=>node('div',{class:cls},...kids),btn:(text,click)=>node('button',{text,click})});
vm.runInContext(cut('let headerAddReady=null;','function headerRoleControl'),c);
const spec=()=>vm.runInContext('quickAddSpec()',c);
for(const admin of [{admin:true},{admin:true,superAdmin:true}]){
 c.data={...admin,perms:['場次管理','課程報名','球隊公告']};
 for(const [page,label] of [['announcements','新增公告'],['train-admin','新增場次'],['events','新增盃賽']]){
  c.view=page;assert.equal(spec().label,label);
  vm.runInContext('syncHeaderQuickAdd()',c);assert.equal(n.hidden,false);assert.equal(n.attrs['aria-label'],label);
 }
 c.data={...c.data,parentView:true};assert.equal(spec(),null);
}
c.data={staff:'領隊',perms:['球隊公告']};c.view='announcements';assert.equal(spec().label,'新增公告');spec().action();assert.deepEqual(calls,[null]);
for(const view of ['train-admin','events','home']){c.view=view;assert.equal(spec(),null);}
c.data={bound:[{id:'A'}]};c.view='announcements';assert.equal(spec(),null);
assert.match(h,/regCarousel\(selectFrom,true,\{edit:s=>slotForm.edit\(edit\(s\)\),kids\}\)/);
assert.match(h,/cardManagementMenu\(g.name,\[\['修改',\(\)=>gameSlot.edit\(gameForm\(g,'比賽'\)\)/);
assert.match(h,/gameSlot=formSlot\('新增盃賽',\(\)=>gameForm\(null,'比賽'\),\{headerOnly:true\}\)/);
assert.match(h,/#header-add:not[^{}]+\{[^}]+border:0;[^}]+font-weight:800/);
console.log('PASS: one header control, route and role gating, and existing training/tournament forms');
