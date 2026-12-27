'use strict';
// 第十七批：管理中心「角色與權限」（只有總管理員看得到）
// 指派角色：在 LINE 裡直接設定誰是管理員、教練、領隊、球隊管理、財務（一個人可以有多個角色）
// 角色功能：每個角色一張卡，每個功能一個開關；「比照管理員」「恢復原設定」；異動都有紀錄
let roleInfo=null,roleLoading=null,roleInfoScope="",roleInfoAt=0,roleLoadError="";
function rolePageInvalidate(){roleInfoAt=0}
function rolePageEnter(){if(roleInfoScope!==roleRequestScope()||Date.now()-roleInfoAt>=30000){roleInfo=null;roleLoadError=""}}
function roleAccept(value){roleInfo=value;roleInfoScope=roleRequestScope();roleInfoAt=Date.now();roleLoadError="";return value}
const ROLE_NOTES={
 總管理員:'全部功能固定開啟，不能關。這一頁只有總管理員能用；系統管理給管理員和總管理員。',
 管理員:'管理中心的主要功能。',
 教練:'看出席名單、發公告（全體成員、本隊限定）。',
 領隊:'看全部公告、發公告（全體成員、本隊限定）。',
 球隊管理:'和領隊相同。',
 財務:'收費管理：看費用、勾已付、發繳費提醒。'
};
function loadRoleInfo(){
 const scope=roleRequestScope();
 if(!manageMode()||!data.superAdmin)return Promise.resolve(null);
 if(roleLoading?.scope===scope)return roleLoading.request;
 const request=api('roleData').then(d=>{if(scope!==roleRequestScope()||!manageMode()||!data.superAdmin)return;roleAccept(d);if(view==='admin'&&module==='角色與權限')render()})
  .catch(e=>{if(scope!==roleRequestScope())return;roleInfo=null;roleLoadError=e.message;if(view==='admin'&&module==='角色與權限')render();})
  .finally(()=>{if(roleLoading?.request===request)roleLoading=null});
 roleLoading={scope,request};return request;
}
function roleChip(t,tone=''){return el('span',{class:'role-chip'+(tone?' '+tone:''),text:t})}
function sameSet(x,y){return x.length===y.length&&x.every(v=>y.includes(v))}
// 一個人的角色設定表單
function roleAssignForm(person,slot){
 const isNew=!person;
 const p=person||{uid:'',name:'',admin:false,coach:false,staff:'',finance:false};
 const box=(label,on)=>{const n=el('input',{type:'checkbox'});n.checked=!!on;return {node:el('label',{class:'switch-row'},n,el('span',{text:label})),get:()=>n.checked}};
 const uid=isNew?field('LINE 代碼（U 開頭）'):null;
 const name=field('姓名',p.name==='（未填姓名）'?'':p.name);
 const adminBox=box('管理員',p.admin),coachBox=box('教練',p.coach),financeBox=box('財務',p.finance);
 const staff=dropdown('職務',[['','無'],['領隊','領隊'],['球隊管理','球隊管理']],p.staff||'');
 const save=btn(isNew?'確認新增':'儲存角色',()=>run(async()=>{
  const body={uid:isNew?uid.get().trim():p.uid,name:name.get().trim(),admin:adminBox.get(),coach:coachBox.get(),staff:staff.get(),finance:financeBox.get()};
  roleAccept(await api('roleAssign',body));slot.close();msg('已更新 '+(body.name||p.name)+' 的角色');render();
 }),'primary full');
 return sec(isNew?'新增人員':'設定 '+p.name+' 的角色',
  uid?uid.node:null,
  isNew?el('p',{class:'module-help',text:'已在清單上的人員直接點「設定角色」。不在清單上的人員，請先確認姓名及 LINE 帳號識別碼，再新增。'}):null,
  name.node,
  p.kids?.length?el('p',{class:'muted',text:'綁定：'+p.kids.join('、')}):null,
  div('switch-list',adminBox.node,coachBox.node,financeBox.node),staff.node,
  el('p',{class:'module-help',text:'家長、球員身分照家庭綁定自動判斷，不用在這裡設定。一個人可以同時有多個角色。'}),
  save);
}
function rolePeopleSection(slot){
 const people=roleInfo.people||[];
 const withRole=people.filter(p=>p.superAdmin||p.admin||p.coach||p.staff||p.finance);
 const others=people.filter(p=>!withRole.includes(p));
 const card=p=>div('card role-person',
  div('role-person-head',el('strong',{text:p.name}),div('role-chips',...(p.roles.length?p.roles.map(r=>roleChip(r,r==='總管理員'?'gold':'')):[roleChip(p.kids.length?'家長／球員':'一般','muted')]))),
  p.kids.length?el('p',{class:'muted',text:p.kids.join('、')}):null,
  p.superAdmin?el('p',{class:'muted',text:'總管理員不能在這裡修改。'}):btn('設定角色',()=>slot.edit(roleAssignForm(p,slot)),'full'));
 return div('',sec('指派角色',
  ...(withRole.length?withRole.map(card):[txt('目前沒有人有管理角色','muted')]),
  others.length?fold('其他已綁定的家長、球員（'+others.length+' 人）',...others.map(card)):null));
}
function roleCard(r){
 const filter=f=>r.role==='管理員'||f!=='點名管理';
 r={...r,perms:(r.perms||[]).filter(filter),original:(r.original||[]).filter(filter)};
 const funcs=(roleInfo.funcs||[]).filter(filter);
 const boxes=funcs.map(f=>{const n=el('input',{type:'checkbox'});n.checked=r.perms.includes(f);return {f,n}});
 const changed=!sameSet(r.perms,r.original);
 const picked=()=>boxes.filter(b=>b.n.checked).map(b=>b.f);
 const status=el('p',{class:'muted role-state',text:changed?'已調整（原設定：'+(r.original.join('、')||'無')+'）':'原設定'});
 const save=btn('儲存開關',()=>run(async()=>{roleAccept(await api('roleSave',{role:r.role,perms:picked()}));msg('已更新「'+r.role+'」的功能');render()}),'primary full');
 save.disabled=true;
 boxes.forEach(b=>b.n.addEventListener('change',()=>{save.disabled=sameSet(picked(),r.perms)}));
 return div('card role-card'+(changed?' is-changed':''),
  div('role-person-head',el('h3',{text:r.role}),changed?roleChip('已調整','gold'):null),
  el('p',{class:'module-help',text:ROLE_NOTES[r.role]||''}),
  div('switch-list',...boxes.map(b=>el('label',{class:'switch-row'},b.n,el('span',{text:b.f})))),
  status,
  r.updated?el('small',{class:'muted',text:'最後修改：'+String(r.updated).slice(0,16)+(r.by?'　'+r.by:'')}):null,
  save,
  div('role-actions',
   r.role==='管理員'?null:btn('比照管理員',()=>run(async()=>{if(!await askConfirm('「'+r.role+'」改成和管理員相同的功能？'))return;roleAccept(await api('roleCopyAdmin',{role:r.role}));msg('「'+r.role+'」已比照管理員');render()})),
   btn('恢復原設定',()=>run(async()=>{if(!await askConfirm('「'+r.role+'」恢復成原設定？'))return;roleAccept(await api('roleReset',{role:r.role}));msg('「'+r.role+'」已恢復原設定');render()}),'',!changed)));
}
function roleFuncSection(){
 const funcs=roleInfo.funcs||[];
 const top=div('card role-card is-locked',
  div('role-person-head',el('h3',{text:'總管理員'}),roleChip('固定全開','gold')),
  el('p',{class:'module-help',text:ROLE_NOTES.總管理員}),
  div('switch-list',...funcs.map(f=>el('label',{class:'switch-row'},el('input',{type:'checkbox',checked:'',disabled:true}),el('span',{text:f})))));
 return sec('角色功能',el('p',{class:'module-help',text:'打勾＝這個角色可以用這個功能。一個人有多個角色時，功能合併計算。改完按「儲存開關」。'}),top,...(roleInfo.roles||[]).map(roleCard));
}
function roleLogSection(){
 const log=roleInfo.log||[];
 return fold('異動紀錄（最新 30 筆）',...(log.length?log.map(x=>div('card role-log',el('strong',{text:x.target+'｜'+x.how}),el('p',{text:x.detail}),el('small',{class:'muted',text:String(x.time).slice(0,16)+'　'+x.by}))):[txt('目前沒有異動','muted')]));
}
function rolePermPage(){
 if(!manageMode()||!data.superAdmin)return el('section',{},txt('只有總管理員可以設定角色與權限。','muted'));
 if(roleInfoScope!==roleRequestScope()){roleInfo=null;roleLoadError='';roleInfoScope=roleRequestScope();roleInfoAt=0}
 if(!roleInfo){if(!roleLoadError)loadRoleInfo();return div('',adminModuleHeading('角色與權限',moduleHelp['角色與權限']),el('section',{},roleLoadError?el('p',{class:'warn',text:roleLoadError}):el('p',{class:'muted',role:'status',text:'正在載入角色與權限…'}),roleLoadError?btn('重新載入',()=>{roleLoadError='';render()}):null))}
 const slot=formSlot('新增人員',()=>roleAssignForm(null,slot),{headerOnly:true});
 return div('role-perm',adminModuleHeading('角色與權限',moduleHelp['角色與權限'],pageAdd('新增人員',slot.add)),slot.node,rolePeopleSection(slot),roleFuncSection(),roleLogSection());
}
