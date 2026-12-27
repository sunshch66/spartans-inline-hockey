'use strict';
// Render actual date, training card and roster constructors with only fake data.
// The fixture loads local CSS; it does not execute production boot or contact APIs.
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert/strict');
const root=path.join(__dirname,'../training'),reg=fs.readFileSync(path.join(root,'training-registration.js'),'utf8'),index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const node=(tag,props={},...ch)=>({tag,props,children:ch.filter(x=>x!=null),open:false,scrollLeft:0,scrollWidth:400,clientWidth:300,isConnected:true,addEventListener(){},querySelector(){return null},append(...more){this.children.push(...more.filter(x=>x!=null))}});
const div=(cls,...ch)=>node('div',{class:cls},...ch);
const sessions=['2026/12/27','2026/12/28','2026/12/29','2026/12/30','2026/12/31'].map((date,i)=>({id:'fake-'+i,date,slot:'早上',time:'09:00 - 12:00',location:'大坪頂曲棍球場',status:'開放',item:'長桿訓練'}));
const s=sessions[0],second={...s,id:'fake-pm',slot:'下午'};
const kids=[{id:'A',name:'示範球員 A'},{id:'B',name:'示範球員 B'}];
const rosterRows=[{...kids[0],number:'7',status:'出席'},{...kids[1],status:'尚未登記'},...['甲','乙','丙','丁'].map((x,i)=>({id:'fake-'+x,name:'測試'+x,number:['21','100','8',''][i],status:'出席'}))];
const c=vm.createContext({trainingIcons:{"長桿訓練":"🏒"},el:node,div,txt:(t,cls)=>node('span',{text:t,class:cls||''}),trainingContent:()=>({item:'長桿訓練',note:'示範提醒：請攜帶護具'}),trainingWeekday:date=>new Date(date.replaceAll('/','-')+'T12:00:00Z').getUTCDay(),isTrainingHoliday:date=>date==='2026/12/27',familyQuickCan:()=>false,sessionCoachLabel58:()=> '教練：示範教練',data:{bound:kids},player:'A',slot:s.id,day:s.date,regRosterOf:()=>({counts:{attend:5,leave:0,pending:1},list:rosterRows}),regRecord:(sid,pid)=>rosterRows.find(p=>p.id===pid),regCan:()=>({record:{},attend:true,leave:true,lateOnly:false}),regCalShown:()=> '出席',regCal:{busy:{},q:{}},window:{spartansStale:false},regCalTap:()=>{},catName:x=>x,regKey:()=> 'fake-scope',regDates:()=>sessions.map(x=>x.date),regLiveForDay:()=>[s,second],regStripPosition:{register:{left:0,day:''}},regStore:()=>({loading:{},ahead:'',loadError:false}),regLoadMore:()=>{},render:()=>{},requestAnimationFrame:f=>f(),regNoteReset:()=>{}});
const cut=(x,a,b)=>x.slice(x.indexOf(a),x.indexOf(b));
vm.runInContext(cut(reg,'function registrationMetaIcon(','// ===== 第三十'),c);
vm.runInContext(cut(index,'const stateDot=','function sessionsForDay('),c);
vm.runInContext(cut(index,'function registrationState(','function field('),c);
vm.runInContext(cut(reg,'function registrationAttendance(','function restoreRegistrationDraft('),c);
vm.runInContext(cut(reg,'function regDateStrip(','// ---- 送出'),c);
vm.runInContext(cut(reg,'function regSlotTone(','function registrationWithdrawButton('),c);
vm.runInContext(cut(reg,'function regCardMeta123(','function regCarousel('),c);
vm.runInContext(cut(reg,'function regDayDots(','// ---- 月曆'),c);
const dateStrip=c.regDateStrip(false,null),card=c.regSlideCard(s,true,true),roster=c.registrationRosterPeek(s),dots=c.regDayDots([s,second]);
assert.equal(dateStrip.children[0].children.length,5);assert.equal(dots.children.length,2);
assert.equal(c.registrationAttendance(s,kids[0],true).children.at(-1),'出席');assert.equal(c.registrationAttendance(s,kids[1],true).children.at(-1),'尚未登記');assert.equal(c.registrationAttendance(s,kids[0],false).children.at(-1),'已出席');
const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
function render(n){if(typeof n==='string')return esc(n);if(n==null)return '';const attrs=Object.entries(n.props).filter(([k,v])=>!['text','click','disabled'].includes(k)&&v!=null&&typeof v!=='function').map(([k,v])=>k+'="'+esc(v)+'"').join(' ');return '<'+n.tag+' '+attrs+(n.open?' open':'')+(n.props.disabled?' disabled':'')+'>'+esc(n.props.text||'')+n.children.map(render).join('')+'</'+n.tag+'>'}
if(process.env.PREVIEW){
 const styles=index.slice(0,index.indexOf('<body>')).match(/<style>[\s\S]*?<\/style>|<link rel="stylesheet"[^>]*>/g).join('');
 const block='<div class="registration-screen r31"><button class="full primary training-inline-add">＋ 新增場次</button><section class="registration-schedule registration-block"><div class="registration-schedule-heading"><span class="r38-head-left"><h2>近期訓練</h2></span><span class="r31-head-right"><span class="deadline-note">12/26 23:59 截止</span><button class="r31-cal-toggle">多選</button></span></div><div class="registration-kid-actions">'+render(c.regKidSwitch(false))+'<button class="link reg-withdraw">撤回登記</button></div>'+render(dateStrip)+'<div class="r36-track"><div class="r36-slide">'+render(card)+'</div></div>'+render(dots)+'</section>'+render(roster)+'</div>';
 const script='<script>window.onload=()=>{const q=s=>document.querySelector(s),r=e=>e.getBoundingClientRect(),date=q(".r31-date"),strip=q(".r31-strip"),icons=[...document.querySelectorAll(".training-meta-icon")];let failures=[];if(Math.abs(r(date).width*4+18-r(strip).width)>2)failures.push("date-width");if(icons.length!==3||icons.some(e=>getComputedStyle(e).maskImage==="none"))failures.push("icons");if(getComputedStyle(q(".r31-kids")).flexWrap!=="nowrap")failures.push("kids-wrap");if(getComputedStyle(q(".r36-status")).borderBottomWidth!=="0px")failures.push("status-divider");if(getComputedStyle(q(".r31-date.selected .date-label")).color!=="rgb(16, 36, 25)")failures.push("selected-holiday");if(document.documentElement.scrollWidth>innerWidth)failures.push("overflow");document.body.dataset.result=failures.length?failures.join(","):"PASS";}</script>';
 fs.writeFileSync(process.env.PREVIEW,'<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="file://'+root+'/">'+styles+'</head><body class="registration-page"><main><div id="app">'+block+'</div></main>'+script+'</body></html>');
}
console.log('PASS: actual member-card, five-date strip, same-day dots and attendance roster constructors');
