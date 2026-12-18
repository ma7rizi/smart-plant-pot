// Hands-on labs: the camera light meter, "What plant is this?" (an AI guess from a photo), the photosynthesis
// lab, and "inspect a moment" on the history charts (the pot's own rules explain that reading).
(function () {
  const { $, $$, esc, post, toast, num, icon } = UI;
  const { t } = I18N;
  const S = window.Sprout;
  if (!window.Mascot) return;
  const on = (page, fn) => document.addEventListener('sprout:page', e => { if (e.detail.page === page) fn(); });
  const reduced = () => document.documentElement.classList.contains('reduce-motion');
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };

  // ---- the light meter: the phone's camera estimates how bright a spot is ----------------------
  // Cameras adjust their exposure by themselves, so this is a rough guide in five bands, not lux. The picture
  // never leaves the phone.
  const BANDS = [[22, 'dark', 'sleeping', 4], [60, 'low', 'neutral', 22], [115, 'medium', 'happy', 48], [180, 'bright', 'love', 74], [256, 'sun', 'dazzled', 95]];
  let lmStream = null, lmTimer = null, lmMinty = null, lmBandNow = null;
  async function lmStart() {
    if (lmStream) { lmStop(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast(t('lm.noCam'), '', 'warn'); return; }
    try { lmStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); }
    catch (err) { toast(t('lm.denied'), '', 'warn'); return; }
    const v = $('#lmVideo'); v.srcObject = lmStream; await v.play().catch(() => { });
    $('#lmStart').querySelector('span').textContent = t('lm.stop');
    const c = $('#lmCanvas'), ctx = c.getContext('2d', { willReadFrequently: true });
    lmTimer = setInterval(() => {
      if (!v.videoWidth) return;
      ctx.drawImage(v, 0, 0, c.width, c.height);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += .2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2];
      showBand(sum / (d.length / 4));
    }, 400);
  }
  function lmStop() {
    clearInterval(lmTimer);
    if (lmStream) lmStream.getTracks().forEach(tr => tr.stop());
    lmStream = null;
    $('#lmStart').querySelector('span').textContent = t('lm.start');
  }
  function showBand(y) {
    const b = BANDS.find(x => y < x[0]) || BANDS[4];
    $('#lmNeedle').style.insetInlineStart = Math.min(97, Math.max(3, y / 255 * 100)) + '%';
    if (b[1] === lmBandNow) return;
    lmBandNow = b[1];
    $('#lmBand').textContent = t('lm.b.' + b[1]);
    $('#lmText').textContent = t('lm.b.' + b[1] + 'T');
    lmMinty.setMood(b[2]); lmMinty.react('wow');
  }
  $('#lmStart').addEventListener('click', lmStart);
  on('lightmeter', () => {
    if (!lmMinty) lmMinty = Mascot.create($('#lmMascot'), { mood: 'neutral' });
    if (!lmBandNow) { $('#lmBand').textContent = t('lm.ready'); $('#lmText').textContent = t('lm.readyT'); }
  });
  document.addEventListener('sprout:page', e => { if (e.detail.page !== 'lightmeter' && lmStream) lmStop(); });

  // ---- What plant is this? ---------------------------------------------------------------------------
  let idPhoto = null;
  $('#idFile').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      idPhoto = await UI.resizeImage(f);
      $('#idPreview').src = idPhoto; $('#idPreview').hidden = false; $('#idSend').disabled = false;
    } catch (err) { idPhoto = null; toast(err.message, '', 'warn'); }
  });
  $('#idSend').addEventListener('click', async () => {
    if (!idPhoto) return;
    const btn = $('#idSend'), box = $('#idResult');
    btn.disabled = true; btn.textContent = t('id.looking');
    box.hidden = false; box.innerHTML = `<div class="id-scan"><div class="lab-mascot" id="idMinty"></div><p>${esc(t('id.looking'))}</p></div>`;
    const m = Mascot.create($('#idMinty'), { mood: 'think' }); m.react('wow');
    try {
      const d = await post('/api/ai/identify', { image: idPhoto, lang: I18N.lang() });
      if (!d.is_plant) { box.innerHTML = `<h2>${icon('help')} ${esc(t('id.notPlant'))}</h2><p>${esc(t('id.notPlantT'))}</p>`; return; }
      box.innerHTML = `<div class="id-head"><div class="lab-mascot" id="idMinty2"></div><div><span class="tag id-conf ${d.confidence}">${esc(t('id.conf.' + d.confidence))}</span>
        <h2></h2><i class="latin" dir="ltr"></i></div></div>
        <h3>${icon('pot')} ${esc(t('id.care'))}</h3><p class="id-care"></p><h3>${icon('map')} ${esc(t('id.oman'))}</h3><p class="id-oman"></p>
        <p class="doc-warn">${esc(t('id.guess'))}</p>`;
      box.querySelector('h2').textContent = d.name; box.querySelector('.latin').textContent = d.latin;
      box.querySelector('.id-care').textContent = d.care; box.querySelector('.id-oman').textContent = d.oman_tip;
      Mascot.create($('#idMinty2'), { mood: d.confidence === 'high' ? 'love' : 'happy' }).react('dance');
      if (window.Quest) Quest.mark('identify');
    } catch (err) {
      box.innerHTML = `<p>${esc(err.status === 503 ? t('id.off') : err.message)}</p>`;
    } finally { btn.disabled = false; btn.textContent = t('id.send'); }
  });

  // ---- the photosynthesis lab --------------------------------------------------------------------------
  // light + water + carbon dioxide -> sugar + oxygen. The slowest ingredient sets the pace (the limiting factor).
  const PS = [['light', 'sun', 70], ['water', 'drop', 35], ['co2', 'bubble', 60]];
  let psBuilt = false, psRaf = 0, psDone = false, psTouched = false;
  function buildPhoto() {
    $('#photoSliders').innerHTML = PS.map(([k, e, v]) => `<div class="slider-row lab-slider"><label for="ps-${k}"><span class="lab-emoji" aria-hidden="true">${icon(e)}</span>${esc(t('photo.' + k))}<output id="pso-${k}"></output></label>
      <input type="range" id="ps-${k}" min="0" max="100" step="1" value="${v}"></div>`).join('');
    PS.forEach(([k]) => $('#ps-' + k).addEventListener('input', () => { psTouched = true; updatePhoto(); }));
    const svg = $('#photoSvg'); svg.innerHTML = '';
    el('rect', { x: 0, y: 0, width: 520, height: 380, class: 'ps-sky' }, svg);
    const sun = el('g', { class: 'ps-sun', transform: 'translate(70 70)' }, svg);
    for (let i = 0; i < 12; i++) el('line', { x1: 0, y1: -34, x2: 0, y2: -50, transform: `rotate(${i * 30})`, class: 'ps-ray' }, sun);
    el('circle', { r: 26, class: 'ps-sun-core' }, sun);
    el('rect', { x: 0, y: 320, width: 520, height: 60, class: 'ps-soil' }, svg);
    el('path', { d: 'M260 330 C258 280 262 240 260 200', class: 'ps-stem' }, svg);
    for (let i = 0; i < 5; i++) el('path', { d: `M260 ${340 + i * 4} q${(i - 2) * 22} 14 ${(i - 2) * 34} 30`, class: 'ps-root' }, svg);
    el('path', { d: 'M260 200 C190 190 150 130 175 80 C230 85 280 120 290 170 C292 185 280 198 260 200 Z', class: 'ps-leaf' }, svg);
    el('path', { d: 'M260 200 C230 160 205 120 178 84', class: 'ps-vein' }, svg);
    el('g', { id: 'psParts' }, svg);
    const label = (x, y, key) => { const tx = el('text', { x, y, class: 'ps-label', 'text-anchor': 'middle' }, svg); tx.textContent = t(key); };
    label(70, 140, 'photo.lLight'); label(420, 120, 'photo.lO2'); label(80, 250, 'photo.lCo2'); label(380, 360, 'photo.lWater'); label(225, 230, 'photo.lSugar');
    psBuilt = I18N.lang();
    updatePhoto();
    loopPhoto();
  }
  const val = k => +$('#ps-' + k).value;
  function updatePhoto() {
    PS.forEach(([k]) => { const i = $('#ps-' + k); i.style.setProperty('--p', i.value + '%'); $('#pso-' + k).textContent = i.value + '%'; });
    const rate = Math.min(val('light'), val('water'), val('co2'));
    const limit = PS.map(p => p[0]).sort((a, b) => val(a) - val(b))[0];
    $('#photoBar').style.width = rate + '%'; $('#photoPct').textContent = rate + '%';
    $('#photoWhy').textContent = rate >= 90 ? t('photo.max') : t('photo.limit', { f: t('photo.' + limit) });
    $('.ps-sun').style.opacity = .3 + val('light') / 140;
    if (rate >= 90 && psTouched && !psDone) { psDone = true; if (window.Quest) Quest.mark('photo'); UI.confetti(); }
  }
  // moving parts: water drops rise, CO2 bubbles go in, O2 bubbles come out, sugar grows in the leaf
  function loopPhoto() {
    cancelAnimationFrame(psRaf);
    const g = $('#psParts'); if (!g) return;
    const items = [];
    const spawn = (kind) => {
      const n = el('circle', { class: 'ps-' + kind, r: kind === 'sugar' ? 3.2 : 4 }, g);
      items.push({ n, kind, t: 0, x0: kind === 'co2' ? 40 : kind === 'o2' ? 270 : 260, y0: kind === 'water' ? 360 : kind === 'co2' ? 210 : 150, dx: (Math.random() - .5) * 30 });
    };
    let last = performance.now(), acc = { water: 0, co2: 0, o2: 0, sugar: 0 };
    const step = now => {
      if (document.body.dataset.page !== 'photo') return;
      const dt = Math.min(50, now - last); last = now;
      if (!reduced()) {
        const rate = Math.min(val('light'), val('water'), val('co2')) / 100;
        acc.water += dt * val('water') / 100 / 260; acc.co2 += dt * val('co2') / 100 / 260; acc.o2 += dt * rate / 260; acc.sugar += dt * rate / 520;
        Object.keys(acc).forEach(k => { while (acc[k] >= 1 && items.length < 60) { acc[k]--; spawn(k); } });
      }
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i]; it.t += dt / 1800;
        let x, y;
        if (it.kind === 'water') { x = 260 + Math.sin(it.t * 9) * 2; y = 360 - it.t * 170; }
        else if (it.kind === 'co2') { x = 40 + it.t * 190; y = 210 - it.t * 60 + Math.sin(it.t * 7 + it.dx) * 6; }
        else if (it.kind === 'o2') { x = 270 + it.t * 170; y = 150 - it.t * 70 + Math.sin(it.t * 6 + it.dx) * 8; }
        else { x = 220 + it.dx; y = 160 + it.dx * .4; }
        it.n.setAttribute('cx', x.toFixed(1)); it.n.setAttribute('cy', y.toFixed(1));
        it.n.setAttribute('opacity', it.kind === 'sugar' ? Math.max(0, 1 - it.t * .6) : Math.max(0, 1 - Math.pow(it.t, 3)));
        if (it.t >= (it.kind === 'sugar' ? 1.6 : 1)) { g.removeChild(it.n); items.splice(i, 1); }
      }
      psRaf = requestAnimationFrame(step);
    };
    psRaf = requestAnimationFrame(step);
  }
  on('photo', () => { if (psBuilt !== I18N.lang()) buildPhoto(); else { updatePhoto(); loopPhoto(); } });

  // ---- inspect a moment on the history charts -----------------------------------------------------------
  // Tapping a point asks the server's own rules about that reading, and Minty explains it.
  document.addEventListener('sprout:inspect', async e => {
    const r = e.detail, box = $('#inspectCard');
    if (!r) return;
    let d;
    try { d = await post('/api/lab/evaluate', { soil: r.soil, temp: r.temp, light: r.light, humidity: r.humidity, hour: +r.ts.slice(11, 13) + +r.ts.slice(14, 16) / 60, lang: I18N.lang() }); }
    catch (err) { return; }
    const f = d.explain.fired, face = d.explain.pot_face;
    const why = f ? t('explain.fired', { face: t('face.' + face), s: t('sensor.' + f.sensor), v: num(f.value, f.sensor === 'temp' ? 1 : 0), op: t(f.op === '<' ? 'explain.under' : 'explain.over'), th: f.threshold }) : t('explain.happy');
    box.hidden = false;
    box.innerHTML = `<button type="button" class="icon-btn small modal-x" id="inspectClose" aria-label="${esc(t('common.close'))}">${icon('x')}</button>
      <h2>${icon('search')} ${esc(t('insp.title'))} <small dir="ltr">${esc(r.ts.replace('T', ' ').slice(0, 16))}</small></h2>
      <div class="insp-row"><span class="oled"><canvas id="inspOled" width="128" height="64" aria-label="${esc(t('face.' + face))}"></canvas></span>
      <div><p class="insp-head"></p><p class="insp-why"></p><small class="caption">${esc(t('insp.note'))}</small></div></div>`;
    box.querySelector('.insp-head').textContent = d.local.headline;
    box.querySelector('.insp-why').textContent = why;
    Oled.render($('#inspOled'), face, '', Oled.bottomLine(r));
    box.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
    if (S.minty) S.minty.say(why);
  });
  document.addEventListener('click', e => { if (e.target.closest('#inspectClose')) $('#inspectCard').hidden = true; });
  I18N.onChange(() => { if (document.body.dataset.page === 'photo') buildPhoto(); });
})();
