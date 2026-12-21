'use strict';
// Private staging fixture only. Never references real attendance rooms.
const ATT_BILLING_QA_SESSION='DEMO-ATT-SYNC';
function attendanceBillingQaAuthorized(){
 if(typeof IS_TEST==='undefined'||IS_TEST!==true||data?.capabilities?.attendanceBillingQaV1!==true)return false;
 if(typeof parentView==='function'&&parentView()||typeof previewAs==='function'&&previewAs())return false;
 try{return !!(liff.isLoggedIn()&&liff.getIDToken()&&realAdmin(data))}catch{return false}
}
function attendanceBillingQaPanel(){
 if(!attendanceBillingQaAuthorized())return null;
 const model=data;
 let pending=false,canRetry=false,loaded=false;
 const status=el('p',{role:'status',text:'尚未讀取測試結果。'});
 const outcome=el('p',{class:'muted',text:'測試點名和測試費用狀態會分開顯示。'});
 const count=el('p',{class:'muted'});
 const viewButton=btn('重新讀取測試結果',()=>perform('view'),'full');
 const beforeButton=btn('測試：費用寫入前失敗',()=>perform('confirm','before'),'full');
 const afterButton=btn('測試：費用已寫入但回應遺失',()=>perform('confirm','after'),'full');
 const retryButton=btn('重試測試費用同步',()=>perform('retry'),'full',true);
 const panel=sec('點名／費用同步驗收（僅假資料）',
  el('p',{class:'warn',text:'這是隔離測試。所有按鈕只會使用固定的假場次、假點名及假費用，不會變更正式名冊或帳務。'}),
  status,outcome,count,viewButton,beforeButton,afterButton,retryButton);
 function allowed(){return panel.isConnected&&data===model&&attendanceBillingQaAuthorized()}
 function update(){
  viewButton.disabled=pending;beforeButton.disabled=afterButton.disabled=pending||!loaded;
  retryButton.disabled=pending||!canRetry;retryButton.hidden=!canRetry;
 }
 function readResult(r){
  if(!r||typeof r!=='object'||r.sessionId&&r.sessionId!==ATT_BILLING_QA_SESSION)throw Error('Fixture mismatch');
  const states={ok:'測試費用已同步',pending:'測試費用尚未同步',review:'測試費用待人工核對',not_applicable:'本次測試不適用'};
  const saved=r.confirmed??r.finalized??r.attendanceSaved??r.attendanceCommitted;
  outcome.textContent=(saved===true?'測試點名已保存':saved===false?'尚未保存測試點名':'尚無測試點名狀態')+'｜'+(states[r.billingSync]||'尚無測試費用狀態');
  const rows=r.chargeCount??r.feeRows??r.feeRowCount;
  count.textContent=Number.isSafeInteger(rows)&&rows>=0?'測試費用筆數：'+rows:'';
  canRetry=r.billingSync==='pending'&&r.canRetryBilling===true;
  loaded=true;
 }
 async function perform(kind,scenario){
  if(!allowed()||pending||kind==='retry'&&!canRetry||kind==='confirm'&&(!loaded||!['before','after'].includes(scenario)))return;
  const actions={view:'attendanceBillingQaView',confirm:'attendanceBillingQaConfirm',retry:'attendanceBillingQaRetry'};
  pending=true;update();status.textContent='處理測試資料中…';
  try{
   const result=await api(actions[kind],{sessionId:ATT_BILLING_QA_SESSION,...(kind==='confirm'?{scenario}:{})});
   if(!allowed())return;
   readResult(result);status.textContent=kind==='view'?'已重新讀取伺服器狀態。':kind==='retry'?'已取得重試結果。':'已取得測試點名結果。';
  }catch{
   if(!allowed())return;
   canRetry=false;loaded=false;
   status.textContent=kind==='view'?'無法讀取測試。請確認已進入隔離測試環境。':'未收到操作結果。請先重新讀取測試結果，不必重送點名。';
  }finally{pending=false;if(allowed())update()}
 }
 update();
 return panel;
}
