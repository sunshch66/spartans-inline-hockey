'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'../training/family-quick.js'),'utf8');
const fn=src.slice(src.indexOf('function familyQuickCan('),src.indexOf('// All edit intents'))+src.slice(src.indexOf('function familyQuickOpen('));
function node(tag,p={},...kids){return {tag,p,kids:kids.filter(x=>x!=null),isConnected:false,hidden:false,disabled:false,setAttribute(k,v){this.p[k]=v},append(...n){this.kids.push(...n.filter(x=>x!=null))},replaceChildren(...n){this.kids=n},querySelector(){return null},remove(){this.isConnected=false}}}
const div=(c,...x)=>node('div',{class:c},...x),btn=(t,fn,c)=>node('button',{text:t,fn,class:c}),field=(t,v)=>({node:node('label',{text:t}),get:()=>v}),txt=(t,c)=>node('span',{text:t,class:c});
function find(x,t){if(!x||typeof x==='string')return null;if(x.p?.text===t)return x;for(const k of x.kids||[]){let r=find(k,t);if(r)return r}return null}
async function scenario(opts={}){let calls=[],confirmations=[],reloads=0;const root={panel:null,querySelector(){return this.panel},prepend(p){this.panel=p;p.isConnected=true}};
 const data={parentView:true,announcements:[],familyQuick:{allowed:opts.denied?[]:['announcement'],edits:{announcement:['own']}}};
 const id=opts.isNew?'':'own';const result={id,title:'假公告',body:'假內容',category:'訓練異動',scope:'本隊限定',canHide:!opts.noCapability};
 const c=vm.createContext({el:node,div,btn,field,txt,data,view:'announcements',previewAs:()=>'',window:{scrollY:0,scrollTo(){}},familyQuickTicket:0,collapseArrow:f=>btn('collapse',f),scrollToTopOf:()=>{},scrollToEditTop:()=>{},choiceWithOther:field,topChoices:x=>x,ANN_CATEGORIES:['訓練異動'],dropdown:(l,choices,v)=>field(l,v),api:async(a,p)=>{if(a==='familyQuickForm')return result;calls.push(JSON.parse(JSON.stringify(p)));if(opts.serverError)throw Object.assign(Error('permission'),{server:true});return opts.badReceipt?{saved:true,kind:'announcement',id:'wrong',hidden:true}:{saved:true,kind:'announcement',id,hidden:true}},askConfirm:async(t,o)=>{confirmations.push(t);return !opts.cancel},reloadState:async()=>{reloads++},msg:()=>{},editOpenWhenReady:async(_,allowed,read,mount)=>{if(allowed())mount(await read(),{root,current:()=>true})}});
 vm.runInContext(fn+'\nglobalThis.open=familyQuickOpen;',c);await c.open('announcement',opts.isNew?null:{id:'own'});
 const panel=root.panel,hide=find(panel,'手動下架'),save=find(panel,'儲存');return {c,panel,hide,save,calls,confirmations,reloads:()=>reloads};}
(async()=>{let s=await scenario();assert(s.hide&&s.save);assert.equal(s.hide.p.class,'danger full announcement-manual-hide');await s.hide.p.fn();assert.deepEqual(s.calls,[{kind:'announcement',id:'own',hide:true}]);assert.equal(s.reloads(),1);assert.equal(s.panel.isConnected,false);assert.equal(s.confirmations.length,1);
 s=await scenario({cancel:true});await s.hide.p.fn();assert.equal(s.calls.length,0);assert(s.panel.isConnected);
 s=await scenario({denied:true});assert(!s.panel);s=await scenario({isNew:true});assert(!s.hide);s=await scenario({noCapability:true});assert(!s.hide);
 s=await scenario({badReceipt:true});await s.hide.p.fn();assert(s.hide.disabled&&s.save.disabled);await s.hide.p.fn();assert.equal(s.calls.length,1);
 s=await scenario({serverError:true});await s.hide.p.fn();assert(!s.hide.disabled);assert.equal(s.calls.length,1);
 s=await scenario();s.c.data.familyQuick.edits.announcement=[];await s.hide.p.fn();assert.equal(s.calls.length,0);
 s=await scenario();await Promise.all([s.hide.p.fn(),s.hide.p.fn()]);assert.equal(s.calls.length,1);
 const html=fs.readFileSync(path.join(__dirname,'../training/index.html'),'utf8');assert(html.includes('announcement-manual-hide'));assert(html.includes("if(result!==true)throw Error('未能確認公告狀態"));console.log('PASS 144: actual quick edit hide button, cancel, capability, new/denied/withdrawn permission, exact payload, failed receipt, duplicate tap, manager direct form');})().catch(e=>{console.error(e);process.exitCode=1});
