// Everyday helpers on the page: the watering forecast and sensor-fault card on the dashboard,
// "I watered it by hand", the new-pot setup page and the printable QR label.
(function () {
  const { $, esc, api, post, icon, toast, num } = UI;
  const { t } = I18N;
  const S = window.Sprout;

  // ---- dashboard: watering forecast and sensor faults ------------------------------------
  let forecastAt = 0;
  async function loadForecast(force) {
    if (!S.user || (!force && Date.now() - forecastAt < 15000)) return;
    forecastAt = Date.now();
    let d;
    try { d = await api('/api/forecast'); } catch (err) { return; }
    const w = d.watering, el = $('#forecast');
    let text, level = 'good';
    if (w.status === 'now') { text = t('fc.now', { s: num(w.soil), l: w.limit }); level = 'bad'; }
    else if (w.status === 'forecast') {
      const h = w.hours < 1 ? t('fc.lessHour') : w.hours < 48 ? t('fc.hours', { n: num(Math.round(w.hours)) }) : t('fc.days', { n: num(Math.round(w.hours / 24)) });
      text = t('fc.in', { h, at: w.at.slice(11, 16) });
      level = w.hours <= 3 ? 'warn' : 'good';
    }
    else if (w.status === 'steady') text = t('fc.steady');
    else text = t('fc.learning');
    el.dataset.level = level;
    el.innerHTML = `${icon('drop')}<span></span>`;
    el.querySelector('span').textContent = text;
    el.hidden = false;
    const box = $('#faults');
    box.hidden = !d.faults.length;
    box.querySelector('ul').innerHTML = d.faults.map(f => `<li>${esc(t('fault.' + f))}</li>`).join('');
  }
  $('#waterManual').addEventListener('click', async () => {
    try { await post('/api/water/manual'); S.scene.water(); toast(t('fc.thanks'), '', 'good', 'drop'); loadForecast(true); }
    catch (err) { toast(err.message, '', 'warn'); }
  });

  // ---- new-pot setup page: live "waiting for the first reading" ------------------------
  let setupTimer = null, firstSeen = null;
  async function pollSetup() {
    clearTimeout(setupTimer);
    if (document.body.dataset.page !== 'setup') return;
    try {
      const d = await api('/api/setup/status');
      $('#setupUrl').textContent = d.server_url;
      $('#setupKey').textContent = d.key_required ? t('setup.keyNeeded') : t('setup.keyNone');
      if (firstSeen === null) firstSeen = d.readings;
      const got = d.online && (d.readings > firstSeen || d.age < 30);
      const st = $('#setupLive');
      st.dataset.level = got ? 'good' : 'wait';
      st.innerHTML = got ? `${icon('check')}<span></span>` : '<i class="spinner" aria-hidden="true"></i><span></span>';
      st.querySelector('span').textContent = got
        ? t('setup.got', { d: d.device_id || '?', via: d.via === 'usb' ? 'USB' : 'Wi-Fi' }) + (d.simulator ? ' ' + t('setup.simNote') : '')
        : t('setup.waiting');
      paintDiag(await api('/api/setup/attempts'));
    } catch (err) { }
    setupTimer = setTimeout(pollSetup, 2500);
  }
  // What actually reached the server from the pot, and what to do about it.
  const DIAG_IC = { none: 'signal', ok: 'check', stopped: 'pause', wrong_key: 'key', no_key: 'key', missing: 'warn', bad_values: 'warn' };
  function paintDiag(d) {
    const box = $('#potDiag'), k = d.diagnosis;
    const rows = d.attempts.slice(0, 5).map(a => `<li class="${a.status === 200 ? 'ok' : 'bad'}"><span>${icon(a.status === 200 ? 'check' : 'warn')} ${esc(t('diag.r.' + a.reason.split(':')[0]))}${a.reason.includes(':') ? ` <code dir="ltr">${esc(a.reason.split(':')[1])}</code>` : ''}</span>
      <small>${esc(UI.ago(d.now - a.at))}${a.device_id ? ' · <bdi>' + esc(a.device_id) + '</bdi>' : ''}${a.agent ? ' · <bdi>' + esc(a.agent) + '</bdi>' : ''}</small></li>`).join('');
    box.dataset.level = k === 'ok' ? 'good' : k === 'none' || k === 'stopped' ? 'wait' : 'bad';
    box.innerHTML = `<h3>${icon(DIAG_IC[k] || 'warn')} ${esc(t('diag.' + k))}</h3><p>${esc(t('diag.' + k + 'T'))}</p>` +
      (rows ? `<p class="caption">${esc(t('diag.recent'))}</p><ul class="diag-list">${rows}</ul>` : '') +
      (S.isAdmin && rows ? `<button type="button" class="btn small ghost" id="diagClear">${esc(t('diag.clear'))}</button>` : '');
  }
  document.addEventListener('click', async e => {
    if (!e.target.closest('#diagClear')) return;
    try { await post('/api/setup/attempts/clear', {}); pollSetup(); } catch (err) { toast(err.message, '', 'warn'); }
  });
  $('#setupCopy').addEventListener('click', async () => {
    const line = `const char* SERVER_URL = "${$('#setupUrl').textContent}";`;
    try { await navigator.clipboard.writeText(line); toast(t('common.copied'), '', 'good'); } catch (err) { toast(line, '', 'info'); }
  });

  // ---- QR label for the pot ---------------------------------------------------------
  async function drawQr() {
    if (!window.qrcode) return;
    let url = location.origin + '/';
    if ($('#qrInvite').checked) {
      try { url = (await post('/api/family/invite')).url; } catch (err) { toast(err.message, '', 'warn'); $('#qrInvite').checked = false; }
    }
    const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
    const n = qr.getModuleCount(), c = $('#qrCanvas'), ctx = c.getContext('2d');
    const W = 600, H = 760, cell = Math.floor(440 / (n + 8)), size = cell * (n + 8), x0 = (W - size) / 2, y0 = 130;
    c.width = W; c.height = H; c.hidden = false;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#0f7a42'; ctx.fillRect(0, 0, W, 10);
    const ar = I18N.lang() === 'ar', font = w => `${w} ${ar ? '"IBM Plex Sans Arabic", ' : ''}system-ui, sans-serif`;
    ctx.direction = ar ? 'rtl' : 'ltr'; ctx.textAlign = 'center'; ctx.fillStyle = '#0f1d17';
    ctx.font = font('700 46px'); ctx.fillText((S.live && S.live.display_name) || 'Sprout', W / 2, 78);
    ctx.font = font('500 22px'); ctx.fillStyle = '#4a5d54'; ctx.fillText(t($('#qrInvite').checked ? 'qr.scanFamily' : 'qr.scan'), W / 2, 112);
    ctx.fillStyle = '#0f1d17';
    for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) if (qr.isDark(r, q)) ctx.fillRect(x0 + (q + 4) * cell, y0 + (r + 4) * cell, cell, cell);
    ctx.font = font('600 20px'); ctx.fillStyle = '#4a5d54'; ctx.direction = 'ltr';
    ctx.fillText(url.length > 46 ? url.slice(0, 44) + '…' : url, W / 2, y0 + size + 40);
    ctx.font = font('500 18px'); ctx.fillText('Sprout · Smart Plant Pot', W / 2, H - 28);
    c.toBlob(b => { const a = $('#qrDl'); a.href = URL.createObjectURL(b); a.hidden = false; }, 'image/png');
  }
  $('#qrMake').addEventListener('click', drawQr);
  $('#qrInvite').addEventListener('change', () => { if (!$('#qrCanvas').hidden) drawQr(); });

  // ---- wiring ------------------------------------------------------------------
  document.addEventListener('sprout:live', e => { if (e.detail.reading) loadForecast(); });
  document.addEventListener('sprout:user', () => {
    $('#waterManual').hidden = false;
    $('#qrInviteRow').hidden = S.viewer;
  });
  document.addEventListener('sprout:page', e => {
    if (e.detail.page === 'setup') { firstSeen = null; pollSetup(); }
    if (e.detail.page === 'dashboard') loadForecast(true);
  });
  I18N.onChange(() => { loadForecast(true); if (document.body.dataset.page === 'setup') pollSetup(); });
})();
