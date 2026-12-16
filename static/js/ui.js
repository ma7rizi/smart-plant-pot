// Shared helpers for every page: DOM shortcuts, safe text, icons, requests, toasts,
// modals, theme and motion settings, seasonal themes and the confetti burst.
(function () {
  const { t } = I18N;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  // Every piece of user or AI text goes into the page through esc() or textContent, never raw innerHTML.
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function api(url, body, method) {
    const opts = body === undefined && !method ? {} : { method: method || 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) };
    const res = await fetch(url, opts);
    let data = {};
    try { data = await res.json(); } catch (err) { }
    if (!res.ok) { const e = new Error(data.error || t('err.generic')); e.status = res.status; e.data = data; throw e; }
    return data;
  }
  const post = (url, body) => api(url, body || {});

  const ICONS = {
    drop: 'M12 3s6 6.2 6 11a6 6 0 0 1-12 0c0-4.8 6-11 6-11z',
    thermo: 'M10 14.5V5a2 2 0 1 1 4 0v9.5a4 4 0 1 1-4 0z',
    sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
    moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
    cloud: 'M7 18a4 4 0 0 1-.5-7.97A6 6 0 0 1 18 9.5a4.25 4.25 0 0 1-.75 8.5H7z',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    warn: 'M12 4l9 16H3L12 4zM12 10v4.5M12 17.4v.1',
    alert: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5v5.5M12 16.4v.1',
    info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5.5M12 7.6v.1',
    bell: 'M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15L6 16zM10 20.5a2 2 0 0 0 4 0',
    chart: 'M4 19h16M7 15l3.5-4 3 2.5L18 8',
    shield: 'M12 3l7 3v5.5c0 4.3-3 7.9-7 9.5-4-1.6-7-5.2-7-9.5V6l7-3z',
    sliders: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM10 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
    wifi: 'M3 9.5a13 13 0 0 1 18 0M6 13a8.5 8.5 0 0 1 12 0M9 16.5a4 4 0 0 1 6 0M12 19.5v.1',
    leaf: 'M5 19C5 11 10 6 19 5c0 9-4 14-11 14H5zM5 19c2-4 5-7 9-9',
    chip: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4',
    server: 'M4 5h16v6H4zM4 13h16v6H4zM7.5 8v.1M7.5 16v.1',
    db: 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3zM5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3',
    screen: 'M3 5h18v11H3zM9 20h6M12 16v4',
    mail: 'M3.5 6h17v12h-17zM3.5 7l8.5 6 8.5-6',
    chat: 'M4 5h16v11H9l-5 4V5zM8 9.5h8M8 12.5h5',
    help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.3a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.2-2.5 3.8M12 16.8v.1',
    pot: 'M5 9h14l-2 11H7L5 9zM4 9h16M12 9V5M12 6c0-2 2-3 4-3 0 2-2 3-4 3z',
    mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4',
    speaker: 'M4 9h4l5-4v14l-5-4H4V9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
    send: 'M4 12l16-8-6 16-2.5-6.5L4 12z',
    trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
    thumbUp: 'M7 11v9H4v-9h3zM7 11l4-7c1.5 0 2.5 1 2.2 2.6L12.6 10H19a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 17.8 20H7',
    thumbDown: 'M7 13V4H4v9h3zM7 13l4 7c1.5 0 2.5-1 2.2-2.6L12.6 14H19a2 2 0 0 0 2-2.3l-1.2-6A2 2 0 0 0 17.8 4H7',
    camera: 'M4 8h3l2-3h6l2 3h3v11H4V8zM12 10.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
    book: 'M5 4h10a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4V4zM5 16a4 4 0 0 1 4-4h10',
    calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
    download: 'M12 4v11M7 10.5l5 5 5-5M5 20h14',
    print: 'M7 9V4h10v5M6 17H4v-7h16v7h-2M7 14h10v6H7z',
    star: 'M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8L12 3z',
    trophy: 'M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4c0 3 1.5 4.5 3.5 4.8M17 6h3c0 3-1.5 4.5-3.5 4.8M12 14v3M8 20h8M9.5 17h5',
    flask: 'M9 3h6M10 3v6L5 18a2 2 0 0 0 1.7 3h10.6A2 2 0 0 0 19 18l-5-9V3M7.5 14h9',
    rotate: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v4.5h-4.5',
    sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3zM19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2z',
    users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5c2 .8 3 2.8 3 5.5',
    user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c0-4 3.4-6.5 7.5-6.5s7.5 2.5 7.5 6.5',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1',
    share: 'M12 15V4M7.5 8.5L12 4l4.5 4.5M5 13v7h14v-7',
    search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20',
    inbox: 'M4 13l2.5-8h11L20 13v6H4v-6zM4 13h5l1 2h4l1-2h5',
    key: 'M14.5 4a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM10.6 13.4L3 21M6 18l2 2M8.5 15.5l2 2',
    play: 'M7 4.5v15l12-7.5-12-7.5z',
    phone: 'M8 3h8v18H8zM11 18h2',
    contrast: 'M12 3a9 9 0 1 0 0 18V3z',
  };
  const icon = n => `<svg class="ic ic-${n}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n] || ICONS.info}"/></svg>`;
  const paintIcons = (root = document) => root.querySelectorAll('[data-ic]').forEach(e => {
    const s = document.createElement('span'); s.innerHTML = icon(e.dataset.ic);
    const svg = s.firstChild; if (e.id) svg.id = e.id; e.replaceWith(svg);
  });

  // ---- toasts --------------------------------------------------------------
  function toast(title, text, level = 'info', ic) {
    const el = document.createElement('div');
    el.className = 'toast'; el.dataset.level = level;
    el.innerHTML = `<span class="li-ic">${icon(ic || { good: 'check', warn: 'warn', bad: 'alert' }[level] || 'info')}</span><div><b></b><p></p></div>`;
    el.querySelector('b').textContent = title;
    el.querySelector('p').textContent = text || '';
    $('#toasts').appendChild(el);
    while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 5200);
  }

  // ---- modals: focus moves in, Escape or the ✕ closes, focus goes back ------------
  let lastFocus = null;
  function openModal(el) {
    lastFocus = document.activeElement;
    el.hidden = false;
    document.body.classList.add('modal-open');
    const f = el.querySelector('input, button:not([data-close]), [tabindex]') || el.querySelector('button');
    setTimeout(() => f && f.focus(), 30);
  }
  function closeModal(el) {
    el.hidden = true;
    if (!$$('.modal:not([hidden])').length) document.body.classList.remove('modal-open');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  document.addEventListener('click', e => {
    const m = e.target.closest('.modal');
    if (m && (e.target === m || e.target.closest('[data-close]'))) closeModal(m);
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const m = $$('.modal:not([hidden])').pop();
    if (m) closeModal(m);
  });

  // ---- settings kept in this browser (and on the server for signed-in users) ---------------
  const local = () => { try { return JSON.parse(localStorage.getItem('sprout-ui') || '{}'); } catch (err) { return {}; } };
  const saveLocal = patch => { try { localStorage.setItem('sprout-ui', JSON.stringify({ ...local(), ...patch })); } catch (err) { } };
  const darkMq = matchMedia('(prefers-color-scheme: light)');
  const motionMq = matchMedia('(prefers-reduced-motion: reduce)');
  function applyTheme(choice) {
    const root = document.documentElement;
    root.dataset.themeChoice = choice;
    root.dataset.theme = choice === 'auto' ? (darkMq.matches ? 'light' : 'dark') : choice;
    document.querySelector('meta[name=theme-color]').content = root.dataset.theme === 'light' ? '#f4f7f2' : '#070b12';
    const ic = $('#themeIc');
    if (ic) ic.outerHTML = icon(choice === 'auto' ? 'contrast' : choice === 'light' ? 'sun' : 'moon').replace('<svg', '<svg id="themeIc"');
  }
  darkMq.addEventListener('change', () => { if (document.documentElement.dataset.themeChoice === 'auto') applyTheme('auto'); });
  const reducedMotion = () => document.documentElement.classList.contains('reduce-motion');
  function applyMotion(reduce) {
    document.documentElement.classList.toggle('reduce-motion', !!reduce || motionMq.matches);
  }
  motionMq.addEventListener('change', () => applyMotion(local().motion === 'reduce'));

  // ---- seasonal themes: Oman National Day, Ramadan and the two Eids (by the Islamic calendar) ----
  function season(date = new Date()) {
    const m = date.getMonth() + 1, d = date.getDate();
    if (m === 11 && d >= 15 && d <= 30) return 'national';
    try {
      const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric', day: 'numeric' }).formatToParts(date);
      const hm = +parts.find(p => p.type === 'month').value, hd = +parts.find(p => p.type === 'day').value;
      if (hm === 9) return 'ramadan';
      if ((hm === 10 && hd <= 3) || (hm === 12 && hd >= 10 && hd <= 13)) return 'eid';
    } catch (err) { }
    return null;
  }
  function applySeason(on) {
    const s = on && !window.FOCUS ? season() : null;   // focus mode: no seasonal themes
    document.body.dataset.season = s || '';
    const banner = $('#seasonBanner');
    let closed = false;
    try { closed = sessionStorage.getItem('season-closed') === s; } catch (err) { }
    banner.hidden = !s || closed;
    if (s) $('#seasonText').textContent = t('season.' + s);
    return s;
  }
  $('#seasonClose').addEventListener('click', () => {
    $('#seasonBanner').hidden = true;
    try { sessionStorage.setItem('season-closed', document.body.dataset.season); } catch (err) { }
  });

  // ---- confetti: a short burst on a full-screen canvas, skipped with reduced motion ---------
  function confetti() {
    if (reducedMotion() || window.FOCUS) return;
    const c = $('#confetti'), ctx = c.getContext('2d');
    const W = c.width = innerWidth, H = c.height = innerHeight;
    const colors = ['#34d399', '#fbbf24', '#60a5fa', '#f472b6', '#a78bfa', '#fb7185'];
    const bits = Array.from({ length: 140 }, () => ({
      x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.35, vx: (Math.random() - 0.5) * 13, vy: -Math.random() * 13 - 4,
      r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.3, s: 5 + Math.random() * 6, c: colors[(Math.random() * colors.length) | 0],
    }));
    c.hidden = false;
    let start = null;
    (function frame(now) {
      start = start || now;
      ctx.clearRect(0, 0, W, H);
      for (const b of bits) {
        b.vy += 0.32; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.r += b.vr;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.fillStyle = b.c; ctx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); ctx.restore();
      }
      if (now - start < 3200) requestAnimationFrame(frame); else { ctx.clearRect(0, 0, W, H); c.hidden = true; }
    })(performance.now());
  }

  // Numbers that count up to their value (skipped with reduced motion).
  function countUp(el, to, dec = 0, ms = 900) {
    if (reducedMotion()) { el.textContent = (+to).toFixed(dec); return; }
    const from = 0, t0 = performance.now();
    (function step(now) {
      const p = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - p, 3);
      el.textContent = (from + (to - from) * e).toFixed(dec);
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }

  // Shrink a photo in the browser to at most 1024 px and ~500 KB before it is uploaded.
  function resizeImage(file, max = 1024, budget = 500 * 1024) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type)) { reject(new Error(t('doc.notImage'))); return; }
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        let q = 0.86, data = c.toDataURL('image/jpeg', q);
        while (data.length * 0.75 > budget && q > 0.4) { q -= 0.1; data = c.toDataURL('image/jpeg', q); }
        resolve(data);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(t('doc.notImage'))); };
      img.src = url;
    });
  }

  const fmtDate = (ts, opts) => new Date(ts * 1000).toLocaleString(I18N.locale(), opts || { dateStyle: 'medium', timeStyle: 'short' });
  const ago = s => s < 5 ? t('time.now') : s < 60 ? t('time.s', { n: Math.round(s) }) : s < 3600 ? t('time.m', { n: Math.round(s / 60) }) : s < 86400 * 2 ? t('time.h', { n: Math.round(s / 3600) }) : t('time.d', { n: Math.round(s / 86400) });
  const num = (v, dec = 0) => (+v).toLocaleString(I18N.locale(), { minimumFractionDigits: dec, maximumFractionDigits: dec });

  window.UI = { $, $$, clamp, esc, api, post, icon, ICONS, paintIcons, toast, openModal, closeModal, local, saveLocal,
    applyTheme, applyMotion, reducedMotion, applySeason, season, confetti, countUp, resizeImage, fmtDate, ago, num };
  window.Sprout = window.Sprout || {};   // modules share a little state here (user, latest reading)
})();
