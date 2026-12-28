'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const s=fs.readFileSync(path.join(__dirname,'../training/index.html'),'utf8');
const snippet=s.slice(s.indexOf('async function apiRequest'),s.indexOf('// 第四十四批：自己的確認視窗'));
let role='A|parent', preview='',parent=true,line='LINE-A',calls=[];
const c=vm.createContext({API:'https://script.google.com/synthetic',roleRequestScope:()=>role,stateCacheKey:'fake',previewAs:()=>preview,parentView:()=>parent,apiScopeMismatch_:(a,b)=>a!==b,roleScopeError:()=>Object.assign(Error('role changed'),{name:'RoleScopeChanged'}),apiToken63:()=> 'SESSION-A', liff:{getIDToken:()=>line},idTokenValid63:()=>true,apiTransport_:(_,p)=>new Promise(res=>calls.push({p:JSON.parse(p),res})),session63:{t:'SESSION-A'},apiCount:0,busy:false,adminReadEpoch:0,adminReadStamp:null,adminAt:0,adminLoading:null,adminLoadingScope:'',invalidateFeeReadsAfterWrite_:()=>{},apiUncertainMessage_:e=>e.message,takeSession63:()=>{}});
vm.runInContext(snippet,c);const invoke=()=>c.api('gameRegister',{id:'synthetic'});
const expire=c=>c.res({ok:false,error:'LINE 登入已失效'});
(async()=>{
 let p=invoke(), first=calls.shift();assert.equal(first.p.asParent,true);
 role='B|admin';parent=false;line='LINE-B';expire(first);await assert.rejects(p,/身分已切換/);assert.equal(calls.length,0,'never resend A operation under B');
 role='A|parent:new';parent=true;line='LINE-A';p=invoke();first=calls.shift();expire(first);await new Promise(setImmediate);let retry=calls.shift();assert.equal(retry.p.token,'LINE-A');assert.equal(retry.p.asParent,true);retry.res({ok:true,data:{ok:true}});await p;
 role='A|parent:other';p=invoke();first=calls.shift();line='LINE-NEW';expire(first);await assert.rejects(p,/登入狀態已變更/);assert.equal(calls.length,0,'never resend using changed identity');
 console.log('PASS: stale role and new ID token reject before retransmission; same-role retry preserves original parent mode');
})().catch(e=>{console.error(e);process.exitCode=1});
