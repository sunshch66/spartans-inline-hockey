'use strict';
// Only for training/test. Authorization is checked again by the test backend.
const feeCycleDemoPlayers=[['DEMO-A','示範球員 A'],['DEMO-B','示範球員 B'],['DEMO-C','示範球員 C']];
let feeCycleSelection='DEMO-C';
function feeCycleStagePanel(){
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
   return true;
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
