/* ==========================================================================
   SPARTANS — 2027 寒假菁英營獨立報名頁（camp/）
   報名試算與訊息產生邏輯同官網 app.js 第 9 段；另加 LINE 內建瀏覽器的複製備援。
   ========================================================================== */

function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
    return navigator.clipboard.writeText(text).catch(() => legacyCopy(text));
  }
  return legacyCopy(text);
}

function legacyCopy(text) {
  return new Promise((resolve, reject) => {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
    document.body.removeChild(ta);
    ok ? resolve() : reject(new Error('copy failed'));
  });
}

document.addEventListener('DOMContentLoaded', () => {
  // 9. 2027 Winter Elite Camp Interactive Fee Calculator & Registration Generator
  const campForm = document.getElementById('campForm');
  const campSessionEl = document.getElementById('campSession');
  const campRoleEl = document.getElementById('campRole');
  const campStayEl = document.getElementById('campStayDays');
  const campJerseyEl = document.getElementById('campJerseyQty');
  const campTotalPriceEl = document.getElementById('campTotalPrice');
  const campTotalBreakdownEl = document.getElementById('campTotalBreakdown');
  const campFormResult = document.getElementById('campFormResult');
  const campGeneratedMsg = document.getElementById('campGeneratedMsg');
  const copyCampMsgBtn = document.getElementById('copyCampMsgBtn');

  if (campForm && campSessionEl && campRoleEl && campStayEl && campJerseyEl) {
    const CAMP_PRICES = {
      junior: { short: '國中菁英組', label: '國中菁英組（2027/1/21－1/23，共三天）', player: 5500, goalie: 3500 },
      senior: { short: '高中暨公開菁英組', label: '高中暨公開菁英組（2027/1/26－1/29，共四天）', player: 6700, goalie: 4500 }
    };
    const STAY_PER_DAY = 1200;
    const JERSEY_UNIT = 1000;

    function calcCampTotal() {
      const sessionInfo = CAMP_PRICES[campSessionEl.value] || CAMP_PRICES.junior;
      const isGoalie = campRoleEl.value === 'goalie';
      const baseFee = isGoalie ? sessionInfo.goalie : sessionInfo.player;
      const roleLabel = isGoalie ? '守門員' : '球員';
      const stayDays = Math.max(0, parseInt(campStayEl.value, 10) || 0);
      const jerseyQty = Math.max(0, parseInt(campJerseyEl.value, 10) || 0);
      const stayFee = stayDays * STAY_PER_DAY;
      const jerseyFee = jerseyQty * JERSEY_UNIT;
      const total = baseFee + stayFee + jerseyFee;

      const parts = [`${sessionInfo.short} ${roleLabel} NT$${baseFee.toLocaleString()}`];
      if (stayDays > 0) parts.push(`住宿交通 ${stayDays} 日 NT$${stayFee.toLocaleString()}`);
      if (jerseyQty > 0) parts.push(`專屬球衣 ${jerseyQty} 件 NT$${jerseyFee.toLocaleString()}`);

      if (campTotalPriceEl) campTotalPriceEl.textContent = `NT$${total.toLocaleString()}`;
      if (campTotalBreakdownEl) campTotalBreakdownEl.textContent = parts.join(' ＋ ');

      return { sessionInfo, roleLabel, baseFee, stayDays, stayFee, jerseyQty, jerseyFee, total };
    }

    [campSessionEl, campRoleEl, campStayEl, campJerseyEl].forEach(el => {
      el.addEventListener('change', calcCampTotal);
    });
    calcCampTotal();

    document.querySelectorAll('[data-select-session]').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetSession = btn.getAttribute('data-select-session');
        if (CAMP_PRICES[targetSession]) {
          campSessionEl.value = targetSession;
          calcCampTotal();
        }
        const registerBox = document.getElementById('campRegisterBox');
        if (registerBox) {
          registerBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        const nameInput = document.getElementById('campPlayerName');
        if (nameInput) {
          setTimeout(() => nameInput.focus(), 450);
        }
      });
    });

    // 報名資料送到 Google 表單（回應存進 Google 試算表「2027 寒假菁英營報名資料」）
    const GFORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSeXLqC9lvqTcSp16T3iZ2xlTfHSHHRIqt4SIz3ozo4uDRRCNw/formResponse';
    const GFORM_FIELDS = {
      playerName: 'entry.1234077472',
      contact: 'entry.1959109945',
      session: 'entry.1128790365',
      role: 'entry.2076802620',
      stay: 'entry.495396837',
      jersey: 'entry.2093392959',
      notes: 'entry.1388543045',
      total: 'entry.517137667',
      email: 'entry.1235031705',
      lineId: 'entry.1131811026'
    };
    const campSubmitBtn = document.getElementById('campSubmitBtn');
    const campResultTitle = document.getElementById('campResultTitle');
    const campResultHint = document.getElementById('campResultHint');
    const campResultActions = document.getElementById('campResultActions');
    let campSubmitting = false;

    function submitToGoogleForm(data) {
      const body = new URLSearchParams();
      Object.keys(GFORM_FIELDS).forEach(k => body.append(GFORM_FIELDS[k], data[k] || ''));
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 15000) : null;
      return fetch(GFORM_URL, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: body.toString(),
        signal: ctrl ? ctrl.signal : undefined
      }).finally(() => { if (timer) clearTimeout(timer); });
    }

    campForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (campSubmitting) return;
      const playerName = document.getElementById('campPlayerName').value.trim();
      const contact = document.getElementById('campContact').value.trim();
      const email = document.getElementById('campEmail').value.trim();
      const lineId = document.getElementById('campLineId').value.trim();
      const notes = document.getElementById('campNotes').value.trim();
      const summary = calcCampTotal();

      const stayText = summary.stayDays > 0 ? `${summary.stayDays} 日（+NT$${summary.stayFee.toLocaleString()}）` : '不需要';
      const jerseyText = summary.jerseyQty > 0 ? `${summary.jerseyQty} 件（+NT$${summary.jerseyFee.toLocaleString()}）` : '不加購';
      const totalText = `NT$${summary.total.toLocaleString()}`;

      const lines = [
        '您好！我要報名【2027 SPARTANS ELITE HOCKEY CAMP 斯巴達第二屆寒假菁英競技訓練營】：',
        `• 球員姓名：${playerName}`,
        `• 聯絡資訊／所屬球隊：${contact}`,
        `• 聯絡 Email：${email}`,
        `• 上課學員 LINE ID：${lineId}`,
        `• 報名梯次：${summary.sessionInfo.label}`,
        `• 報名身分：${summary.roleLabel}（含每日午餐，NT$${summary.baseFee.toLocaleString()}）`,
        `• 外縣市住宿及交通：${stayText}`,
        `• 專屬球衣加購：${jerseyText}`,
        `• 預估總費用：${totalText}`
      ];
      if (notes) lines.push(`• 備註：${notes}`);
      lines.push('再麻煩小編協助確認名額與匯款資訊，謝謝！');
      const msgText = lines.join('\n');

      campSubmitting = true;
      const btnLabel = campSubmitBtn ? campSubmitBtn.textContent : '';
      if (campSubmitBtn) { campSubmitBtn.disabled = true; campSubmitBtn.textContent = '報名資料送出中…'; }

      submitToGoogleForm({
        playerName,
        contact,
        email,
        lineId,
        session: summary.sessionInfo.label,
        role: `${summary.roleLabel}（NT$${summary.baseFee.toLocaleString()}）`,
        stay: stayText,
        jersey: jerseyText,
        notes,
        total: totalText
      }).then(() => {
        campFormResult.classList.remove('is-error');
        if (campResultTitle) campResultTitle.textContent = '✅ 報名資料已送出！';
        if (campResultHint) campResultHint.textContent = '小編收到後會盡快與您聯繫確認名額與匯款資訊。以下是您的報名內容，可以截圖或複製留存：';
        if (campResultActions) campResultActions.style.display = 'flex';
        campForm.reset();
        calcCampTotal();
      }).catch(() => {
        campFormResult.classList.add('is-error');
        if (campResultActions) campResultActions.style.display = 'none';
        if (campResultTitle) campResultTitle.textContent = '⚠️ 報名資料沒有送出成功';
        if (campResultHint) campResultHint.textContent = '可能是網路不穩，請確認網路後再按一次「送出報名」。以下是您這次填寫的內容：';
      }).finally(() => {
        campSubmitting = false;
        if (campSubmitBtn) { campSubmitBtn.disabled = false; campSubmitBtn.textContent = btnLabel; }
        campGeneratedMsg.textContent = msgText;
        campFormResult.classList.add('show');
        campFormResult.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    if (copyCampMsgBtn) {
      copyCampMsgBtn.addEventListener('click', () => {
        const text = campGeneratedMsg.textContent;
        if (!text) return;
        copyText(text).then(() => {
          copyCampMsgBtn.textContent = '✅ 複製成功！';
          setTimeout(() => { copyCampMsgBtn.textContent = '📋 複製報名內容'; }, 2400);
        }).catch(() => {
          copyCampMsgBtn.textContent = '請長按上方訊息複製';
          setTimeout(() => { copyCampMsgBtn.textContent = '📋 複製報名內容'; }, 2800);
        });
      });
    }
  }
});
