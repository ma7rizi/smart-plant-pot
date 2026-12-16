// The weekly challenge, this week vs last week, Minty's accessories, "My pots", the big-screen page
// and the Share button. The Explore missions, the lab, the quiz and the learning pages are in quest.js.
(function () {
  const { $, $$, esc, api, post, icon, toast, num, ago } = UI;
  const { t } = I18N;
  const S = window.Sprout;
  const on = (page, fn) => document.addEventListener('sprout:page', e => { if (e.detail.page === page) fn(); });

  // ---- weekly challenge (dashboard) -------------------------------------------------
  async function loadChallenge() {
    if (!S.user || window.FOCUS) return;   // focus mode: no challenges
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
    if (!S.user || window.FOCUS) return;   // focus mode: no Minty accessories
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
  // Exhibition: a QR code to play on your phone, today's honour board and Minty's lines on the big screen.
  let tvExpo = null, tvSayN = 0;
  function tvQr() {
    if (typeof qrcode !== 'function') return;
    const qr = qrcode(0, 'M'); qr.addData(location.origin + '/#quiz'); qr.make();
    const n = qr.getModuleCount(), c = $('#tvQr'), ctx = c.getContext('2d'), cell = Math.floor(150 / (n + 4)), off = (150 - cell * n) / 2;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 150, 150); ctx.fillStyle = '#0f3d27';
    for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) if (qr.isDark(r, q)) ctx.fillRect(off + q * cell, off + r * cell, cell, cell);
  }
  async function tvTick() {
    if (window.Honour) Honour.paint($('#tvHonour'), 5);
    let line = null;
    if (tvSayN++ % 2) {
      try { const d = await api('/api/honour'); const l = d.latest[0]; if (l && d.now - l.created_at < 600) line = t('tv.latest', { n: l.nickname, s: l.score }); } catch (err) { }
    }
    const facts = t('mb.facts').split('|');
    const say = $('#tvSay');
    say.textContent = '🌱 ' + (line || facts[Math.floor(Math.random() * facts.length)]);
    say.classList.remove('pop'); void say.offsetWidth; say.classList.add('pop');
    if (tvMascot) tvMascot.react(line ? 'dance' : 'hello');
  }
  function tvOn() {
    document.body.classList.add('tv-mode');
    tvQr(); clearInterval(tvExpo); tvTick(); tvExpo = setInterval(tvTick, 12000);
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

  $('#hbClear').addEventListener('click', async () => {
    if (!confirm(t('hb.clearSure'))) return;
    try { await post('/api/admin/honour/clear', {}); toast(t('hb.cleared'), '', 'good'); } catch (err) { toast(err.message, '', 'warn'); }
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
    if (e.detail.page !== 'tv') { document.body.classList.remove('tv-mode'); clearInterval(tvClock); clearInterval(tvExpo); }
    // On a phone the tab bar scrolls sideways: keep the open tab in view.
    const tab = document.querySelector('#tabs a.on');
    const bar = tab && tab.parentElement;
    if (bar && bar.scrollWidth > bar.clientWidth) {
      const r = tab.getBoundingClientRect(), b = bar.getBoundingClientRect();
      if (r.left < b.left || r.right > b.right) bar.scrollBy({ left: r.left < b.left ? r.left - b.left - 8 : r.right - b.right + 8 });
    }
  });
  on('dashboard', loadChallenge);
  on('history', loadCompare);
  on('plant', loadAcc);
  on('pots', loadPots);
  on('tv', tvOn);
  document.addEventListener('sprout:live', e => tvRender(e.detail));
  document.addEventListener('sprout:user', () => {
    loadChallenge();
    if (S.mascot && S.user.minty_acc) S.mascot.setAcc(S.user.minty_acc);
  });
  I18N.onChange(() => {
    const p = document.body.dataset.page;
    ({ pots: loadPots, plant: loadAcc, history: loadCompare }[p] || (() => { }))();
    loadChallenge();
  });
})();
