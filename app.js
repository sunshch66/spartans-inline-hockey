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
});
