// Explore: the hub page, the "What if?" lab, the quiz, the weekly challenge, this week vs last week,
// Minty's accessories, the project story, plants for Oman, the glossary, defense Q&A,
// "My pots" and the big-screen page. Page texts come from i18n-content.js.
(function () {
  const { $, $$, esc, api, post, icon, toast, num, ago } = UI;
  const { t } = I18N;
  const S = window.Sprout;
  const on = (page, fn) => document.addEventListener('sprout:page', e => { if (e.detail.page === page) fn(); });
  const range = n => Array.from({ length: n }, (_, i) => i + 1);

  // ---- hub ---------------------------------------------------------------------
  const HUB = {
    exPlay: [['lab', 'flask', '#lab'], ['quiz', 'star', '#quiz'], ['challenge', 'trophy', '#dashboard'], ['compare', 'chart', '#history']],
    exLearn: [['story', 'chip', '#story'], ['oman', 'sun', '#oman'], ['glossary', 'book', '#glossary'], ['defense', 'help', '#defense'], ['library', 'leaf', '#library']],
    exTools: [['pots', 'pot', '#pots'], ['tv', 'screen', '#tv'], ['report', 'print', '#report'], ['setup', 'wifi', '#setup']],
  };
  function paintHub() {
    for (const [id, items] of Object.entries(HUB)) {
      $('#' + id).innerHTML = items.map(([k, ic, href]) => `<a class="card pad ex-card" href="${href}">${icon(ic)}<b>${esc(t('exc.' + k))}</b><span>${esc(t('exc.' + k + 'T'))}</span></a>`).join('');
    }
    $('#exTools').insertAdjacentHTML('beforeend', `<button type="button" class="card pad ex-card" data-share-site>${icon('share')}<b>${esc(t('share.btn'))}</b><span>${esc(t('share.cardT'))}</span></button>`);
  }

  // ---- "What if?" lab --------------------------------------------------------------
  const MOOD_FACE = { happy: 'HAPPY', thirsty: 'THIRSTY', drowning: 'OVERWATERED', hot: 'HOT', cold: 'COLD', sleeping: 'SLEEPY' };
  const LAB = [
    { k: 'soil', min: 0, max: 100, step: 1, v: 55, fmt: v => num(v) + '%' },
    { k: 'temp', min: 0, max: 45, step: 0.5, v: 24, fmt: v => num(v, 1) + ' °C' },
    { k: 'light', min: 0, max: 5, step: 0.01, v: 4, fmt: v => num(Math.round(lux(v))) + ' ' + t('unit.lux') },   // a log scale, 1 to 100,000 lux
    { k: 'humidity', min: 0, max: 100, step: 1, v: 55, fmt: v => num(v) + '%' },
    { k: 'hour', min: 0, max: 23.75, step: 0.25, v: 12, fmt: v => String(Math.floor(v)).padStart(2, '0') + ':' + String(Math.round((v % 1) * 60)).padStart(2, '0') },
  ];
  const lux = v => v <= 0 ? 0 : Math.pow(10, v);
  let labMascot = null, labTimer = null, labBuilt = false;
  function buildLab() {
    if (!labMascot) labMascot = Mascot.create($('#labMascot'), { mood: 'happy' });
    $('#labProfile').innerHTML = (S.profiles || []).map(p => `<option value="${esc(p.id)}">${esc(t('plantName.' + p.id))}</option>`).join('');
    $('#labProfile').value = (S.live && S.live.profile.id) || 'pot';
    const prev = {};   // keep the user's numbers when the page is painted again in another language
    LAB.forEach(s => { const el = document.getElementById('lab-' + s.k); if (el) prev[s.k] = el.value; });
    $('#labSliders').innerHTML = LAB.map(s => `<div class="slider-row"><label for="lab-${s.k}">${esc(t(s.k === 'hour' ? 'slider.hour' : 'sensor.' + s.k))}<output id="labo-${s.k}"></output></label>
      <input type="range" id="lab-${s.k}" min="${s.min}" max="${s.max}" step="${s.step}" value="${prev[s.k] ?? s.v}"></div>`).join('');
    LAB.forEach(s => $('#lab-' + s.k).addEventListener('input', runLab));
    labBuilt = I18N.lang();
    runLab();
  }
  function runLab() {
    LAB.forEach(s => {
      const inp = $('#lab-' + s.k);
      inp.style.setProperty('--p', ((inp.value - s.min) / (s.max - s.min) * 100) + '%');
      $('#labo-' + s.k).textContent = s.fmt(+inp.value);
    });
    clearTimeout(labTimer);
    labTimer = setTimeout(async () => {
      const v = k => +$('#lab-' + k).value;
      let d;
      try { d = await post('/api/lab/evaluate', { soil: v('soil'), temp: v('temp'), light: lux(v('light')), humidity: v('humidity'), hour: v('hour'), profile: $('#labProfile').value, lang: I18N.lang() }); }
      catch (err) { return; }
      const e = d.eval, key = e.mood === 'sleeping' ? 'sleeping' : e.state;
      labMascot.setMood(e.mood);
      $('#labState').innerHTML = icon(S.STATE[key].icon) + esc(t('state.' + key));
      $('#labState').style.setProperty('--mood', S.STATE[key].color);
      $('#labHead').textContent = d.local.headline;
      $('#labSub').textContent = d.local.subline;
      $('#labScore').textContent = num(e.score);
      $('#labRing').style.strokeDashoffset = 314.16 * (1 - e.score / 100);
      $('#labRing').style.stroke = S.STATE[key].color;
      const face = Oled.faces.includes(e.display) ? e.display : MOOD_FACE[e.mood];
      Oled.render($('#labOled'), face, '', Oled.bottomLine({ soil: v('soil'), temp: v('temp'), light: lux(v('light')) }));
      const f = d.explain.fired;
      $('#labWhy').textContent = f
        ? t('explain.fired', { face: t('face.' + d.explain.pot_face), s: t('sensor.' + f.sensor), v: num(f.value, f.sensor === 'temp' ? 1 : 0), op: t(f.op === '<' ? 'explain.under' : 'explain.over'), th: f.threshold })
        : t('explain.happy');
    }, 120);
  }
  $('#labProfile').addEventListener('change', runLab);
  $('#labNow').addEventListener('click', () => {
    const r = S.live && S.live.reading;
    if (!r) { toast(t('empty.noReadings'), '', 'warn'); return; }
    $('#lab-soil').value = r.soil; $('#lab-temp').value = r.temp; $('#lab-humidity').value = r.humidity;
    $('#lab-light').value = r.light > 0 ? Math.log10(r.light) : 0;
    $('#lab-hour').value = (+r.ts.slice(11, 13) + +r.ts.slice(14, 16) / 60).toFixed(2);
    runLab();
  });
  $('#labRandom').addEventListener('click', () => {
    LAB.forEach(s => { $('#lab-' + s.k).value = s.min + Math.random() * (s.max - s.min); });
    runLab();
  });

  // ---- quiz ---------------------------------------------------------------------
  const ANSWERS = [1, 0, 2, 1, 2, 0, 1, 2, 0, 1];   // the right option for questions 1 to 10
  let quiz = null;
  function startQuiz() {
    const order = range(10).sort(() => Math.random() - 0.5);
    quiz = { order, i: 0, score: 0, answered: false };
    showQuestion();
  }
  function showQuestion() {
    const n = quiz.order[quiz.i], opts = t(`quiz.${n}.a`).split('|');
    quiz.lang = I18N.lang();
    $('#quiz').innerHTML = `<p class="caption">${esc(t('quiz.progress', { i: quiz.i + 1, n: 10, s: quiz.score }))}</p>
      <div class="quiz-bar"><i style="width:${quiz.i * 10}%"></i></div>
      <h2 class="quiz-q">${esc(t(`quiz.${n}.q`))}</h2>
      <div class="quiz-opts">${opts.map((o, i) => `<button type="button" class="quiz-opt" data-i="${i}">${esc(o)}</button>`).join('')}</div>
      <p class="quiz-why" hidden></p>
      <button type="button" class="btn primary" id="quizNext" hidden>${esc(t(quiz.i === 9 ? 'quiz.finish' : 'quiz.next'))}</button>`;
    $('#quiz .quiz-opt').focus();
  }
  $('#quiz').addEventListener('click', async e => {
    const opt = e.target.closest('.quiz-opt');
    if (opt && !quiz.answered) {
      quiz.answered = true;
      const n = quiz.order[quiz.i], right = ANSWERS[n - 1], ok = +opt.dataset.i === right;
      if (ok) quiz.score++;
      $$('#quiz .quiz-opt').forEach(b => { b.disabled = true; b.classList.toggle('right', +b.dataset.i === right); });
      if (!ok) opt.classList.add('wrong');
      const why = $('#quiz .quiz-why');
      why.textContent = (ok ? '✅ ' : '❌ ') + t(`quiz.${n}.why`);
      why.hidden = false; $('#quizNext').hidden = false; $('#quizNext').focus();
      return;
    }
    if (e.target.closest('#quizNext')) {
      quiz.i++; quiz.answered = false;
      if (quiz.i < 10) { showQuestion(); return; }
      let res = {};
      try { res = await post('/api/quiz', { score: quiz.score }); } catch (err) { }
      if (quiz.score === 10) { UI.confetti(); toast(t('badges.new'), t('badge.quiz_master'), 'good', 'trophy'); }
      $('#quiz').innerHTML = `<div class="quiz-end"><div class="quiz-mascot" id="quizMascot"></div>
        <h2>${esc(t('quiz.result', { s: quiz.score, n: 10 }))}</h2><p class="subline">${esc(t(quiz.score === 10 ? 'quiz.perfect' : quiz.score >= 7 ? 'quiz.good' : 'quiz.tryAgainT'))}</p>
        ${res.best != null ? `<p class="caption">${esc(t('quiz.best', { b: res.best }))}</p>` : ''}
        <button type="button" class="btn primary" id="quizAgain">${esc(t('quiz.again'))}</button></div>`;
      Mascot.create($('#quizMascot'), { mood: quiz.score === 10 ? 'love' : quiz.score >= 7 ? 'happy' : 'wow' }).react('dance');
      return;
    }
    if (e.target.closest('#quizAgain')) startQuiz();
  });

  // ---- weekly challenge (dashboard) -------------------------------------------------
  async function loadChallenge() {
    if (!S.user) return;
    let c;
    try { c = await api('/api/challenge'); } catch (err) { return; }
    $('#challengeCard').hidden = false;
    $('#chText').textContent = t('ch.' + c.key, { n: c.goal });
    $('#chBar').setAttribute('aria-valuemax', c.goal); $('#chBar').setAttribute('aria-valuenow', c.progress);
    $('#chBar i').style.width = (100 * c.progress / c.goal) + '%';
    $('#chProgress').textContent = c.done ? t('ch.done', { w: c.completed_weeks }) : t('ch.progress', { p: c.progress, g: c.goal });
    $('#challengeCard').classList.toggle('done', c.done);
    $('#chEnds').textContent = t('ch.ends', { d: new Date(c.ends).toLocaleDateString(I18N.locale(), { weekday: 'long' }) });
  }

  // ---- this week vs last week (history) ----------------------------------------------
  async function loadCompare() {
    let d;
    try { d = await api('/api/compare'); } catch (err) { return; }
    if (d.empty || !d.this) { $('#compare').innerHTML = `<p class="caption">${esc(t('cmp.empty'))}</p>`; $('#cmpRange').textContent = ''; return; }
    $('#cmpRange').textContent = t('cmp.range', { a: d.from, b: d.to });
    const rows = [['score', '', true], ['healthy', '%', true], ['soil_min', '%', true], ['temp', ' °C', null], ['waterings', '', null]];
    $('#compare').innerHTML = rows.map(([k, u, upGood]) => {
      const a = d.this[k], b = d.last ? d.last[k] : null;
      let diff = '';
      if (b != null) {
        const dv = Math.round((a - b) * 10) / 10, cls = dv === 0 || upGood == null ? 'same' : (dv > 0) === upGood ? 'better' : 'worse';
        diff = `<span class="diff ${cls}">${dv > 0 ? '▲' : dv < 0 ? '▼' : '='} ${num(Math.abs(dv), k === 'temp' || k === 'soil_min' ? 1 : 0)}${u}</span>`;
      }
      return `<div class="cmp"><small>${esc(t('cmp.' + k))}</small><b>${num(a, k === 'temp' || k === 'soil_min' ? 1 : 0)}${u}</b>${diff}
        <span class="caption">${esc(b != null ? t('cmp.last', { v: num(b, k === 'temp' || k === 'soil_min' ? 1 : 0) + u }) : t('cmp.noLast'))}</span></div>`;
    }).join('');
  }

  // ---- Minty's accessories (My plant) -------------------------------------------------
  const ACC = { none: 0, cap: 1, glasses: 3, flower: 5, massar: 7, grad: 9 };
  let accMascot = null;
  async function loadAcc() {
    if (!S.user) return;
    let earned = 0;
    try { earned = (await api('/api/achievements')).earned; } catch (err) { }
    const cur = S.user.minty_acc || 'none';
    if (!accMascot) accMascot = Mascot.create($('#accPreview'), { mood: 'happy', acc: cur });
    $('#accs').innerHTML = Object.entries(ACC).map(([k, need]) => {
      const locked = earned < need;
      return `<button type="button" class="acc ${k === cur ? 'on' : ''}" data-a="${k}" ${locked ? 'disabled' : ''} aria-pressed="${k === cur}">
        <b>${esc(t('acc.' + k))}</b><small>${esc(locked ? t('acc.locked', { n: need }) : k === cur ? t('acc.wearing') : t('acc.ready'))}</small></button>`;
    }).join('');
  }
  $('#accs').addEventListener('click', async e => {
    const b = e.target.closest('button[data-a]'); if (!b || b.disabled) return;
    try {
      const d = await post('/api/account', { minty_acc: b.dataset.a });
      S.user = d.user;
      accMascot.setAcc(b.dataset.a); if (S.mascot) S.mascot.setAcc(b.dataset.a);
      accMascot.react('love'); loadAcc();
    } catch (err) { toast(err.message, '', 'warn'); }
  });

  // ---- reading pages: story, plants for Oman, glossary, defense --------------------------
  const STORY_ICONS = ['help', 'chip', 'link', 'screen', 'shield', 'server', 'leaf', 'check', 'star'];
  function paintStory() {
    $('#story').innerHTML = range(9).map(i => `<li class="card pad story-step"><span class="story-ic">${icon(STORY_ICONS[i - 1])}</span>
      <div><h3>${esc(t(`story.${i}.t`))}</h3><p>${esc(t(`story.${i}.d`))}</p></div></li>`).join('');
    const W = [['wire.soil', 'D32 (VCC 3V3, GND)'], ['wire.dht', 'D4'], ['wire.bh', 'SDA D21 · SCL D22'], ['wire.oled', 'SDA D21 · SCL D22']];
    $('#wiring').innerHTML = `<thead><tr><th>${esc(t('wire.part'))}</th><th>${esc(t('wire.pin'))}</th></tr></thead><tbody>` +
      W.map(([k, pin]) => `<tr><td>${esc(t(k))}</td><td dir="ltr">${esc(pin)}</td></tr>`).join('') + '</tbody>';
  }
  function paintOman() {
    $('#omanTips').innerHTML = range(5).map(i => `<li>${esc(t('oman.tip.' + i))}</li>`).join('');
    $('#omanPlants').innerHTML = range(8).map(i => `<article class="card pad lib-card"><header><h2>${icon('leaf')}<span>${esc(t(`oman.p.${i}.n`))}</span></h2><i class="latin">${esc(t(`oman.p.${i}.l`))}</i></header>
      <p class="subline">${esc(t(`oman.p.${i}.d`))}</p></article>`).join('');
  }
  function paintGlossary() {
    const q = $('#glSearch').value.trim().toLowerCase();
    const items = range(16).filter(i => !q || (t(`gl.${i}.t`) + ' ' + t(`gl.${i}.d`)).toLowerCase().includes(q));
    $('#glossary').innerHTML = items.length ? items.map(i => `<div class="gl-item"><dt>${esc(t(`gl.${i}.t`))}</dt><dd>${esc(t(`gl.${i}.d`))}</dd></div>`).join('')
      : `<p class="caption">${esc(t('help.none'))}</p>`;
  }
  $('#glSearch').addEventListener('input', paintGlossary);
  function paintDefense() {
    $('#defense').innerHTML = range(12).map(i => `<details><summary><span>${esc(t(`def.${i}.q`))}</span></summary><p>${esc(t(`def.${i}.a`))}</p></details>`).join('');
  }
  $('#defOpenAll').addEventListener('click', () => {
    const all = $$('#defense details'), open = !all.every(d => d.open);
    all.forEach(d => { d.open = open; });
  });

  // ---- my pots ------------------------------------------------------------------
  async function loadPots() {
    let d;
    try { d = await api('/api/pots'); } catch (err) { return; }
    if (!d.pots.length) { $('#pots').innerHTML = `<div class="card pad empty-state"><div><b>${esc(t('empty.noReadings'))}</b><p>${esc(t('empty.noReadingsT'))}</p></div><a class="btn primary" href="#setup">${esc(t('setup.open'))}</a></div>`; return; }
    const now = Date.now() / 1000;
    $('#pots').innerHTML = d.pots.map((p, i) => `<article class="card pad pot-card">
      <header><span class="dot ${p.online ? 'on' : ''}"></span><b dir="ltr">${esc(p.device_id)}</b>${p.device_id === d.main ? `<span class="tag">${esc(t('pots.main'))}</span>` : ''}
        <span class="caption push-end">${esc(p.online ? t('conn.online') : t('pots.seen', { a: ago(now - p.received_at) }))}</span></header>
      <span class="oled"><canvas data-pot="${i}" width="128" height="64" aria-label="${esc(t('face.' + p.face))}"></canvas></span>
      <dl class="pot-nums">${['soil', 'temp', 'humidity', 'light'].map(k => `<div><dt>${esc(t('sensor.' + k))}</dt><dd>${num(p.reading[k], k === 'temp' ? 1 : 0)}${k === 'temp' ? ' °C' : k === 'light' ? ' ' + t('unit.lux') : '%'}</dd></div>`).join('')}</dl>
      <p class="caption">${esc(t('pots.count', { n: num(p.readings), ts: p.last_ts.replace('T', ' ') }))}</p></article>`).join('');
    d.pots.forEach((p, i) => Oled.render(document.querySelector(`canvas[data-pot="${i}"]`), p.face, '', Oled.bottomLine(p.reading)));
  }

  // ---- big screen ---------------------------------------------------------------
  let tvScene = null, tvMascot = null, tvClock = null;
  function tvOn() {
    document.body.classList.add('tv-mode');
    if (!tvScene) tvScene = PlantScene.createScene($('#tvScene'), { mood: 'neutral', color: '#fbbf24', vitality: 0.7 });
    if (!tvMascot) tvMascot = Mascot.create($('#tvMascot'), { mood: 'neutral', acc: S.user && S.user.minty_acc });
    if (S.live) tvRender(S.live);
    clearInterval(tvClock);
    const tick = () => { $('#tvClock').textContent = new Date().toLocaleTimeString(I18N.locale(), { hour: '2-digit', minute: '2-digit' }); };
    tick(); tvClock = setInterval(tick, 1000);
  }
  function tvRender(d) {
    if (document.body.dataset.page !== 'tv') return;
    $('#tvName').textContent = d.display_name || '';
    $('#tvSeen').textContent = d.online ? t('conn.online') : d.reading ? t('conn.offline', { ago: ago(d.age) }) : t('conn.waiting');
    if (!d.eval) { $('#tvHead').textContent = t('dash.waiting'); $('#tvSub').textContent = t('empty.noReadings'); $('#tvGrid').innerHTML = ''; $('#tvScore').textContent = '--'; return; }
    tvScene.set(S.sceneParams(d.reading, d.eval));
    tvMascot.setMood(d.eval.mood);
    $('#tvHead').textContent = d.local.headline; $('#tvSub').textContent = d.local.subline;
    $('#tvScore').textContent = num(d.eval.score);
    $('#tvGrid').innerHTML = ['soil', 'temp', 'humidity', 'light'].map(k => `<div data-level="${d.eval.levels[k].level}"><small>${esc(t('sensor.' + k))}</small>
      <b>${num(d.reading[k], k === 'temp' ? 1 : 0)}<span>${k === 'temp' ? '°C' : k === 'light' ? t('unit.lux') : '%'}</span></b></div>`).join('');
  }
  $('#tvFull').addEventListener('click', () => {
    const el = document.documentElement;
    if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen().catch(() => { });
  });

  // ---- share the website: the phone's share sheet, or copy the link ---------------------
  document.addEventListener('click', async e => {
    if (!e.target.closest('[data-share-site]')) return;
    const url = location.origin + '/';
    if (navigator.share) {
      try { await navigator.share({ title: 'Smart Plant Pot · Sprout', text: t('share.text'), url }); return; }
      catch (err) { if (err.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); toast(t('share.copied'), url, 'good', 'link'); }
    catch (err) { window.prompt(t('share.copy'), url); }
  });

  // ---- wiring ------------------------------------------------------------------
  document.addEventListener('sprout:page', e => {
    if (e.detail.page !== 'tv') { document.body.classList.remove('tv-mode'); clearInterval(tvClock); }
    // On a phone the tab bar scrolls sideways: keep the open tab in view.
    const tab = document.querySelector('#tabs a.on');
    const bar = tab && tab.parentElement;
    if (bar && bar.scrollWidth > bar.clientWidth) {
      const r = tab.getBoundingClientRect(), b = bar.getBoundingClientRect();
      if (r.left < b.left || r.right > b.right) bar.scrollBy({ left: r.left < b.left ? r.left - b.left - 8 : r.right - b.right + 8 });
    }
  });
  on('explore', paintHub);
  // Built in another language? Paint again (the language may change while another page is open).
  on('lab', () => { if (labBuilt !== I18N.lang()) buildLab(); else runLab(); });
  on('quiz', () => { if (!quiz) startQuiz(); else if (quiz.lang !== I18N.lang() && quiz.i < 10 && !quiz.answered) showQuestion(); });
  on('dashboard', loadChallenge);
  on('history', loadCompare);
  on('plant', loadAcc);
  on('story', paintStory);
  on('oman', paintOman);
  on('glossary', paintGlossary);
  on('defense', paintDefense);
  on('pots', loadPots);
  on('tv', tvOn);
  document.addEventListener('sprout:live', e => tvRender(e.detail));
  document.addEventListener('sprout:user', () => {
    loadChallenge();
    if (S.mascot && S.user.minty_acc) S.mascot.setAcc(S.user.minty_acc);
  });
  I18N.onChange(() => {
    const p = document.body.dataset.page;
    ({ explore: paintHub, story: paintStory, oman: paintOman, glossary: paintGlossary, defense: paintDefense, pots: loadPots, plant: loadAcc, history: loadCompare }[p] || (() => { }))();
    if (p === 'lab' && labBuilt) buildLab();
    if (p === 'quiz' && quiz && quiz.i < 10 && !quiz.answered) showQuestion();
    loadChallenge();
  });
})();
