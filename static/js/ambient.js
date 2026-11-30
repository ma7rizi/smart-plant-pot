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

  // ---- the companion trees -------------------------------------------------------------------------
  // One real-looking tree in each empty side, rooted in a small mound of soil. It grows with every point
  // earned in the missions (not only at a new level): Seed is a sapling with two leaves, Sprout a young
  // tree, Leaf a full green crown, Bloom adds white Omani jasmine, and the Mighty tree adds golden
  // blossoms and butterflies. Branches sway in the breeze, bend away from the pointer and droop while
  // your pot is offline. The shape is the same on every visit (a fixed seed per side).
  let vineH = 0, vineTarget = .08, vigor = 1, vigorTarget = 1, shownLevel = null, flowers = [[], []];
  const tops = [[0, 0], [0, 0]], boxes = [null, null];
  const butterflies = [0, 1, 2, 3].map(i => ({ ph: i * 1.7, lane: i % 2, anchor: .35 + (i % 3) * .2, hue: i % 2 }));
  const STAGES = [.08, .28, .5, .74, 1];   // growth at the start of each level
  function targetFrac() {
    if (!window.Quest) return STAGES[0];
    const L = Quest.level(), a = STAGES[L.i], b = L.to ? STAGES[L.i + 1] : 1;
    return a + (b - a) * Math.min(1, L.pct / 100);
  }
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',');
  function geom() {   // where the tree stands in the lane's own coordinates
    const ground = 14, baseY = H - ground - 8;
    return { baseY, ground, maxLen: Math.max(60, baseY - 40), x0: W * .5 };
  }

  // The tree's skeleton, built once per side: segments with a relative angle, a length, a width share and
  // the distance from the root where they start (b0) and end (b1), so growth can reveal them in order.
  function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function buildTree(seed) {
    const r = rng(seed), R = (a, b) => a + r() * (b - a), nodes = [];
    (function grow(parent, ang, len, w, depth, b0) {
      const n = { parent, ang, len, w, depth, b0, b1: b0 + len, kids: [], ph: R(0, 6.28) };
      const id = nodes.push(n) - 1;
      if (parent >= 0) nodes[parent].kids.push(id);
      if (depth >= 6 || len < .03) { n.tip = true; return; }
      let kids;
      if (depth === 0) kids = [[R(-.06, .06), .62, .74], [-R(.4, .52), .56, .58], [R(.4, .52), .54, .58]];
      else if (depth === 1) kids = [[R(-.1, .1), .74, .7], [-R(.36, .5), .64, .6], [R(.36, .5), .64, .6]];
      else { const s = R(.3, .48); kids = r() < .3 ? [[-s, .74, .6], [R(-.1, .1), .78, .62], [s, .74, .6]] : [[-s + R(-.07, .07), R(.7, .8), .64], [s + R(-.07, .07), R(.7, .8), .64]]; }
      kids.forEach(([a, l, ww]) => grow(id, a, len * l, w * ww, depth + 1, n.b1));
    })(-1, 0, .3, 1, 0, 0);
    // measure the resting shape, then normalise it to a height of 1
    let maxH = 0, minX = 0, maxX = 0;
    const pos = [];
    nodes.forEach((n, i) => {
      const p = n.parent >= 0 ? pos[n.parent] : { x: 0, y: 0, a: 0 }, a = p.a + n.ang;
      const x = p.x + Math.sin(a) * n.len, y = p.y + Math.cos(a) * n.len;
      pos[i] = { x, y, a }; maxH = Math.max(maxH, y); minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    });
    nodes.forEach(n => { n.len /= maxH; n.b0 /= maxH; n.b1 /= maxH; });
    return { nodes, half: Math.max(-minX, maxX) / maxH + .06, path: Math.max(...nodes.map(n => n.b1)) };
  }
  const trees = [buildTree(20260), buildTree(9137)];

  function leaf(c, size, cDark, cLight, alpha) {   // one leaf: pointed oval, a midrib, lit from the top
    const L = size * 1.7, w = size * .55;
    const g = c.createLinearGradient(0, -w, 0, w);
    g.addColorStop(0, `rgba(${cLight},${alpha})`); g.addColorStop(1, `rgba(${cDark},${alpha})`);
    c.fillStyle = g;
    c.beginPath(); c.moveTo(0, 0);
    c.quadraticCurveTo(L * .45, -w * 1.25, L, 0); c.quadraticCurveTo(L * .45, w * 1.25, 0, 0); c.fill();
    c.strokeStyle = `rgba(255,255,255,${alpha * .28})`; c.lineWidth = .7;
    c.beginPath(); c.moveTo(L * .08, 0); c.lineTo(L * .86, 0); c.stroke();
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
  function ground(c, li, x, y, t, still, bw) {   // a mound of soil with roots and a few blades of grass
    const rw = Math.min(W * .42, 46), dk = dark();
    const sg = c.createLinearGradient(0, y - 8, 0, y + 12);
    sg.addColorStop(0, dk ? 'rgb(96,70,48)' : 'rgb(140,100,66)'); sg.addColorStop(1, dk ? 'rgb(52,38,28)' : 'rgb(104,74,50)');
    c.fillStyle = sg; c.beginPath(); c.ellipse(x, y + 4, rw, 9, 0, Math.PI, 0); c.lineTo(x + rw, y + 12); c.lineTo(x - rw, y + 12); c.fill();
    // roots flaring into the soil
    c.strokeStyle = dk ? 'rgb(78,54,38)' : 'rgb(96,66,44)'; c.lineCap = 'round';
    [[-1, .9], [1, .85], [-1, .5], [1, .45]].forEach(([d, k], i) => {
      c.lineWidth = Math.max(1, bw * (i < 2 ? .42 : .26));
      c.beginPath(); c.moveTo(x + d * bw * .2, y - 2); c.quadraticCurveTo(x + d * rw * .35 * k, y + 1, x + d * rw * .8 * k, y + 6 + i); c.stroke();
    });
    // grass
    c.strokeStyle = dk ? 'rgba(90,170,100,.8)' : 'rgba(60,140,70,.85)'; c.lineWidth = 1.1;
    for (let i = 0; i < 9; i++) {
      const gx = x - rw * .9 + (i / 8) * rw * 1.8, h = 5 + (i * 37 % 5), sw = still ? 0 : Math.sin(t / 900 + i + li) * 2;
      c.beginPath(); c.moveTo(gx, y + 3); c.quadraticCurveTo(gx + sw * .5, y + 3 - h * .6, gx + sw, y + 3 - h); c.stroke();
    }
  }
  function drawVine(li, t, still) {   // (kept the old name: it now draws the tree)
    const c = lanes[li].ctx, g = geom(), T = trees[li], G = Math.max(.02, vineH);
    // natural proportions: the grown tree is as tall as its crown can be wide in this side (a little slimmer at most)
    const full = Math.min(g.maxLen * .8, (W * .5 - 10) / T.half * 2.3);
    const scale = full * (.24 + .76 * G), reveal = (.1 + .9 * G) * T.path;
    const xs = Math.min(1, (W * .5 - 10) / (T.half * scale));
    const bw = Math.min(W * .12, 2.5 + full * .05 * G);   // trunk width at the base
    const dk = dark(), al = dk ? .9 : .95;
    const barkD = mix(dk ? [70, 48, 34] : [92, 62, 42], [96, 88, 70], 1 - vigor), barkL = dk ? '140,102,72' : '168,124,88';
    const D = mix([34, 120, 66], [124, 108, 58], 1 - vigor), Lt = mix([118, 214, 128], [182, 160, 96], 1 - vigor);
    const lx = pointer && !still ? pointer.x - lanes[li].left : null, ly = pointer && !still ? pointer.y - TOP : null;
    const pos = [], leaves = [], tipsOut = [];
    let minX = g.x0, maxX = g.x0, minY = g.baseY;
    flowers[li] = [];
    ground(c, li, g.x0, g.baseY, t, still, bw);
    T.nodes.forEach((n, i) => {
      const p = n.parent >= 0 ? pos[n.parent] : { x: g.x0, y: g.baseY, a: 0, on: true, w: bw };
      if (!p || !p.on) { pos[i] = { on: false }; return; }
      const vis = Math.max(0, Math.min(1, (reveal - n.b0) / Math.max(1e-4, n.b1 - n.b0)));
      if (vis <= 0) { pos[i] = { on: false }; return; }
      let a = p.a + n.ang;
      if (!still) a += Math.sin(t / 2100 + n.ph + li * 2) * .022 * n.depth;   // the breeze moves the thin branches most
      a += (1 - vigor) * .16 * n.depth * Math.sign(n.ang || (li ? -1 : 1));      // offline: branches droop
      const L = n.len * scale * vis;
      let x = p.x + Math.sin(a) * L * xs, y = p.y - Math.cos(a) * L;
      if (lx !== null) {   // bend away from the pointer
        const d = Math.hypot(lx - x, ly - y);
        if (d < 90) { const k = (90 - d) / 90 * .06 * n.depth; a += lx > x ? -k : k; x = p.x + Math.sin(a) * L * xs; y = p.y - Math.cos(a) * L; }
      }
      const w0 = p.w, w1 = Math.max(.6, bw * n.w * .78);
      // the branch: a tapered quad, then a lighter stripe on the lit side
      const nx = Math.cos(a), ny = Math.sin(a);
      c.fillStyle = `rgba(${barkD},${al})`;
      c.beginPath();
      c.moveTo(p.x - nx * w0 / 2, p.y - ny * w0 / 2); c.lineTo(x - nx * w1 / 2, y - ny * w1 / 2);
      c.lineTo(x + nx * w1 / 2, y + ny * w1 / 2); c.lineTo(p.x + nx * w0 / 2, p.y + ny * w0 / 2); c.closePath(); c.fill();
      c.beginPath(); c.arc(x, y, w1 / 2, 0, 6.29); c.fill();
      if (w0 > 2.2) {
        c.strokeStyle = `rgba(${barkL},${al * .55})`; c.lineWidth = Math.max(.6, w0 * .22); c.lineCap = 'round';
        c.beginPath(); c.moveTo(p.x - nx * w0 * .22, p.y - ny * w0 * .22); c.lineTo(x - nx * w1 * .22, y - ny * w1 * .22); c.stroke();
      }
      if (n.depth === 0 && w0 > 5) {   // bark lines on the trunk
        c.strokeStyle = `rgba(30,20,14,${al * .35})`; c.lineWidth = .8;
        [-.18, .14].forEach(o => { c.beginPath(); c.moveTo(p.x + nx * w0 * o, p.y + ny * w0 * o - 4); c.lineTo(x + nx * w1 * o, y + ny * w1 * o + 6); c.stroke(); });
      }
      pos[i] = { x, y, a, on: vis >= 1, w: w1 };
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y);
      // leaves grow on the outer branches, and a bud sits at the end of a branch that is still growing
      const leafy = n.depth >= (level >= 2 ? 2 : 3) || n.tip;
      if (leafy && vis > .25) leaves.push([x, y, a, n, Math.min(1, (vis - .25) / .5)]);
      else if (vis < 1) tipsOut.push([x, y, a, n]);
    });
    // the crown: rounded clumps of foliage, lit from the top left, with single leaves on their edges
    const clump = Math.max(5, full * .05), per = level >= 2 ? 4 : 3, size = 3.4 + Math.min(3, level * .8);
    const shade = (x, y, r, k) => {
      const rg = c.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r);
      rg.addColorStop(0, `rgba(${Lt},${al})`); rg.addColorStop(.65, `rgba(${D},${al})`); rg.addColorStop(1, `rgba(${mix(D.split(',').map(Number), [10, 40, 24], .45)},${al * k})`);
      c.fillStyle = rg; c.beginPath(); c.arc(x, y, r, 0, 6.29); c.fill();
    };
    if (level >= 1 || G > .2) leaves.forEach(([x, y, a, n, gr]) => {
      const r = clump * gr * (level >= 2 ? 1 : .7) * (n.tip ? .9 : 1.1);
      if (r < 1.5) return;
      for (let j = 0; j < 3; j++) shade(x + Math.cos(n.ph + j * 2.1) * r * .55, y + Math.sin(n.ph + j * 2.1) * r * .45 - r * .2, r * (.7 + .12 * j), .95);
    });
    leaves.forEach(([x, y, a, n, gr], k) => {
      for (let j = 0; j < per; j++) {
        const flutter = still ? 0 : Math.sin(t / 1250 + n.ph + j) * .16;
        let ang = a - Math.PI / 2 + (j - (per - 1) / 2) * (2.6 / per) + flutter;
        ang += (1 - vigor) * .8 * (Math.cos(ang) > 0 ? 1 : -1);   // wilting leaves hang down
        const off = level >= 1 ? clump * gr * .7 : 0;
        c.save(); c.translate(x + Math.cos(ang) * off, y + Math.sin(ang) * off); c.rotate(ang);
        leaf(c, size * gr * (.8 + .25 * Math.sin(n.ph * 3 + j)), D, Lt, al * (.7 + .3 * gr)); c.restore();
      }
      // flowers from Bloom: white jasmine; on the Mighty tree some turn golden
      const flowerAt = level === 3 ? k % 5 === 2 : level >= 4 ? k % 4 === 1 : false;
      if (flowerAt && gr > .6) {
        const fx = x + Math.cos(n.ph) * clump * .5, fy = y - clump * .3, open = Math.max(.35, Math.min(1, (gr - .6) * 2.5) * vigor);
        c.save(); c.translate(fx, fy); c.rotate(still ? 0 : Math.sin(t / 2100 + k) * .2); jasmine(c, 5.5, open, level >= 4 && k % 2 === 0); c.restore();
        flowers[li].push([fx, fy]);
      }
    });
    tipsOut.forEach(([x, y, a]) => {   // buds: two tiny new leaves
      [-1, 1].forEach(d => { c.save(); c.translate(x, y); c.rotate(a - Math.PI / 2 + d * .6); leaf(c, 3.2, D, Lt, al); c.restore(); });
    });
    tops[li] = [g.x0, minY];
    boxes[li] = { minX: minX - 12, maxX: maxX + 12, minY: minY - 14, maxY: g.baseY + 12 };
  }
  function drawButterflies(t) {   // from Bloom: butterflies visit the flowers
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
  function nearVine(cx, cy) {   // is the pointer on one of the trees? (screen coordinates)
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
  function burst() {   // a new level: golden sparkles rise from the tops of both trees
    lanes.forEach((l, li) => {
      for (let i = 0; i < 14; i++) {
        const p = spawn('spark'); p.lane = li;
        p.x = tops[li][0] + rnd(-W * .3, W * .3); p.y = tops[li][1] + rnd(-6, 20);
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
