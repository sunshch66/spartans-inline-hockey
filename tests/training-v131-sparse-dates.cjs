'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../training/training-registration.js'),'utf8');
const code=source.slice(source.indexOf('let regMore='),source.indexOf('function registrationAttendance('));
const mk=(id,date,slot='早上')=>({id,date,slot});
function fixture(responses, initial=[]){
 const calls=[];let today='2026/12/26';
 const c=vm.createContext({data:{sessions:initial,roster:{}},todayTaipei:()=>today,stateCacheKey:'fake-user-A',view:'noop',document:{},api:async(action,payload)=>{
  assert.equal(action,'regRange');calls.push(payload);
  const next=responses.shift();
  if(next instanceof Error)throw next;
  return typeof next==='function'?await next():{sessions:next||[],roster:{}};
 }});
 vm.runInContext(code,c);
 return{c,calls,nextDay(){today='2026/12/27'}};
}
(async()=>{
 const f=fixture([[mk('fake-1','2026/12/26')],[mk('fake-2','2027/03/01'),mk('fake-3','2027/03/05')],[mk('fake-4','2027/05/01')]], [mk('fake-1','2026/12/26')]);
 await f.c.regEnsureAhead();
 assert.equal(f.calls.length,3,'Sparse or duplicate ranges must not leave only 1–3 dates');
 assert.equal(f.c.regDates().length,4);assert.equal(f.c.regDates()[0],'2026/12/26');
 f.nextDay();assert.equal(f.c.regDates().includes('2026/12/26'),false);
 const g=fixture([[],[],[]]);await g.c.regEnsureAhead();assert.equal(g.calls.length,3);assert.equal(g.c.regStore().ended,true);await g.c.regLoadMore();assert.equal(g.calls.length,3);
 const h=fixture([[mk('a','2026/12/26'),mk('b','2026/12/27'),mk('c','2026/12/28'),mk('d','2026/12/29')], [mk('e','2027/03/01')]]);
 await h.c.regEnsureAhead();assert.equal(h.calls.length,1,'Four dates should stop automatic reading');
 await h.c.regLoadMore();assert.equal(h.calls.length,2,'Swiping to the end can explicitly load next range');
 const e=fixture([new Error('offline'),[mk('a','2026/12/26'),mk('b','2026/12/27'),mk('c','2026/12/28'),mk('d','2026/12/29')]]);
 await e.c.regEnsureAhead();assert.equal(e.c.regStore().loadError,true);await e.c.regEnsureAhead();assert.equal(e.calls.length,1);await e.c.regLoadMore();assert.equal(e.c.regStore().loadError,false);
 let resolve;const slow=new Promise(r=>resolve=r);const x=fixture([()=>slow]);const pending=x.c.regEnsureAhead();await x.c.regLoadMore();assert.equal(x.calls.length,1,'Concurrent reads share range gate');x.c.stateCacheKey='fake-user-B';resolve({sessions:[mk('private-A','2026/12/26')],roster:{}});await pending;assert.equal(x.c.regSessionsAll().length,0,'Discard old identity response');
 console.log('PASS: sparse/duplicate page continuation, midnight, 180-day cap, explicit continuation, retry, concurrent and old-identity reads');
})().catch(e=>{console.error(e);process.exitCode=1});
