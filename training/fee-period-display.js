'use strict';
// Presentation only: keep ledger keys, amounts, ownership and receipt data unchanged.
const feePeriodDayOk=(y,m,d)=>{if(y<2000||y>2199||m<1||m>12||d<1)return false;return d<=new Date(Date.UTC(y,m,0)).getUTCDate()};
const feePeriodPad=n=>String(n).padStart(2,'0');
function feeServicePeriod(raw){
 const s=String(raw??'').trim().replace(/^'+/,'');
 const q=/^(20\d\d|21\d\d)[/-]Q([1-4])$/.exec(s);
 if(q){
  const y=Number(q[1]),n=Number(q[2]),m=n*3-2;
  return {key:'Q|'+q[1]+'/Q'+n,sort:q[1]+'/'+feePeriodPad(m),group:(y-1911)+' 年第 '+n+' 季（'+m+'–'+(n*3)+' 月）',line:'',type:'quarter'};
 }
 const a=/^(20\d\d|21\d\d)[/-](\d\d)(?:[/-](\d\d))?$/.exec(s);
 if(!a||!feePeriodDayOk(Number(a[1]),Number(a[2]),Number(a[3]||1)))return {key:'unknown',sort:'',group:'未歸期',line:s,type:'unknown'};
 const month=a[1]+'/'+a[2],group=(Number(a[1])-1911)+' 年 '+Number(a[2])+' 月';
 return {key:'M|'+month,sort:month,group,line:a[3]?group+' '+Number(a[3])+' 日':'',type:'month'};
}
function feeReceiptDay(raw){
 const s=String(raw??'').trim().replace(/^'+/,'');
 if(/^(20\d\d|21\d\d)-\d\d-\d\dT.+(?:Z|[+-]\d\d:\d\d)$/i.test(s)){
  const dt=new Date(s);
  if(!Number.isFinite(dt.getTime())||!feePeriodDayOk(+s.slice(0,4),+s.slice(5,7),+s.slice(8,10)))return '';
  const p=new Intl.DateTimeFormat('en',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(dt);
  const m=Object.fromEntries(p.map(({type,value})=>[type,value]));
  return m.year+'/'+m.month+'/'+m.day;
 }
 const a=/^(20\d\d|21\d\d)[/-](\d\d)[/-](\d\d)(?:[ T](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?)?$/.exec(s);
 return a&&feePeriodDayOk(+a[1],+a[2],+a[3])?a.slice(1,4).join('/'):'';
}
function feeReceiptMonth(raw){return feeReceiptDay(raw).slice(0,7)||'日期未記錄'}
function feeReceiptDateLabel(raw){const d=feeReceiptDay(raw);return d?feeServicePeriod(d).line:'日期未記錄'}
function feeServiceLabel(raw){const p=feeServicePeriod(raw);return p.type==='unknown'?p.line||p.group:p.line||p.group}
function feeServiceGroups(items){
 const groups=new Map();
 for(const row of items){const p=feeServicePeriod(row.period);if(!groups.has(p.key))groups.set(p.key,{...p,rows:[]});groups.get(p.key).rows.push(row)}
 return [...groups.values()].sort((a,b)=>b.sort.localeCompare(a.sort)||a.type.localeCompare(b.type));
}
