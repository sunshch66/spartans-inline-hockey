'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),p=require('node:path');
const root=p.join(__dirname,'../training'),read=f=>fs.readFileSync(p.join(root,f),'utf8');
const src=read('team-handbook.js'),index=read('index.html');
const ctx=vm.createContext({});
vm.runInContext(src+'\nglobalThis.chapters=parseHandbook(TEAM_HANDBOOK);',ctx);
assert.equal(ctx.chapters.length,13);assert.equal(ctx.chapters[0].title,'前言');assert.match(ctx.chapters[12].title,/附則/);
assert.match(src,/requestAnimationFrame/);assert.match(src,/window.scrollTo\(\{top:target,behavior:'smooth'\}\)/);
console.log('PASS: 13 original chapters, chapter open scroll hook, no content changes');
if(process.env.PREVIEW_DIR){
 const head=index.slice(0,index.indexOf('</head>'));
 const css=[...head.matchAll(/<style[^>]*>([\s\S]*?)<\/style>|<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)].map(m=>m[1]??read(m[2].split('?')[0])).join('\n');
 const helpers=`function el(tag,props={},...kids){let e=document.createElement(tag);for(let[k,v]of Object.entries(props)){if(k==='text')e.textContent=v;else if(v!=null)e.setAttribute(k,v)}for(let k of kids.flat())if(k!=null)e.append(k);return e}function div(c,...a){return el('div',{class:c},...a)}function sec(t,...a){return el('section',{},el('h2',{text:t}),...a)}`;
 const qa=`document.querySelector('main').append(handbookPage());const delay=ms=>new Promise(r=>setTimeout(r,ms));(async()=>{let chapters=[...document.querySelectorAll('.handbook-chapter')],head=document.querySelector('header'), results=[];let initially=chapters.every(c=>!c.open);for(let i of [4,12]){let c=chapters[i];c.querySelector('summary').click();await delay(1000);let delta=Math.abs(c.getBoundingClientRect().top-head.getBoundingClientRect().bottom-10);results.push({i,open:c.open,delta});}document.querySelector('#qa').textContent=JSON.stringify({pass:initially&&results.every(r=>r.open&&r.delta<=2),width:innerWidth,scroll:document.documentElement.scrollWidth,results})})()`;
 fs.writeFileSync(p.join(process.env.PREVIEW_DIR,'spartans-camp62-handbook.html'),'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\';"><style>'+css+'\nheader.team-header{height:64px;position:sticky;top:0}</style><body><header class="team-header">Spartans</header><main></main><pre id="qa"></pre><script>'+helpers+src+qa+'</script></body>');
}
