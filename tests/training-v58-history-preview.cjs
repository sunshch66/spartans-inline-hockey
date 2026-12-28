const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(require('node:path').join(__dirname,'../training/index.html'),'utf8');
// The product replaced two hard-coded demo cards with real super-admin history pagination.
// Run the real page with fake dates, no network, and check that cancelled/confirmed remain distinct.
const cut=html.slice(html.indexOf('function canSeeHistoryPreview('),html.indexOf('const managementContentRule'));
const node=(tag,props={},...kids)=>({tag,props,kids:kids.filter(Boolean),isConnected:true,addEventListener(){},replaceChildren(...x){this.kids=x},append(...x){this.kids.push(...x)}});
const all=n=>n&&typeof n==='object'?[n,...(n.kids||[]).flatMap(all)]:[];
const calls=[],tasks=[];let dest='';
const dt=n=>new Date(Date.now()-n*86400000).toLocaleDateString('sv',{timeZone:'Asia/Taipei'}).replaceAll('-','/');
const recent={id:'fake-recent',date:dt(2),slot:'早上',type:'訓練',review:'已確認',marked:true,counts:{實到:3,遲到:1,請假:2,缺席:0}},stopped={id:'fake-stopped',date:dt(3),slot:'下午',review:'停練',stopped:true,reason:'假取消原因'},old={id:'fake-old',date:dt(12),slot:'早上',review:'未點名',marked:false};
const ctx=vm.createContext({data:{superAdmin:true},previewAs:()=>'',sec:(title,...kids)=>node('section',{text:title},...kids),txt:text=>node('span',{text}),el:node,div:(cls,...kids)=>node('div',{class:cls},...kids),btn:(t,f,cls,disabled)=>node('button',{text:t,disabled,click:f}),fold:(t,...kids)=>node('details',{text:t},...kids),weekDayName:()=>'',showMemberPage:p=>{dest=p},queueMicrotask:f=>tasks.push(f),window:{},slot:'',api:async(action,p)=>{calls.push([action,p]);return p.before?{items:[recent,old],next:'',total:3}:{items:[recent,stopped],next:'fake-page2',total:3}}});
vm.runInContext(cut,ctx);
(async()=>{
 const page=ctx.historyPreviewPage();assert.equal(calls.length,0);await tasks.shift()();assert.equal(calls[0][0],'trainingHistory');assert.equal(calls[0][1].limit,20);
 const text=()=>all(page).map(n=>n.props.text).filter(Boolean).join(' ');
 assert.match(text(),/已確認.*實到 3・遲到 1・請假 2・缺席 0/);assert.match(text(),/停練.*假取消原因/);
 assert.equal(all(page).filter(n=>n.props.text==='開啟點名').length,1);all(page).find(n=>n.props.text==='開啟點名').props.click();assert.equal(dest,'attendance-admin');assert.equal(ctx.slot,recent.id);
 const more=all(page).find(n=>n.props.text==='載入更早的場次');await more.props.click();assert.equal(calls[1][1].before,'fake-page2');assert.equal(all(page).filter(n=>n.props.class==='card history72-card').length,3);assert.equal(more.hidden,true);assert.equal(all(page).filter(n=>n.props.text==='開啟點名').length,1);
 for(const d of [{admin:true},{superAdmin:true,parentView:true},{}]){ctx.data=d;assert.match(JSON.stringify(ctx.historyPreviewPage()),/只開放總管理員/)}
 assert.equal(calls.length,2);assert.equal(tasks.length,0);assert.doesNotMatch(cut,/api\('(?!trainingHistory)/);console.log('PASS: super-admin-only read pagination; dedup, cancellation, four separate attendance counts, recent-only correction route; no write or unauthorized reads');
})().catch(e=>{console.error(e);process.exitCode=1});
