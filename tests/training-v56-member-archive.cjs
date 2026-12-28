const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(require('node:path').join(__dirname,'../training',p),'utf8');
const fee=read('fee-game.js'),html=read('index.html');
const cut=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+a.length));
const title='第30屆台中曲棍球聯賽 季後賽', archived={id:'one',name:title,kind:'比賽'}, other={id:'two',name:'其他比賽',type:'比賽'};
const d={games:[archived,other],matches:[{gameId:'one',game:'原場次名稱'},{game:'第30屆臺中曲棍球聯賽　季後賽'},{gameId:'two',game:'其他比賽'}]};
const c=vm.createContext({d,archived,other});
vm.runInContext(cut(fee,'const ARCHIVED_MEMBER_GAME=','let feeData')+`
 globalThis.filtered=d.games.filter(g=>!archivedMemberGame(g)).map(m=>m.id);
 globalThis.matches=d.matches.filter(m=>visibleMemberMatch(m,archivedMemberGameIds(d))).map(m=>m.gameId);
 globalThis.near=archivedMemberGame({type:'比賽',name:'第31屆台中曲棍球聯賽 季後賽'});
 `,c);
assert.deepEqual([...c.filtered],['two']);assert.deepEqual([...c.matches],['two']);assert.equal(c.near,false);
assert.equal(d.games.length,2); assert.equal(d.matches.length,3);
const service=vm.createContext({previewAs:()=>'',data:{bound:[]},serviceRow:(i,title,note,click)=>({title,note,click}),appearanceServiceRow:()=>({title:'顯示外觀'}),sec:(title,x)=>x,div:(cls,...x)=>x,manageMode:()=>false,extraManager:()=>false,generalOnlyBound:()=>false,trialOnlyBound:()=>false,handbookAllowed:()=>false,hasPerm:()=>false,TEAM_SITE:'/',OA_CHAT:'/',showMemberPage:page=>page});
vm.runInContext(html.split('\n').find(line=>line.startsWith('function canSeeHistoryPreview'))+'\n'+cut(html,'function servicePage(){','// 第二十五批：首頁＝球員卡'),service);
assert.equal(vm.runInContext("servicePage().some(x=>x.title==='我的費用')",service),false);
service.data.bound=[{id:'dummy'}];
const rows=vm.runInContext('servicePage()',service);
const i=rows.findIndex(x=>x.title==='我的費用');assert(i>0);assert.equal(rows[i-1].title,'報名專區');assert.equal(rows[i].click(),'fees');
service.manageMode=()=>true;assert.equal(vm.runInContext("servicePage().some(x=>x.title==='我的費用')",service),false);
for(const [data,show] of [[{superAdmin:true,admin:true},true],[{superAdmin:true,admin:true,parentView:true},false],[{admin:true},false],[{staff:'領隊'},false],[{},false]]){
 service.data={...data,bound:[]};assert.equal(vm.runInContext("canSeeHistoryPreview()",service),show);assert.equal(vm.runInContext("servicePage().some(x=>x.title==='操作試用（假資料）')",service),false);
}
console.log('PASS: member-only exact archive, original records unchanged, fee shortcut access and placement');
