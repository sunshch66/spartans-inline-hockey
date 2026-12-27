function familyQuickCan(kind,item,d=data){
 const grants=d?.familyQuick;
 if(d?.parentView!==true||previewAs()||!grants?.allowed?.includes(kind))return false;
 return !item||(typeof item.id==='string'&&grants.edits?.[kind]?.includes(item.id)===true);
}
function familyQuickHideAllowed(kind,id,result,allowed){return allowed&&kind==='announcement'&&typeof id==='string'&&!!id&&result?.id===id&&result.canHide===true}
function familyQuickHideReceipt(receipt,id){return !!id&&receipt?.saved===true&&receipt.hidden===true&&receipt.kind==='announcement'&&receipt.id===id}
// All edit intents preserve the current page until the final form is ready.
let editOpenPending=null, editOpenGeneration=0;
function editOpenCancel(){
 ++editOpenGeneration;
 if(editOpenPending)editOpenPending.restore();
 editOpenPending=null;
}
function editOpenFeedback(source){
 if(!source?.setAttribute)return ()=>{};
 const before=source.getAttribute('aria-busy');
 source.setAttribute('aria-busy','true');
 source.classList.add('is-edit-opening');
 return ()=>{
  source.classList.remove('is-edit-opening');
  if(before===null)source.removeAttribute('aria-busy');else source.setAttribute('aria-busy',before);
 };
}
async function editOpenWhenReady(key,allowed,load,mount,source=pressedButton){
 if(!allowed()||editOpenPending?.key===key)return;
 editOpenCancel();
 const epoch=editOpenGeneration,owner=data,page=view,root=$('app');
 if(!root)return;
 const restore=editOpenFeedback(source);
 editOpenPending={key,restore};
 const current=()=>epoch===editOpenGeneration&&owner===data&&view===page&&root===$('app')&&allowed();
 try{
  const payload=await load();
  if(current())mount(payload,{root,current});
 }catch(e){if(current())toast(e.message||'暫時無法開啟，請再試一次','error')}
 finally{if(epoch===editOpenGeneration){restore();editOpenPending=null}}
}
let familyQuickTicket=0;
// Keep the existing note API; split only the form and preserve an unchanged legacy note.
const QUICK_NO_TRAINING_ITEM='（未設定項目）';
function familyQuickTrainingParts(result,id){
 if(!id)return {item:'長桿訓練',reminder:DEFAULT_REMINDER,original:null};
 const content=trainingContent(result);
 return {item:content.item||QUICK_NO_TRAINING_ITEM,reminder:content.note||NO_REMINDER,original:String(result.note||'')};
}
function familyQuickTrainingNote(parts,item,reminder){
 if(parts.original!==null&&item===parts.item&&reminder===parts.reminder)return parts.original;
 return [item===QUICK_NO_TRAINING_ITEM?'':String(item||'').trim(),reminder===NO_REMINDER?'':String(reminder||'').trim()].filter(Boolean).join('\n');
}
function familyQuickOpen(kind,item=null){
 if(!familyQuickCan(kind,item))return;
 const id=item?.id||'';
 return editOpenWhenReady('family:'+kind+':'+id,()=>familyQuickCan(kind,item),
  ()=>api('familyQuickForm',{kind,id}),(result,{root,current:scopeCurrent})=>{
  if(!result||result.id!==id)throw Error('無法確認這筆資料');
  const title=(id?'修改':'新增')+({announcement:'公告',training:'訓練場次',tournament:'盃賽'}[kind]||'');
  const area=div('family-quick-body');
  // 長表單最上面的向上箭頭：收合表單、保留沒存的內容（跟其他表單一樣）
  const resume=btn('展開表單（保留未儲存內容）',()=>{area.hidden=false;resume.hidden=true;up.hidden=false;scrollToTopOf(panel)},'full',false);resume.hidden=true;
  const up=collapseArrow(()=>{area.hidden=true;resume.hidden=false;up.hidden=true;window.scrollTo({top:backY,behavior:'instant'})});
  up.setAttribute('aria-label','收合表單，保留未儲存內容');up.title='收合表單';
  const tools=div('form-collapse-tools compact-form-heading',el('h2',{text:title}),up);
  const panel=el('section',{class:'card family-quick-panel','aria-label':title},tools,resume,area);
  let ticket=familyQuickTicket;
  const backY=window.scrollY;
  const close=btn('關閉',()=>{panel.remove();window.scrollTo({top:backY,behavior:'instant'})},'link');
  panel.append(close);
  const owner=data,page=view;
  const current=()=>panel.isConnected&&owner===data&&view===page&&ticket===familyQuickTicket&&familyQuickCan(kind,item);
  const f={};
  let important=null,open=[],coachField=null,coachBefore='',feeBefore='',trainingParts=null;
  if(kind==='announcement'){
   f.category=choiceWithOther('類別',topChoices(ANN_CATEGORIES,(data?.announcements||[]).map(x=>x.category).filter(Boolean)),result.category||'訓練異動',10);
   f.title=field('標題',result.title||'');
   const body=el('textarea',{'aria-label':'內容'});body.value=result.body||'';
   f.body={node:el('label',{},'內容',body),get:()=>body.value};
   const scopes=['全體成員','本隊限定',...(result.allowPublic===true?['公開']:[])];
   if(result.scope&&!scopes.includes(result.scope))throw Error('請從管理模式修改這則公告');
   f.scope=dropdown('公開範圍',scopes,result.scope||'全體成員');
   f.expire=field('自動下架日期（選填）',String(result.expire||'').replaceAll('/','-'),'date');
   important=el('input',{type:'checkbox'});important.checked=result.important===true;
  }else if(kind==='training'){
   f.date=field('日期',String(result.date||todayTaipei()).replaceAll('/','-'),'date');
   f.slot=dropdown('時段',['早上','下午','晚上'],result.slot||'早上');
   // 第五十四批：類型、地點也是「常用 4 個＋自訂」
   const quickSessions=(data?.sessions||[]).filter(x=>x.type!=='比賽');
   f.type=choiceWithOther('類型',topChoices(['球隊訓練','自主練習','練習賽'],quickSessions.map(x=>x.type)),result.type||'球隊訓練');if(typeof withFeeLine==='function')withFeeLine(f.type,feeBefore=(data.sessions||[]).find(x=>x.id===id)?.feeMode||'');
   f.time=timeRangePicker(f.slot.get(),result.time);
   f.slot.node.querySelector('select').addEventListener('change',()=>f.time.reset(f.slot.get()));
   f.location=choiceWithOther('地點',topChoices([DEFAULT_PLACE],quickSessions.map(x=>(x.location||'').trim())),result.location||DEFAULT_PLACE,30);
   trainingParts=familyQuickTrainingParts(result,id);
   const items=topChoices(['長桿訓練','短桿訓練'],quickSessions.map(s=>trainingContent(s).item));
   const itemChoices=trainingParts.item===QUICK_NO_TRAINING_ITEM?[QUICK_NO_TRAINING_ITEM,...items.slice(0,3)]:items;
   f.item=choiceWithOther('訓練項目',itemChoices,trainingParts.item,Math.max(12,[...trainingParts.item].length));
   f.reminder=choiceWithOther('提醒',reminderChoices(quickSessions),trainingParts.reminder,Math.max(60,[...trainingParts.reminder].length),true);
   if(typeof sessionCoachField58==='function')coachField=sessionCoachField58(coachBefore=(data.sessions||[]).find(x=>x.id===id)?.coach||'');
  }else if(kind==='tournament'){
   f.name=field('盃賽名稱',result.name||'');
   const note=el('textarea',{'aria-label':'說明'});note.value=result.note||'';
   f.note={node:el('label',{},'說明',note),get:()=>note.value};
   if(!id){
    f.date=field('比賽日期','','date');f.place=field('地點','');f.group=field('第一個組別','');
    open=(result.openTypes||[]).map(t=>({type:t,box:el('input',{type:'checkbox'})}));
   }
  }else return;
  const status=el('p',{role:'status',class:'muted'});
  let saving=false,uncertain=false,hide=null;
  const save=btn(kind==='announcement'&&!id?'發布公告':'儲存',async()=>{
   if(!current()||saving||uncertain)return;
   const payload={...Object.fromEntries(Object.entries(f).map(([k,x])=>[k,String(x.get()||'')])),kind,id};
   if(kind==='training'){payload.note=familyQuickTrainingNote(trainingParts,payload.item,payload.reminder);delete payload.item;delete payload.reminder;}
   if(important)payload.important=important.checked;
   if(kind==='tournament'){payload.revision=result.revision||'';payload.open=open.filter(x=>x.box.checked).map(x=>x.type);}
   if(kind==='training'&&!f.time.valid()){status.textContent='結束時間要晚於開始時間。';return}
   if(kind==='announcement'&&!await askConfirm(id?'確定儲存公告修改？':'確定在官方網站發布這則公告？'))return;
   if(!current()||saving||uncertain)return;
   saving=true;save.disabled=true;if(hide)hide.disabled=true;close.disabled=true;status.textContent='儲存中…';
   try{
    // 只改上課教練／本場收費、場次本身沒改：不用再存場次（已開訓的場次也能補填教練）
    const same=kind==='training'&&id&&['date','slot','type','time','location','note'].every(k=>String(payload[k]||'').replaceAll('-','/').trim()===String(result[k]||'').replaceAll('-','/').trim());
    if(!same){
     const stored=await api('familyQuickSave',payload);
     if(stored?.saved!==true||stored.kind!==kind||stored.id!==id)throw Error('unknown');
    }
    if(kind==='training'&&typeof saveSessionFeeMode==='function'){try{await saveSessionFeeMode(f.type,id?{sessionId:id}:{date:payload.date,slot:payload.slot},feeBefore)}catch(e){msg('本場收費沒存到：'+e.message,true)}}
    if(coachField){try{const receipt=await sessionCoachSave58({id,date:payload.date,slot:payload.slot},coachField.get(),coachBefore);const warning=coachFeeWarning58(receipt);if(warning){uncertain=true;try{await reloadState()}catch{}status.textContent=warning;msg(warning,true);return}}catch(e){status.textContent='場次已儲存，上課教練沒存到：'+e.message;uncertain=true;msg('上課教練沒存到',true);try{await reloadState()}catch{}return}}
    status.textContent='已儲存。';uncertain=true;msg('已儲存');
    try{await reloadState()}catch{status.textContent='已儲存，請重新整理查看。'}
   }catch(e){if(e?.server){status.textContent='沒有儲存：'+e.message;msg(e.message,true)}else{uncertain=true;status.textContent='未能確認是否儲存，請重新整理確認後再操作。'}}
   finally{saving=false;save.disabled=uncertain;if(hide)hide.disabled=uncertain;close.disabled=false}
  },'primary full');
  if(familyQuickHideAllowed(kind,id,result,familyQuickCan(kind,item)))hide=btn('手動下架',async()=>{
   if(!current()||saving||uncertain||!familyQuickHideAllowed(kind,id,result,true))return;
   if(!await askConfirm('確定手動下架公告？下架後隊員將看不到，之後可從公告管理重新上架。',{ok:'下架'}))return;
   if(!current()||saving||uncertain)return;
   saving=true;save.disabled=true;hide.disabled=true;close.disabled=true;status.textContent='下架中…';
   try{
    const receipt=await api('familyQuickSave',{kind:'announcement',id,hide:true});
    if(!familyQuickHideReceipt(receipt,id))throw Error('unknown');
    uncertain=true;status.textContent='已下架。';
    if(scopeCurrent()){msg('已下架，可從公告管理重新上架');try{await reloadState();if(panel.isConnected)panel.remove()}catch{status.textContent='已下架，請重新整理查看。'}}
   }catch(e){if(e?.server){status.textContent='沒有下架：'+e.message;msg(e.message,true)}else{uncertain=true;status.textContent='未能確認是否下架，請重新整理確認後再操作。';try{await reloadState()}catch{}}}
   finally{saving=false;save.disabled=uncertain;hide.disabled=uncertain;close.disabled=false}
  },'danger full announcement-manual-hide');
  const feeLock=kind==='training'&&id&&typeof feeLockGuard==='function'?feeLockGuard(id,[f.type?.node,coachField?.node]):null;
  area.replaceChildren(...(feeLock?[feeLock]:[]),...Object.values(f).map(v=>v.node),...(coachField?[coachField.node]:[]),...(important?[el('label',{class:'check-line'},important,' 重要公告')]:[]),...(open.length?[txt('新盃賽先不開放報名，不設定費用。','muted'),...open.map(x=>el('label',{class:'check-line'},x.box,x.type))]:[]),save,...(hide?[hide]:[]),status);
  if(!scopeCurrent())return;
  ticket=++familyQuickTicket;
  const prior=root.querySelector('.family-quick-panel');
  if(prior)prior.replaceWith(panel);else root.prepend(panel);
  scrollToEditTop(panel);
 });
}
