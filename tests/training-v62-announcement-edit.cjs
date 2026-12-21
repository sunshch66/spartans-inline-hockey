const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(require('node:path').join(__dirname,'../training/index.html'),'utf8');
const scopes=html.slice(html.indexOf('function pickAnnouncementEditRow('),html.indexOf('// 第二十八版：賽事行程'));
const record=['T','示範公告','原文','公開','上架','2026/12/21','活動','','','',''];
const demo={title:'示範公告',body:'原文',date:'2026-12-21',category:'活動'};
const node=(tag,attrs,...children)=>({tag,attrs,children,append(...xs){this.children.push(...xs)}});
const flatten=n=>n&&typeof n==='object'?[n,...(n.children||[]).flatMap(flatten)]:[];
const c=vm.createContext({realAdmin:d=>!!(d.admin||d.superAdmin),cardManagementMenu:(name,actions)=>node('details',{'aria-label':'更多操作：'+name},...actions.map(([label,click])=>node('button',{text:label,click}))),api:async()=>({limited:true,announcements:[]}),data:{admin:true,superAdmin:true,announcements:[demo]},view:'announcements',module:'',annDraft:null,annLaunch:null,can:true,
 adminInfo:{limited:false,announcements:[{r:record}]},
 hasPerm:()=>c.can,msg:t=>{c.lastMsg=t},openAdminCenter:async()=>{c.view='admin';c.module='球隊公告';return c.adminInfo},
 render:()=>{},annTitle:x=>x.title,el:node,div:(cls,...children)=>node('div',{class:cls},...children),txt:t=>node('span',{text:t}),sec:(t,...children)=>node('section',{text:t},...children),grid:(_, ...children)=>node('div',{},...children),btn:(t,f)=>node('button',{text:t,click:f})});
vm.runInContext(scopes,c);
const nodes=()=>flatten(vm.runInContext('announcementsPage()',c));
const editor=()=>nodes().find(n=>n.attrs?.['aria-label']==='修改公告：示範公告');
(async()=>{
 assert(editor());assert(!nodes().some(n=>n.attrs?.text==='＋ 新增公告'));assert(nodes().some(n=>n.attrs?.text==='管理公告'));
 assert.equal(editor().tag,'button');assert(!nodes().some(n=>n.attrs?.text==='修改'));await editor().attrs.click();assert.equal(c.annLaunch.id,'T');
 await vm.runInContext('openAnnouncementIntent(null)',c);assert.equal(c.annLaunch.add,true);
 for(const [data,permission] of [[{staff:'領隊'},true],[{parentView:true,admin:true,superAdmin:true},true],[{},false]]){
  c.data={...data,announcements:[demo]};c.can=permission;assert(!editor());
 }
 c.a={limited:false,announcements:[{r:record},{r:['T2',...record.slice(1)]}]};
 c.item=demo;assert.equal(vm.runInContext('pickAnnouncementEditRow(a,item)',c),null);
 c.item={...demo,id:'T2'};assert.equal(vm.runInContext('pickAnnouncementEditRow(a,item)',c)[0],'T2');
 c.a={limited:true,announcements:[{r:record}]};assert.equal(vm.runInContext('pickAnnouncementEditRow(a,item)',c),null);
 c.a={limited:false,announcements:[{r:[...record.slice(0,4),'下架',...record.slice(5)]}]};c.item=demo;assert.equal(vm.runInContext('pickAnnouncementEditRow(a,item)',c),null);
 console.log('PASS: direct edit selects exact approved announcement; Add is separate; ambiguous, hidden and unauthorized rows are blocked');
})().catch(e=>{console.error(e);process.exitCode=1});
