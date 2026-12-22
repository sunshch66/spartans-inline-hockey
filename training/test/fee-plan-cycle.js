'use strict';
// Only for training/test. Authorization is checked again by the test backend.
const feeCycleDemoPlayers=[['DEMO-A','示範球員 A'],['DEMO-B','示範球員 B'],['DEMO-C','示範球員 C'],['DEMO-FIRST','示範球員｜本期首次確認'],['DEMO-SCHEDULE','示範球員｜下月及下季']];
let feeCycleSelection='DEMO-C';
const feeCycleFirstAttempts=new Map();
function feeCycleStagePanel(){
 if(IS_TEST&&new URLSearchParams(location.search).get('feeParity')==='1')return feeProductionParityPanel();
 if(!IS_TEST||parentView()||previewAs()||!hasPerm('收費管理'))return sec('繳費方式',txt('此功能只提供有收費權限的管理身分。','muted'));
 const body=div('fee-cycle-body'),status=el('p',{class:'muted',role:'status',hidden:true});
 const who=el('select',{'aria-label':'選擇示範球員'},...feeCycleDemoPlayers.map(([id,label])=>el('option',{value:id,text:label})));
 who.value=feeCycleSelection;
 const money=amount=>amount==null?'依標準金額':feeMoney(amount);
 const say=(text,err=false)=>{status.hidden=!text;status.className=err?'warn':'muted';status.textContent=text};
 let seq=0;
 const load=async()=>{
  const id=who.value,n=++seq;
  if(!feeCycleDemoPlayers.some(([key])=>key===id))return false;
  feeCycleSelection=id;body.replaceChildren();say('載入方案…');
  try{
   const result=await api('feeCycleView',{playerId:id});
   if(n!==seq||who.value!==id||!body.isConnected)return false;
   if(!result?.場地費?.current||!result?.訓練費?.current)throw Error('沒有收到完整方案。');
   say('');
   body.append(...['場地費','訓練費'].map(category=>{
    const {current,pending,revision}=result[category];
    const venue=category==='場地費';
    const card=div('card',el('h3',{text:category}),
     el('p',{text:'目前方案｜'+current.method+'・'+money(current.amount)}),
     el('p',{class:pending?'hint':'muted',text:pending?'待生效｜'+pending.effective+' 起 '+pending.method+'・'+money(pending.amount):'目前沒有待生效變更'}));
    if(result[category].firstConfirmable===true){
     const choices=venue?['次繳','季繳','不收']:['次繳','月繳','大學生月繳','不收'];
     const scopeKey=JSON.stringify([id,category]);
     const first=el('select',{'aria-label':category+'首次繳費方式'},...choices.map(v=>el('option',{value:v,text:v})));
     first.value=feeCycleFirstAttempts.get(scopeKey)?.method||'次繳';
     card.append(el('label',{},'本期首次確認',first),btn('確認'+category+'繳法',()=>run(async()=>{
      if(n!==seq||who.value!==id||!card.isConnected)return;
      if(!hasPerm('收費管理')||parentView()||previewAs())throw Error('請切回有收費權限的管理身分。');
      if(!choices.includes(first.value))throw Error('不支援的繳法。');
      let attempt=feeCycleFirstAttempts.get(scopeKey);
      if(attempt&&attempt.method!==first.value)throw Error('上一筆結果還未確認，請先用原方案重試或重讀方案。');
      if(!attempt){attempt={method:first.value,key:crypto.randomUUID()};feeCycleFirstAttempts.set(scopeKey,attempt);}
      const out=await api('feeCycleFirstConfirm',{playerId:id,category,...attempt});
      if(!['confirmed','already-confirmed','already-configured','not-personal'].includes(out?.status))throw Error('未收到確認結果，請保留原方案重試。');
      if(n!==seq||who.value!==id||!card.isConnected)return;
      const fresh=await load();
      if(who.value!==id||!body.isConnected)return;
      const row=fresh?.[category];
      if(!row?.current||row.firstConfirmable!==false){msg('已收到伺服器回覆，但畫面尚未核對。請重讀方案。',true);return}
      if(['confirmed','already-confirmed'].includes(out.status)&&(row.firstConfirmed!==true||row.current.method!==attempt.method)){msg('已收到伺服器回覆，但尚未核對到同一筆確認。請重讀方案。',true);return}
      feeCycleFirstAttempts.delete(scopeKey);
      msg(out.status==='confirmed'||out.status==='already-confirmed'?'本期繳費方式已確認。':out.status==='already-configured'?'本期已有設定，未變更。':'此球員不適用個人繳費設定。');
     }),'primary'));
     return card;
    }
    if(result[category].canSchedule===false)return card;
    if(current.method!=='次繳')return card;
    const choices=venue?['季繳']:['月繳','大學生月繳'];
    const method=el('select',{'aria-label':category+'新方案'},...choices.map(v=>el('option',{value:v,text:v})));
    if(pending)method.value=pending.method;
    const amount=feeInput('自訂金額（留空用標準）',pending?.amount??'','number',{min:'0',step:'1',inputmode:'numeric'});
    const write=(undo=false)=>run(async()=>{
     if(n!==seq||who.value!==id||!card.isConnected)return;
     if(!hasPerm('收費管理')||parentView()||previewAs())throw Error('請切回有收費權限的管理身分。');
     const raw=amount.get();
     if(!undo&&(amount.input.validity.badInput||(raw!==''&&(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw))))))throw Error('請輸入 0 以上的整數');
     const out=await api('feeCycleSchedule',{playerId:id,category,method:undo?'次繳':method.value,amount:undo?(current.amount??null):raw===''?null:Number(raw),expectedRevision:revision});
     if(n!==seq||!body.isConnected)return;
     const moved=await load();
     if(!moved){msg('已儲存，但畫面尚未更新。請重讀方案，不用再送一次。',true);return}
     msg(out?.pending?'已排定：'+out.pending.effective+' 生效':'已撤回，現行方案不變');
    });
    card.append(el('label',{},venue?'下季方案':'下月方案',method),amount.node,
     div('fee-actions',btn(pending?'更新待生效方案':'排定'+category,()=>write(),'primary'),
      pending?btn('撤回待生效變更',()=>write(true)):null));
    return card;
   }));
   return result;
  }catch(e){
   if(n===seq&&body.isConnected){say((e?.message||'方案載入失敗')+'，請重試。',true);body.append(btn('重讀方案',load));}
   return false;
  }
 };
 who.addEventListener('change',load);
 queueMicrotask(()=>{if(body.isConnected)load()});
 return sec('排定下期繳費方案',el('p',{class:'hint',text:'隔離測試｜只使用假球員，不會寫入正式帳款或確認單。'}),
  el('p',{class:'muted',text:'訓練費從下個月、場地費從下個曆季開始。本期繳法、帳款及確認單不變。'}),
  typeof feePeriodStageExample==='function'?fold('查看跨年分帳示範',feePeriodStageExample()):null,
  el('label',{},'示範球員',who),status,body);
}


let feeProdFirstSelection='';
const feeProdFirstAttempts=new Map();
// Isolated parity: never report confirmed money unless backend response and fresh view match the submitted amount.
function feeParityAmount(value){
 if(typeof value!=='number'&&(typeof value!=='string'||!/^\d+$/.test(value.trim())))return null;
 const n=Number(value);return Number.isSafeInteger(n)&&n>=0?n:null;
}
function feeParityExpected(category,method,raw,rates){
 if(method==='不收')return raw==null||raw===''||feeParityAmount(raw)===0?0:null;
 return feeParityAmount(raw==null||raw===''?rates?.[category+method]:raw);
}
function feeParityPlanMatches(plan,method,amount){
 return Boolean(plan)&&amount!==null&&plan.method===method&&typeof plan.effectiveAmount==='number'&&plan.effectiveAmount===amount;
}
function feeParitySamePlan(a,b,method,amount){
 const date=v=>String(v||'').replaceAll('/','-');
 return feeParityPlanMatches(a,method,amount)&&feeParityPlanMatches(b,method,amount)&&/^\d{4}-\d{2}-\d{2}$/.test(date(a.effective))&&date(a.effective)===date(b.effective);
}
function feeParityAckMatches(kind,out,row,intent){
 if(!out||!row?.current||!Number.isSafeInteger(out.revision)||out.revision!==row.revision)return false;
 if(kind==='first')return ['confirmed','already-confirmed'].includes(out.status)&&row.firstConfirmed===true&&row.firstConfirmable===false&&feeParitySamePlan(out.current,row.current,intent.method,intent.amount);
 if(kind==='cancel')return out.pending===null&&row.pending===null;
 if(out.pending===null&&row.pending===null)return feeParitySamePlan(out.current,row.current,intent.method,intent.amount);
 return !!out.pending&&!!row.pending&&feeParitySamePlan(out.pending,row.pending,intent.method,intent.amount);
}
function feeProductionParityPanel(){
 if(!IS_TEST||parentView()||previewAs()||!hasPerm('收費管理'))return null;
 const eligible=[['DEMO-FIRST','示範球員｜本期首次確認'],['DEMO-SCHEDULE','示範球員｜下月及下季']];
 if(!eligible.length)return null;
 const body=div('fee-cycle-body'),status=el('p',{class:'muted',role:'status',hidden:true});
 const who=el('select',{'aria-label':'選擇球員'},el('option',{value:'',text:'請選球員'}),...eligible.map(([id,label])=>el('option',{value:id,text:label})));
 who.value=eligible.some(([p])=>p===feeProdFirstSelection)?feeProdFirstSelection:'';
 const money=plan=>{
  const value=feeParityAmount(plan?.effectiveAmount);
  return value===null?'金額待後端核對':feeMoney(value);
 };
 const say=(text,err=false)=>{status.hidden=!text;status.className=err?'warn':'muted';status.textContent=text};
 let seq=0;
 const load=async()=>{
  const id=who.value,n=++seq;
  if(!eligible.some(([key])=>key===id)){++seq;body.replaceChildren();say('');return false;}
  feeProdFirstSelection=id;body.replaceChildren();say('載入方案…');
  try{
   const result=await api('feeCycleView',{playerId:id});
   if(n!==seq||who.value!==id||!body.isConnected)return false;
   if(!result?.場地費?.current||!result?.訓練費?.current)throw Error('沒有收到完整方案。');
   say('');
   body.append(...['場地費','訓練費'].map(category=>{
    const {current,pending,revision}=result[category];
    const venue=category==='場地費';
    const card=div('card',el('h3',{text:category}),
     el('p',{text:'目前方案｜'+current.method+'・'+money(current)}),
     el('p',{class:pending?'hint':'muted',text:pending?'待生效｜'+pending.effective+' 起 '+pending.method+'・'+money(pending):'目前沒有待生效變更'}));
    if(result[category].firstConfirmable===true){
     const choices=venue?['次繳','季繳','不收']:['次繳','月繳','大學生月繳','不收'];
     const scopeKey=JSON.stringify([id,category]);
     const first=el('select',{'aria-label':category+'首次繳費方式'},...choices.map(v=>el('option',{value:v,text:v})));
     first.value=feeProdFirstAttempts.get(scopeKey)?.method||'次繳';
     const firstQuote=el('p',{class:'muted'});
     const firstQuoteRefresh=()=>{const v=feeParityExpected(category,first.value,null,feeData?.rates);firstQuote.textContent=v===null?'標準費率未設定':'本期標準金額｜'+feeMoney(v);};
     first.addEventListener('change',firstQuoteRefresh);firstQuoteRefresh();
     card.append(el('label',{},'本期首次確認',first),firstQuote,btn('確認'+category+'繳法',()=>run(async()=>{
      if(n!==seq||who.value!==id||!card.isConnected)return;
      if(!hasPerm('收費管理')||parentView()||previewAs())throw Error('請切回有收費權限的管理身分。');
      if(!choices.includes(first.value))throw Error('不支援的繳法。');
      let attempt=feeProdFirstAttempts.get(scopeKey);
      if(attempt&&attempt.method!==first.value)throw Error('上一筆結果還未確認，請先用原方案重試或重讀方案。');
      const expected=feeParityExpected(category,first.value,null,feeData?.rates);
      if(expected===null)throw Error('標準費率未設定，請先核對金額。');
      if(attempt&&attempt.amount!==expected)throw Error('費率已變，請先核對上一筆結果。');
      if(!attempt){attempt={method:first.value,amount:expected,key:crypto.randomUUID()};feeProdFirstAttempts.set(scopeKey,attempt);}
      const out=await api('feeCycleFirstConfirm',{playerId:id,category,method:attempt.method,key:attempt.key});
      if(!['confirmed','already-confirmed','already-configured','not-personal'].includes(out?.status))throw Error('未收到確認結果，請保留原方案重試。');
      if(n!==seq||who.value!==id||!card.isConnected)return;
      const fresh=await load();
      if(who.value!==id||!body.isConnected||parentView()||previewAs()||!hasPerm('收費管理'))return;
      const row=fresh?.[category];
      if(!row?.current||row.firstConfirmable!==false){msg('已收到伺服器回覆，但畫面尚未核對。請重讀方案。',true);return}
      if(['confirmed','already-confirmed'].includes(out.status)&&!feeParityAckMatches('first',out,row,attempt)){msg('已收到伺服器回覆，但尚未核對到同一筆確認。請重讀方案。',true);return}
      feeProdFirstAttempts.delete(scopeKey);
      msg(out.status==='confirmed'||out.status==='already-confirmed'?'本期繳費方式已確認。':out.status==='already-configured'?'本期已有設定，未變更。':'此球員不適用個人繳費設定。');
     }),'primary'));
     return card;
    }
    if(result[category].canSchedule!==true)return card;
    const plans=venue?['次繳','季繳','不收']:['次繳','月繳','大學生月繳','不收'];
    const chosen=el('select',{'aria-label':category+'下期繳費方式'},...plans.map(v=>el('option',{value:v,text:v})));
    chosen.value=pending?.method||current.method;
    const amount=feeInput('自訂金額（留空使用標準）',pending?.amount??'','number',{min:'0',step:'1',inputmode:'numeric'});
    const selectedQuote=el('p',{class:'muted'});
    const selectedQuoteRefresh=()=>{const v=feeParityExpected(category,chosen.value,amount.get(),feeData?.rates);selectedQuote.textContent=v===null?'金額待核對':'下期預計金額｜'+feeMoney(v);};
    chosen.addEventListener('change',selectedQuoteRefresh);amount.node.addEventListener('input',selectedQuoteRefresh);selectedQuoteRefresh();
    const change=cancel=>run(async()=>{
      if(n!==seq||who.value!==id||!card.isConnected||parentView()||previewAs()||!hasPerm('收費管理'))return;
      const raw=amount.get();if(!cancel&&raw!==''&&(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw))||Number(raw)>1000000))throw Error('請輸入有效金額');
      const expected=cancel?null:feeParityExpected(category,chosen.value,raw,feeData?.rates);
      if(!cancel&&expected===null)throw Error('金額未核對，請確認標準或自訂費率。');
      const req={playerId:id,category,method:chosen.value,amount:raw===''?null:Number(raw),cancel,expectedRevision:revision};
      const out=await api('feeCycleSchedule',req);const fresh=await load();if(who.value!==id||!body.isConnected||parentView()||previewAs()||!hasPerm('收費管理'))return;
      const row=fresh?.[category], now=row?.pending;
      if(!feeParityAckMatches(cancel?'cancel':'next',out,row,{method:req.method,amount:expected})){msg('排定結果還沒核對到，請重讀方案。',true);return;}
      msg(cancel?'已撤回待生效方案。':now?'已排定 '+now.effective+' 起生效。':'與目前方案相同，沒有變更。');
    });
    card.append(el('label',{},venue?'下季方案':'下月方案',chosen),amount.node,selectedQuote,div('fee-actions',btn(pending?'更新待生效方案':'排定下期',()=>change(false),'primary'),pending?btn('撤回待生效變更',()=>change(true)):null));
    return card;
   }));
   return result;
  }catch(e){
   if(n===seq&&body.isConnected){say((e?.message||'方案載入失敗')+'，請重試。',true);body.append(btn('重讀方案',load));}
   return false;
  }
 };
 who.addEventListener('change',load);
 queueMicrotask(()=>{if(body.isConnected)load()});
 return sec('隔離比對｜首次確認與下期繳費',el('p',{class:'hint',text:'只確認這個費別的本期繳法，不會立即開帳，也不會更改其他費別。'}),el('label',{},'球員',who),status,body,qaPerfPanel());
}


// Only shown in the opt-in isolated manager parity view.
function qaPerfPanel(){
 if(typeof qaPerfEnabled==='undefined'||!qaPerfEnabled)return null;
 const box=div('qa-perf-values'),title=el('p',{class:'muted',text:'本機測速，不保存球員或帳款資料，也不會傳輸測速紀錄。'});
 const seconds=ms=>ms==null?'—':(ms/1000).toFixed(2)+' 秒';
 const labels={state:'載入及切換身分',feeAdmin:'管理收費',feeMine:'個人費用',registerMany:'訓練登記',feeReceiptConfirm:'確認收款',feeReceiptVoid:'作廢確認單',regRange:'訓練日期',attendanceConfirm:'確認點名',feeCycleView:'費率讀取'};
 const fill=()=>box.replaceChildren(el('p',{text:'首次畫面｜'+seconds(qaPerfFirst)}),...qaPerfStats(qaPerfSamples).map(r=>el('p',{text:(labels[r.action]||r.action)+'｜'+r.count+' 次，失敗 '+r.failed+' 次；成功中位 '+seconds(r.p50)+'／90% '+seconds(r.p90)})));
 fill();return fold('測試效能紀錄',title,btn('更新測速結果',fill),btn('清除本機測速紀錄',()=>{qaPerfSamples.length=0;fill()}),box);
}
