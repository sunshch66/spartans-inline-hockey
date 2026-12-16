const rosterFilters=[
 ['','全部'],
 ['出席','登記出席','attend'],
 ['請假','已請假','leave'],
 ['尚未登記','尚未登記','pending']
];
let rosterFilter='';
// 舊資料的「外隊合訓」一律顯示為「合訓球員」
function catName(c){return c==='外隊合訓'?'合訓球員':c}
function todayTaipei(){return new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Taipei'}).replaceAll('-','/')}
const plannedOrder={出席:0,請假:1,尚未登記:2};
function lineShareLink(text,label='分享到 LINE'){
 return el('a',{class:'button-link line-share',href:'https://line.me/R/share?text='+encodeURIComponent(text),target:'_blank',rel:'noopener',text:label});
}
let rosterCheckIn=null;
// 第十六批：停練場次只顯示說明，不列名單（第十九批：原因單獨一行、深色字）
const STOP_NOTE='已經登記的不用另外請假，這場不收費。';
function stopSessionCard(session){
 const d=String(session.date||'').replaceAll('-','/');
 const w='日一二三四五六'[new Date(d.replaceAll('/','-')+'T12:00:00+08:00').getUTCDay()]||'';
 return div('stop-card',el('strong',{text:'停練'}),
  el('p',{text:d.slice(5)+(w?'（'+w+'）':'')+' '+session.slot+'這場停練。'}),
  session.reason?el('p',{class:'stop-reason',text:'原因：'+session.reason}):null,
  el('p',{class:'stop-note',text:STOP_NOTE}));
}

function attendanceStart(session){
 const time=(session.time||'').match(/^([0-2]\d:[0-5]\d)/)?.[1]||'';
 return {time,started:!!(time&&Date.parse(session.date.replaceAll('/','-')+'T'+time+':00+08:00')<=Date.now())};
}

const rosterHeader=document.querySelector('header');
if(rosterHeader&&typeof ResizeObserver==='function'){
 new ResizeObserver(()=>{
  document.documentElement.style.setProperty('--roster-header-height',rosterHeader.offsetHeight+'px');
 }).observe(rosterHeader);
}

function rosterCheckInSummary(records){
 if(!records.length||!records.some(p=>p.actual))return txt('尚未完成現場點名','muted');
 const choices=[['實到','實到'],['遲到','遲到'],['缺席','缺席'],['請假','現場請假'],['','未點名']];
 return el('ul',{class:'roster-counts'},...choices.map(([value,label])=>
  el('li',{text:label+' '+records.filter(p=>(p.actual||'')===value).length+' 人'})));
}

function rosterCheckInSection(session){
 const {started}=attendanceStart(session);
 if(session.status==='取消')return null;
 if(!started)return div('roster-check-in',el('h3',{text:'出缺狀況'}),txt('場次開始後可查看現場點名','muted'));
 const result=rosterCheckIn?.id===session.id?rosterCheckIn:null;
 const feedback=el('p',{class:'muted',role:'status'});
 const load=btn('載入現場點名',()=>run(async()=>{
  feedback.textContent='載入現場點名中…';
  load.disabled=true;
  try{
   const progress=await api('attendanceView',{sessionId:session.id,includeProgress:true});
   if((view==='roster'||view==='register')&&slot===session.id){
    rosterCheckIn={id:session.id,...progress};
    render();
   }
  }catch(error){
   feedback.textContent='載入失敗：'+error.message+'。可重新載入。';
  }finally{load.disabled=false}
 }));
 return div('roster-check-in',el('h3',{text:'出缺狀況'}),
  result?div('',txt(result.finalized?'本場點名已確認':'本場點名尚未確認','muted'),
   result.records.length?rosterCheckInSummary(result.records):txt('本場沒有應點球員','muted')):div('',load,feedback));
}

function roster(embedded=false,embeddedSession=null,embeddedFilter=''){
 const staff=data.admin||data.coach||!!data.staff;
 const selectedFilter=staff?(embeddedSession?embeddedFilter:rosterFilter):'';
 const title='出席名單';
 // 第十四批：當天 2 場、3 場就平分撐滿一整列；只有 1 場不用選，整排拿掉
 const daySessions=sessionsForDay(day);
 if(!embedded&&daySessions.length===1&&slot!==daySessions[0].id)slot=daySessions[0].id;
 const slotRow=daySessions.length>1?grid(Math.min(daySessions.length,3),...daySessions.map(s=>{
  const c=data.roster[s.id]?.counts;
  // 第十六批：停練的場次留著，灰色只寫「停練」
  return el('button',{type:'button',class:'slot-button'+(s.id===slot?' selected':'')+(s.status==='取消'?' is-stopped':''),
   'aria-pressed':String(s.id===slot),click:()=>{slot=s.id;render()}},
   el('span',{text:s.slot}),
   s.status==='取消'?el('small',{class:'slot-count',text:'停練'}):
   c?el('small',{class:'slot-count',text:'出席 '+((c.attend||0)+(c.trial||0))+' 人'}):null)})):null;
 slotRow?.classList.add('roster-slots');
 const root=embedded?div('training-roster-body'):sec(title,dateButtons(!staff),slotRow);
 const session=embeddedSession||current();
 const record=data.roster[session?.id];
 if(!session)return root;
 if(session.status==='取消'){root.append(stopSessionCard(session));return root}
 const {item,note:sessionNote}=trainingContent(session);
 if(!embedded)root.append(div('roster-session',item?trainingItemLine(item):null,
  session.time?registrationIconLine('🕒',session.time,'training-time'):null));
 if(!record){
  root.append(txt('目前沒有可顯示的登記名單','muted'));
  return root;
 }
 if(sessionNote&&!embedded)root.append(el('p',{class:'muted training-note training-icon-line'},el('span',{class:'line-icon','aria-hidden':'true',text:'📢'}),txt(sessionNote)));
 const counts=record.counts;
 const total=counts.attend+counts.leave+counts.pending;
 const countLabel=(label,key)=>label+(key?' '+counts[key]+' 人':data.admin?' '+total+' 人':'');
 // 第十一批：一般成員不再顯示上方人數小標籤，人數只在下面分組標題出現一次
 root.append(el('h3',{text:embedded?'登記回覆（非現場點名）':'事前登記'}));
 if(staff)root.append(el('div',{class:'roster-filter-grid',role:'group','aria-label':'篩選事前登記'},
    ...rosterFilters.map(([value,label,key])=>el('button',{
     type:'button',class:value===selectedFilter?'selected':'','aria-pressed':String(value===selectedFilter),
     click:()=>{
      if(embeddedSession){const next=roster(true,session,value);root.replaceWith(next);next.querySelector('.roster-filter-grid button[aria-pressed="true"]')?.focus({preventScroll:true});return}
      rosterFilter=value;
      render();
      document.querySelector('.roster-filter-grid button[aria-pressed="true"]')?.focus({preventScroll:true});
     }
    },value?dotFor(value):null,countLabel(label,key)))));
 if(staff){
  const waiting=record.list.filter(p=>p.category!=='臨時試訓'&&(p.status||'尚未登記')==='尚未登記');
  const copyNote=el('p',{class:'muted',role:'status'});
  const unregisteredText=()=>{
   const deadline=new Date(new Date(session.date.replaceAll('/','-')+'T00:00:00+08:00').getTime()-7200000)
    .toLocaleString('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
   return session.date.slice(5)+' '+session.slot+'訓練，還沒登記的有 '+waiting.length+' 位：\n'+
    waiting.map(p=>(p.number?p.number+' ':'')+p.name).join('、')+
    '\n請在 '+deadline+' 前到 LINE 選單「訓練」回覆出席或請假，謝謝！';
  };
  if(waiting.length)root.append(div('roster-copy',btn('📋 複製未登記名單（'+waiting.length+' 人）',async()=>{
   const text=unregisteredText();
   try{await navigator.clipboard.writeText(text);copyNote.textContent='已複製，可以直接貼到 LINE 群組。'}
   catch{const box=el('textarea',{class:'roster-copy-text',readonly:''});box.value=text;
    copyNote.replaceChildren('無法自動複製，請長按下面文字複製：',box);box.select()}
  },'full'),lineShareLink(unregisteredText()),copyNote));
 }
 if(record.counts.trial)root.append(el('p',{class:'muted',text:'另有 '+record.counts.trial+' 位試訓球員登記出席'}));
 const actual=rosterCheckIn?.id===session.id?new Map(rosterCheckIn.records.map(p=>[p.id,p.actual])):null;
 const list=record.list.filter(p=>!selectedFilter||
  (p.category!=='臨時試訓'&&(p.status||'尚未登記')===selectedFilter));
 if(!list.length)root.append(el('p',{class:'muted',text:selectedFilter?'此場次沒有符合篩選的球員':'目前沒有可顯示的球員'}));
 const renderPlayers=(entries,headingTag)=>{
  for(const category of ['正式球員','合訓球員','臨時試訓']){
   const players=entries.filter(p=>catName(p.category)===category);
   if(!players.length)continue;
   const group=el('details',{class:'roster-group',open:''},
    el('summary',{class:'roster-category'},category+' '+players.length+' 人'));
   root.append(group);
   for(const p of players){
    const status=p.status||'尚未登記';
    const badge=statePill(status,p.late&&status==='請假'?'臨時請假':rosterFilters.find(([value])=>value===status)?.[1]||status);
    group.append(div('roster',txt(p.number||'—','number'),
     div('',txt(p.name),el('div',{class:'muted',text:p.group})),
     div('roster-player-status',badge,staff&&actual?
      txt('點名 '+(actual.get(p.id)||'未點名'),'muted'):null)));
   }
  }
 };
 if(!selectedFilter){
  for(const [value,label] of [rosterFilters[1],rosterFilters[2],rosterFilters[3]]){
   const members=list.filter(p=>(p.status||'尚未登記')===value);
   if(!members.length)continue;
   root.append(el('h3',{class:'roster-status-heading'},dotFor(value),label+' '+members.length+' 人'));
   renderPlayers(members,'h4');
  }
  const other=list.filter(p=>p.status&&!rosterFilters.some(([value])=>value===p.status));
  if(other.length){
   root.append(el('h3',{class:'roster-status-heading',text:'其他登記狀態'}));
   renderPlayers(other,'h4');
  }
 }else renderPlayers(list,'h3');
 const checkIn=staff&&!embeddedSession?rosterCheckInSection(session):null;
 if(checkIn)root.append(checkIn);
 return root;
}

const attendanceChoices=['實到','遲到','請假','缺席'];

function staffAttendance(manage=false){
 const title=manage?'點名管理':'教練點名';
 const choices=data.sessions.map(s=>[s.id,s.date+' '+s.slot]);
 const selected=dropdown('選擇場次',choices,slot);
 const content=div('');
 const loadButton=btn('載入本場名單',load,'primary full checkin-load');
 const selectInput=selected.node.querySelector('select');
 const root=sec(title,el('p',{class:'module-help',text:manage?'管理員確認實際到場後，才依本場規則記費用。':'請記錄現場實到、遲到及未到的情況，再儲存草稿交管理員確認。'}),selected.node,loadButton,content);
 root.classList.add('staff-attendance');
 function lockControls(locked){
  loadButton.disabled=locked;
  selectInput.disabled=locked;
 }
 if(!choices.length){
  loadButton.disabled=true;
  content.append(txt('目前沒有場次','muted'));
  return root;
 }
 function load(){
  const sid=selected.get();
  const session=data.sessions.find(s=>s.id===sid);
  return run(async()=>{
   msg('');
   lockControls(true);
   content.replaceChildren(el('p',{class:'muted',role:'status',text:'正在載入場次名單…'}));
   try{
    if(!session)throw Error('請先選擇場次');
    if(session.status==='取消'){
     content.replaceChildren(stopSessionCard(session));
     return;
    }
    const result=await api('attendanceView',{sessionId:sid,includeProgress:true});
    if(root.isConnected&&selected.get()===sid)showSession(session,result);
   }catch(error){
    if(root.isConnected)content.replaceChildren(el('p',{class:'muted',role:'alert',
     text:'載入名單失敗：'+error.message+'。可重新載入。'}));
   }finally{lockControls(false)}
  });
 }
 function showSession(session,{records,finalized,started,startTime,billing,canConfirm}){
  records=records||[];
  const start=attendanceStart(session);
  const hasStarted=started??start.started;
  const time=startTime??start.time;
  const changes=new Map();
  const statusOf=p=>changes.get(p.id)||p.actual;
  const pending=()=>records.reduce((n,p)=>n+Number(!statusOf(p)),0);
  const summary=div('');
  const progress=el('p',{role:'status'});
  const list=div('');
  const search=manage?el('input',{type:'search',placeholder:'搜尋球員姓名或背號','aria-label':'搜尋球員姓名或背號',
   input:()=>drawPlayers()}):null;
  records=[...records].sort((a,b)=>(plannedOrder[a.planned||'尚未登記']??3)-(plannedOrder[b.planned||'尚未登記']??3));
  const expired=todayTaipei()>session.date;
  const confirms=canConfirm===true;
  const canEdit=hasStarted&&!expired&&(confirms||!finalized);
  const picked=new Set();
  const rule=billing||session.billing;
  const billLabel=({regular:'例行訓練・依原繳費方式',free:'加開・本場免費',single:'加開・單次收費',series:'加開・系列課程／按堂不另收',unset:'收費未設定'})[rule?.kind]||'收費規則尚未載入';
  const billLine=rule?.kind==='single'?billLabel+'・'+(rule.amount==null?'金額待定':rule.amount+' 元'):billLabel;
  let onlyAbsent=false;
  const pendingToggle=el('button',{type:'button',class:'checkin-filter','aria-pressed':'false',text:'○ 只看缺席',
   click:()=>{onlyAbsent=!onlyAbsent;pendingToggle.setAttribute('aria-pressed',String(onlyAbsent));
    pendingToggle.textContent=(onlyAbsent?'● ':'○ ')+'只看缺席';
    pendingToggle.classList.toggle('selected',onlyAbsent);drawPlayers()}});
  const fillAll=canEdit?btn('勾選的球員標為實到',()=>{
   for(const p of records)if(picked.has(p.id)){if(p.actual==='實到')changes.delete(p.id);else changes.set(p.id,'實到')}
   picked.clear();drawPlayers();updateProgress();
  },'checkin-fill full',true):null;
  const fillHelp=canEdit?el('p',{class:'module-help',text:'只勾選現場確實已到的人；事前回覆只供參考，不會自動算實到或缺席。'}):null;
  const save=btn(finalized?'確認點名修正':'儲存點名草稿',()=>commit(finalized?'confirm':'draft'),'primary full',true);
  const confirm=canEdit&&confirms&&!finalized?btn('確認本場點名',()=>commit('confirm'),'primary full',true):null;
  function updateProgress(){
   const left=pending();
   progress.textContent=!records.length?'本場沒有應點球員':expired&&hasStarted?(finalized?'本場點名已確認，已過訓練當天，不能再修改':'已過訓練當天，點名已鎖定'):!hasStarted
    ?(time?'本場 '+time+' 開始，目前可查看名單，開訓後可儲存點名。':'本場未設定有效開始時間，目前可查看名單。')
    :finalized?'本場點名已確認':left?'還有 '+left+' 人待點名':(confirms?'本場已點齊，請確認本場點名':'本場已點齊，請儲存草稿給管理員確認');
   if(hasStarted&&records.length)summary.replaceChildren(rosterCheckInSummary(records.map(p=>({actual:statusOf(p)}))));
   save.disabled=!changes.size;
   if(fillAll)fillAll.disabled=!picked.size;
   if(confirm)confirm.disabled=left>0||!records.length;
  }
  function drawPlayers(){
   const query=search?.value.trim().toLowerCase()||'';
   const matches=records.filter(p=>(!onlyAbsent||statusOf(p)==='缺席')&&(!query||String(p.name).toLowerCase().includes(query)||String(p.number||'').includes(query)));
   list.replaceChildren(...matches.map(p=>{
    const buttons=attendanceChoices.map((status,i)=>el('button',{type:'button',text:status,disabled:!canEdit,
     class:statusOf(p)===status?'selected':'','aria-pressed':String(statusOf(p)===status),
     click:()=>{
      if(status===p.actual)changes.delete(p.id);else changes.set(p.id,status);
      buttons.forEach((b,j)=>{b.className=j===i?'selected':'';b.setAttribute('aria-pressed',String(j===i))});
      updateProgress();
     }}));
    const check=el('input',{type:'checkbox',checked:picked.has(p.id),change:e=>{
     if(e.target.checked)picked.add(p.id);else picked.delete(p.id);updateProgress();
    }});check.checked=picked.has(p.id);
    const name=(p.number?p.number+' ':'')+p.name;
    const fees=finalized?(p.fees||[]).map(f=>div('checkin-fee',txt(f.label,'pill'),
     f.id?btn('確認收款',()=>run(async()=>{
      const method=window.prompt('已收到 '+name+' 的這筆費用？請輸入：現金／轉帳／其他','');
      if(method==null)return;
      if(!['現金','轉帳','其他'].includes(method.trim()))throw Error('請填現金、轉帳或其他');
      await api('feePay',{id:f.id,paid:true,method:method.trim()});
      const updated=await api('attendanceView',{sessionId:session.id,includeProgress:true});
      if(root.isConnected&&selected.get()===session.id)showSession(session,updated);
      msg('已確認收款');
     }),''):null)):[]; 
    return div('card'+(statusOf(p)?'':' checkin-pending'),canEdit?el('label',{class:'pick-row'},check,el('strong',{text:name})):el('strong',{text:name}),
     el('span',{class:'checkin-planned'},dotFor(p.planned||'尚未登記'),'事前：'+(p.planned==='尚未登記'||!p.planned?'未登記':p.planned)),
     hasStarted?grid(4,...buttons):null,...fees);
   }));
   if(records.length&&!matches.length)list.append(txt(onlyAbsent?'目前沒有缺席的人 ✓':'沒有符合的球員','muted'));
  }
  function commit(mode){
   return run(async()=>{
    const items=records.filter(p=>mode==='confirm'||changes.has(p.id))
     .map(p=>({id:p.id,status:statusOf(p),previous:p.actual||''}));
    if(!canEdit||(!items.length&&mode!=='confirm'))return;
    if(mode==='confirm'&&(!confirms||pending()||!records.length))return;
    if(mode==='confirm'&&!window.confirm('確認本場點名？只有確認後，才會依本場規則記費。'))return;
    lockControls(true);
    content.inert=true;
    try{
     const saved=await api('attendanceSave',{sessionId:session.id,mode,items});
     rosterCheckIn=null;
     const updated=await api('attendanceView',{sessionId:session.id,includeProgress:true});
     if(root.isConnected&&selected.get()===session.id){
      showSession(session,updated);
      msg(saved?.paidNeedsReview?'點名已確認；有已繳費用，請財務核對':saved?.feePending?'點名已確認，費用尚未入帳，請通知財務核對':mode==='confirm'?'本場點名已確認':'已儲存點名草稿',!!(saved?.feePending||saved?.paidNeedsReview));
     }
    }finally{content.inert=false;lockControls(false)}
   });
  }
  updateProgress();
  drawPlayers();
  content.replaceChildren(sec('出缺狀況',txt(session.date+' '+session.slot),txt((session.type||'訓練')+'｜'+billLine),progress,summary,
   hasStarted&&records.length?div('checkin-tools',pendingToggle,fillAll):null,fillHelp,search,list,
   canEdit?save:null,confirm));
 }
 selected.node.addEventListener('change',load);
 if(manage&&slot&&selected.get()===slot)queueMicrotask(()=>{if(root.isConnected)load()});
 return root;
}

function previewAttendance(action,p,demo,record){
 const records=record.list.map(x=>({...x,planned:x.status||'尚未登記',actual:x.actual||''}));
 const {started,time:startTime}=attendanceStart(demo.sessions.find(s=>s.id===p.sessionId));
 if(action==='attendanceView')return p.includeProgress?{records,finalized:!!record.finalized,started,startTime}:records;
 if(!started)throw Error('尚未開始訓練，無法儲存點名');
 if(record.finalized&&!demo.admin)throw Error('本場已確認，請由管理員修正');
 if(p.mode==='confirm'&&!demo.admin&&!demo.coach)throw Error('僅教練或管理員可以確認本場點名');
 const items=new Map(p.items.map(x=>[x.id,x.status]));
 if(p.mode==='confirm'&&!records.every(x=>items.has(x.id)||x.actual))throw Error('請先完成全部球員點名');
 record.list.forEach(x=>{if(items.has(x.id))x.actual=items.get(x.id)});
 if(p.mode==='confirm')record.finalized=true;
 return true;
}
