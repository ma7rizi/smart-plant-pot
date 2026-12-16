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
  if (window.FOCUS) return;   // focus mode: no background animation
  const S = window.Sprout || {};
  const mk = cls => { const c = document.createElement('canvas'); c.className = 'ambient ' + cls; c.setAttribute('aria-hidden', 'true'); return c; };
  const still = mk('ambient-still'), sctx = still.getContext('2d');   // vines and fronds, redrawn only when they change
  const lanes = [mk('ambient-lane'), mk('ambient-lane')].map(c => ({ cv: c, ctx: c.getContext('2d'), left: 0 }));
  const aurora = document.querySelector('.aurora');
  [still, ...lanes.map(l => l.cv)].reverse().forEach(c => (aurora ? aurora.after(c) : document.body.prepend(c)));
  let ctx = lanes[0].ctx;
  let SW = 0, SH = 0, W = 0, H = 0, TOP = 0, GUT = 0, DPR = 1, parts = [], sprouts = [], rainUntil = 0, mood = 'happy', running = false, raf = 0;
  let pointer = null, level = 0, lastWatered = null;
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
    ? { spark: '255,215,110', pollen: '255,214,120', seed: '230,240,235', leaf: '95,214,140', fly: '190,255,140', dust: '214,170,100', drop: '120,190,240', frost: '200,235,255', warm: '255,150,90', rain: '140,200,245', vine: '60,150,95', frond: '120,200,150' }
    : { spark: '235,170,40', pollen: '214,160,40', seed: '120,140,130', leaf: '47,158,94', fly: '120,190,60', dust: '170,120,60', drop: '60,140,200', frost: '90,160,210', warm: '230,110,50', rain: '70,140,200', vine: '47,140,85', frond: '40,110,70' };

  function drawPart(p, t, col) {
    const c = col[p.k];
    ctx.save(); ctx.translate(p.x, p.y);
    switch (p.k) {
      case 'fly': {   // a firefly: a soft glowing dot that breathes
        const glow = .35 + .65 * Math.max(0, Math.sin(t / 900 + p.phase));
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, p.r * 3.5);   // a small, quiet halo
        g.addColorStop(0, `rgba(${c},${.28 * glow})`); g.addColorStop(1, `rgba(${c},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, p.r * 6, 0, 6.29); ctx.fill();
        ctx.fillStyle = `rgba(${c},${.6 * glow})`; ctx.beginPath(); ctx.arc(0, 0, p.r * .6, 0, 6.29); ctx.fill();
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
      default: {   // pollen, dust, frost, warm motes and sparkles: soft dots
        const tw = p.k === 'pollen' ? .55 + .45 * Math.sin(t / 600 + p.phase) : p.k === 'spark' ? p.life * 1.6 : .7;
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
    if (p.k === 'spark') { p.life -= .018 * dt; if (p.life <= 0) p.dead = true; return; }
    const out = p.y > H + 30 || p.y < -50 || p.x < -50 || p.x > W + 50;
    if (out) {
      if (p.k === 'rain') { p.dead = true; return; }
      const lane = p.lane; Object.assign(p, spawn(kind(), p.vy > 0)); p.lane = lane;
      if (p.vy <= 0 && !(p.k === 'drop' || p.k === 'leaf' || p.k === 'frost')) p.y = H + rnd(5, 30);
    }
  }

  // ---- Omani palm fronds in the bottom corners (a still canvas, redrawn only when needed) ---------------
  function drawStill() {
    const W = SW, H = SH;
    still.width = W * DPR; still.height = H * DPR; still.style.width = W + 'px'; still.style.height = H + 'px';
    sctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    sctx.clearRect(0, 0, W, H);
    const col = C();
    const frond = (x, y, dir, size) => {
      sctx.save(); sctx.translate(x, y); sctx.scale(dir, 1);
      sctx.strokeStyle = `rgba(${col.frond},${dark() ? .09 : .1})`; sctx.lineWidth = 2.2; sctx.lineCap = 'round';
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
  }

  // ---- the companion vines -------------------------------------------------------------------------
  // One in each empty side, planted in a little clay pot. They grow a little with every point earned in
  // the missions (not only at a new level), show what level you are at (Seed: a seedling; Sprout: a stem;
  // Leaf: thick mint leaves; Bloom: white Omani jasmine; Mighty tree: jasmine, golden blossoms and butterflies),
  // sway in the breeze, lean away from the pointer, and wilt while your pot is offline.
  const STAGES = [.08, .28, .5, .74, 1];   // share of the side's height at the start of each level
  let vineH = 0, vineTarget = .08, vigor = 1, vigorTarget = 1, shownLevel = null, flowers = [[], []];
  const butterflies = [0, 1, 2, 3].map(i => ({ ph: i * 1.7, lane: i % 2, anchor: .35 + (i % 3) * .2, hue: i % 2 }));
  function targetFrac() {
    if (!window.Quest) return STAGES[0];
    const L = Quest.level(), a = STAGES[L.i], b = L.to ? STAGES[L.i + 1] : 1;
    return a + (b - a) * Math.min(1, L.pct / 100);
  }
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',');
  function geom() {   // the stem's base and length in the lane's own coordinates
    const potH = 30, baseY = H - 16 - potH;
    return { potH, baseY, maxLen: Math.max(40, baseY - 36), x0: W * .5, amp: Math.min(16, W * .12) };
  }
  function stemX(li, s, t, g, still) {   // where the stem is at height s (px above the base)
    const k = s / g.maxLen;
    const gust = .65 + .35 * Math.sin(t / 6800 + li * 1.7);   // the breeze comes and goes
    const sway = still ? 0 : (Math.sin(t / 1900 - s / 120 + li * 2) + .3 * Math.sin(t / 760 - s / 55)) * 7 * k * gust;
    const droop = (1 - vigor) * k * k * 28 * (li ? -1 : 1);
    let push = 0;
    if (pointer && !still) {
      const lx = pointer.x - lanes[li].left, ly = pointer.y - TOP, y = g.baseY - s, d = Math.hypot(lx - g.x0, ly - y);
      if (d < 110) push = (g.x0 - lx > 0 ? 1 : -1) * (110 - d) / 110 * 10 * k;
    }
    return g.x0 + Math.sin(s / 64 + li * 2) * g.amp * Math.min(1, s / 60) + sway + droop + push;
  }
  function mintLeaf(c, size, cDark, cLight, alpha) {   // a mint leaf: rounded, toothed edge, a midrib and side veins
    const L = size * 1.6, w = size * .62, n = 9;
    const g = c.createLinearGradient(0, 0, L, 0);
    g.addColorStop(0, `rgba(${cDark},${alpha})`); g.addColorStop(1, `rgba(${cLight},${alpha})`);
    c.fillStyle = g;
    c.beginPath(); c.moveTo(0, 0);
    for (let i = 1; i <= n; i++) { const u = i / n, ww = Math.sin(Math.PI * Math.pow(u, .8)) * w + (i % 2 ? w * .1 : 0); c.lineTo(u * L, -ww); }
    for (let i = n - 1; i >= 1; i--) { const u = i / n, ww = Math.sin(Math.PI * Math.pow(u, .8)) * w + (i % 2 ? w * .1 : 0); c.lineTo(u * L, ww); }
    c.closePath(); c.fill();
    c.strokeStyle = `rgba(255,255,255,${alpha * .32})`; c.lineWidth = .8;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(L * .92, 0);
    for (let i = 1; i <= 3; i++) { const u = i / 4; c.moveTo(u * L, 0); c.lineTo(u * L + L * .12, -w * .55); c.moveTo(u * L, 0); c.lineTo(u * L + L * .12, w * .55); }
    c.stroke();
  }
  function jasmine(c, r, open, gold) {   // Omani jasmine: five pointed white petals with a warm centre
    for (let i = 0; i < 5; i++) {
      c.save(); c.rotate(i * 1.2566 + .3);
      c.fillStyle = gold ? 'rgba(255,205,95,.95)' : 'rgba(255,255,250,.96)';
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(r * .55 * open, -r * .45, r * open, 0); c.quadraticCurveTo(r * .55 * open, r * .45, 0, 0); c.fill();
      c.restore();
    }
    c.fillStyle = gold ? 'rgba(255,140,40,.95)' : 'rgba(255,214,90,.95)'; c.beginPath(); c.arc(0, 0, r * .22, 0, 6.29); c.fill();
  }
  function pot(c, x, y, potH) {   // a small terracotta pot, like Minty's feet
    const top = 26, bot = 18;
    c.fillStyle = 'rgb(200,113,74)';
    c.beginPath(); c.moveTo(x - top / 2, y - potH + 6); c.lineTo(x + top / 2, y - potH + 6); c.lineTo(x + bot / 2, y); c.lineTo(x - bot / 2, y); c.closePath(); c.fill();
    c.fillStyle = 'rgb(222,135,92)'; c.fillRect(x - top / 2 - 3, y - potH, top + 6, 7);
    c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(x - top / 2 + 3, y - potH + 9, 3, potH - 14);
    c.fillStyle = 'rgb(92,62,44)'; c.beginPath(); c.ellipse(x, y - potH + 1, top / 2, 3, 0, 0, 6.29); c.fill();
  }
  function drawVine(li, t, still) {
    const c = lanes[li].ctx, g = geom(), len = vineH * g.maxLen, side = li ? -1 : 1;
    const al = dark() ? .82 : .9;
    const D = mix([38, 140, 80], [120, 112, 62], 1 - vigor), Lt = mix([110, 222, 150], [176, 164, 104], 1 - vigor);
    flowers[li] = [];
    // the stem, thicker at the base
    let prev = [stemX(li, 0, t, g, still), g.baseY];
    for (let s = 6; s <= len; s += 6) {
      const x = stemX(li, s, t, g, still), y = g.baseY - s;
      c.strokeStyle = `rgba(${D},${al})`; c.lineWidth = 3.2 - 1.8 * (s / g.maxLen); c.lineCap = 'round';
      c.beginPath(); c.moveTo(prev[0], prev[1]); c.lineTo(x, y); c.stroke();
      prev = [x, y];
    }
    // the curling tip (a tendril)
    if (len > 20) {
      c.strokeStyle = `rgba(${Lt},${al})`; c.lineWidth = 1.3;
      const curl = still ? 0 : Math.sin(t / 1500 + li) * .45, r = 5 + (still ? 0 : Math.sin(t / 2300 + li) * 1.2);
      c.beginPath(); c.arc(prev[0] + r * side, prev[1], r, Math.PI + curl, Math.PI * 2.5 + curl, side < 0); c.stroke();
    }
    // leaves at every node; each new leaf unfurls as the vine grows past it
    const gap = level >= 2 ? 22 : 28;
    for (let s = 14, k = 0; s < len - 4; s += gap, k++) {
      const grow = Math.min(1, (len - s) / 34);
      const x = stemX(li, s, t, g, still), y = g.baseY - s;
      const both = level >= 2 && k % 2 === 0;
      [k % 2 ? 1 : -1].concat(both ? [k % 2 ? -1 : 1] : []).forEach(d => {
        const pop = grow < 1 ? 1 + .22 * Math.sin(Math.PI * grow) : 1;
        const size = (level >= 2 ? 11 : 9) * grow * pop * (.85 + .15 * Math.sin(k * 2.1));
        const flutter = still ? 0 : (Math.sin(t / 1300 + k * .9 + li) + .4 * Math.sin(t / 470 + k * 1.7)) * .12;
        let ang = (d > 0 ? -.55 : Math.PI + .55) + (1 - grow) * 1.1 * (d > 0 ? -1 : 1);
        ang += flutter * d + (1 - vigor) * .9 * d;   // wilting leaves hang down
        c.save(); c.translate(x, y); c.rotate(ang); mintLeaf(c, size, D, Lt, al * (.75 + .25 * grow)); c.restore();
      });
      // flowers from Bloom: white jasmine; on the Mighty tree some turn golden
      const flowerAt = level === 3 ? k % 4 === 2 : level >= 4 ? k % 3 === 1 : false;
      if (flowerAt && grow > .5) {
        const fx = x + 9 * (k % 2 ? -1 : 1), fy = y - 4, open = Math.min(1, (grow - .5) * 2) * vigor;
        c.save(); c.translate(fx, fy); c.rotate(still ? 0 : Math.sin(t / 2100 + k) * .2); jasmine(c, 7, Math.max(.35, open) * (still ? 1 : .93 + .07 * Math.sin(t / 1800 + k)), level >= 4 && k % 2 === 0); c.restore();
        flowers[li].push([fx, fy]);
      }
    }
    // Seed level: a seedling with two round baby leaves on top
    if (level === 0 && len > 6) {
      [-1, 1].forEach(d => { c.save(); c.translate(prev[0], prev[1]); c.rotate(d > 0 ? -.4 : Math.PI + .4); c.scale(1, 1.25); mintLeaf(c, 6, D, Lt, al); c.restore(); });
    }
    pot(c, g.x0, H - 16, g.potH);
  }
  let petals = [], petalT = 0;
  function drawPetals(t) {   // from Bloom: now and then a jasmine petal drops and drifts to the ground
    const dt = Math.min(50, t - (petalT || t)); petalT = t;
    if (level >= 3 && vigor > .6 && petals.length < 5 && Math.random() < dt / 2600) {
      const li = Math.random() < .5 ? 0 : 1, f = flowers[li];
      if (f.length) { const [x, y] = f[Math.floor(Math.random() * f.length)]; petals.push({ li, x, y, vy: .35, ph: Math.random() * 6, rot: Math.random() * 6, life: 1 }); }
    }
    const ground = H - 20;
    petals = petals.filter(p => p.life > 0);
    petals.forEach(p => {
      p.y += p.vy * dt / 16.7; p.x += Math.sin(t / 700 + p.ph) * .45 * dt / 16.7; p.rot += .02 * dt / 16.7;
      if (p.y > ground) p.life -= dt / 900;
      const c = lanes[p.li].ctx;
      c.save(); c.translate(p.x, Math.min(p.y, ground)); c.rotate(p.rot); c.scale(1, .55 + .45 * Math.abs(Math.sin(t / 380 + p.ph)));
      c.fillStyle = `rgba(255,255,250,${.85 * Math.min(1, p.life)})`;
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(2.6, -2, 5, 0); c.quadraticCurveTo(2.6, 2, 0, 0); c.fill();
      c.restore();
    });
  }
  function drawButterflies(t) {   // from Bloom: butterflies visit the flowers
    drawPetals(t);
    const n = level === 3 ? 2 : level >= 4 ? 4 : 0;
    for (let i = 0; i < n; i++) {
      const b = butterflies[i], f = flowers[b.lane];
      if (!f.length) continue;
      const [ax, ay] = f[Math.floor(b.anchor * f.length) % f.length];
      const x = ax + Math.cos(t / 1700 + b.ph) * 26, y = ay + Math.sin(t / 1100 + b.ph * 1.3) * 16 - 8;
      const flap = .25 + .75 * Math.abs(Math.sin(t / 85 + b.ph));
      const c = lanes[b.lane].ctx, col = b.hue ? ['255,170,60', '255,120,40'] : ['120,190,255', '70,130,230'];
      c.save(); c.translate(x, y); c.rotate(Math.cos(t / 1700 + b.ph) * .3);
      [-1, 1].forEach(d => {
        c.save(); c.scale(d * flap, 1);
        c.fillStyle = `rgba(${col[0]},.9)`; c.beginPath(); c.ellipse(4.5, -3, 5, 3.6, -.4, 0, 6.29); c.fill();
        c.fillStyle = `rgba(${col[1]},.9)`; c.beginPath(); c.ellipse(3.5, 2.5, 3.6, 2.6, .5, 0, 6.29); c.fill();
        c.restore();
      });
      c.fillStyle = 'rgba(40,30,20,.9)'; c.fillRect(-.8, -4, 1.6, 8);
      c.restore();
    }
  }
  function nearVine(cx, cy) {   // is the pointer on one of the vines? (screen coordinates)
    if (W < 70) return false;
    const li = cx < W ? 0 : cx > SW - W ? 1 : -1;
    if (li < 0) return false;
    const g = geom(), lx = cx - lanes[li].left, ly = cy - TOP, s = g.baseY - ly;
    if (ly > H - 10 || s > vineH * g.maxLen + 20) return false;
    return Math.abs(lx - stemX(li, Math.max(0, s), performance.now(), g, false)) < 34;
  }
  function updateTarget(celebrate) {
    vineTarget = targetFrac();
    const L = window.Quest ? Quest.level().i : 0;
    if (shownLevel !== null && L > shownLevel && celebrate) burst();
    if (L !== level) level = L;
    shownLevel = L;
    if (!running) drawStatic();
  }
  function burst() {   // a new level: golden sparkles rise from the tips of both vines
    const g = geom();
    lanes.forEach((l, li) => {
      for (let i = 0; i < 14; i++) {
        const p = spawn('spark'); p.lane = li;
        p.x = stemX(li, vineH * g.maxLen, performance.now(), g, true) + rnd(-12, 12); p.y = g.baseY - vineH * g.maxLen + rnd(-10, 10);
        p.vx = rnd(-.8, .8); p.vy = rnd(-1.6, -.4); p.life = 1; p.r = rnd(1.5, 3);
        parts.push(p);
      }
    });
  }
  function drawStatic() {   // reduced motion or a hidden tab: one still picture of the vines
    if (W < 70) return;
    vineH = vineTarget; vigor = vigorTarget;
    lanes.forEach((l, li) => { l.ctx.setTransform(DPR, 0, 0, DPR, 0, 0); l.ctx.clearRect(0, 0, W, H); drawVine(li, 0, true); });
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
    const col = C();
    vineH += (vineTarget - vineH) * Math.min(1, .025 * dt);
    vigor += (vigorTarget - vigor) * Math.min(1, .02 * dt);
    lanes.forEach((l, li) => { l.ctx.setTransform(DPR, 0, 0, DPR, 0, 0); l.ctx.clearRect(0, 0, W, H); drawVine(li, t, false); });
    drawButterflies(t);
    if (t < rainUntil && Math.random() < .6 * dt) parts.push(spawn('rain', true));
    parts = parts.filter(p => !p.dead);
    for (const p of parts) { step(p, dt, t); ctx = lanes[p.lane].ctx; drawPart(p, t, col); }
    sprouts = sprouts.filter(s => !s.dead);
    for (const s of sprouts) { ctx = lanes[s.lane].ctx; drawSprout(s, t, col); }
    raf = requestAnimationFrame(frame);
  }
  function start() {
    cancelAnimationFrame(raf);
    const show = W >= 70 && !document.body.classList.contains('tv-mode');
    running = show && !reduced() && !document.hidden;
    lanes.forEach(l => { l.cv.hidden = !show; });
    if (running) { lastT = performance.now(); raf = requestAnimationFrame(frame); }
    else if (show) drawStatic();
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
    vigorTarget = S.user ? (d.online ? 1 : .25) : 1;
    if (!running) drawStatic();
  });
  document.addEventListener('sprout:xp', () => updateTarget(true));
  document.addEventListener('sprout:quest-preview', () => updateTarget(true));
  const BUSY = 'a, button, input, textarea, select, label, summary, canvas:not(.ambient), svg, img, video, [contenteditable], .mb, .mb-panel, .modal, .chat-panel, .card, .qx-hud';
  // Hover a vine: a small card says what it is, your level and how many points to the next one.
  const tip = document.createElement('div');
  tip.className = 'amb-tip'; tip.hidden = true; tip.setAttribute('role', 'status');
  document.body.appendChild(tip);
  function showTip(x, y) {
    const t = window.I18N ? I18N.t : k => k, L = window.Quest ? Quest.level() : null;
    if (!L) return;
    const name = t('qx.lvl.' + L.key);
    tip.textContent = (L.to ? t('amb.tip', { e: L.emoji, l: name, xp: L.xp, to: L.to }) : t('amb.tipMax', { e: L.emoji, l: name, xp: L.xp }))
      + (vigorTarget < 1 ? ' ' + t('amb.wilt') : '');
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    tip.style.left = Math.min(SW - r.width - 8, Math.max(8, x - r.width / 2)) + 'px';
    tip.style.top = Math.max(TOP + 4, y - r.height - 16) + 'px';
  }
  addEventListener('pointermove', e => {
    pointer = e.pointerType === 'touch' ? null : { x: e.clientX, y: e.clientY };
    const on = pointer && nearVine(e.clientX, e.clientY) && !e.target.closest(BUSY);
    if (on) showTip(e.clientX, e.clientY); else tip.hidden = true;
    document.documentElement.classList.toggle('on-vine', !!on);
  }, { passive: true });
  document.addEventListener('pointerleave', () => { pointer = null; });
  // A click on an empty spot makes a seed sprout. It waits a moment, so a double-click (which moves Minty) is left alone.
  let pending = null;
  addEventListener('click', e => {
    const el = e.target;
    if (!el || el.closest(BUSY)) return;
    if (nearVine(e.clientX, e.clientY)) { tip.hidden = true; location.hash = '#explore'; return; }   // the vine leads to the missions
    if ([...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || reduced()) return;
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
  let relayout = 0;   // a panel opening or closing moves the content column: measure the sides again
  new MutationObserver(() => { cancelAnimationFrame(relayout); relayout = requestAnimationFrame(resize); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  setInterval(() => updateTarget(false), 4000);
  updateTarget(false);
  resize();
  S.ambient = { state: () => ({ level, vineH: +vineH.toFixed(3), vineTarget: +vineTarget.toFixed(3), vigor: +vigor.toFixed(2), vigorTarget, running, sides: W }) };
})();
