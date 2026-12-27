'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),p=require('node:path');
const read=f=>fs.readFileSync(p.join(__dirname,'../training',f),'utf8');
const h=read('index.html'),home=read('home-overview.js'),css=read('home-overview.css');
const cut=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+a.length));
const node=(tag,props={},...children)=>({tag,props,children:children.flat().filter(x=>x!=null),append(...x){this.children.push(...x)}});
const div=(c,...x)=>node('div',{class:c},...x);
const c=vm.createContext({el:node,div,txt:(t,c)=>node('span',{class:c,text:t}),btn:t=>node('button',{text:t})});
vm.runInContext(cut(home,'function annTitle(','// 近期賽事：')+cut(h,'function sharedAnnouncementCard(','function announcementsPage('),c);
const ann={title:'示範公告',category:'訓練異動',date:'2026/12/27',body:'本週訓練時間已調整，請各位球員確認登記。',important:true};
const open=c.sharedAnnouncementCard(ann),closed=c.sharedAnnouncementCard(ann,{collapsed:true}),admin=c.sharedAnnouncementCard(ann,{collapsed:true,alwaysShowMetadata:true,metadata:'全體成員・2026/12/27',actions:node('button',{text:'修改'})}),lead=c.homeImportantCard([ann],()=>{});
for(const card of [open,closed,admin]){assert.match(card.children.at(-1).props.class,/ann-date/);assert.equal(card.children[1].props.class,'ann-body');}
assert.equal(lead.children.at(-1).tag,'time');assert.match(css,/\.ann-card \.ann-date\{display:block;text-align:right/);assert.match(css,/\.home-news time\{display:block;text-align:right/);
console.log('PASS: shared family/admin expanded/collapsed and home announcement date after body/actions');
if(process.env.PREVIEW_DIR){
 const head=h.slice(0,h.indexOf('</head>'));
 const styles=[...head.matchAll(/<style[^>]*>([\s\S]*?)<\/style>|<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)].map(m=>m[1]??read(m[2].split('?')[0])).join('\n');
 const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
 const render=x=>x==null?'':typeof x!=='object'?esc(x):'<'+x.tag+Object.entries(x.props).filter(([k,v])=>k!=='click'&&k!=='text'&&v!=null).map(([k,v])=>' '+k+'="'+esc(v)+'"').join('')+'>'+esc(x.props.text??'')+(x.innerHTML||'')+x.children.map(render).join('')+'</'+x.tag+'>';
 const markup='<main><section>'+[open,closed,admin,lead].map(render).join('')+'</section></main>';
 const script='<pre id="qa"></pre><script>const cards=[...document.querySelectorAll(".ann-card,.home-news")];let align=cards.map(e=>{const d=e.querySelector(".ann-date,time"),s=getComputedStyle(d);return {visible:d.getBoundingClientRect().height>0,align:s.textAlign,after:d===e.lastElementChild}});document.querySelector("#qa").textContent=JSON.stringify({pass:align.every(x=>x.visible&&x.align==="right"&&x.after),width:innerWidth,scroll:document.documentElement.scrollWidth,align});</script>';
 fs.writeFileSync(p.join(process.env.PREVIEW_DIR,'spartans-gold61-announce.html'),'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\';"><style>'+styles+'</style>'+markup+script)
}
