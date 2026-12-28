const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');const s=fs.readFileSync(require('node:path').join(__dirname,'../training/index.html'),'utf8');
const chunk=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+a.length));
const markup=s.match(/<header class="team-header shared-team-header">.*?<\/header>/s)[0];
assert.match(markup,/spartans-header-192\.webp/);
assert.match(markup,/Spartans Inline Hockey/);
assert.doesNotMatch(markup,/id="(?:identity|mode-switch|week-overview)"/);
assert.match(markup,/id="team-role"/);
assert.match(s,/homeButton\.addEventListener\('click',navGoBack\)/);assert.match(s,/if\(!prev\)\{showMemberPage\('home'\);return\}/);
const el=(tag,props,...kids)=>({tag,props,kids});const div=(cls,...kids)=>el('div',{class:cls},...kids);
async function test(on, fail){
 let cache=on?null:'1',calls=[],screens=0;
 const c=vm.createContext({el,div,roleLabel:d=>d.admin?'管理員':'教練',data:{canParentView:true,parentView:!on,admin:on},previewAs:()=>false,switches:[],
  stateCacheKey:'previous-key',roleRequestEpoch:0,inFlightMutations:new Map(),busy:false,parentModeRead:()=>cache,parentModeWrite:v=>{cache=v},PARENT_VIEW_KEY:'mode',localStorage:{getItem:()=>cache,setItem:(_,v)=>cache=v,removeItem:()=>cache=null},
  admin:{},feeData:{},feeMemberData:{},module:'test',registrationKids:[],view:'public',
  stateKeyFor:()=>cache?'parent-key':'manage-key',run:async fn=>{try{await fn()}catch(e){calls.push(e.message)}},
  reloadState:async()=>{if(fail)throw Error('test offline');c.data={canParentView:true,parentView:cache==='1',admin:cache!=='1'}},
  msg:x=>calls.push(x),setStale:()=>{},render:()=>screens++,window:{scrollTo:()=>{}}});
 vm.runInContext(chunk('function headerRoleControl','function showMemberPage')+chunk('async function switchParentView','function previewBanner'),c);
 const single=vm.runInContext('headerRoleControl({canParentView:false,admin:false})',c);
 assert.equal(single.tag,'small');assert.equal(single.props.text,'教練');assert.equal(single.props.click,undefined);
 const toggle=vm.runInContext('headerRoleControl()',c);
 assert.equal(toggle.tag,'button');assert.equal(toggle.props.text,on?'管理員':'家長');
 await toggle.props.click();
 if(fail){assert.equal(cache,on?null:'1');assert.equal(c.data.parentView,!on);assert.equal(c.stateCacheKey,'previous-key');assert.equal(screens,0);assert(calls.includes('test offline'))}
 else{assert.equal(cache,on?'1':null);assert.equal(c.data.parentView,on);assert.equal(c.view,'home');assert.equal(vm.runInContext('headerRoleControl()',c).props.text,on?'家長':'管理員');assert.equal(screens,1);assert.equal(c.feeData,null);assert.equal(calls.at(-1),'');assert(!calls.some(s=>s.includes('已切換')))}
}
Promise.all([test(true,false),test(false,false),test(true,true),test(false,true)]).then(()=>console.log('PASS: shared header, single role hidden, both role switches, failed request restores prior mode')).catch(e=>{console.error(e);process.exitCode=1});
