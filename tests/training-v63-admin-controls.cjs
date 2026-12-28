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
  c.view=page;assert.equal(spec(),null);
  vm.runInContext('syncHeaderQuickAdd()',c);assert.equal(n.hidden,true);assert.match(h,new RegExp('pageAdd\\('+JSON.stringify(label==='新增盃賽'?'新增比賽':label).replaceAll('"',"'")));
 }
 c.data={...c.data,parentView:true};assert.equal(spec(),null);
}
c.data={staff:'領隊',perms:['球隊公告']};c.view='announcements';assert.equal(spec(),null);assert.match(h,/const canPost=!!\(data&&!data.parentView&&hasPerm\('球隊公告'\)/);assert.match(h,/inlineAdd=\(canPost\|\|canFamilyPost\)\?pageAdd\('新增公告'/);
for(const view of ['train-admin','events','home']){c.view=view;assert.equal(spec(),null);}
c.data={bound:[{id:'A'}]};c.view='announcements';assert.equal(spec(),null);
assert.match(h,/regCarousel\(selectFrom,true,\{edit:s=>openTrainingEditor\(s,slotForm,edit\),kids\}\)/);
assert.match(h,/cardManagementMenu\(g.name,\[\['修改',\(\)=>gameSlot.edit\(gameForm\(g,'比賽'\)\)/);
assert.match(h,/gameSlot=formSlot\('新增比賽',\(\)=>gameForm\(null,'比賽'\),\{headerOnly:true\}\)/);
assert.match(h,/function pageAdd\(label,action,extra=''\)\{\s*return el\('button',\{type:'button',class:'page-add-glyph '\+extra,'aria-label':label,title:label,text:'\+',click:action/);
const fq=fs.readFileSync(require('path').join(__dirname,'../training/family-quick.js'),'utf8');
 c.previewAs=()=>false;vm.runInContext(fq.slice(0,fq.indexOf('// All edit intents')),c);
 const granted={parentView:true,familyQuick:{allowed:['training','announcement','tournament'],edits:{training:['s'],announcement:['a'],tournament:['g']}}};
 for(const [kind,id] of [['training','s'],['announcement','a'],['tournament','g']]){assert.equal(c.familyQuickCan(kind,null,granted),true);assert.equal(c.familyQuickCan(kind,{id},granted),true);assert.equal(c.familyQuickCan(kind,{id:'other'},granted),false);assert.equal(c.familyQuickCan(kind,null,{parentView:true}),false);assert.equal(c.familyQuickCan(kind,null,{...granted,parentView:false}),false)}
 c.previewAs=()=>true;assert.equal(c.familyQuickCan('training',null,granted),false);
 console.log('PASS: obsolete header controls hidden, accessible page-add glyph, exact family grant/preview scope, and existing training/tournament forms');
