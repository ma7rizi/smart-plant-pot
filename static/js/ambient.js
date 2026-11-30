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

  // ---- the companion palms --------------------------------------------------------------------------
  // One Omani date palm in each empty side, drawn like a botanical illustration: fine lines in a single
  // muted ink, no fills and no glow. It draws itself in when the page opens and grows with every point
  // earned in the missions: Seed is a seedling, Sprout a young palm with fronds from the ground, Leaf
  // grows a trunk, Bloom adds green date bunches and the Mighty tree ripe amber dates and an offshoot.
  // Fronds sway a little, bend away from the pointer and droop while your pot is offline.
  let vineH = 0, vineTarget = .08, vigor = 1, vigorTarget = 1, shownLevel = null, inkStart = performance.now();
  const tops = [[0, 0], [0, 0]], boxes = [null, null];
  const STAGES = [.08, .28, .5, .74, 1];   // growth at the start of each level
  function targetFrac() {
    if (!window.Quest) return STAGES[0];
    const L = Quest.level(), a = STAGES[L.i], b = L.to ? STAGES[L.i + 1] : 1;
    return a + (b - a) * Math.min(1, L.pct / 100);
  }
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',');
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const ease = v => { v = clamp01(v); return v * v * (3 - 2 * v); };
  function geom() {   // where the palm stands in the lane's own coordinates
    const baseY = H - 22;
    return { baseY, maxLen: Math.max(60, baseY - 40), x0: W * .5 };
  }
  // fixed variety per frond and per side, so the palm looks the same on every visit
  const JIT = [0, 1].map(li => Array.from({ length: 16 }, (_, i) => { const r = Math.sin((i + 1) * 12.9898 + li * 78.233) * 43758.5453; return r - Math.floor(r); }));
  const SAND = [0, 1].map(li => Array.from({ length: 22 }, (_, i) => { const r = Math.sin((i + 3) * 91.17 + li * 7.7) * 9631.7; return r - Math.floor(r); }));

  // A frond: an arching midrib with fine leaflets on both sides, pointing toward the tip.
  function frond(c, x, y, ang, len, droop, prog, inkC, al) {
    if (prog <= 0 || len < 2) return null;
    const N = 20, pts = [];
    for (let i = 0; i <= N; i++) { const s = i / N; pts.push([x + Math.sin(ang) * len * s, y - Math.cos(ang) * len * s + droop * len * s * s]); }
    const upto = Math.max(1, Math.round(N * prog));
    c.strokeStyle = `rgba(${inkC},${al})`; c.lineWidth = 1.15;
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i <= upto; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.stroke();
    c.lineWidth = .75; c.strokeStyle = `rgba(${inkC},${al * .8})`;
    c.beginPath();
    for (let i = 3; i <= upto; i++) {
      const s = i / N, [px, py] = pts[i], [qx, qy] = pts[i - 1];
      const tx = px - qx, ty = py - qy, tl = Math.hypot(tx, ty) || 1, ux = tx / tl, uy = ty / tl;
      const l = len * .24 * Math.pow(Math.sin(Math.PI * Math.min(1, s * 1.05)), .7) * (1 - s * .35);
      if (l < 1) continue;
      [-1, 1].forEach(d => {   // leaflets lean forward about 40 degrees and hang slightly
        const a = .72 * d, cx = ux * Math.cos(a) - uy * Math.sin(a), cy = ux * Math.sin(a) + uy * Math.cos(a);
        c.moveTo(px, py); c.quadraticCurveTo(px + cx * l * .55, py + cy * l * .55, px + cx * l, py + cy * l + l * .18);
      });
    }
    c.stroke();
    return pts[upto];
  }
  function dates(c, x, y, dir, n, ripe, inkC, accent, al, prog) {   // a bunch of dates hanging on fine strands
    if (prog <= 0) return;
    const ex = x + dir * 7, ey = y + 9, strands = 5, k = Math.round(n * prog);
    c.strokeStyle = `rgba(${inkC},${al * .75})`; c.lineWidth = .7;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + dir * 7, y, ex, ey);
    for (let s = 0; s < strands; s++) { const sx = ex + dir * (s - 2) * 1.6; c.moveTo(ex, ey); c.quadraticCurveTo(sx, ey + 4, sx + dir * s * .4, ey + 11 + (s % 2) * 2); }
    c.stroke();
    for (let i = 0; i < k; i++) {
      const s = i % strands, r = Math.floor(i / strands), sx = ex + dir * (s - 2) * 1.6 + dir * s * .4 * (r + 1) / 3, sy = ey + 5 + r * 3.2 + (s % 2) * 1.2;
      c.beginPath(); c.ellipse(sx, sy, 1.15, 1.7, 0, 0, 6.29);
      if (ripe) { c.fillStyle = `rgba(${accent},${al * .85})`; c.fill(); }
      else { c.strokeStyle = `rgba(${inkC},${al * .85})`; c.lineWidth = .6; c.stroke(); }
    }
  }
  function drawVine(li, t, still) {   // (kept the old name: it now draws the palm)
    const c = lanes[li].ctx, g = geom(), G = Math.max(.03, vineH), J = JIT[li], dk = dark();
    const ink = still || reduced() ? 1 : ease((t - inkStart) / 2600);   // the drawing-in on page load
    const inkC = mix(dk ? [196, 214, 192] : [48, 76, 58], dk ? [176, 160, 128] : [120, 100, 70], 1 - vigor);
    const accent = dk ? '212,166,98' : '170,112,46', al = dk ? .6 : .7;
    const side = li ? -1 : 1, lean = side * .05;
    // the crown's size and the trunk's height follow the growth, in a real palm's proportions
    const L = Math.min(W * .5, g.maxLen * .24) * (.38 + .62 * G);
    const th = Math.min(g.maxLen - L * .9, L * 3.7) * ease((G - .22) / .78);
    const wB = Math.max(2, Math.min(W * .1, L * .17));
    // ground: a fine line with sand stipple and a few blades of grass
    const gw = Math.min(W * .42, 40), gi = ease(ink / .15);
    c.strokeStyle = `rgba(${inkC},${al * .7})`; c.lineWidth = .9;
    c.beginPath(); c.moveTo(g.x0 - gw * gi, g.baseY); c.lineTo(g.x0 + gw * gi, g.baseY); c.stroke();
    c.fillStyle = `rgba(${inkC},${al * .45})`;
    SAND[li].forEach((r, i) => { if (i / 22 > gi) return; c.beginPath(); c.arc(g.x0 + (r - .5) * gw * 1.8, g.baseY + 2.5 + (i % 4) * 1.6, .55, 0, 6.29); c.fill(); });
    // the trunk: two outlines and the crescent scars of old fronds
    const ti = ease((ink - .1) / .35), top = th * ti;
    const tx = s => g.x0 + lean * th * s * s, tw = s => wB * (1 - .28 * s);
    let crownX = g.x0, crownY = g.baseY;
    if (th > 3 && ti > 0) {
      c.strokeStyle = `rgba(${inkC},${al})`; c.lineWidth = 1;
      [-1, 1].forEach(d => {
        c.beginPath(); c.moveTo(g.x0 + d * wB * .8, g.baseY);   // a slight flare at the base
        for (let y = 0; y <= top; y += 4) { const s = y / th; c.lineTo(tx(s) + d * tw(s) / 2, g.baseY - y); }
        c.stroke();
      });
      c.lineWidth = .7; c.strokeStyle = `rgba(${inkC},${al * .75})`;
      c.beginPath();
      for (let y = 6, k = 0; y < top - 3; y += 6.5, k++) {
        const s = y / th, x = tx(s), w = tw(s) / 2, yy = g.baseY - y, h = Math.min(4, w * .9);
        c.moveTo(x - w, yy + h * .5); c.lineTo(x, yy - h * .5); c.lineTo(x + w, yy + h * .5);   // a chevron
        if (k % 2) { c.moveTo(x - w * .5, yy - h * .2); c.lineTo(x - w * .5, yy + h * .9); c.moveTo(x + w * .5, yy - h * .2); c.lineTo(x + w * .5, yy + h * .9); }
      }
      c.stroke();
      // roots at the base
      c.beginPath();
      [-1, -.45, .4, 1].forEach(d => { c.moveTo(g.x0 + d * wB * .4, g.baseY - 2); c.lineTo(g.x0 + d * wB * 1.1, g.baseY + 1.5); });
      c.stroke();
      crownX = tx(ti); crownY = g.baseY - top;
    }
    // the fronds: the oldest hang low on the outside, the newest stand up in the middle
    const n = Math.round(4 + 9 * G), fi = clamp01((ink - .35) / .65);
    let minX = g.x0 - wB, maxX = g.x0 + wB, minY = crownY;
    const lx = pointer && !still ? pointer.x - lanes[li].left : null, ly = pointer && !still ? pointer.y - TOP : null;
    const young = 1 - ease((G - .1) / .4);   // a young palm's fronds rise from the ground like a vase
    for (let i = 0; i < n; i++) {
      const age = 1 - i / Math.max(1, n - 1), d = i % 2 ? 1 : -1;
      let ang = d * (.12 + (1.25 - .55 * young) * age + J[i] * .12);
      if (i === n - 1) ang = side * .05;
      if (!still) ang += Math.sin(t / 2600 + J[i] * 6 + li * 2) * .028 * (1 + age);
      if (lx !== null) { const dd = Math.hypot(lx - crownX, ly - crownY); if (dd < L * 1.3) ang += (lx > crownX ? -1 : 1) * (1 - dd / (L * 1.3)) * .12; }
      const droop = (.06 + 1.2 * age * age) * (1 - .5 * young) + (1 - vigor) * .7;
      const len = L * (.6 + .4 * age) * (.9 + .1 * J[(i + 5) % 16]);
      const prog = ease((fi - (i / n) * .45) / .55);   // fronds draw in one after another
      const end = frond(c, crownX, crownY, ang, len, droop, prog, inkC, al);
      if (end) { minX = Math.min(minX, end[0]); maxX = Math.max(maxX, end[0]); minY = Math.min(minY, end[1]); }
    }
    // dates from Bloom (green, outlined) and ripe amber dates on the Mighty tree
    if (level >= 3 && th > 20) {
      const di = ease((ink - .8) / .2);
      dates(c, crownX - 2, crownY + 3, -1, level >= 4 ? 14 : 9, level >= 4, inkC, accent, al, di);
      dates(c, crownX + 2, crownY + 4, 1, level >= 4 ? 12 : 8, level >= 4, inkC, accent, al, di);
    }
    // an offshoot at the foot of the Mighty palm
    if (level >= 4) [-1, 1].forEach(d => frond(c, g.x0 + side * wB * 1.6, g.baseY, side * .35 + d * .3, L * .3, .25, ease((ink - .85) / .15), inkC, al * .9));
    tops[li] = [crownX, crownY];
    boxes[li] = { minX: minX - 10, maxX: maxX + 10, minY: minY - 12, maxY: g.baseY + 10 };
  }
  function drawButterflies() { }   // (the palms keep the sides calm: no butterflies)
  function nearVine(cx, cy) {   // is the pointer on one of the palms? (screen coordinates)
    if (W < 70) return false;
    const li = cx < W ? 0 : cx > SW - W ? 1 : -1, b = li < 0 ? null : boxes[li];
    if (!b) return false;
    const lx = cx - lanes[li].left, ly = cy - TOP;
    return lx >= b.minX && lx <= b.maxX && ly >= b.minY && ly <= b.maxY;
  }
  function updateTarget(celebrate) {
    vineTarget = targetFrac();
    const L = window.Quest ? Quest.level().i : 0;
    if (shownLevel !== null && L > shownLevel && celebrate) burst();
    if (L !== level) level = L;
    shownLevel = L;
    if (!running) drawStatic();
  }
  function burst() {   // a new level: a few golden specks rise from the crowns
    lanes.forEach((l, li) => {
      for (let i = 0; i < 8; i++) {
        const p = spawn('spark'); p.lane = li;
        p.x = tops[li][0] + rnd(-W * .25, W * .25); p.y = tops[li][1] + rnd(-6, 14);
        p.vx = rnd(-.5, .5); p.vy = rnd(-1.1, -.3); p.life = 1; p.r = rnd(1, 2);
        parts.push(p);
      }
    });
  }
  function drawStatic() {   // reduced motion or a hidden tab: one still picture of the palms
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
