const {readFileSync}=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const read=f=>readFileSync(path.join(__dirname,'../training',f),'utf8');
const html=read('index.html'), fees=read('fee-game.js'),css=read('home-overview.css');
const between=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+a.length));
const parents=new WeakMap();const node=(tag,props={},...children)=>{const n={tag,props,children:children.flat().filter(x=>x!=null),isConnected:true,replaceChildren(...x){this.children=x;x.forEach(y=>{if(y&&typeof y==='object')parents.set(y,this)})},closest(s){for(let p=parents.get(this);p;p=parents.get(p))if(p.tag===s)return p;return null},remove(){const p=parents.get(this);if(p)p.children=p.children.filter(x=>x!==this);this.isConnected=false}};n.children.forEach(y=>{if(y&&typeof y==='object')parents.set(y,n)});return n};
const div=(c,...x)=>node('div',{class:c},...x);
const text=n=>typeof n==='string'?n:[n.props.text,...n.children.map(text)].filter(Boolean).join(' ');
const kids=['A','B','C'].map(id=>({id,name:'測試球員 '+id,category:'正式球員',group:'青年',canRegister:true}));
const close={id:'closed',date:'2026/12/20',type:'訓練',slot:'早上',closed:true};
const next={id:'next',date:'2026/12/21',type:'訓練',slot:'下午',closed:false};
const following={...next,id:'further',date:'2026/12/23'};
const test=async n=>{
 let selected;
 const c=vm.createContext({data:{bound:kids.slice(0,n),sessions:[close,next,following]},
  el:node,div,h:t=>node('h2',{text:t}),txt:t=>node('span',{text:t}),
  feeMemberData:null,readFeeOnce:async()=>({charges:[{playerId:'A',status:'未繳',amount:''}],
   regs:[{playerId:'A',status:'待審核'},{playerId:'B',status:'已核准'}]}),
  sessionEnded:()=>false,todayTaipei:()=> '2026/12/20',catName:x=>x,
  currentRecord:()=>({status:'尚未登記'}),openChildRegistration:(k,s)=>selected=[k.id,s.id],
  showMemberPage:()=>{}});
 vm.runInContext(between(fees,'const ARCHIVED_MEMBER_GAME=','let feeData')+between(fees,'const feeMoney=','function feeDueTag')+between(html,'const canSeeFees=','// 第十六批：首頁最上面')+'\nglobalThis.out=playerCardSection()',c);
 await new Promise(r=>setImmediate(r));
 const cards=c.out.children[1].children;
 assert.equal(cards.length,n);
 cards.forEach((card,i)=>{
  const [head,visible,details]=card.children;
  assert.match(text(head),new RegExp(kids[i].id));
  assert.match(text(visible),/12\/21.*尚未登記.*另有 1 場待登記/);
  assert.equal(details,undefined,'empty disclosure removed from card');
  assert.match(text(visible),/近期沒有比賽/);
  if(i===0){
   assert.match(text(visible),/金額待定.*待審核/);
  }else{
   assert.doesNotMatch(text(visible),/已核准|缴清|繳清/);
   assert.match(text(visible),/目前沒有費用紀錄/);
  }
  visible.children[0].props.click();assert.deepEqual(selected,[kids[i].id,'next']);
 });
};
Promise.all([1,2,3].map(test)).then(()=>{
 assert.match(html,/class:'ann-heading'\},head\)/);
 assert.match(html,/box.append\(div\('ann-card-heading-wrap',title,menu,arrow\)\)/);
 assert.match(css,/\.ann-card button\.ann-head\{[^}]*display:grid;[^}]*align-items:center/);
 assert.match(css,/\[aria-expanded='true'\]::after\{transform:rotate\(-90deg\)/);
 console.log('PASS: 1/2/3 player cards, correct RSVP child and session, pending rows, empty disclosure removed, arrow rules');
}).catch(e=>{console.error(e);process.exitCode=1});
