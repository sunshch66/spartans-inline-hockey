const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path');
const root=path.join(__dirname,'../training');const js=fs.readFileSync(path.join(root,'training-registration.js'),'utf8'),css=fs.readFileSync(path.join(root,'ios-typography.css'),'utf8'),base=fs.readFileSync(path.join(root,'home-overview.css'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const node=(tag,props={},...children)=>({tag,props,children:children.filter(x=>x!=null),append(...more){this.children.push(...more)}});
const div=(cls,...ch)=>node('div',{class:cls},...ch);
let edited=null,quick=true;const kid={id:'fake-kid',name:'示範球員'};
const c=vm.createContext({el:node,div,txt:(t,cls)=>node('span',{text:t,class:cls}),trainingContent:()=>({item:'長桿訓練',note:''}),trainingWeekday:()=>0,trainingItemLine:t=>node('span',{text:t}),familyQuickCan:()=>quick,familyQuickOpen:(k,s)=>edited=[k,s.id],isTrainingHoliday:()=>false,regSlotTone:()=> ' is-afternoon',sessionCoachLabel58:()=> '教練：示範教練',registrationIconLine:(i,t)=>node('span',{text:i+' '+t,class:'training-icon-line'}),data:{bound:[kid]},player:kid.id,registrationAttendance:()=>node('span',{text:'出席',class:'pill att'}),sessionCoachRow:()=>null,regRosterOf:()=>({counts:{attend:9,leave:5}}),regCan:()=>({record:{},attend:true,leave:true,lateOnly:false}),regCalShown:()=> '出席',regCal:{busy:{},q:{}},window:{spartansStale:false},withdrawBusy:null,regCalTap:()=>{}});
vm.runInContext(js.slice(js.indexOf('function regCardMeta123('),js.indexOf('function regCarousel(')),c);
const s={id:'fake-session',date:'2026/12/27',slot:'下午',time:'14:00 - 17:00',location:'示範場地'};
const card=c.regSlideCard(s,true,true);const head=card.children[0].children[0];
assert.equal(head.children[2].props.text,'長桿訓練');assert.equal(head.children[3].props.text,'⋯');head.children[3].props.click();assert.deepEqual(edited,['training',s.id]);
quick=false;assert.equal(c.regSlideCard(s,true,true).children[0].children[0].children.length,3);
assert.match(css,/--ios-title:18px/);assert.match(css,/--ios-body:15px/);assert.match(css,/--ios-pill:12px/);assert.match(css,/\.r126-member-head \.r126-item\{margin:0/);
assert.match(base,/details>summary::after\{[^}]*rotate\(90deg\)/);assert.match(base,/details\[open\]>summary::after,\.collapse-arrow::after\{transform:rotate\(-90deg\)/);assert.match(base,/\.nav-left::before\{transform:rotate\(180deg\)/);
assert.match(html,/ios-typography\.css\?v=\d{3}/);assert(Number(html.match(/ios-typography\.css\?v=(\d+)/)[1])>=126);
console.log('PASS: separate left training name and right authorized edit, no edit for ordinary member, shared type tokens, down/up/back arrow semantics');
if(process.env.PREVIEW){
 const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
 const render=n=>typeof n==='string'?esc(n):n==null?'':'<'+n.tag+' '+Object.entries(n.props).filter(([k])=>!['text','click','disabled'].includes(k)).map(([k,v])=>k+'="'+esc(v)+'"').join(' ')+'>'+esc(n.props.text||'')+n.children.map(render).join('')+'</'+n.tag+'>';
 const styles=html.slice(0,html.indexOf('<body>')).match(/<style>[\s\S]*?<\/style>|<link rel="stylesheet"[^>]*>/g).join('');
 fs.writeFileSync(process.env.PREVIEW,'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="file:///tmp/spartans-line-date-20261226/training/">'+styles+'</head><body><main><section class="registration-screen r31"><h2>近期訓練</h2>'+render(card)+'</section><section><h2>球隊公告</h2><div class="card"><h3>示範訓練公告</h3><p>這是用來檢查字級的假資料內容。</p><small>日期與次要資訊</small></div></section><section><h2>收費管理</h2><div class="card"><h3>示範費用</h3><label>金額</label><input value="100"><button class="primary">確認</button></div></section></main></body></html>');
}
