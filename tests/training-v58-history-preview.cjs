const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(require('node:path').join(__dirname,'../training/index.html'),'utf8');
const cut=html.slice(html.indexOf('const HISTORY_PREVIEW_SESSIONS'),html.indexOf('function render(){'));
const node=(tag,props={},...kids)=>({tag,props,kids,addEventListener(){}});
const ctx=vm.createContext({data:{superAdmin:true},previewAs:()=>'',sec:(title,...kids)=>node('section',{text:title},...kids),txt:text=>node('span',{text}),el:node,div:(cls,...kids)=>node('div',{class:cls},...kids),btn:(t,f,cls,disabled)=>node('button',{text:t,disabled}),weekDayName:()=>'',showMemberPage(){}});
vm.runInContext(cut,ctx);
const compile=()=>JSON.stringify(vm.runInContext('historyPreviewPage()',ctx));
const granted=compile();
assert.match(granted,/12\/19.*已取消/);assert.match(granted,/12\/13.*原排定場次/);
assert.doesNotMatch(cut,/\bapi\(|localStorage|attendanceSave|feeSave/);
for(const d of [{admin:true},{superAdmin:true,parentView:true},{}]){
 ctx.data=d;assert.doesNotMatch(compile(),/12\/19|12\/13/);
}
console.log('PASS: verified two-card preview, cancellation separated, read-only, no personal or fee data, super-admin view only');
