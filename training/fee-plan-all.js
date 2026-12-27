// 繳費方式：跟點名一樣，全部球員一次展開。每人一行：訓練費的繳法和金額。
// 存好的會鎖住，按「修改」才能改；改過的那行變色，最下面「全部儲存」只存有改的人。
// 收費起算日以前：直接設繳法和金額，從起算日開始算，不會先開帳。之後照原本規則：只確認本期繳法或排定下期。
// 野馬球員的訓練費由野馬教練結算，只顯示不能選。
const FEE_PLAN_CATS=['訓練費'];
async function feePlanAllRead(ids,onRows,alive){
 // 分批讀（每批 6 人），讀到一批就先畫出來；後端還沒有整批讀取時改成一個一個讀
 let batch=true;
 for(let i=0;i<ids.length&&alive();i+=6){
  const part=ids.slice(i,i+6);let rows=null,preset=null;
  if(batch){try{const r=await api('feeCycleViewAll',{playerIds:part});if(r&&r.rows&&typeof r.rows==='object'){rows=r.rows;preset=r.preset||null}else batch=false}catch(e){batch=false}}
  if(!rows){rows={};for(const id of part){if(!alive())return;try{rows[id]=await api('feeCycleView',{playerId:id})}catch(e){rows[id]={error:e?.message||'讀取失敗'}}}}
  if(alive())onRows(rows,Math.min(i+6,ids.length),preset);
 }
}
function feeHistoryPlanPanel(){
 if(!feeData?.feePlanHistoryV1||parentView()||previewAs()||!hasPerm('收費管理'))return null;
 const players=feeSortedPlayers();
 if(!players.length)return sec('繳費方式',txt('目前沒有可設定的球員','muted'));
 const roleScope=roleRequestScope();
 const status=el('p',{class:'muted',role:'status',hidden:true});
 const say=(text,err=false)=>{status.hidden=!text;status.className=err?'warn':'muted';status.textContent=text};
 const list=div('fee-plan-all');
 const search=el('input',{type:'search',placeholder:'搜尋球員姓名或背號','aria-label':'搜尋球員姓名或背號'});
 const saveBtn=btn('全部儲存',()=>saveAll(),'primary',true);
 const count=el('p',{class:'muted fee-plan-count'});
 const presetNote=el('p',{class:'hint',hidden:true});
 let rows=[],loading=false,seq=0,locked=true,preset=null;
 const editBtn=btn('修改',()=>{locked=false;applyLock()},'secondary full');
 const lockNote=el('p',{class:'muted',text:'🔒 已存好的繳費方式鎖住了，要改請按「修改」。'});
 const applyLock=()=>{
  editBtn.hidden=!locked;lockNote.hidden=!locked;saveBtn.hidden=locked;count.hidden=locked;
  rows.forEach(r=>r.cats.forEach(c=>c.lock&&c.lock(locked)));
 };
 const refreshCount=()=>{const n=rows.filter(r=>r.changed()).length;feePlanDirty=n>0;saveBtn.disabled=!n||loading;saveBtn.textContent=n?'全部儲存（'+n+' 人有改）':'全部儲存';count.textContent=n?'有改的 '+n+' 人會變色，按「全部儲存」才會存。':'沒有改動。'};
 search.addEventListener('input',()=>{const q=search.value.trim().toLowerCase();rows.forEach(r=>{r.node.hidden=!!q&&!r.label.toLowerCase().includes(q)})});
 const money=v=>v==null?'':String(v);
 const fixed=(box,head,text)=>{box.append(head,el('span',{class:'muted fee-plan-fixed',text}));return {node:box,changed:()=>false,check:()=>null,job:null,value:null}};
 const makeCat=(p,category,view)=>{
  const box=div('fee-plan-cat');
  const head=el('span',{class:'fee-plan-cat-name',text:category});
  if(!view||view.error){box.append(head,el('span',{class:'warn',text:view?.error||'讀取失敗'}));return {node:box,changed:()=>false,check:()=>null,job:null,value:null,bad:true}}
  if(view.excluded)return fixed(box,head,view.excludedReason==='waived'?'免收':'野馬教練結算');
  const {current,pending,revision}=view;
  const rates=view.rateOptions||feeData?.rates;
  const pre=!!preset?.enabled;
  const first=!pre&&view.firstConfirmable===true;
  const can=pre?true:first?!!feeHistoryTargetDate(view.firstEffective):view.canSchedule===true&&!!feeHistoryTargetDate(view.nextEffective);
  const plans=['次繳','月繳','大學生月繳','不收'];
  const sel=el('select',{'aria-label':category+'繳法'},...plans.map(v=>el('option',{value:v,text:v})));
  const known=m=>plans.includes(m)?m:'次繳';
  const base=pre?{method:known(current?.method),amount:money(current?.amount)}
   :first?{method:known(current?.method),amount:''}
   :{method:pending?.method||current?.method||'次繳',amount:money(pending?pending.amount:current?.amount)};
  sel.value=base.method;
  const amt=el('input',{type:'number',min:'0',step:'1',inputmode:'numeric','aria-label':category+'金額',class:'fee-plan-amount'});amt.value=base.amount;
  const note=el('span',{class:'muted fee-plan-note'});
  let lockedNow=false;
  const sync=()=>{sel.disabled=!can||lockedNow;amt.disabled=!can||lockedNow||sel.value==='不收';if(sel.value==='不收')amt.value='';const std=feeHistoryExpected(category,sel.value,'',rates);amt.placeholder=std==null?'金額':String(std)};
  if(!can)note.textContent='目前不可變更';
  else if(pre)note.textContent=(current&&['次繳','月繳','大學生月繳','不收'].includes(current.method)&&current.effective?current.effective:preset.effective)+' 起';
  else if(first)note.textContent='本期預設，尚未確認（'+view.firstEffective+' 起）';
  else if(pending)note.textContent=pending.effective+' 起改 '+pending.method+(feeHistoryAmount(pending.effectiveAmount)==null?'':'・'+feeMoney(pending.effectiveAmount));
  else note.textContent='目前 '+current.method+(feeHistoryAmount(current.effectiveAmount)==null?'':'・'+feeMoney(current.effectiveAmount))+'，改了從 '+view.nextEffective+' 起';
  sync();
  const changed=()=>can&&(sel.value!==base.method||amt.value.trim()!==base.amount);
  let onChange=()=>{};
  [sel,amt].forEach(x=>x.addEventListener(x===sel?'change':'input',()=>{sync();onChange()}));
  const check=()=>{
   if(!changed())return null;
   const raw=amt.value.trim();
   if(raw!==''&&(!/^\d+$/.test(raw)||Number(raw)>1000000))return p.label+' '+category+'金額不對';
   if(feeHistoryExpected(category,sel.value,raw,rates)===null)return p.label+' '+category+'的標準金額還沒設定，請填金額';
   return null;
  };
  const value=()=>({method:sel.value,amount:amt.value.trim()===''?null:Number(amt.value.trim())});
  const job=()=>{
   const raw=amt.value.trim(),amount=raw===''?null:Number(raw),expected=feeHistoryExpected(category,sel.value,raw,rates);
   if(first)return {kind:'first',category,intent:{method:sel.value,amount:expected,effective:feeHistoryTargetDate(view.firstEffective)},req:{playerId:p.id,category,method:sel.value,amount,key:crypto.randomUUID(),expectedEffective:feeHistoryTargetDate(view.firstEffective)}};
   const cancel=!!pending&&sel.value===current.method&&raw===money(current.amount);
   return {kind:cancel?'cancel':'next',category,intent:{method:sel.value,amount:expected,effective:feeHistoryTargetDate(view.nextEffective)},req:{playerId:p.id,category,method:sel.value,amount,cancel,expectedRevision:revision,expectedEffective:feeHistoryTargetDate(view.nextEffective)}};
  };
  box.append(head,sel,amt,note);
  const summary=()=>category+'：'+base.method+' '+(base.amount||feeMoney(feeHistoryExpected(category,base.method,'',rates)))+' → '+sel.value+' '+feeMoney(feeHistoryExpected(category,sel.value,amt.value.trim(),rates))+'｜'+note.textContent;
  return {node:box,changed,check,job,value,summary,lock:on=>{lockedNow=on;sync()},set on(f){onChange=f}};
 };
 const makeRow=(p0,res)=>{
  const p={id:p0.id,label:rosterRowCaption(p0)};
  res=res||{error:'讀取失敗'};
  const cats=FEE_PLAN_CATS.map(c=>makeCat(p,c,res.error?{error:res.error}:res[c]));
  const node=div('card fee-plan-row',el('strong',{class:'fee-plan-name',text:p.label}),...cats.map(c=>c.node));
  const r={id:p.id,label:p.label,node,cats,changed:()=>cats.some(c=>c.changed())};
  cats.forEach(c=>{c.on=()=>{node.classList.toggle('changed',r.changed());refreshCount()}});
  const q=search.value.trim().toLowerCase();node.hidden=!!q&&!p.label.toLowerCase().includes(q);
  cats.forEach(c=>c.lock&&c.lock(locked));
  return r;
 };
 const load=async()=>{
  const n=++seq;loading=true;rows=[];preset=null;list.replaceChildren();refreshCount();
  const all={},alive=()=>n===seq&&list.isConnected&&roleScope===roleRequestScope();
  say('載入全部球員的繳費方式… 0/'+players.length);
  try{
   await feePlanAllRead(players.map(p=>p.id),(got,done,pre)=>{
    if(pre&&!preset){preset=pre;presetNote.hidden=!pre.enabled;presetNote.textContent=pre.enabled?'收費起算日（'+pre.effective+'）以前設好的繳法和金額，從 '+pre.effective+' 起算，現在不會開帳。':''}
    Object.assign(all,got);
    players.filter(p=>p.id in got).forEach(p=>{const r=makeRow(p,got[p.id]);rows.push(r);list.append(r.node)});
    say(done<players.length?'載入全部球員的繳費方式… '+done+'/'+players.length:'');
   },alive);
   if(!alive())return null;
   loading=false;say('');refreshCount();applyLock();return all;
  }catch(e){if(alive()){loading=false;say((e?.message||'載入失敗')+'，請重試。',true);list.append(btn('重新載入',load))}return null}
 };
 const saveAll=()=>run(async()=>{
  if(!hasPerm('收費管理')||parentView()||previewAs())throw Error('請切回有收費權限的管理身分。');
  const bad=rows.flatMap(r=>r.cats.map(c=>c.check())).filter(Boolean);
  if(bad.length)throw Error(bad[0]);
  const changedRows=rows.filter(r=>r.changed());
  if(!changedRows.length)return;
  const summary=changedRows.flatMap(r=>r.cats.filter(c=>c.changed()).map(c=>r.label+'｜'+c.summary())).join('\n');
  if(!await feeWriteConfirm_('確認儲存繳費方式？\n'+summary))return;
  if(roleScope!==roleRequestScope()||!list.isConnected||parentView()||previewAs()||!hasPerm('收費管理'))return;
  if(summary!==changedRows.flatMap(r=>r.cats.filter(c=>c.changed()).map(c=>r.label+'｜'+c.summary())).join('\n'))throw Error('資料已變，請重新確認');
  const fails=[];let done=0;
  if(preset?.enabled){
   // 起算日以前：一次存，寫進繳費方式
   const items=changedRows.map(r=>{const [t]=r.cats.map(c=>c.value?c.value():null);return {playerId:r.id,train:t?.method||'',trainAmount:t?.amount??null}});
   say('儲存中…');
   const out=await api('feePlanPreset',{items});
   feePlanDirty=false;locked=true;
   const fresh=await load();
   if(fresh)changedRows.forEach(r=>{
    r.cats.forEach((c,i)=>{if(!c.changed||!c.value)return;const want=c.value(),cat=FEE_PLAN_CATS[i],now=fresh[r.id]?.[cat]?.current;
     if(!want||!now)return;const m=want.method==='大學生月繳'?'月繳':want.method;
     if(now.method!==m&&now.method!==want.method)fails.push(r.label+' '+cat+'：已送出，但畫面還沒核對到，請看這一行是否正確')});
   });
   done=out?.saved??changedRows.length;
  }else{
   const jobs=changedRows.flatMap(r=>r.cats.filter(c=>c.changed()).map(c=>({row:r,...c.job()})));
   let i=0;
   for(const j of jobs){
    say('儲存中 '+(++i)+'/'+jobs.length+'…');
    try{
     const out=await api(j.kind==='first'?'feeCycleFirstConfirm':'feeCycleSchedule',j.req);
     if(j.kind==='first'&&!['confirmed','already-confirmed','already-configured','not-personal'].includes(out?.status))throw Error('未收到確認結果');
     j.out=out;
    }catch(e){fails.push(j.row.label+' '+j.category+'：'+(e?.message||'沒有儲存'))}
   }
   feePlanDirty=false;locked=true;
   const fresh=await load();
   if(fresh)jobs.filter(j=>j.out).forEach(j=>{
    const row=fresh[j.row.id]?.[j.category];
    const ok=j.kind==='first'?row&&row.firstConfirmable===false:feeHistoryAckMatches(j.kind,j.out,row,j.intent);
    if(!ok)fails.push(j.row.label+' '+j.category+'：已送出，但畫面還沒核對到，請看這一行是否正確');
   });
   done=jobs.length-fails.length;
  }
  if(fails.length){say('有 '+fails.length+' 項要再看一下：'+fails.join('；'),true);msg('已儲存，'+fails.length+' 項要再看一下。',true)}
  else msg('已儲存 '+done+' 位球員的繳費方式。');
 });
 const panel=div('fee-plan-all-body',div('form-collapse-tools',null),el('p',{class:'hint',text:'只設繳法，不會立即開帳，也不會更改其他費別。金額空白就用收費標準，特殊球員可以直接填金額。'}),presetNote,lockNote,editBtn,search,status,list,count,div('fee-actions',saveBtn));
 const resume=el('button',{type:'button',class:'secondary',hidden:true,text:'展開繳費方式（保留未儲存內容）',click:()=>{panel.hidden=false;resume.hidden=true}});
 panel.firstChild.append(collapseArrow(()=>{panel.hidden=true;resume.hidden=false}));
 applyLock();
 queueMicrotask(()=>{if(list.isConnected)load()});
 return sec('繳費方式',resume,panel);
}
