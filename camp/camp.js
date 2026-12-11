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
      senior: { short: '高中暨公開菁英組', label: '高中暨公開菁英組（2027/1/24－1/27，共四天）', player: 6700, goalie: 4500 }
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

    campForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const playerName = document.getElementById('campPlayerName').value.trim();
      const contact = document.getElementById('campContact').value.trim();
      const notes = document.getElementById('campNotes').value.trim();
      const summary = calcCampTotal();

      const lines = [
        '您好！我要報名【2027 SPARTANS ELITE HOCKEY CAMP 斯巴達第二屆寒假菁英競技訓練營】：',
        `• 球員姓名：${playerName}`,
        `• 聯絡資訊／所屬球隊：${contact}`,
        `• 報名梯次：${summary.sessionInfo.label}`,
        `• 報名身分：${summary.roleLabel}（含每日午餐，NT$${summary.baseFee.toLocaleString()}）`,
        `• 外縣市住宿及交通：${summary.stayDays > 0 ? `${summary.stayDays} 日（+NT$${summary.stayFee.toLocaleString()}）` : '不需要'}`,
        `• 專屬球衣加購：${summary.jerseyQty > 0 ? `${summary.jerseyQty} 件（+NT$${summary.jerseyFee.toLocaleString()}）` : '不加購'}`,
        `• 預估總費用：NT$${summary.total.toLocaleString()}`
      ];
      if (notes) lines.push(`• 備註：${notes}`);
      lines.push('再麻煩小編協助確認名額與匯款資訊，謝謝！');

      const msgText = lines.join('\n');
      campGeneratedMsg.textContent = msgText;
      campFormResult.classList.add('show');

      campFormResult.scrollIntoView({ behavior: 'smooth', block: 'start' });

      copyText(msgText).then(() => {
        copyCampMsgBtn.textContent = '✅ 已自動複製報名訊息！';
        setTimeout(() => { copyCampMsgBtn.textContent = '📋 複製報名訊息'; }, 2800);
      }).catch(() => {});
    });

    if (copyCampMsgBtn) {
      copyCampMsgBtn.addEventListener('click', () => {
        const text = campGeneratedMsg.textContent;
        if (!text) return;
        copyText(text).then(() => {
          copyCampMsgBtn.textContent = '✅ 複製成功！';
          setTimeout(() => { copyCampMsgBtn.textContent = '📋 複製報名訊息'; }, 2400);
        }).catch(() => {
          copyCampMsgBtn.textContent = '請長按上方訊息複製';
          setTimeout(() => { copyCampMsgBtn.textContent = '📋 複製報名訊息'; }, 2800);
        });
      });
    }
  }
});
