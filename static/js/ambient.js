// The living garden behind every page. The moving part lives only in the empty sides of wide screens
// (two narrow canvases), so it never sits under the blurred cards; the vines and fronds are on a still canvas.
//  - Floating pollen and dandelion seeds by day; fireflies at night or in the dark theme.
//  - Day and night follow the pot's own clock (the device's clock for visitors).
//  - It follows the plant's real state from the pot's rules: dust when thirsty, slow drops when overwatered,
//    little mint leaves when happy, cool specks when cold, warm motes when hot; a short rain when the plant is watered.
//  - Vines climb the two sides of wide screens and grow with the missions level (Seed to Mighty tree).
//  - Faint Omani palm fronds in the bottom corners.
//  - The pointer's breeze pushes nearby specks, and a click on an empty spot makes a seed sprout.
// Few particles, paused while the tab is hidden; with reduced motion only the still parts are drawn.
(function () {
  const S = window.Sprout || {};
  const mk = cls => { const c = document.createElement('canvas'); c.className = 'ambient ' + cls; c.setAttribute('aria-hidden', 'true'); return c; };
  const still = mk('ambient-still'), sctx = still.getContext('2d');   // vines and fronds, redrawn only when they change
  const lanes = [mk('ambient-lane'), mk('ambient-lane')].map(c => ({ cv: c, ctx: c.getContext('2d'), left: 0 }));
  const aurora = document.querySelector('.aurora');
  [still, ...lanes.map(l => l.cv)].reverse().forEach(c => (aurora ? aurora.after(c) : document.body.prepend(c)));
  let ctx = lanes[0].ctx;
  let SW = 0, SH = 0, W = 0, H = 0, TOP = 0, GUT = 0, DPR = 1, parts = [], sprouts = [], rainUntil = 0, mood = 'happy', running = false, raf = 0;
  let pointer = null, level = 0, growth = 0, lastWatered = null;
  const reduced = () => document.documentElement.classList.contains('reduce-motion');
  const dark = () => document.documentElement.dataset.theme !== 'light';
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ---- day or night: the pot's clock when there is a reading -------------------------------
  function hour() {
    const r = S.live && S.live.reading;
    if (r && r.ts) return +r.ts.slice(11, 13) + +r.ts.slice(14, 16) / 60;
    const d = new Date(); return d.getHours() + d.getMinutes() / 60;
  }
  const night = () => { const h = hour(); return h < 6 || h >= 18.5; };

  // ---- particles ---------------------------------------------------------------------------
  function kind() {
    if (mood === 'thirsty') return 'dust';
    if (mood === 'drowning') return 'drop';
    if (mood === 'cold') return 'frost';
    if (mood === 'hot' || mood === 'dazzled') return 'warm';
    if (night() || dark() || mood === 'sleeping') return Math.random() < .8 ? 'fly' : 'seed';
    return Math.random() < .55 ? 'pollen' : Math.random() < .5 ? 'seed' : 'leaf';
  }
  function spawn(k, fromTop) {
    k = k || kind();
    const p = { k, lane: Math.random() < .5 ? 0 : 1, x: rnd(0, W), y: fromTop ? rnd(-40, -5) : rnd(0, H), vx: rnd(-.15, .15), vy: rnd(-.12, .12), r: rnd(1.2, 2.6),
      a: rnd(0, Math.PI * 2), spin: rnd(-.01, .01), phase: rnd(0, 6.28), life: 1 };
    if (k === 'drop' || k === 'rain') { p.vy = k === 'rain' ? rnd(5, 7.5) : rnd(.6, 1.1); p.vx = rnd(-.2, .2); p.r = k === 'rain' ? rnd(7, 12) : rnd(4, 7); }
    if (k === 'seed') { p.vy = rnd(-.25, -.05); p.vx = rnd(.1, .35); p.r = rnd(5, 8); }
    if (k === 'leaf') { p.vy = rnd(.12, .3); p.r = rnd(4, 6.5); }
    if (k === 'dust') { p.vx = rnd(.2, .5); p.vy = rnd(-.05, .08); p.r = rnd(.8, 1.8); }
    if (k === 'frost') { p.vy = rnd(.15, .35); p.r = rnd(1, 2.2); }
    if (k === 'warm') { p.vy = rnd(-.35, -.15); p.r = rnd(1, 2.4); }
    if (k === 'fly') { p.r = rnd(1.4, 2.4); }
    return p;
  }
  const target = () => W < 70 ? 0 : Math.round(Math.min(30, Math.max(10, 2 * W * H / 26000)));
  function refill(all) {
    if (all) parts = [];
    if (parts.length > target()) parts.length = target();
    while (parts.length < target()) parts.push(spawn());
  }

  // ---- colours by theme ----------------------------------------------------------------------
  const C = () => dark()
    ? { pollen: '255,214,120', seed: '230,240,235', leaf: '95,214,140', fly: '190,255,140', dust: '214,170,100', drop: '120,190,240', frost: '200,235,255', warm: '255,150,90', rain: '140,200,245', vine: '60,150,95', frond: '120,200,150' }
    : { pollen: '214,160,40', seed: '120,140,130', leaf: '47,158,94', fly: '120,190,60', dust: '170,120,60', drop: '60,140,200', frost: '90,160,210', warm: '230,110,50', rain: '70,140,200', vine: '47,140,85', frond: '40,110,70' };

  function drawPart(p, t, col) {
    const c = col[p.k];
    ctx.save(); ctx.translate(p.x, p.y);
    switch (p.k) {
      case 'fly': {   // a firefly: a soft glowing dot that breathes
        const glow = .35 + .65 * Math.max(0, Math.sin(t / 900 + p.phase));
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, p.r * 6);
        g.addColorStop(0, `rgba(${c},${.55 * glow})`); g.addColorStop(1, `rgba(${c},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, p.r * 6, 0, 6.29); ctx.fill();
        ctx.fillStyle = `rgba(${c},${.9 * glow})`; ctx.beginPath(); ctx.arc(0, 0, p.r * .8, 0, 6.29); ctx.fill();
        break;
      }
      case 'seed': {   // a dandelion seed: a thin stem with a little parachute
        ctx.rotate(Math.sin(t / 1400 + p.phase) * .35);
        ctx.strokeStyle = `rgba(${c},.55)`; ctx.lineWidth = .8;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, p.r * 1.6); ctx.stroke();
        for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(i * p.r * .32, -p.r * .9 + Math.abs(i) * .7); ctx.stroke(); }
        ctx.fillStyle = `rgba(${c},.7)`; ctx.beginPath(); ctx.arc(0, p.r * 1.7, 1, 0, 6.29); ctx.fill();
        break;
      }
      case 'leaf': {   // a little mint leaf turning as it falls
        ctx.rotate(p.a); ctx.scale(1, .55 + .45 * Math.sin(t / 700 + p.phase));
        ctx.fillStyle = `rgba(${c},.42)`;
        ctx.beginPath(); ctx.moveTo(-p.r, 0); ctx.quadraticCurveTo(0, -p.r * .9, p.r, 0); ctx.quadraticCurveTo(0, p.r * .9, -p.r, 0); ctx.fill();
        ctx.strokeStyle = `rgba(${c},.55)`; ctx.lineWidth = .6; ctx.beginPath(); ctx.moveTo(-p.r, 0); ctx.lineTo(p.r, 0); ctx.stroke();
        break;
      }
      case 'drop': case 'rain': {
        ctx.strokeStyle = `rgba(${c},${p.k === 'rain' ? .45 : .35})`; ctx.lineWidth = p.k === 'rain' ? 1.2 : 1.6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(p.vx * 2, p.r); ctx.stroke();
        break;
      }
      default: {   // pollen, dust, frost and warm motes: soft dots
        const tw = p.k === 'pollen' ? .55 + .45 * Math.sin(t / 600 + p.phase) : .7;
        ctx.fillStyle = `rgba(${c},${.5 * tw})`; ctx.beginPath(); ctx.arc(0, 0, p.r, 0, 6.29); ctx.fill();
      }
    }
    ctx.restore();
  }

  function step(p, dt, t) {
    // a gentle wander, plus the pointer's breeze
    p.vx += Math.sin(t / 2400 + p.phase) * .002 * dt;
    if (p.k === 'fly') { p.vx += rnd(-.01, .01) * dt; p.vy += rnd(-.01, .01) * dt; p.vx *= .99; p.vy *= .99; }
    if (pointer) {
      const dx = p.x - (pointer.x - lanes[p.lane].left), dy = p.y - (pointer.y - TOP), d2 = dx * dx + dy * dy;
      if (d2 < 130 * 130) { const d = Math.sqrt(d2) || 1, f = (130 - d) / 130 * .06 * dt; p.vx += dx / d * f; p.vy += dy / d * f; }
    }
    const maxV = p.k === 'rain' ? 9 : p.k === 'drop' ? 1.4 : .6;
    p.vx = Math.max(-maxV, Math.min(maxV, p.vx));
    if (p.k !== 'rain' && p.k !== 'drop') p.vy = Math.max(-.6, Math.min(.6, p.vy));
    p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.spin * dt;
    const out = p.y > H + 30 || p.y < -50 || p.x < -50 || p.x > W + 50;
    if (out) {
      if (p.k === 'rain') { p.dead = true; return; }
      const lane = p.lane; Object.assign(p, spawn(kind(), p.vy > 0)); p.lane = lane;
      if (p.vy <= 0 && !(p.k === 'drop' || p.k === 'leaf' || p.k === 'frost')) p.y = H + rnd(5, 30);
    }
  }

  // ---- vines on the two sides, and Omani palm fronds -------------------------------------------
  const LEVEL_GROWTH = [.22, .4, .6, .8, 1];
  function drawStill() {
    const W = SW, H = SH;
    still.width = W * DPR; still.height = H * DPR; still.style.width = W + 'px'; still.style.height = H + 'px';
    sctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    sctx.clearRect(0, 0, W, H);
    const col = C();
    // palm fronds in the bottom corners (a quiet Omani touch)
    const frond = (x, y, dir, size) => {
      sctx.save(); sctx.translate(x, y); sctx.scale(dir, 1);
      sctx.strokeStyle = `rgba(${col.frond},${dark() ? .09 : .1})`; sctx.fillStyle = sctx.strokeStyle; sctx.lineWidth = 2.2; sctx.lineCap = 'round';
      for (let f = 0; f < 4; f++) {
        const ang = -1.05 - f * .32, len = size * (1 - f * .13);
        const ex = Math.cos(ang) * len, ey = Math.sin(ang) * len;
        sctx.beginPath(); sctx.moveTo(0, 0); sctx.quadraticCurveTo(ex * .55, ey * .4, ex, ey + len * .25); sctx.stroke();
        for (let i = 1; i < 14; i++) {   // the leaflets along the frond
          const k = i / 14, px = ex * .55 * 2 * k * (1 - k) + ex * k * k, py = ey * .4 * 2 * k * (1 - k) + (ey + len * .25) * k * k;
          const l = 22 * (1 - k * .6);
          sctx.lineWidth = 1.3;
          sctx.beginPath(); sctx.moveTo(px, py); sctx.lineTo(px - l * .7, py + l * .7); sctx.stroke();
          sctx.beginPath(); sctx.moveTo(px, py); sctx.lineTo(px + l * .5, py + l * .85); sctx.stroke();
        }
      }
      sctx.restore();
    };
    const fs = Math.min(260, W * .2);
    frond(-10, H + 20, 1, fs); frond(W + 10, H + 20, -1, fs);
    // vines climb only where the screen has empty sides
    const side = GUT;   // the width of the empty sides
    if (side < 70) return;
    const g = LEVEL_GROWTH[level] * growth;
    [[side * .45, 1], [W - side * .45, -1]].forEach(([x0, dir], vi) => {
      const top = H - (H - 90) * g, seg = 26;
      sctx.strokeStyle = `rgba(${col.vine},${dark() ? .45 : .5})`; sctx.lineWidth = 2.4; sctx.lineCap = 'round';
      sctx.beginPath();
      const pts = [];
      for (let y = H + 10; y >= top; y -= seg) {
        const x = x0 + Math.sin(y / 70 + vi * 2) * Math.min(26, side * .18) * dir;
        pts.push([x, y]); y === H + 10 ? sctx.moveTo(x, y) : sctx.lineTo(x, y);
      }
      sctx.stroke();
      pts.forEach(([x, y], i) => {
        if (i % 2) return;
        const s = i % 4 ? 1 : -1, size = 8 + (i % 3) * 2;
        sctx.save(); sctx.translate(x, y); sctx.rotate(s * .9 - .2);
        sctx.fillStyle = `rgba(${col.leaf},${dark() ? .45 : .5})`;
        sctx.beginPath(); sctx.moveTo(0, 0); sctx.quadraticCurveTo(size * .6, -size * .5, size * 1.4, 0); sctx.quadraticCurveTo(size * .6, size * .5, 0, 0); sctx.fill();
        sctx.restore();
        if (level >= 3 && i % 6 === 0 && i > 0) {   // Bloom and Mighty tree: flowers open on the vine
          sctx.fillStyle = level >= 4 ? 'rgba(255,190,90,.75)' : 'rgba(255,170,200,.7)';
          for (let k = 0; k < 5; k++) { sctx.beginPath(); sctx.arc(x + Math.cos(k * 1.26) * 3.6, y + Math.sin(k * 1.26) * 3.6, 2.6, 0, 6.29); sctx.fill(); }
          sctx.fillStyle = 'rgba(255,240,170,.9)'; sctx.beginPath(); sctx.arc(x, y, 1.8, 0, 6.29); sctx.fill();
        }
      });
      // the tip curls
      const [tx, ty] = pts[pts.length - 1] || [x0, H];
      sctx.beginPath(); sctx.arc(tx + 6 * dir, ty, 6, Math.PI, Math.PI * 2.4, dir < 0); sctx.stroke();
    });
  }

  // ---- sprouts where you click ----------------------------------------------------------------------
  function drawSprout(s, t, col) {
    const k = Math.min(1, (t - s.t0) / 900), fade = t - s.t0 > 2600 ? Math.max(0, 1 - (t - s.t0 - 2600) / 900) : 1;
    if (fade <= 0) { s.dead = true; return; }
    ctx.save(); ctx.translate(s.x, s.y); ctx.globalAlpha = fade;
    ctx.fillStyle = `rgba(${col.dust},.6)`; ctx.beginPath(); ctx.ellipse(0, 0, 9, 3, 0, 0, 6.29); ctx.fill();
    const h = 26 * k;
    ctx.strokeStyle = `rgb(${col.leaf})`; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-3, -h * .5, 0, -h); ctx.stroke();
    if (k > .45) {
      const l = 11 * Math.min(1, (k - .45) / .55);
      ctx.fillStyle = `rgb(${col.leaf})`;
      [[-1, -.5], [1, .5]].forEach(([d, r]) => { ctx.save(); ctx.translate(0, -h); ctx.rotate(r - d * .3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(d * l * .6, -l * .6, d * l * 1.3, 0); ctx.quadraticCurveTo(d * l * .6, l * .4, 0, 0); ctx.fill(); ctx.restore(); });
    }
    ctx.restore();
  }

  // ---- the loop ------------------------------------------------------------------------------------
  let lastT = 0;
  function frame(t) {
    if (!running) return;
    const dt = Math.min(3, (t - lastT) / 16.7 || 1); lastT = t;
    if (growth < 1) { growth = Math.min(1, growth + .012 * dt); drawStill(); }
    const col = C();
    lanes.forEach(l => { l.ctx.setTransform(DPR, 0, 0, DPR, 0, 0); l.ctx.clearRect(0, 0, W, H); });
    if (t < rainUntil && Math.random() < .6 * dt) parts.push(spawn('rain', true));
    parts = parts.filter(p => !p.dead);
    for (const p of parts) { step(p, dt, t); ctx = lanes[p.lane].ctx; drawPart(p, t, col); }
    sprouts = sprouts.filter(s => !s.dead);
    for (const s of sprouts) { ctx = lanes[s.lane].ctx; drawSprout(s, t, col); }
    raf = requestAnimationFrame(frame);
  }
  function start() {
    cancelAnimationFrame(raf);
    running = W >= 70 && !reduced() && !document.hidden && !document.body.classList.contains('tv-mode');
    lanes.forEach(l => { l.cv.hidden = !running; });
    if (running) { lastT = performance.now(); raf = requestAnimationFrame(frame); }
    else if (growth < 1) { growth = 1; drawStill(); }   // still frame: only the vines and fronds
  }
  function resize() {
    DPR = Math.min(1.5, window.devicePixelRatio || 1);
    SW = innerWidth; SH = innerHeight;
    // the empty sides: from the edge of the screen to the page's content column, below the top bar
    const nav = document.querySelector('.nav');
    const box = ['#landing', 'main'].map(q => document.querySelector(q)).filter(Boolean)
      .map(e => e.getBoundingClientRect()).find(r => r.width > 0) || { left: 0, right: SW };
    W = Math.max(0, Math.floor(Math.min(box.left, SW - box.right) - 8)); GUT = W;
    TOP = nav ? Math.round(nav.getBoundingClientRect().bottom) : 0; H = SH - TOP;
    lanes.forEach((l, i) => {
      l.left = i ? SW - W : 0;
      Object.assign(l.cv.style, { left: l.left + 'px', top: TOP + 'px', width: W + 'px', height: H + 'px' });
      l.cv.width = Math.max(1, W * DPR); l.cv.height = Math.max(1, H * DPR);
    });
    drawStill(); refill(); start();
  }

  // ---- what changes it ------------------------------------------------------------------------------
  document.addEventListener('sprout:live', e => {
    const d = e.detail, m = d.eval ? d.eval.mood : 'happy';
    if (m !== mood) { mood = m; parts.forEach((p, i) => { if (i % 2 === 0) Object.assign(p, spawn(kind(), true)); }); }
    if (d.last_watered && lastWatered && d.last_watered > lastWatered) rainUntil = performance.now() + 4500;   // watered: a short rain
    if (d.last_watered) lastWatered = d.last_watered;
  });
  function readLevel(animate) {
    const L = window.Quest ? Quest.level().i : 0;
    if (L !== level) { level = L; growth = animate ? .55 : 1; drawStill(); }
  }
  document.addEventListener('sprout:xp', () => readLevel(true));
  addEventListener('pointermove', e => { pointer = e.pointerType === 'touch' ? null : { x: e.clientX, y: e.clientY }; }, { passive: true });
  document.addEventListener('pointerleave', () => { pointer = null; });
  // A click on an empty spot makes a seed sprout. It waits a moment, so a double-click (which moves Minty) is left alone.
  const BUSY = 'a, button, input, textarea, select, label, summary, canvas:not(.ambient), svg, img, video, [contenteditable], .mb, .mb-panel, .modal, .chat-panel, .card, .qx-hud';
  let pending = null;
  addEventListener('click', e => {
    const el = e.target;
    if (!el || el.closest(BUSY) || [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || reduced()) return;
    clearTimeout(pending);
    const lane = e.clientX < W ? 0 : e.clientX > SW - W ? 1 : -1;
    if (lane < 0 || e.clientY < TOP || !running) return;
    pending = setTimeout(() => { sprouts.push({ lane, x: e.clientX - lanes[lane].left, y: e.clientY - TOP, t0: performance.now() }); if (sprouts.length > 6) sprouts.shift(); }, 280);
  });
  addEventListener('dblclick', () => clearTimeout(pending));
  addEventListener('resize', resize);
  document.addEventListener('sprout:page', () => requestAnimationFrame(resize));   // the content column is known once a page shows
  document.addEventListener('visibilitychange', start);
  new MutationObserver(() => { drawStill(); start(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  new MutationObserver(start).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  setInterval(() => { readLevel(false); }, 5000);
  readLevel(false);
  resize();
})();
