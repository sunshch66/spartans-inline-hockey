'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path');
const root=path.join(__dirname,'../training'),src=fs.readFileSync(root+'/training-registration.js','utf8');
const n=(tag,attrs={},...children)=>({tag,attrs,children});
const flatten=x=>x&&typeof x==='object'?[x,...(x.children||[]).flatMap(flatten)]:[];
const kids=[{id:'p1',name:'示範甲'},{id:'p2',name:'示範乙'}];
const s={id:'sample',date:'2026/12/27',slot:'早上',type:'球隊訓練',time:'09:00 - 12:00',location:'示範球場',status:'開放',coach:'示範教練'};
let actions=[];
const ctx=vm.createContext({el:n,div:(c,...ch)=>n('div',{class:c},...ch),txt:(t,c)=>n('span',{class:c,text:t}),player:'p1',data:{bound:kids},
trainingContent:s=>({item:'長桿訓練',note:s.note??'記得帶裝備'}),trainingWeekday:()=>0,isTrainingHoliday:()=>true,regSlotTone:()=> ' is-morning',
registrationMetaIcon:i=>n('span',{class:'line-icon',text:i}),registrationIconLine:(i,t,c)=>n('span',{class:'training-icon-line '+c},n('span',{class:'line-icon',text:i}),t),
registrationAttendance:(s,k,memberCard)=>{assert.equal(memberCard,true);return n('span',{class:'pill',text:k.id==='p1'?'出席':'請假'})},
familyQuickCan:()=>true,familyQuickOpen:(...a)=>actions.push(['family',...a]),sessionCoachLabel58:s=>s.coach?'教練：'+s.coach:'',
regRosterOf:id=>id==='empty'?null:{counts:{attend:7,trial:1,leave:2}},regCan:()=>({record:false}),
stopSessionCard:s=>n('div',{class:'stop-card',text:'停練：'+s.reason}),s,staff:{kids,edit:s=>actions.push(['admin',s.id])}});
vm.runInContext(src.slice(src.indexOf('function regCardMeta123('),src.indexOf('function regCarousel(')),ctx);
function card(role){const c=vm.runInContext(role==='admin'?'regSlideCard(s,true,true,staff)':'regSlideCard(s,true,true)',ctx);return role==='admin'||s.status==='取消'?c:c.children[0]}
const norm=x=>x&&typeof x==='object'?{tag:x.tag,attrs:Object.fromEntries(Object.entries(x.attrs||{}).filter(([k])=>k!=='click')),children:x.children.map(norm)}:x;
function compare(){assert.deepEqual(norm(card('admin')),norm(card('family')))}
compare();
const admin=card('admin'),family=card('family');for(const [role,c] of [['admin',admin],['family',family]]){const e=flatten(c).find(x=>x.attrs.class==='r126-member-edit');e.attrs.click();assert.equal(flatten(c).filter(x=>x.attrs.class==='r58-coach').length,1);assert(!flatten(c).some(x=>x.attrs.class==='r58-time-row'));assert.equal(c.children.at(-1).attrs.class,'r123-card-meta')}
assert.equal(actions[0][0],'admin');assert.equal(actions[1][0],'family');
s.status='取消';s.reason='示範停練';compare();assert(!flatten(card('admin')).some(x=>x.attrs.class==='r58-coach'));
s.status='開放';s.id='empty';s.note='';compare();assert.equal(card('admin').children.at(-1).attrs.class,'r123-card-meta');
s.coach='';compare();assert(!flatten(card('admin')).some(x=>x.attrs.class==='r123-card-meta'));
s.id='sample';s.note='記得帶裝備';s.coach='示範教練';
if(process.env.PREVIEW_DIR){
 const html=fs.readFileSync(root+'/index.html','utf8'); const head=html.slice(0,html.indexOf('</head>'));const styles=[...head.matchAll(/<style[^>]*>([\s\S]*?)<\/style>|<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)].map(m=>m[1]??fs.readFileSync(path.join(root,m[2].split('?')[0]),'utf8')).join('\n');
 const h=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
 const render=x=>x==null?'':typeof x!=='object'?h(x):'<'+x.tag+Object.entries(x.attrs).filter(([k,v])=>k!=='click'&&k!=='text'&&v!=null).map(([k,v])=>' '+k+'="'+h(v)+'"').join('')+'>'+h(x.attrs.text??'')+x.children.map(render).join('')+'</'+x.tag+'>';
 for(const role of ['admin','family']){
 const markup='<main><div class="registration-screen r31 '+(role==='admin'?'r64-admin-registration':'')+'"><section class="registration-block"><div class="r36-track"><div class="r36-slide">'+render(card(role))+'</div></div></section></div></main>';
 const script='<pre id="qa"></pre><script>const card=document.querySelector(".r36-card"),r=card.getBoundingClientRect();const a=[...card.querySelectorAll(".r36-head,.r36-date,.r36-slot,.r126-item,.r126-member-edit,.training-icon-line,.r36-status,.r36-count,.r58-coach")].map(e=>{let b=e.getBoundingClientRect(),s=getComputedStyle(e);return [e.className,Math.round((b.x-r.x)*100)/100,Math.round((b.y-r.y)*100)/100,b.width,b.height,s.fontSize,s.color]});document.querySelector("#qa").textContent=JSON.stringify({a,card:[r.width,r.height],overflow:document.documentElement.scrollWidth>innerWidth});</script>';
 fs.writeFileSync(path.join(process.env.PREVIEW_DIR,role+'.html'),'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\';"><style>'+styles+'</style><body class="'+(role==='family'?'registration-page':'')+'">'+markup+script);
 }
}
console.log('PASS: same parent/admin card tree, edit actions, counts, coach, cancelled, missing counts/coach; no network');
