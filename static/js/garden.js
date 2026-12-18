// My plant: its name, pot style, shareable status card, badges, care reminders, the spot finder,
// the diary, family sharing, plus the plant library and the weekly report pages.
(function () {
  const { $, esc, api, post, icon, toast, num, fmtDate } = UI;
  const { t } = I18N;
  const S = window.Sprout;
  const POT_STYLES = ['classic', 'terracotta', 'concrete', 'glazed'];

  // ---- name and pot style ---------------------------------------------------------
  $('#nameForm').addEventListener('submit', async e => {
    e.preventDefault();
    try { const d = await post('/api/plant', { name: $('#plantNameIn').value }); toast(d.name ? t('plant.named', { n: d.name }) : t('plant.unnamed'), '', 'good', 'leaf'); }
    catch (err) { toast(err.message, '', 'bad'); }
  });
  function paintPots() {
    const cur = (S.user && S.user.pot_style) || 'classic';
    $('#potStyles').innerHTML = POT_STYLES.map(p => `<button type="button" class="pot-style p-${p} ${p === cur ? 'on' : ''}" data-p="${p}" aria-pressed="${p === cur}"><i></i><span>${esc(t('pot.' + p))}</span></button>`).join('');
  }
  $('#potStyles').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    S.scene.set({ potStyle: b.dataset.p });
    try { const d = await post('/api/account', { pot_style: b.dataset.p }); S.user = d.user; paintPots(); drawShare(); } catch (err) { toast(err.message, '', 'bad'); }
  });

  // ---- shareable status card (drawn on a canvas, ready for Instagram or WhatsApp) ----------
  const FACE_COL = { HAPPY: '#34d399', THIRSTY: '#fbbf24', COLD: '#93c5fd', SLEEPY: '#a5b4fc', HOT: '#fb7185', OVERWATERED: '#60a5fa' };
  function drawShare() {
    const d = S.live, c = $('#shareCanvas'), ctx = c.getContext('2d'), W = 1080;
    const ar = I18N.lang() === 'ar';
    const g = ctx.createLinearGradient(0, 0, W, W);
    g.addColorStop(0, '#0b2a20'); g.addColorStop(1, '#07121d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, W);
    const face = d && d.eval && S.potFace ? S.potFace(d.eval) : 'HAPPY';   // the same face as the pot
    const col = FACE_COL[face] || '#34d399';
    const glow = ctx.createRadialGradient(W / 2, 430, 40, W / 2, 430, 520); glow.addColorStop(0, col + '55'); glow.addColorStop(1, col + '00');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, W);
    ctx.direction = ar ? 'rtl' : 'ltr';
    ctx.textAlign = 'center'; ctx.fillStyle = '#eef3f8';
    const font = w => `${w} ${ar ? '"IBM Plex Sans Arabic", ' : ''}system-ui, sans-serif`;
    ctx.font = font('700 76px'); ctx.fillText(d ? d.display_name : 'Sprout', W / 2, 140);
    ctx.font = font('500 38px'); ctx.fillStyle = '#a9b6c6'; ctx.fillText(t('share.tagline'), W / 2, 200);
    // the pot's face, with the pot's own pixels
    const oled = document.createElement('canvas');
    Oled.render(oled, face, '', d && d.reading ? Oled.bottomLine(d.reading) : '');
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#050a12'; ctx.beginPath(); ctx.roundRect(W / 2 - 300, 260, 600, 330, 40); ctx.fill();
    ctx.drawImage(oled, W / 2 - 256, 297, 512, 256);
    if (d && d.eval) {
      ctx.font = font('800 150px'); ctx.fillStyle = col; ctx.fillText(String(d.eval.score), W / 2, 780);
      ctx.font = font('600 36px'); ctx.fillStyle = '#a9b6c6'; ctx.fillText(t('dash.health'), W / 2, 830);
      const r = d.reading, items = [['sensor.soil', num(r.soil) + '%'], ['sensor.temp', num(r.temp, 1) + '°C'], ['sensor.humidity', num(r.humidity) + '%'], ['sensor.light', num(Math.round(r.light)) + ' lx']];
      items.forEach(([k, v], i) => {
        const x = 150 + i * 260;
        ctx.font = font('700 44px'); ctx.fillStyle = '#eef3f8'; ctx.fillText(v, x, 935);
        ctx.font = font('500 26px'); ctx.fillStyle = '#8b98a9'; ctx.fillText(t(k), x, 975);
      });
    }
    ctx.font = font('600 28px'); ctx.fillStyle = '#5f6e82'; ctx.fillText('Sprout · Smart Plant Pot · ' + new Date().toLocaleDateString(I18N.locale()), W / 2, 1045);
  }
  S.drawShare = drawShare;
  $('#shareBtn').addEventListener('click', () => {
    drawShare();
    $('#shareCanvas').toBlob(async blob => {
      const file = new File([blob], 'sprout-status.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'Sprout' }); return; } catch (err) { if (err.name === 'AbortError') return; }
      }
      const a = $('#shareDl'); a.href = URL.createObjectURL(blob); a.hidden = false; a.focus();
    }, 'image/png');
  });

  // ---- badges: a toast when a new one is earned ----------------------------------------
  async function loadBadges(quiet) {
    if (!S.user || window.FOCUS) return;   // focus mode: no badges
    let d;
    try { d = await api('/api/achievements'); } catch (err) { return; }
    $('#badgeCount').textContent = t('badges.count', { n: d.earned, of: d.badges.length });
    $('#badges').innerHTML = d.badges.map(b => `<div class="badge-tile ${b.earned ? 'earned' : ''}" title="${esc(t('badge.' + b.key + 'T'))}">
      <span class="badge-ic">${icon(b.icon)}</span><b>${esc(t('badge.' + b.key))}</b><small>${esc(b.earned ? t('badges.on', { d: fmtDate(b.earned_at, { dateStyle: 'medium' }) }) : t('badge.' + b.key + 'T'))}</small></div>`).join('');
    const earned = d.badges.filter(b => b.earned).map(b => b.key);
    let stored = null;
    try { stored = JSON.parse(localStorage.getItem('sprout-badges') || 'null'); } catch (err) { }
    if (stored && !quiet && !window.FOCUS) earned.filter(k => !stored.includes(k)).forEach(k => { toast(t('badges.new'), t('badge.' + k), 'good', 'trophy'); UI.confetti(); });
    try { localStorage.setItem('sprout-badges', JSON.stringify(earned)); } catch (err) { }
  }
  S.showBadge = key => { if (!window.FOCUS) toast(t('badges.new'), t('badge.' + key), 'good', 'trophy'); };

  // ---- care reminders -------------------------------------------------------------
  function careHtml(tasks) {
    return tasks.map(c => `<li class="${c.due ? 'due' : ''}"><span class="li-ic">${icon(c.icon)}</span>
      <div><b>${esc(t('care.' + c.task))}</b><p>${esc(c.due ? t('care.due') : t('care.in', { n: Math.ceil(c.due_in_days) }))} · ${esc(t('care.every', { n: c.every }))}</p></div>
      <button type="button" class="btn small" data-task="${c.task}">${icon('check')}${esc(t('care.done'))}</button></li>`).join('');
  }
  async function loadCare() {
    if (!S.user) return;
    try {
      const d = await api('/api/care');
      $('#care').innerHTML = careHtml(d.tasks);
      const due = d.tasks.filter(c => c.due);
      $('#careDue').hidden = !due.length;
      $('#careDue').innerHTML = due.length ? `${icon('flask')}<span>${esc(t('care.dueNow', { list: due.map(c => t('care.' + c.task)).join(I18N.lang() === 'ar' ? '، ' : ', ') }))}</span> <a href="#plant">${esc(t('care.open'))}</a>` : '';
    } catch (err) { }
  }
  $('#care').addEventListener('click', async e => {
    const b = e.target.closest('button[data-task]'); if (!b) return;
    try { const d = await post('/api/care/done', { task: b.dataset.task }); $('#care').innerHTML = careHtml(d.tasks); toast(t('care.thanks'), t('care.' + b.dataset.task), 'good', 'check'); loadCare(); }
    catch (err) { toast(err.message, '', 'bad'); }
  });

  // ---- which plant suits this spot ----------------------------------------------------
  async function loadSpot() {
    let d;
    try { d = await api('/api/spot'); } catch (err) { return; }
    if (!d.ranking.length) { $('#spot').innerHTML = `<p class="caption">${esc(t('spot.notEnough'))}</p>`; return; }
    $('#spot').innerHTML = `<p class="caption">${esc(t('spot.seen', { l: num(Math.round(d.seen.light)), tmp: num(d.seen.temp, 1), h: num(d.seen.humidity) }))}</p>
      <ol class="spot-list">${d.ranking.map((p, i) => `<li><span class="order">${i + 1}</span><b>${esc(t('plantName.' + p.id))}</b>
        <span class="bar" role="img" aria-label="${esc(t('spot.match', { n: p.score }))}"><i style="width:${p.score}%"></i></span><span class="pct">${num(p.score)}%</span></li>`).join('')}</ol>`;
  }

  // ---- diary ----------------------------------------------------------------------
  let diaryPhoto = null;
  $('#diaryFile').addEventListener('change', async e => {
    try { diaryPhoto = await UI.resizeImage(e.target.files[0]); $('#diaryFileName').textContent = e.target.files[0].name; }
    catch (err) { diaryPhoto = null; $('#diaryFileName').textContent = ''; toast(err.message, '', 'warn'); }
  });
  async function saveDiary(note, photo) {
    try { await post('/api/diary', { note, photo: photo || undefined }); loadDiary(); return true; }
    catch (err) { toast(err.message, '', 'bad'); return false; }
  }
  S.saveDiary = saveDiary;
  $('#diaryForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (await saveDiary($('#diaryNote').value, diaryPhoto)) {
      $('#diaryNote').value = ''; diaryPhoto = null; $('#diaryFile').value = ''; $('#diaryFileName').textContent = '';
      toast(t('diary.added'), '', 'good', 'book'); loadBadges();
    }
  });
  async function loadDiary() {
    if (!S.user || window.FOCUS) return;   // focus mode: no diary
    let d;
    try { d = await api('/api/diary'); } catch (err) { return; }
    $('#diaryUse').textContent = t('diary.use', { u: (d.used / 1048576).toFixed(1), l: Math.round(d.limit / 1048576) });
    $('#timeline').innerHTML = d.entries.length ? d.entries.map(e => `<li data-id="${e.id}">
      <time>${esc(fmtDate(e.created_at))}</time><span class="caption">${esc(e.author || '')}</span>
      ${e.has_photo ? `<img loading="lazy" src="/api/diary/${e.id}/photo" alt="${esc(t('diary.photoAlt'))}">` : ''}
      <p dir="auto"></p>${e.mine || S.isAdmin ? `<button type="button" class="icon-btn tiny del" aria-label="${esc(t('diary.delete'))}" title="${esc(t('diary.delete'))}">${icon('trash')}</button>` : ''}</li>`).join('')
      : `<li class="empty caption">${esc(t('diary.empty'))}</li>`;
    d.entries.forEach(e => { const p = $(`#timeline li[data-id="${e.id}"] p`); if (p) p.textContent = e.note || ''; });
    filmFrames = d.entries.filter(e => e.has_photo).map(e => ({ src: `/api/diary/${e.id}/photo`, date: fmtDate(e.created_at) })).reverse();   // oldest first
    $('#growFilm').hidden = filmFrames.length < 2;
  }

  // ---- the growth film: the diary photos, oldest to newest, one after another ------------------
  let filmFrames = [], filmTimer = null;
  function playFilm() {
    const box = document.createElement('div');
    box.className = 'film'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', t('film.btn'));
    box.innerHTML = `<div class="film-stage"><img alt=""><img alt=""><span class="film-date"></span><span class="film-bar"><i></i></span></div>
      <button type="button" class="btn small film-close">${icon('x')} ${esc(t('common.close'))}</button>`;
    document.body.appendChild(box);
    const imgs = box.querySelectorAll('img'), date = box.querySelector('.film-date'), bar = box.querySelector('.film-bar i');
    let i = 0, front = 0;
    const show = () => {
      const f = filmFrames[i];
      front = 1 - front;
      imgs[front].src = f.src; imgs[front].classList.add('on'); imgs[1 - front].classList.remove('on');
      date.textContent = f.date + ' · ' + t('film.day', { n: i + 1, total: filmFrames.length });
      bar.style.width = ((i + 1) / filmFrames.length * 100) + '%';
      i = (i + 1) % filmFrames.length;
    };
    const close = () => { clearInterval(filmTimer); box.remove(); document.removeEventListener('keydown', onKey); $('#growFilm').focus(); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    box.querySelector('.film-close').addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    show(); filmTimer = setInterval(show, 1700);
    box.querySelector('.film-close').focus();
  }
  $('#growFilm').addEventListener('click', playFilm);
  $('#timeline').addEventListener('click', async e => {
    const b = e.target.closest('.del'); if (!b || !confirm(t('diary.deleteSure'))) return;
    try { await post(`/api/diary/${b.closest('li').dataset.id}/delete`); loadDiary(); } catch (err) { toast(err.message, '', 'bad'); }
  });

  // ---- family sharing (read-only) --------------------------------------------------
  async function loadFamily() {
    $('#familyCard').hidden = !S.user || S.viewer || window.FOCUS;
    if (!S.user || S.viewer || window.FOCUS) return;   // focus mode: no family sharing
    let d;
    try { d = await api('/api/family'); } catch (err) { return; }
    $('#people').innerHTML = d.viewers.map(v => `<li><span class="user-ic">${esc(v.name.trim()[0].toUpperCase())}</span><span><b></b><small dir="ltr">@${esc(v.username)}</small></span>
      <button type="button" class="btn small ghost" data-id="${v.id}">${esc(t('family.remove'))}</button></li>`).join('') ||
      `<li class="caption">${esc(t('family.none'))}</li>`;
    d.viewers.forEach((v, i) => { const b = $('#people').children[i].querySelector('b'); if (b) b.textContent = v.name; });
  }
  $('#inviteBtn').addEventListener('click', async () => {
    try {
      const d = await post('/api/family/invite');
      $('#inviteUrl').value = d.url; $('#inviteOut').hidden = false; $('#inviteUrl').select();
    } catch (err) { toast(err.message, '', 'bad'); }
  });
  $('#inviteCopy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#inviteUrl').value); toast(t('common.copied'), '', 'good'); } catch (err) { $('#inviteUrl').select(); }
  });
  $('#people').addEventListener('click', async e => {
    const b = e.target.closest('button[data-id]'); if (!b || !confirm(t('family.removeSure'))) return;
    await post('/api/family/remove', { id: +b.dataset.id }); loadFamily();
  });

  // ---- plant library ------------------------------------------------------------
  async function loadLibrary() {
    const d = await api('/api/library?lang=' + I18N.lang());
    const R = (s, r) => `${num(r[0])}–${num(r[1])}${s === 'light' ? ' ' + t('unit.lux') : s === 'temp' ? ' °C' : '%'}`;
    $('#library').innerHTML = d.plants.map(p => `<article class="card pad lib-card ${p.id === d.current ? 'current' : ''}" id="lib-${esc(p.id)}">
      <header><h2>${icon('leaf')}<span>${esc(t('plantName.' + p.id))}</span></h2><i class="latin">${esc(p.latin)}</i>${p.id === d.current ? `<span class="tag">${esc(t('lib.current'))}</span>` : ''}</header>
      <p class="subline">${esc(p.blurb)}</p>
      <table class="lib-ranges"><thead><tr><th></th><th>${esc(t('lib.ideal'))}</th><th>${esc(t('lib.ok'))}</th></tr></thead><tbody>
      ${['soil', 'temp', 'light', 'humidity'].map(s => `<tr><th>${esc(t('sensor.' + s))}</th><td dir="ltr">${R(s, p.ranges[s].ideal)}</td><td dir="ltr">${R(s, p.ranges[s].ok)}</td></tr>`).join('')}</tbody></table>
      <h3>${esc(t('lib.tips'))}</h3><ul class="tips">${p.tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      <h3>${esc(t('lib.faces'))}</h3><p class="lib-faces">${p.faces.length ? p.faces.map(f => `<span class="badge" data-level="warn">${esc(t('face.' + f))}</span>`).join(' ') : `<span class="caption">${esc(t('lib.noFaces'))}</span>`}</p>
      <h3>${esc(t('care.title'))}</h3><p class="caption">${['fertilise', 'rotate', 'clean', 'repot'].map(k => esc(t('care.' + k)) + ': ' + esc(t('care.every', { n: p.care[k] }))).join(' · ')}</p>
      ${!S.viewer && p.id !== d.current ? `<button type="button" class="btn small" data-use="${esc(p.id)}">${esc(t('lib.use'))}</button>` : ''}</article>`).join('');
  }
  $('#library').addEventListener('click', async e => {
    const b = e.target.closest('[data-use]'); if (!b) return;
    try { await post('/api/profile', { id: b.dataset.use }); $('#profileSel').value = b.dataset.use; loadLibrary(); toast(t('lib.switched', { n: t('plantName.' + b.dataset.use) }), '', 'good', 'leaf'); }
    catch (err) { toast(err.message, '', 'bad'); }
  });

  // ---- weekly report (printable; the browser saves it as PDF) ------------------------------
  let reportDays = 7;
  async function loadReport() {
    const d = await api('/api/report?days=' + reportDays);
    const el = $('#report');
    if (d.empty) { el.innerHTML = `<p class="caption">${esc(t('empty.noReadings'))}</p>`; return; }
    const keys = ['soil', 'temp', 'humidity', 'light'];
    const u = s => s === 'light' ? ' ' + t('unit.lux') : s === 'temp' ? ' °C' : '%';
    el.innerHTML = `
      <header class="rep-head"><span class="logo"><svg viewBox="0 0 24 24"><path d="M12 21v-8M12 13C12 8 8.5 5.5 4 5.5 4 10 6.5 13 12 13zM12 15.5c0-4 3-6.5 8-6.5 0 4.2-2.8 6.5-8 6.5z"/></svg></span>
        <div><h2></h2><p class="caption">${esc(t('report.range', { a: d.days[0].date, b: d.days[d.days.length - 1].date, n: num(d.readings) }))}</p></div></header>
      <h3>${esc(t('report.health'))}</h3><div class="rep-chart" id="repChart"></div>
      <h3>${esc(t('report.averages'))}</h3>
      <table><thead><tr><th></th><th>${esc(t('report.min'))}</th><th>${esc(t('report.avg'))}</th><th>${esc(t('report.max'))}</th><th>${esc(t('lib.ideal'))}</th></tr></thead><tbody>
        ${keys.map(s => `<tr><th>${esc(t('sensor.' + s))}</th><td>${num(d.sensors[s].min, 1)}${u(s)}</td><td>${num(d.sensors[s].avg, 1)}${u(s)}</td><td>${num(d.sensors[s].max, 1)}${u(s)}</td><td dir="ltr">${num(d.ranges[s][0])}–${num(d.ranges[s][1])}${u(s)}</td></tr>`).join('')}</tbody></table>
      <div class="rep-two">
        <div><h3>${esc(t('report.faces'))}</h3><ul class="rep-faces">${Object.entries(d.faces).sort((a, b) => b[1] - a[1]).map(([f, p]) => `<li><b>${esc(t('face.' + f))}</b><span class="bar"><i style="width:${p}%"></i></span><span>${num(p)}%</span></li>`).join('')}</ul></div>
        <div><h3>${esc(t('report.more'))}</h3><p>${esc(t('report.waterings', { n: d.waterings }))}</p>
          <p>${esc(d.achievements.length ? t('report.badges', { list: d.achievements.map(b => t('badge.' + b.key)).join(', ') }) : t('report.noBadges'))}</p></div>
      </div>
      <h3>${esc(t('report.days'))}</h3>
      <table><thead><tr><th>${esc(t('report.date'))}</th><th>${esc(t('dash.health'))}</th><th>${esc(t('report.healthyShare'))}</th><th>${esc(t('report.maxTemp'))}</th><th>${esc(t('report.minSoil'))}</th></tr></thead><tbody>
        ${d.days.map(x => `<tr><td dir="ltr">${esc(x.date)}</td><td>${num(x.score)}</td><td>${num(x.healthy)}%</td><td>${num(x.temp_max, 1)} °C</td><td>${num(x.soil_min, 1)}%</td></tr>`).join('')}</tbody></table>
      <p class="caption">${esc(t('report.foot'))}</p>`;
    el.querySelector('h2').textContent = t('report.for', { n: d.plant });
    Charts.lineChart($('#repChart'), { points: d.series.map(p => ({ ts: p.date + 'T12:00', v: p.score })), color: '#34d399', unit: '/ 100', dec: 0, min: 0, max: 100, multiDay: true, labels: { empty: t('hist.empty') }, title: t('report.health') });
  }
  $('#printBtn').addEventListener('click', () => window.print());
  $('#reportSeg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    reportDays = +b.dataset.d;
    $('#reportSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    loadReport().catch(err => toast(err.message, '', 'bad'));
  });

  // ---- wiring ------------------------------------------------------------------
  document.addEventListener('sprout:user', () => {
    paintPots(); loadBadges(true); loadCare();
    setInterval(() => loadBadges(), 30000);   // new badges are noticed within half a minute
  });
  document.addEventListener('sprout:asked', () => setTimeout(() => loadBadges(), 1500));
  document.addEventListener('sprout:page', async e => {
    const p = e.detail.page;
    if (p === 'plant') {
      api('/api/plant').then(d => { $('#plantNameIn').value = d.name; $('#nameForm').hidden = S.viewer; }).catch(() => { });
      paintPots(); loadBadges(); loadCare(); loadSpot(); loadDiary(); loadFamily(); drawShare();
    }
    if (p === 'library') loadLibrary().catch(err => toast(err.message, '', 'bad'));
    if (p === 'report') loadReport().catch(err => toast(err.message, '', 'bad'));
  });
  I18N.onChange(() => {
    const p = document.body.dataset.page;
    if (!S.user) return;
    paintPots(); loadCare();
    if (p === 'plant') { loadBadges(true); loadSpot(); loadDiary(); loadFamily(); drawShare(); }
    if (p === 'library') loadLibrary();
    if (p === 'report') loadReport();
  });
})();
