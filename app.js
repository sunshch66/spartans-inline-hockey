/* ==========================================================================
   SPARTANS INLINE HOCKEY — Interactive Behavior
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  // 從 LINE 球隊服務點進來時，直接捲到指定段落（等圖片載入完再對一次位置）
  const section = new URLSearchParams(location.search).get('section') || location.hash.slice(1);
  if (section && /^[a-z-]+$/.test(section)) {
    const jump = () => document.getElementById(section)?.scrollIntoView({ block: 'start' });
    jump();
    window.addEventListener('load', jump);
    setTimeout(jump, 800);
  }

  // 1. Navbar scroll state & mobile toggle
  const navbar = document.getElementById('navbar');
  const navToggle = document.getElementById('navToggle');
  const navLinks = document.getElementById('navLinks');

  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 40);
  }, { passive: true });

  navToggle.addEventListener('click', () => {
    const isOpen = navLinks.classList.toggle('mobile-open');
    navToggle.textContent = isOpen ? '✕' : '☰';
  });

  navLinks.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      navLinks.classList.remove('mobile-open');
      navToggle.textContent = '☰';
    });
  });

  // 2. Scroll Reveal Animation
  const reveals = document.querySelectorAll('.reveal');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });

  reveals.forEach(el => observer.observe(el));

  // 3. SPARTANS 8 Spirit Interactive Cards
  const spiritCards = document.querySelectorAll('.spirit-card');
  spiritCards.forEach(card => {
    card.addEventListener('click', () => {
      const alreadyActive = card.classList.contains('active');
      spiritCards.forEach(c => c.classList.remove('active'));
      if (!alreadyActive) {
        card.classList.add('active');
      }
    });
  });

  // 4. Gallery Category Filter
  const filterBtns = document.querySelectorAll('.filter-btn');
  const galleryItems = document.querySelectorAll('.gallery-item');

  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const filter = btn.dataset.filter;

      galleryItems.forEach(item => {
        const match = filter === 'all' || item.dataset.cat === filter;
        item.classList.toggle('hidden', !match);
      });
    });
  });

  // 5. Lightbox Modal for Gallery & Arena Photos
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxCaption = document.getElementById('lightboxCaption');
  const lightboxClose = document.getElementById('lightboxClose');
  const lightboxPrev = document.getElementById('lightboxPrev');
  const lightboxNext = document.getElementById('lightboxNext');

  let lightboxList = [];
  let currentIndex = 0;

  function openLightbox(list, index) {
    lightboxList = list;
    currentIndex = index;
    updateLightbox();
    lightbox.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function updateLightbox() {
    const item = lightboxList[currentIndex];
    if (!item) return;
    lightboxImg.src = item.src;
    lightboxImg.alt = item.caption;
    lightboxCaption.textContent = item.caption;
  }

  function closeLightbox() {
    lightbox.classList.remove('open');
    document.body.style.overflow = '';
  }

  document.querySelectorAll('[data-lightbox-src]').forEach(el => {
    el.addEventListener('click', () => {
      const visibleEls = Array.from(document.querySelectorAll('[data-lightbox-src]'))
        .filter(node => !node.classList.contains('hidden'));
      const list = visibleEls.map(node => ({
        src: node.dataset.lightboxSrc,
        caption: node.dataset.lightboxCaption || ''
      }));
      const idx = visibleEls.indexOf(el);
      openLightbox(list, Math.max(0, idx));
    });
  });

  lightboxClose.addEventListener('click', closeLightbox);
  lightboxPrev.addEventListener('click', () => {
    currentIndex = (currentIndex - 1 + lightboxList.length) % lightboxList.length;
    updateLightbox();
  });
  lightboxNext.addEventListener('click', () => {
    currentIndex = (currentIndex + 1) % lightboxList.length;
    updateLightbox();
  });

  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });

  document.addEventListener('keydown', (e) => {
    if (!lightbox.classList.contains('open')) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') lightboxPrev.click();
    if (e.key === 'ArrowRight') lightboxNext.click();
  });

  // 6. FAQ Accordion
  const faqItems = document.querySelectorAll('.faq-item');
  faqItems.forEach(item => {
    const btn = item.querySelector('.faq-q');
    const panel = item.querySelector('.faq-a');
    if (item.classList.contains('open')) {
      panel.style.maxHeight = panel.scrollHeight + 'px';
    }
    btn.addEventListener('click', () => {
      const isOpen = item.classList.contains('open');
      faqItems.forEach(other => {
        other.classList.remove('open');
        other.querySelector('.faq-a').style.maxHeight = null;
      });
      if (!isOpen) {
        item.classList.add('open');
        panel.style.maxHeight = panel.scrollHeight + 'px';
      }
    });
  });

  // 7. Interactive Free Trial Booking Form
  const trialForm = document.getElementById('trialForm');
  const formResult = document.getElementById('formResult');
  const generatedMsg = document.getElementById('generatedMsg');
  const copyMsgBtn = document.getElementById('copyMsgBtn');

  trialForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const parentName = document.getElementById('parentName').value.trim();
    const studentGrade = document.getElementById('studentGrade').value;
    const experience = document.getElementById('experience').value;
    const preferDay = document.getElementById('preferDay').value;
    const notes = document.getElementById('notes').value.trim();

    const lines = [
      '您好！我想預約【斯巴達曲棍球隊】週六日免費體驗：',
      `• 聯絡人：${parentName}`,
      `• 孩子階段：${studentGrade}`,
      `• 目前經驗：${experience}`,
      `• 希望時段：${preferDay}`,
    ];
    if (notes) lines.push(`• 備註：${notes}`);
    lines.push('再麻煩小編協助安排體驗場次，謝謝！');

    const msgText = lines.join('\n');
    generatedMsg.textContent = msgText;
    formResult.classList.add('show');

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(msgText).then(() => {
        copyMsgBtn.textContent = '✅ 已自動複製訊息！';
        setTimeout(() => { copyMsgBtn.textContent = '📋 複製訊息'; }, 2800);
      }).catch(() => {});
    }
  });

  copyMsgBtn.addEventListener('click', () => {
    const text = generatedMsg.textContent;
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
      copyMsgBtn.textContent = '✅ 複製成功！';
      setTimeout(() => { copyMsgBtn.textContent = '📋 複製訊息'; }, 2400);
    });
  });

  // 8. Background Music (Moderate Volume, Autoplay on First Interaction, Auto-Pause During Video)
  const bgmAudio = document.getElementById('bgmAudio');
  const bgmToggle = document.getElementById('bgmToggle');
  const bgmLabel = document.getElementById('bgmLabel');

  if (bgmAudio && bgmToggle) {
    bgmAudio.volume = 0.04; // Gentle, subtle ambient background volume
    let userPaused = false;
    let pausedByVideo = false;

    function syncBgmUI() {
      const isPlaying = !bgmAudio.paused;
      bgmToggle.classList.toggle('playing', isPlaying);
      bgmLabel.textContent = isPlaying ? '背景音樂播放中' : '開啟背景音樂';
    }

    function tryPlayBgm() {
      if (userPaused || !bgmAudio.paused) return;
      bgmAudio.play().then(syncBgmUI).catch(() => {
        syncBgmUI();
      });
    }

    // Attempt autoplay on load
    tryPlayBgm();

    // Fallback: start smoothly on the user's very first click/tap anywhere
    const unlockEvents = ['click', 'touchstart', 'keydown'];
    function unlockAudio(e) {
      if (e.target && e.target.closest && e.target.closest('#bgmToggle')) return;
      if (e.target && e.target.tagName === 'VIDEO') return;
      tryPlayBgm();
      unlockEvents.forEach(ev => document.removeEventListener(ev, unlockAudio));
    }
    unlockEvents.forEach(ev => document.addEventListener(ev, unlockAudio, { passive: true }));

    // Manual toggle button
    bgmToggle.addEventListener('click', () => {
      if (bgmAudio.paused) {
        userPaused = false;
        pausedByVideo = false;
        bgmAudio.play().then(syncBgmUI).catch(() => {});
      } else {
        userPaused = true;
        bgmAudio.pause();
        syncBgmUI();
      }
    });

    // Auto-pause BGM when any video starts playing, resume when video stops
    document.querySelectorAll('video').forEach(vid => {
      vid.addEventListener('play', () => {
        if (!bgmAudio.paused) {
          pausedByVideo = true;
          bgmAudio.pause();
          syncBgmUI();
        }
      });
      const resumeIfNeeded = () => {
        if (pausedByVideo && !userPaused) {
          pausedByVideo = false;
          bgmAudio.play().then(syncBgmUI).catch(() => {});
        }
      };
      vid.addEventListener('pause', resumeIfNeeded);
      vid.addEventListener('ended', resumeIfNeeded);
    });

    // Also pause BGM while the embedded YouTube video is playing
    const ytFrame = document.getElementById('ytPresidentCup');
    if (ytFrame) {
      const subscribe = () => {
        try {
          ytFrame.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'ytPresidentCup' }), '*');
        } catch (_) {}
      };
      ytFrame.addEventListener('load', subscribe);
      window.addEventListener('message', (e) => {
        if (typeof e.origin !== 'string' || !e.origin.includes('youtube')) return;
        let data;
        try { data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (_) { return; }
        const state = data && data.info && typeof data.info.playerState === 'number' ? data.info.playerState : null;
        if (state === null) return;
        if (state === 1 && !bgmAudio.paused) {
          pausedByVideo = true;
          bgmAudio.pause();
          syncBgmUI();
        } else if ((state === 0 || state === 2) && pausedByVideo && !userPaused) {
          pausedByVideo = false;
          bgmAudio.play().then(syncBgmUI).catch(() => {});
        }
      });
    }
  }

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

// 寒假營報名：複製報名內容（含 LINE 內建瀏覽器備援）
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
