// Settings, the admin panel, presentation mode, the first-time tour and the visitor landing demo.
(function () {
  const { $, $$, esc, api, post, icon, toast, num, fmtDate } = UI;
  const { t } = I18N;
  const S = window.Sprout;

  // ---- settings ----------------------------------------------------------------
  const ALERT_KINDS = ['soil', 'temp', 'light', 'humidity', 'watered', 'reminders', 'other', 'morning', 'replies'];
  function fillSettings() {
    const u = S.user; if (!u) return;
    $('#setName').value = u.name;
    $('#setLang').value = u.lang || I18N.lang();
    $('#setTheme').value = u.theme || 'auto';
    $('#setMotion').checked = !!u.reduce_motion;
    $('#setSeason').checked = u.seasonal !== false;
    $('#alertChecks').innerHTML = ALERT_KINDS.map(k => `<label class="check-row"><input type="checkbox" data-k="${k}" ${u.prefs.alerts[k] ? 'checked' : ''}> ${esc(t('alertKind.' + k))}</label>`).join('');
    $('#quietOn').checked = u.prefs.quiet.on;
    $('#morningOn').checked = u.prefs.morning.on; $('#morningAt').value = u.prefs.morning.time;
    $('#quietFrom').value = u.prefs.quiet.from; $('#quietTo').value = u.prefs.quiet.to;
  }
  const say = (id, text, ok = true) => { const m = $(id); m.hidden = false; m.dataset.level = ok ? 'good' : 'bad'; m.textContent = text; };
  $('#profileForm').addEventListener('submit', async e => {
    e.preventDefault();
    const patch = { name: $('#setName').value, lang: $('#setLang').value, theme: $('#setTheme').value, reduce_motion: $('#setMotion').checked, seasonal: $('#setSeason').checked };
    try {
      const d = await post('/api/account', patch);
      S.user = d.user;
      UI.saveLocal({ lang: patch.lang, theme: patch.theme, motion: patch.reduce_motion ? 'reduce' : '' });
      UI.applyTheme(patch.theme); UI.applyMotion(patch.reduce_motion); UI.applySeason(patch.seasonal);
      if (patch.lang !== I18N.lang()) I18N.set(patch.lang);
      await S.refreshUser();
      say('#profileMsg', t('set.saved'));
    } catch (err) { say('#profileMsg', err.message, false); }
  });
  $('#alertsForm').addEventListener('submit', async e => {
    e.preventDefault();
    const alerts = Object.fromEntries($$('#alertChecks input').map(i => [i.dataset.k, i.checked]));
    const prefs = { alerts, quiet: { on: $('#quietOn').checked, from: $('#quietFrom').value, to: $('#quietTo').value }, tz: -new Date().getTimezoneOffset(),
      morning: { on: $('#morningOn').checked, time: $('#morningAt').value || '08:00' } };
    try { const d = await post('/api/account', { prefs }); S.user = d.user; say('#alertsMsg', t('set.saved')); }
    catch (err) { say('#alertsMsg', err.message, false); }
  });
  $('#pwForm').addEventListener('submit', async e => {
    e.preventDefault();
    try { await post('/api/account/password', { current: $('#pwCur').value, new: $('#pwNew').value }); e.target.reset(); say('#pwMsg', t('set.pwDone')); }
    catch (err) { say('#pwMsg', err.message, false); }
  });
  $('#delForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (!$('#delSure').checked) { say('#delMsg', t('set.deleteTick'), false); return; }
    if (!confirm(t('set.deleteConfirm'))) return;
    try { await post('/api/account/delete', { password: $('#delPw').value }); location.href = '/'; }
    catch (err) { say('#delMsg', err.message, false); }
  });

  // ---- admin ----------------------------------------------------------------------
  let pane = 'status', inboxFilter = 'open';
  $('#adminSeg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    pane = b.dataset.a;
    $$('#adminSeg button').forEach(x => x.classList.toggle('on', x === b));
    $$('.admin-pane').forEach(p => { p.hidden = p.dataset.pane !== pane; });
    loadPane();
  });
  const mb = n => (n / 1048576).toFixed(1) + ' MB';
  async function loadPane() {
    if (!S.isAdmin || document.body.dataset.page !== 'admin') return;
    if (pane === 'status') return loadStatus();
    if (pane === 'inbox') return loadInbox();
    if (pane === 'users') return loadUsers();
    if (pane === 'feedback') return loadFeedback();
  }
  // Which view the admin page follows: Simple hides the parts for Full-only features (levels, diary photos).
  function paintView() {
    const box = $('#adminView'); if (!box) return;
    $('#adminViewText').textContent = t(window.FOCUS ? 'admin.viewSimple' : 'admin.viewFull');
    const sw = $('#adminViewSwitch');
    sw.textContent = t(window.FOCUS ? 'admin.toFull' : 'admin.toSimple');
    sw.onclick = () => window.SproutMode && SproutMode.set(!!window.FOCUS);
  }
  async function loadStatus() {
    paintView();
    const [s, u] = await Promise.all([api('/api/admin/status'), api('/api/admin/ai-usage')]);
    const stat = (k, v, lv) => `<div class="card pad stat" ${lv ? `data-level="${lv}"` : ''}><small>${esc(t('stat.' + k))}</small><b>${esc(v)}</b></div>`;
    $('#statGrid').innerHTML = [
      stat('pot', s.online ? t('conn.online') : t('stat.offline'), s.online ? 'good' : 'bad'),
      stat('last', s.last_reading ? UI.ago(s.age) : t('dash.notYet')),
      stat('readings', `${num(s.readings)} / ${num(s.max_readings)}`),
      stat('db', mb(s.db_bytes)), window.FOCUS ? '' : stat('uploads', mb(s.upload_bytes)),   // diary photos: Full view only
      stat('users', num(s.users)), stat('phones', num(s.phones)), stat('tickets', num(s.open_tickets), s.open_tickets ? 'warn' : 'good'),
      stat('ai', s.ai.provider === 'off' ? t('stat.aiOff') : `${s.ai.provider} · ${s.ai.model}`, s.ai.provider === 'off' ? 'warn' : 'good'),
      stat('push', s.push ? t('common.yes') : t('common.no')), stat('whatsapp', s.whatsapp ? t('common.yes') : t('common.no')),
      stat('mode', s.simulator ? t('stat.sim') : t('stat.real')),
    ].join('');
    $('#presCard').hidden = !s.simulator;
    $('#aiUsage').innerHTML = `<p class="caption">${esc(t('admin.aiTotals', { n: num(u.total), f: u.fallback_rate }))}</p>` + (u.days.length
      ? `<div class="table-scroll"><table><thead><tr><th>${esc(t('report.date'))}</th><th>${esc(t('admin.kind'))}</th><th>${esc(t('admin.calls'))}</th><th>${esc(t('admin.fallback'))}</th></tr></thead><tbody>${u.days.map(r => `<tr><td dir="ltr">${esc(r.day)}</td><td>${esc(r.kind)}</td><td>${num(r.n)}</td><td>${num(r.fallback || 0)}</td></tr>`).join('')}</tbody></table></div>`
      : `<p class="caption">${esc(t('admin.noAi'))}</p>`);
  }
  async function loadInbox() {
    const d = await api('/api/admin/tickets');
    $('#inboxSeg').innerHTML = ['open', 'in_progress', 'answered', 'closed', 'all'].map(s => `<button type="button" data-s="${s}" class="${s === inboxFilter ? 'on' : ''}">${esc(t('status.' + s))}${d.counts[s] != null ? ` (${d.counts[s]})` : ''}</button>`).join('');
    const list = d.tickets.filter(x => inboxFilter === 'all' || x.status === inboxFilter);
    $('#inbox').innerHTML = list.length ? list.map(x => `<li class="ticket" data-ref="${esc(x.ref)}">
      <div class="ticket-top"><b dir="ltr">${esc(x.ref)}</b><span class="status s-${esc(x.status)}">${esc(t('status.' + x.status))}</span><span class="caption" dir="ltr">${esc(x.created_at.replace('T', ' '))}</span></div>
      <p><b>${esc(x.name)}</b> · <span dir="ltr">${esc(x.email)}</span>${x.phone ? ` · <span dir="ltr">${esc(x.phone)}</span>` : ''} · ${esc(x.topic)}</p>
      <p class="ticket-msg" dir="auto">${esc(x.message)}</p>
      ${x.chat ? `<details><summary>${esc(t('admin.chat'))}</summary><pre class="payload" dir="auto">${esc(x.chat)}</pre></details>` : ''}
      <ol class="replies">${x.replies.map(r => `<li class="reply ${r.author}"><b>${esc(r.author === 'admin' ? t('tick.team') : x.name)}</b><span dir="ltr">${esc(r.created_at.replace('T', ' '))}</span><p dir="auto">${esc(r.text)}</p></li>`).join('')}</ol>
      <form class="admin-reply"><textarea rows="2" maxlength="2000" aria-label="${esc(t('admin.replyPh'))}" placeholder="${esc(t('admin.replyPh'))}"></textarea>
        <div class="row-btns"><select aria-label="${esc(t('admin.statusLbl'))}">${['open', 'in_progress', 'answered', 'closed'].map(s => `<option value="${s}" ${s === x.status ? 'selected' : ''}>${esc(t('status.' + s))}</option>`).join('')}</select>
        <button class="btn primary small" type="submit">${esc(t('admin.save'))}</button>${x.user_id ? '' : `<span class="caption">${esc(t('admin.byEmail'))}</span>`}</div></form></li>`).join('')
      : `<li class="caption">${esc(t('tick.none'))}</li>`;
  }
  $('#inboxSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { inboxFilter = b.dataset.s; loadInbox(); } });
  $('#inbox').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, ref = f.closest('.ticket').dataset.ref;
    try { await post(`/api/admin/tickets/${ref}`, { reply: f.querySelector('textarea').value, status: f.querySelector('select').value }); toast(t('admin.saved'), ref, 'good'); loadInbox(); }
    catch (err) { toast(err.message, '', 'bad'); }
  });
  async function loadUsers() {
    const d = await api('/api/admin/users');
    $('#usersTable').innerHTML = `<thead><tr><th>${esc(t('form.fullName'))}</th><th>${esc(t('form.username'))}</th><th>${esc(t('admin.role'))}</th><th>${esc(t('admin.phones'))}</th><th>${esc(t('admin.since'))}</th><th></th></tr></thead><tbody>` +
      d.users.map(u => `<tr data-id="${u.id}" class="${u.disabled ? 'disabled' : ''}"><td>${esc(u.name)}</td><td dir="ltr">@${esc(u.username)}</td>
        <td>${esc(u.role === 'admin' ? t('role.admin') : u.access === 'viewer' ? t('role.viewer') : t('role.user'))}${u.disabled ? ' · ' + esc(t('admin.disabled')) : ''}</td><td>${num(u.phones)}</td><td dir="ltr">${esc((u.created_at || '').slice(0, 10))}</td>
        <td>${u.builtin || u.id === S.user.id ? '' : `<button type="button" class="btn small" data-act="role">${esc(u.role === 'admin' ? t('admin.demote') : t('admin.promote'))}</button>
          <button type="button" class="btn small ghost" data-act="disable">${esc(u.disabled ? t('admin.enable') : t('admin.disable'))}</button>`}</td></tr>`).join('') + '</tbody>';
    $('#usersTable').dataset.users = JSON.stringify(d.users);
  }
  $('#usersTable').addEventListener('click', async e => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const id = +b.closest('tr').dataset.id, u = JSON.parse($('#usersTable').dataset.users).find(x => x.id === id);
    const body = b.dataset.act === 'role' ? { role: u.role === 'admin' ? 'user' : 'admin' } : { disabled: !u.disabled };
    if (!confirm(t('admin.sure'))) return;
    try { await post(`/api/admin/users/${id}`, body); loadUsers(); } catch (err) { toast(err.message, '', 'bad'); }
  });
  async function loadFeedback() {
    const d = await api('/api/admin/feedback');
    const s = d.survey;
    $('#fbResults').innerHTML = `<div class="stat-grid">
      ${d.votes.map(v => `<div class="card pad stat"><small>${esc(t('fbKind.' + v.kind))}</small><b>${icon('thumbUp')} ${num(v.up || 0)} · ${icon('thumbDown')} ${num(v.down || 0)}</b></div>`).join('') || `<div class="card pad stat"><small>${esc(t('admin.feedback'))}</small><b>0</b></div>`}
      <div class="card pad stat"><small>${esc(t('survey.title'))}</small><b>${num(s.responses || 0)}</b></div>
      ${['easy', 'useful', 'recommend'].map(k => `<div class="card pad stat"><small>${esc(t('survey.' + k))}</small><b>${s[k] != null ? num(s[k], 1) + ' / 5' : '–'}</b></div>`).join('')}</div>
      <div class="grid2"><div class="card pad"><h2>${icon('thumbDown')}<span>${esc(t('admin.disliked'))}</span></h2><ul class="plain">${d.most_disliked.map(w => `<li><b>${esc(t('fbKind.' + w.kind))}</b> · <code dir="ltr">${esc(w.ref)}</code> · ${icon('thumbDown')} ${num(w.down)} ${icon('thumbUp')} ${num(w.up)}</li>`).join('') || `<li class="caption">${esc(t('admin.none'))}</li>`}</ul></div>
      <div class="card pad"><h2>${icon('chat')}<span>${esc(t('admin.comments'))}</span></h2><ul class="plain">${d.comments.map(c => `<li><p dir="auto">${esc(c.comment)}</p><small class="caption">@${esc(c.username || '?')} · ${esc(fmtDate(c.created_at))}</small></li>`).join('') || `<li class="caption">${esc(t('admin.none'))}</li>`}</ul></div></div>`;
  }

  // Test phone alerts (moved from the old Admin tab, unchanged in behaviour)
  const TEST_ALERTS = [['drop', 'warn', 'water'], ['drop', 'bad', 'wet'], ['thermo', 'bad', 'hot'], ['thermo', 'warn', 'cold'], ['sun', 'warn', 'dark'], ['check', 'good', 'watered']];
  function paintTests() {
    $('#testAlerts').innerHTML = TEST_ALERTS.map(([ic, lv, k], i) => `<button type="button" class="test-alert" data-i="${i}" data-level="${lv}">${icon(ic)}<span>${esc(t('test.' + k))}</span></button>`).join('');
  }
  $('#testAlerts').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const k = TEST_ALERTS[b.dataset.i][2], title = t('test.' + k), body = t('test.' + k + 'T');
    const msg = $('#testMsg');
    msg.hidden = false;
    if (!S.alerts.alertsOn()) { msg.dataset.level = 'bad'; msg.textContent = t('test.first'); return; }
    const wait = $('#testDelay').checked ? 10 : 0;
    msg.dataset.level = 'good';
    if (S.alerts.isPush()) {   // real push from the server: works even when the app is closed
      post('/api/push/test', { title, body, delay: wait })
        .then(() => { msg.textContent = wait ? t('test.pushWait', { n: title }) : t('test.pushSent', { n: title }); })
        .catch(err => { msg.dataset.level = 'bad'; msg.textContent = err.message; });
      return;
    }
    msg.textContent = wait ? t('test.localWait', { n: title }) : t('test.localSent', { n: title });
    setTimeout(() => S.alerts.showAlert(title, body, 'test-' + Date.now()), wait * 1000);
  });

  // ---- presentation mode: a scripted story through the simulator's normal reading path ----
  let presTimer = null;
  $('#presBtn').addEventListener('click', async () => {
    try {
      const st = await api('/api/admin/presentation');
      if (st.running) { await post('/api/admin/presentation', { stop: true }); stopCaptions(); return; }
      await post('/api/admin/presentation', {});
      location.hash = '#dashboard';
      S.setSim(false);
      runCaptions();
    } catch (err) { say('#presMsg', err.message, false); }
  });
  function runCaptions() {
    const bar = $('#presCaption');
    let shown = null;
    bar.hidden = false;
    clearInterval(presTimer);
    presTimer = setInterval(async () => {
      let st;
      try { st = await api('/api/admin/presentation'); } catch (err) { return; }
      if (st.step && st.step !== shown) {
        shown = st.step;
        bar.textContent = t('pres.' + st.step);
        if (st.step === 'achievement') { S.showBadge('rescuer'); UI.confetti(); }
      }
      if (!st.running) stopCaptions();
    }, 700);
  }
  function stopCaptions() { clearInterval(presTimer); setTimeout(() => { $('#presCaption').hidden = true; }, 2500); $('#presBtn').textContent = t('pres.start'); }

  // ---- first-time tour -------------------------------------------------------------
  const TOUR = [['#profileWrap', 'profile'], ['#alertBtn', 'alerts'], ['#askFab', 'ask'], ['#simBtn', 'sim'], ['#tabs a[data-page="plant"]', 'plant']];
  let step = -1;
  function tour(start) {
    if (start) {
      step = -1; window.scrollTo(0, 0);
      try { localStorage.setItem('sprout-tour', 'done'); } catch (err) { }   // shown once per browser, whoever signs in next
    }
    step++;
    const tip = $('#tourTip');
    while (step < TOUR.length) {
      const el = $(TOUR[step][0]);
      if (el && el.offsetParent && !el.hidden) break;
      step++;
    }
    $$('.tour-target').forEach(x => x.classList.remove('tour-target'));
    if (step >= TOUR.length) { tip.hidden = true; try { localStorage.setItem('sprout-tour', 'done'); } catch (err) { } return; }
    const el = $(TOUR[step][0]), k = TOUR[step][1];
    el.classList.add('tour-target');
    tip.innerHTML = `<b>${esc(t('tour.' + k))}</b><p>${esc(t('tour.' + k + 'T'))}</p><div class="row-btns"><span class="caption">${step + 1} / ${TOUR.length}</span>
      <button type="button" class="btn small ghost" data-tour="skip">${esc(t('tour.skip'))}</button><button type="button" class="btn small primary" data-tour="next">${esc(step === TOUR.length - 1 ? t('tour.done') : t('tour.next'))}</button></div>`;
    tip.hidden = false;
    const r = el.getBoundingClientRect(), w = Math.min(300, innerWidth - 24);
    tip.style.width = w + 'px';
    tip.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px';
    const below = r.bottom + 12 + 150 < innerHeight;
    tip.style.top = (below ? r.bottom + 12 : Math.max(12, r.top - 12 - tip.offsetHeight)) + 'px';
    tip.querySelector('[data-tour=next]').focus();
  }
  addEventListener('resize', () => { if (!$('#tourTip').hidden) { step--; tour(); } });
  $('#tourTip').addEventListener('click', e => {
    const b = e.target.closest('[data-tour]'); if (!b) return;
    if (b.dataset.tour === 'skip') { step = TOUR.length; tour(); } else tour();
  });
  $('#tourAgain').addEventListener('click', () => { location.hash = '#dashboard'; setTimeout(() => tour(true), 400); });

  // ---- landing page demo: an animated pot with clearly labelled simulated data ------------
  let demo = null, demoTimer = null;
  const DEMO = [
    { mood: 'happy', color: '#34d399', vitality: 1, droop: 0, hour: 10.5, moist: 0.6, bright: 1, key: 'happy' },
    { mood: 'thirsty', color: '#fbbf24', vitality: 0.45, droop: 0.7, hour: 14, moist: 0.15, bright: 1, key: 'thirsty' },
    { mood: 'happy', color: '#34d399', vitality: 1, droop: 0, hour: 15, moist: 0.7, bright: 1, key: 'watered', water: true },
    { mood: 'sleeping', color: '#a5b4fc', vitality: 0.9, droop: 0.1, hour: 22.5, moist: 0.6, bright: 1, key: 'night' },
  ];
  function startDemo() {
    if (demo) return;
    demo = PlantScene.createScene($('#demoScene'), DEMO[0]);
    let i = 0;
    const show = () => {
      const s = DEMO[i % DEMO.length];
      demo.set(s); if (s.water) demo.water();
      $('#demoHead').textContent = t('demo.' + s.key);
      $('#demoSub').textContent = t('demo.' + s.key + 'T');
      i++;
    };
    show();
    demoTimer = setInterval(show, UI.reducedMotion() ? 9000 : 5000);
  }
  document.addEventListener('sprout:visitor', startDemo);
  document.addEventListener('sprout:page', e => { if (e.detail && e.detail.page === 'landing') startDemo(); });   // #welcome, signed in
  I18N.onChange(() => { if (demo) { $('#demoHead').textContent = ''; } paintTests(); paintView(); if (S.user) fillSettings(); loadPane(); });

  document.addEventListener('sprout:user', () => {
    fillSettings(); paintTests();
    let tourState = null;
    try { tourState = localStorage.getItem('sprout-tour'); } catch (err) { }
    if (tourState === 'start') setTimeout(() => tour(true), 1500);
  });
  document.addEventListener('sprout:page', e => {
    if (e.detail.page === 'settings') fillSettings();
    if (e.detail.page === 'admin') loadPane().catch(err => toast(err.message, '', 'bad'));
  });
  paintTests();
})();
