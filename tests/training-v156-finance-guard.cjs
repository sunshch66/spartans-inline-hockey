'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path');
const dir=path.join(__dirname,'../training'),f=fs.readFileSync(dir+'/fee-game.js','utf8'),cp=fs.readFileSync(dir+'/coach-pay.js','utf8');
let scope=1,authorized=true,answer=false,changeScope=false,asks=[],calls=[];
const ctx=vm.createContext({roleRequestScope:()=>scope,parentView:()=>false,previewAs:()=>false,hasPerm:()=>authorized,askConfirm:async s=>{asks.push(s);if(changeScope)scope++;return answer},api:async (...p)=>calls.push(p),toast:()=>{},render:()=>{},msg:()=>{}});
vm.runInContext(f.slice(f.indexOf('async function feeWriteConfirm_'),f.indexOf('function feeChargeRow')),ctx);
vm.runInContext(cp.slice(cp.indexOf('let cpWriting='),cp.indexOf('function cpLine')),ctx);
(async()=>{
 assert.equal(await ctx.feeWriteConfirm_('測試球員｜原費用 100 → 200'),false);
 answer=true;assert.equal(await ctx.feeWriteConfirm_('測試球員｜金額 100 → 200'),true);
 authorized=false;assert.equal(await ctx.feeWriteConfirm_('權限已撤銷'),false);authorized=true;
 changeScope=true;assert.equal(await ctx.feeWriteConfirm_('畫面角色已切換'),false);changeScope=false;
 answer=false;await ctx.cpAct('coachPayPaid',['fake-id'],'測試教練 100 待付 → 已付？','ok');assert.equal(calls.length,0);
 answer=true;changeScope=true;await ctx.cpAct('coachPayPaid',['fake-id'],'測試教練 100 待付 → 已付？','ok');assert.equal(calls.length,0);changeScope=false;
 await ctx.cpAct('coachPayPaid',['fake-id'],'測試教練 100 待付 → 已付？','ok');assert.equal(calls.length,1);assert.equal(calls[0][0],'coachPayPaid');
 assert(f.includes("c.status==='已繳'&&feeData?.receiptV1?txt('已收款，請由收款確認單辦理更正。'"));
 assert(cp.includes("x.status==='待教練確認'"));assert(cp.includes('待教練確認 → 待付'));
 console.log('PASS: fee confirmation canceled / role revoked / scope changed; coach payment canceled or scope changed sends nothing; confirmed sends once; paid receipt direct reversal hidden.');
})().catch(e=>{console.error(e);process.exitCode=1});
