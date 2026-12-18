// Sprout for Oman: an interactive (simplified) map of Oman's governorates, the Sprout forest that every
// finished mission grows, the farming map with a planting calendar, the aflaj and the water a smart pot saves,
// palm health, and today's weather for your city (Open-Meteo, no key). Texts are in i18n-oman.js.
(function () {
  const { $, $$, esc, api, post, toast, num, icon } = UI;
  const { t } = I18N;
  const S = window.Sprout;
  const on = (page, fn) => document.addEventListener('sprout:page', e => { if (e.detail.page === page) fn(); });
  const reduced = () => document.documentElement.classList.contains('reduce-motion');
  const NS = 'http://www.w3.org/2000/svg';

  // ---- the map: a simplified drawing of Oman's governorates (not to scale) -------------------
  const REGIONS = {
    musandam: { pts: '92,8 108,12 112,34 100,46 90,30', label: [101, 28], city: [26.18, 56.25] },
    batinah: { pts: '110,78 150,105 175,123 160,140 120,118 92,100', label: [133, 108], city: [24.35, 56.71] },
    dhahirah: { pts: '70,88 110,78 92,100 120,118 105,160 52,175 55,130', label: [83, 132], city: [23.23, 56.52] },
    muscat: { pts: '175,123 185,128 205,137 195,155 170,150 160,140', label: [183, 140], city: [23.59, 58.41] },
    dakhiliyah: { pts: '120,118 160,140 170,150 195,155 185,195 140,200 105,160', label: [150, 168], city: [22.93, 57.53] },
    sharqiyah: { pts: '205,137 215,140 250,165 268,185 258,215 235,242 200,230 185,195 195,155', label: [226, 192], city: [22.57, 59.53] },
    wusta: { pts: '52,175 105,160 140,200 185,195 200,230 235,242 215,285 185,316 150,300 90,290 40,282 40,240 45,200', label: [130, 245], city: [19.66, 57.70] },
    dhofar: { pts: '40,282 90,290 150,300 185,316 160,350 130,372 95,385 60,392 55,360', label: [102, 345], city: [17.02, 54.09] },
  };
  const IDS = Object.keys(REGIONS);
  const el = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };
  function drawMap(host, onPick, selected) {
    host.innerHTML = '';
    const svg = el('svg', { viewBox: '20 0 270 400', class: 'oman-svg', role: 'group', 'aria-label': t('map.aria') }, host);
    el('rect', { x: 20, y: 0, width: 270, height: 400, class: 'om-sea' }, svg);
    const shapes = {};
    IDS.forEach(id => {
      const r = REGIONS[id];
      const g = el('g', { class: 'om-region' + (id === selected ? ' on' : ''), 'data-r': id, tabindex: 0, role: 'button', 'aria-label': t('map.r.' + id + '.n') }, svg);
      shapes[id] = el('polygon', { points: r.pts }, g);
      const tx = el('text', { x: r.label[0], y: r.label[1], 'text-anchor': 'middle', class: 'om-label' }, g);
      tx.textContent = t('map.r.' + id + '.n');
      const pick = () => { svg.querySelectorAll('.om-region').forEach(n => n.classList.toggle('on', n === g)); onPick && onPick(id); };
      g.addEventListener('click', pick);
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    });
    return { svg, shapes };
  }
  // a seeded random point inside a region (for placing trees the same way every time)
  function inside(px, py, pts) {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function spots(id, n) {
    const pts = REGIONS[id].pts.split(' ').map(p => p.split(',').map(Number));
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    let seed = id.length * 9973, out = [];
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let k = 0; out.length < n && k < n * 40; k++) {
      const x = Math.min(...xs) + rnd() * (Math.max(...xs) - Math.min(...xs)), y = Math.min(...ys) + rnd() * (Math.max(...ys) - Math.min(...ys));
      if (inside(x, y, pts)) out.push([x, y]);
    }
    return out;
  }

  // ---- the Sprout forest ----------------------------------------------------------------------
  const RKEY = 'sprout-region';
  const myRegion = () => { try { return localStorage.getItem(RKEY) || 'muscat'; } catch (err) { return 'muscat'; } };
  let lastTotal = null;
  async function paintForest() {
    let d;
    try { d = await api('/api/forest'); } catch (err) { return; }
    const { svg } = drawMap($('#forestMap'), id => { try { localStorage.setItem(RKEY, id); } catch (err) { } paintRegions(); }, myRegion());
    // each tree drawn stands for `per` trees, so the map never gets crowded
    const per = Math.max(1, Math.ceil(d.total / 260));
    let delay = 0;
    IDS.forEach(id => {
      const n = Math.ceil(d.regions[id] / per);
      spots(id, n).forEach(([x, y]) => {
        const g = el('g', { class: 'om-tree', transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, svg);
        g.style.animationDelay = (reduced() ? 0 : Math.min(2400, delay += 18)) + 'ms';
        el('rect', { x: -.6, y: 0, width: 1.2, height: 3.2, class: 'om-trunk' }, g);
        el('circle', { cx: 0, cy: -1, r: 3.2, class: 'om-crown' }, g);
      });
    });
    countUp($('#forestNum'), lastTotal || 0, d.total);
    lastTotal = d.total;
    $('#forestToday').textContent = t('forest.today', { n: num(d.today) }) + (per > 1 ? ' · ' + t('forest.per', { n: per }) : '');
    paintRegions();
  }
  function paintRegions() {
    const cur = myRegion();
    $('#forestRegions').innerHTML = IDS.map(id => `<button type="button" data-r="${id}" class="${id === cur ? 'on' : ''}">${esc(t('map.r.' + id + '.n'))}</button>`).join('');
  }
  $('#forestRegions').addEventListener('click', e => {
    const b = e.target.closest('[data-r]'); if (!b) return;
    try { localStorage.setItem(RKEY, b.dataset.r); } catch (err) { }
    paintRegions(); toast(t('forest.regionSet', { r: t('map.r.' + b.dataset.r + '.n') }), '', 'good', 'leaf');
  });
  function countUp(node, from, to) {
    if (reduced() || to === from) { node.textContent = num(to); return; }
    const t0 = performance.now();
    const step = now => { const k = Math.min(1, (now - t0) / 1200), e = 1 - Math.pow(1 - k, 3); node.textContent = num(Math.round(from + (to - from) * e)); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  // A finished mission plants one tree in your region (called by quest.js).
  S.plantTree = async (n = 1) => {
    let d = null;
    for (let i = 0; i < n; i++) { try { d = await post('/api/forest/plant', { region: myRegion() }); } catch (err) { break; } }
    if (!d) return;
    toast(t(n > 1 ? 'forest.plantedMany' : 'forest.planted', { n, r: t('map.r.' + myRegion() + '.n') }), t('forest.plantedT', { n: num(d.total) }), 'good', 'leaf');
    if (S.minty) S.minty.react('love');
  };

  // ---- the farming map and the planting calendar ----------------------------------------------
  let mapPick = 'muscat';
  function paintMap() {
    drawMap($('#omanMap'), id => { mapPick = id; paintInfo(); }, mapPick);
    paintInfo();
    const m = new Date().getMonth() + 1;
    const SEASONS = [[9, 11, 'seed'], [12, 2, 'leaf'], [3, 4, 'flower'], [5, 8, 'sun']];
    $('#seasonCal').innerHTML = SEASONS.map(([a, b, e], i) => {
      const now = a <= b ? m >= a && m <= b : m >= a || m <= b;
      return `<div class="card pad season ${now ? 'now' : ''}" style="--d:${i * 70}ms"><span class="season-e">${icon(e)}</span>
        <b>${esc(t('cal.s' + (i + 1)))}</b><small>${esc(t('cal.s' + (i + 1) + 'm'))}</small><p>${esc(t('cal.s' + (i + 1) + 'T'))}</p>${now ? `<span class="tag">${esc(t('cal.now'))}</span>` : ''}</div>`;
    }).join('');
  }
  function paintInfo() {
    const id = mapPick;
    $('#mapInfo').innerHTML = `<h2>${esc(t('map.r.' + id + '.n'))}</h2>
      <p class="map-climate">${icon('thermo')} ${esc(t('map.r.' + id + '.c'))}</p>
      <h3>${esc(t('map.plants'))}</h3><p>${esc(t('map.r.' + id + '.p'))}</p>
      <h3>${esc(t('map.tip'))}</h3><p>${esc(t('map.r.' + id + '.t'))}</p>
      <div class="map-weather" id="mapWeather"><span class="spinner" aria-hidden="true"></span></div>`;
    weatherFor(id).then(w => { const box = $('#mapWeather'); if (box && mapPick === id) box.innerHTML = w ? weatherHTML(w, id) : `<small>${esc(t('wx.none'))}</small>`; });
  }

  // ---- today's weather (Open-Meteo: free, no key; only the city's coordinates are sent) ------------
  const wxCache = {};
  async function weatherFor(id) {
    const c = wxCache[id];
    if (c && Date.now() - c.at < 20 * 60e3) return c.w;
    const [lat, lon] = REGIONS[id].city;
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m&daily=temperature_2m_max,uv_index_max,precipitation_sum&timezone=auto&forecast_days=2`);
      if (!r.ok) return null;
      const d = await r.json();
      const w = { now: d.current.temperature_2m, hum: d.current.relative_humidity_2m, max: d.daily.temperature_2m_max[0], uv: d.daily.uv_index_max[0], rain: d.daily.precipitation_sum[0],
        max2: d.daily.temperature_2m_max[1], rain2: d.daily.precipitation_sum[1] };   // max2, rain2: tomorrow
      wxCache[id] = { at: Date.now(), w };
      return w;
    } catch (err) { return null; }
  }
  // Advice from simple temperature limits (the same 30 °C "hot" limit as the pot). Weather never changes the plant's state.
  function wxAdvice(w) {
    if (w.rain >= 1) return t('wx.rain');
    if (w.max >= 38) return t('wx.veryHot');
    if (w.max > 30) return t('wx.hot');
    if (w.hum < 25) return t('wx.dry');
    if (w.max < 15) return t('wx.cold');
    return t('wx.mild');
  }
  function weatherHTML(w, id) {
    return `<div class="wx-row"><span class="wx-temp">${num(Math.round(w.now))}°</span>
      <span class="wx-meta"><b>${esc(t('wx.in', { c: t('map.r.' + id + '.city') }))}</b><small>${esc(t('wx.line', { max: Math.round(w.max), h: Math.round(w.hum), uv: Math.round(w.uv) }))}</small></span></div>
      <p class="wx-advice">${esc(wxAdvice(w))}</p><small class="caption">${esc(t('wx.src'))}</small>`;
  }
  const CKEY = 'sprout-city';
  async function paintWeather() {
    const box = $('#weatherCard'); if (!box) return;
    let id = 'muscat';
    try { id = localStorage.getItem(CKEY) || 'muscat'; } catch (err) { }
    box.innerHTML = `<h2>${icon('sun')}<span>${esc(t('wx.title'))}</span>
      <label class="select push-end"><span class="sr">${esc(t('wx.city'))}</span><select id="wxCity">${IDS.map(r => `<option value="${r}" ${r === id ? 'selected' : ''}>${esc(t('map.r.' + r + '.city'))}</option>`).join('')}</select></label></h2>
      <div id="wxBody"><span class="spinner" aria-hidden="true"></span></div>`;
    const w = await weatherFor(id);
    $('#wxBody').innerHTML = w ? weatherHTML(w, id) : `<small>${esc(t('wx.none'))}</small>`;
    if (w && S.minty && w.max >= 38 && !paintWeather.told) { paintWeather.told = true; setTimeout(() => S.minty.say(t('wx.minty', { c: t('map.r.' + id + '.city'), max: Math.round(w.max) })), 2500); }
  }
  document.addEventListener('change', e => {
    if (e.target.id !== 'wxCity') return;
    try { localStorage.setItem(CKEY, e.target.value); } catch (err) { }
    paintWeather();
  });

  // ---- the aflaj and the water the pot saves ------------------------------------------------------
  function drawFalaj() {
    const svg = $('#falajSvg'); svg.innerHTML = '';
    // the mountain, the ground and the village
    el('path', { d: 'M0 300 L0 90 L70 30 L150 70 L210 120 L800 150 L800 300 Z', class: 'fj-ground' }, svg);
    el('path', { d: 'M0 90 L70 30 L150 70 L210 120 L800 150', class: 'fj-surface' }, svg);
    // the mother well and the access shafts going down to the tunnel
    const tunnel = 'M60 250 L620 200';
    [[60, 52, 250], [180, 100, 239], [300, 129, 228], [420, 136, 218], [540, 143, 207]].forEach(([x, top, bot], i) => {
      el('rect', { x: x - 5, y: top, width: 10, height: bot - top, class: i ? 'fj-shaft' : 'fj-mother' }, svg);
      el('ellipse', { cx: x, cy: top, rx: 12, ry: 4, class: 'fj-mouth' }, svg);
    });
    el('path', { d: tunnel, class: 'fj-tunnel' }, svg);
    el('path', { d: tunnel + ' L700 152', class: 'fj-water' }, svg);   // the water flows down the gentle slope and comes out
    el('path', { d: 'M700 152 L790 152', class: 'fj-water fj-open' }, svg);
    // the groundwater at the foot of the mountain
    el('path', { d: 'M0 262 Q40 250 80 258 L80 300 L0 300 Z', class: 'fj-aquifer' }, svg);
    // palm grove at the end
    [[720, 150], [752, 148], [784, 150]].forEach(([x, y]) => {
      el('rect', { x: x - 2, y: y - 34, width: 4, height: 34, class: 'fj-trunk' }, svg);
      for (let k = 0; k < 6; k++) el('path', { d: `M${x} ${y - 34} q${(k - 2.5) * 9} -10 ${(k - 2.5) * 16} 4`, class: 'fj-frond' }, svg);
    });
    const label = (x, y, key) => { const tx = el('text', { x, y, class: 'fj-label', 'text-anchor': 'middle' }, svg); tx.textContent = t(key); };
    label(60, 22, 'water.lMother'); label(300, 118, 'water.lShafts'); label(340, 268, 'water.lTunnel'); label(752, 100, 'water.lFarm');
  }
  async function paintWater() {
    drawFalaj();
    $('#falajSteps').innerHTML = [1, 2, 3, 4].map(i => `<li class="card pad reveal in" style="--d:${i * 80}ms"><span class="how-n">${i}</span><div><b>${esc(t('water.s' + i))}</b><p>${esc(t('water.s' + i + 'T'))}</p></div></li>`).join('');
    $('#waterTips').innerHTML = [1, 2, 3, 4].map(i => `<li>${esc(t('water.tip' + i))}</li>`).join('');
    const box = $('#waterSaved');
    if (!S.user) { box.innerHTML = `<h3>${icon('drop')} ${esc(t('water.savedTitle'))}</h3><p>${esc(t('water.savedVisitor'))}</p>`; return; }
    let d;
    try { d = await api('/api/water/saved'); } catch (err) { return; }
    box.innerHTML = d.empty ? `<h3>${icon('drop')} ${esc(t('water.savedTitle'))}</h3><p>${esc(t('water.savedEmpty'))}</p>`
      : `<h3>${icon('drop')} ${esc(t('water.savedTitle'))}</h3><div class="water-bars">
        <div><small>${esc(t('water.schedule'))}</small><span class="wb"><i style="width:100%"></i></span><b>${num(d.schedule)}</b></div>
        <div><small>${esc(t('water.smart'))}</small><span class="wb smart"><i style="width:${Math.max(4, 100 * d.waterings / d.schedule)}%"></i></span><b>${num(d.waterings)}</b></div></div>
        <p class="water-big">${esc(t('water.savedLine', { n: num(d.saved), l: num(d.litres, 1) }))}</p><small class="caption">${esc(t('water.savedNote', { days: d.days, ml: d.cup_ml }))}</small>`;
  }
  // reading to the end of the page finishes the water mission
  let waterObs = null;
  function watchWaterEnd() {
    if (!('IntersectionObserver' in window)) return;
    if (waterObs) waterObs.disconnect();
    waterObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting && window.Quest) Quest.mark('water'); }), { threshold: .5 });
    waterObs.observe($('#waterEnd'));
  }

  // ---- palm health ---------------------------------------------------------------------------------
  const PALM = [['dubas', 'bug'], ['weevil', 'bug'], ['salt', 'warn']];
  const PQ = [1, 0, 2];   // right answers of the three palm questions
  let pq = { i: 0, score: 0, answered: false };
  function paintPalm() {
    $('#palmCards').innerHTML = PALM.map(([k, e], i) => `<article class="card pad palm-card" style="--d:${i * 90}ms"><span class="palm-e">${icon(e)}</span>
      <h2>${esc(t('palm.' + k))}</h2><p class="subline">${esc(t('palm.' + k + 'T'))}</p>
      <h3>${esc(t('palm.signs'))}</h3><p>${esc(t('palm.' + k + 'S'))}</p>
      <h3>${esc(t('palm.do'))}</h3><p>${esc(t('palm.' + k + 'D'))}</p></article>`).join('');
    pq = { i: 0, score: 0, answered: false };
    paintPalmQ();
  }
  function paintPalmQ() {
    const box = $('#palmQuiz');
    if (pq.i >= 3) {
      box.innerHTML = `<h3>${icon('palm')} ${esc(t('palm.qDone', { s: pq.score }))}</h3><button type="button" class="btn small" id="palmAgain">${icon('repeat')} ${esc(t('quiz.again'))}</button>`;
      if (window.Quest) Quest.mark('palm');
      return;
    }
    const n = pq.i + 1, opts = t(`palm.q${n}.a`).split('|');
    box.innerHTML = `<small class="eyebrow">${esc(t('palm.qTitle', { i: n }))}</small><h3>${esc(t(`palm.q${n}.q`))}</h3>
      <div class="qs-opts">${opts.map((o, i) => `<button type="button" class="qs-opt c${i}" data-i="${i}" style="--d:${i * 60}ms"><span class="qs-letter">${i + 1}</span><span class="qs-text">${esc(o)}</span></button>`).join('')}</div>
      <p class="qs-why" hidden></p>`;
  }
  $('#palmQuiz').addEventListener('click', e => {
    if (e.target.closest('#palmAgain')) { pq = { i: 0, score: 0, answered: false }; paintPalmQ(); return; }
    const b = e.target.closest('.qs-opt'); if (!b || pq.answered) return;
    pq.answered = true;
    const right = PQ[pq.i], ok = +b.dataset.i === right;
    if (ok) pq.score++;
    $$('#palmQuiz .qs-opt').forEach(x => { x.disabled = true; if (+x.dataset.i === right) x.classList.add('right'); });
    if (!ok) b.classList.add('wrong');
    const why = $('#palmQuiz .qs-why');
    why.innerHTML = icon(ok ? 'check' : 'bulb') + ' ' + esc(t(`palm.q${pq.i + 1}.why`)); why.hidden = false;
    setTimeout(() => { pq.i++; pq.answered = false; paintPalmQ(); }, reduced() ? 600 : 2200);
  });

  // ---- wiring ----------------------------------------------------------------------------------------
  on('forest', paintForest);
  on('map', paintMap);
  on('water', () => { paintWater(); watchWaterEnd(); });
  on('palm', paintPalm);
  on('dashboard', paintWeather);
  I18N.onChange(() => {
    const p = document.body.dataset.page;
    ({ forest: paintForest, map: paintMap, water: paintWater, palm: paintPalm, dashboard: paintWeather }[p] || (() => { }))();
  });
  S.oman = { regions: IDS, weatherFor, city: () => { try { return localStorage.getItem(CKEY) || 'muscat'; } catch (err) { return 'muscat'; } } };
})();
