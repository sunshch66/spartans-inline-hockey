const fs=require('fs'),vm=require('vm'),a=require('assert/strict');
const root=require('path').join(__dirname,'../training/');
const src=fs.readFileSync(root+'training-registration.js','utf8'),h=fs.readFileSync(root+'index.html','utf8');
const range=(s,x,y)=>s.slice(s.indexOf(x),s.indexOf(y,s.indexOf(x)+x.length));
const node=(tag,attrs,...kids)=>({tag,attrs,kids});
const flatten=n=>n&&typeof n==='object'?[n,...(n.kids||[]).flatMap(flatten)]:[];
const d={bound:[{id:'p',name:'示範'}]},s={date:'2026/12/25',slot:'早上',id:'S',status:'開放',time:'09:00 - 12:00',location:'示範球場'};
const c=vm.createContext({data:d,player:'p',trainingContent:()=>({item:'長桿訓練',note:'提醒'}),trainingWeekday:()=>5,isTrainingHoliday:()=>true,
 div:(className,...children)=>node('div',{class:className},...children),el:node,txt:(text,cls)=>node('span',{text,class:cls}),
 trainingItemLine:x=>node('span',{text:x,class:'training-item'}),registrationIconLine:(i,t)=>node('span',{text:t}),
 registrationMetaIcon:()=>node('span',{}),regRosterOf:()=>({counts:{attend:1,leave:0}}),registrationAttendance:()=>node('span',{text:'出席'}),stopSessionCard:()=>node('div',{text:'停練'}),regCan:()=>({record:false}),
 s,staff:{edit:x=>{c.target=x},kids:d.bound}});
vm.runInContext(range(src,'function regSlotTone','function regCarousel'),c);
let read=()=>vm.runInContext('regSlideCard(s,true,true)',c),admin=()=>vm.runInContext('regSlideCard(s,true,true,staff)',c);
const texts=n=>flatten(n).flatMap(x=>[x.attrs?.text,...(x.kids||[]).filter(k=>typeof k==='string')]);
for(const text of ['12/25（五）','早上','長桿訓練','09:00 - 12:00','示範球場','提醒']){
 a(texts(read()).includes(text));a(texts(admin()).includes(text));
}
a(!flatten(read()).some(n=>n.attrs?.class==='r126-member-edit'));
const edit=flatten(admin()).find(n=>n.attrs?.class==='r126-member-edit');
a.deepEqual(texts(edit).filter(Boolean),['⋯']);a(texts(admin()).includes('長桿訓練'));edit.attrs.click();a.equal(c.target.id,'S');
a(!flatten(admin()).some(n=>n.attrs?.class==='r36-btn'));
a.match(h,/div\('ann-card-heading-wrap',title,menu,arrow\)/);a.match(h,/\.card-manage-group>summary::after\{content:none!important/);
console.log('PASS: shared parent/admin training fields, manager-only combined hit target, rightmost single announcement arrow');
