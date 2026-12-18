// Ask Sprout: chat with the plant (floating panel and full page), voice in and out,
// the "Why this face?" card, the plant doctor and the daily summary on the dashboard.
(function () {
  const { $, esc, api, post, icon, toast, openModal, num } = UI;
  const { t } = I18N;
  const S = window.Sprout;
  let status = { enabled: false, daily_limit: 30, max_message: 500 };
  let loaded = false, sending = false;

  // ---- the chat component (moved between the floating panel and the Ask page) ----
  const chat = document.createElement('div');
  chat.className = 'chat';
  chat.innerHTML = `
    <div class="chat-head">
      <span class="chat-face" aria-hidden="true">${icon('leaf')}</span>
      <div class="chat-title"><b data-i18n="ask.title"></b><small id="chatSub"></small></div>
      <span class="tag basic" id="chatBasic" hidden data-i18n="ai.basic" data-i18n-attr="title:ai.basicT"></span>
      <button type="button" class="icon-btn small" id="chatSpeak" aria-pressed="false" data-i18n-attr="aria-label:chat.readAloud;title:chat.readAloud">${icon('speaker')}</button>
      <button type="button" class="icon-btn small" id="chatClear" data-i18n-attr="aria-label:chat.clear;title:chat.clear">${icon('trash')}</button>
      <button type="button" class="icon-btn small chat-close" id="chatClose" data-i18n-attr="aria-label:common.close">${icon('x')}</button>
    </div>
    <div role="log" aria-live="polite" class="chat-log-wrap"><ol class="chat-log" id="chatLog"></ol></div>
    <div class="chips" id="chatChips"></div>
    <form class="chat-form" id="chatForm">
      <button type="button" class="icon-btn mic" id="chatMic" hidden data-i18n-attr="aria-label:chat.mic;title:chat.mic">${icon('mic')}</button>
      <textarea id="chatIn" rows="1" maxlength="500" data-i18n-attr="placeholder:chat.ph;aria-label:chat.ph"></textarea>
      <button type="submit" class="icon-btn send" id="chatSend" data-i18n-attr="aria-label:chat.send;title:chat.send">${icon('send')}</button>
    </form>
    <p class="chat-count caption" id="chatCount"></p>`;
  I18N.apply(chat);
  $('#chatPanel').appendChild(chat);
  const log = chat.querySelector('#chatLog'), input = chat.querySelector('#chatIn');

  function place() {
    const onPage = document.body.dataset.page === 'ask';
    (onPage ? $('#chatFull') : $('#chatPanel')).appendChild(chat);
    chat.classList.toggle('full', onPage);
    if (onPage) closePanel();
  }
  function openPanel() {
    $('#chatPanel').hidden = false; $('#askFab').setAttribute('aria-expanded', 'true');
    document.body.classList.add('chat-open');
    ensureLoaded(); setTimeout(() => input.focus(), 30);
  }
  function closePanel() {
    $('#chatPanel').hidden = true; $('#askFab').setAttribute('aria-expanded', 'false');
    document.body.classList.remove('chat-open');
  }
  $('#askFab').addEventListener('click', () => ($('#chatPanel').hidden ? openPanel() : closePanel()));
  chat.querySelector('#chatClose').addEventListener('click', () => { if (chat.classList.contains('full')) location.hash = '#dashboard'; else closePanel(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#chatPanel').hidden) { closePanel(); $('#askFab').focus(); } });

  const CHIPS = ['why', 'water', 'day', 'spot'];
  function paintChips() {
    chat.querySelector('#chatChips').innerHTML = CHIPS.map(k => `<button type="button" class="chip-btn" data-q="${k}">${esc(t('chip.' + k))}</button>`).join('');
  }
  chat.querySelector('#chatChips').addEventListener('click', e => {
    const b = e.target.closest('button'); if (b) ask(t('chip.' + b.dataset.q));
  });

  function bubble(role, text, extra = {}) {
    const li = document.createElement('li');
    li.className = 'msg ' + role + (extra.cls ? ' ' + extra.cls : '');
    const p = document.createElement('p');
    p.textContent = text;   // AI text is never parsed as HTML
    p.dir = 'auto';
    li.appendChild(p);
    if (role === 'assistant' && !extra.typing) {
      const meta = document.createElement('div');
      meta.className = 'msg-meta';
      meta.innerHTML = (extra.mode === 'basic' ? `<span class="tag basic" title="${esc(t('ai.basicT'))}">${esc(t('ai.basic'))}</span>` : '') +
        (canSpeak ? `<button type="button" class="icon-btn tiny speak" aria-label="${esc(t('chat.listen'))}" title="${esc(t('chat.listen'))}">${icon('speaker')}</button>` : '') +
        (extra.id ? S.voteButtons('ai', 'msg-' + extra.id) : '');
      li.appendChild(meta);
      const sp = meta.querySelector('.speak');
      if (sp) sp.addEventListener('click', () => speak(text));
    }
    log.appendChild(li);
    log.scrollTop = log.scrollHeight;
    return li;
  }
  function greet() {
    const name = (S.live && S.live.display_name) || 'Sprout';
    bubble('assistant', t('chat.hello', { name }), { cls: 'hello' });
  }

  async function ensureLoaded() {
    if (loaded || !S.user) return;
    loaded = true;
    try {
      const d = await api('/api/ai/chat');
      log.innerHTML = '';
      greet();
      d.messages.forEach(m => bubble(m.role, m.text, { mode: m.mode, id: m.role === 'assistant' ? m.id : null }));
    } catch (err) { loaded = false; }
  }

  async function ask(text) {
    text = text.trim();
    if (!text || sending) return;
    if (text.length > status.max_message) { toast(t('chat.tooLong', { n: status.max_message }), '', 'warn'); return; }
    sending = true;
    bubble('user', text);
    input.value = ''; autosize(); count();
    const typing = bubble('assistant', '…', { typing: true, cls: 'typing' });
    try {
      const d = await post('/api/ai/chat', { message: text, lang: I18N.lang(), hour: new Date().getHours() });
      typing.remove();
      bubble('assistant', d.reply, { mode: d.mode, id: d.id });
      if (d.mode === 'basic') chat.querySelector('#chatBasic').hidden = false;
      if (speakOn) speak(d.reply, d.lang);
      if (d.remaining != null) status.used_today = status.daily_limit - d.remaining;
      paintSub();
      document.dispatchEvent(new CustomEvent('sprout:asked'));
    } catch (err) {
      typing.remove();
      bubble('assistant', err.message === 'Failed to fetch' ? t('err.offline') : err.message, { cls: err.data && err.data.limit_reached ? 'limit' : 'error' });
    } finally { sending = false; }
  }
  chat.querySelector('#chatForm').addEventListener('submit', e => { e.preventDefault(); ask(input.value); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input.value); } });
  const autosize = () => { input.style.height = 'auto'; input.style.height = Math.min(120, input.scrollHeight) + 'px'; };
  const count = () => {
    const n = input.value.length;
    chat.querySelector('#chatCount').textContent = n > status.max_message * 0.8 ? `${n} / ${status.max_message}` : '';
  };
  input.addEventListener('input', () => { autosize(); count(); });
  chat.querySelector('#chatClear').addEventListener('click', async () => {
    if (!confirm(t('chat.clearSure'))) return;
    await post('/api/ai/clear');
    log.innerHTML = ''; greet();
  });
  function paintSub() {
    const left = status.enabled ? Math.max(0, status.daily_limit - (status.used_today || 0)) : null;
    chat.querySelector('#chatSub').textContent = status.enabled ? t('chat.left', { n: left }) : t('chat.basicSub');
    chat.querySelector('#chatBasic').hidden = status.enabled;
  }

  // ---- voice: speak a question, hear the answer (Web Speech API, where the browser has it) ----
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canSpeak = 'speechSynthesis' in window;
  const speechLang = l => (l || I18N.lang()) === 'ar' ? 'ar-OM' : 'en-US';
  let speakOn = false, rec = null;
  chat.querySelector('#chatSpeak').hidden = !canSpeak;
  chat.querySelector('#chatSpeak').addEventListener('click', e => {
    speakOn = !speakOn;
    e.currentTarget.setAttribute('aria-pressed', speakOn);
    e.currentTarget.classList.toggle('on', speakOn);
    if (!speakOn) speechSynthesis.cancel();
  });
  function speak(text, l) {
    if (!canSpeak) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = speechLang(l);
    const v = speechSynthesis.getVoices().find(x => x.lang && x.lang.toLowerCase().startsWith(u.lang.slice(0, 2)));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  }
  if (Rec) {
    const mic = chat.querySelector('#chatMic');
    mic.hidden = false;
    mic.addEventListener('click', () => {
      if (rec) { rec.stop(); return; }
      rec = new Rec();
      rec.lang = speechLang(); rec.interimResults = true; rec.maxAlternatives = 1;
      mic.classList.add('on');
      rec.onresult = e => { input.value = [...e.results].map(r => r[0].transcript).join(' '); autosize(); if (e.results[e.results.length - 1].isFinal) ask(input.value); };
      rec.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') toast(t('chat.micError'), '', 'warn'); };
      rec.onend = () => { mic.classList.remove('on'); rec = null; };
      try { rec.start(); } catch (err) { rec = null; mic.classList.remove('on'); }
    });
  }

  // ---- "Why this face?" ------------------------------------------------------
  const UNIT = { soil: '%', temp: '°C', light: ' lux', humidity: '%' };
  const fmtV = (s, v) => num(v, s === 'temp' ? 1 : 0) + (s === 'light' ? ' ' + t('unit.lux') : UNIT[s]);
  async function openExplain() {
    let d;
    try { d = await api('/api/explain'); } catch (err) { toast(err.status === 404 ? t('empty.noReadings') : err.message, '', 'warn'); return; }
    const sens = d.sensors;
    const fired = d.fired;
    const live = S.live;
    const head = fired
      ? t('explain.fired', { face: t('face.' + d.pot_face), s: t('sensor.' + fired.sensor), v: fmtV(fired.sensor, fired.value), op: t(fired.op === '<' ? 'explain.under' : 'explain.over'), th: fmtV(fired.sensor, fired.threshold) })
      : t('explain.happy');
    const range = fired ? sens[fired.sensor] : null;
    const rows = d.checks.map((c, i) => `<li class="${c.match ? 'hit' : ''} ${fired && fired.face === c.face ? 'fired' : ''}">
      <span class="order">${i + 1}</span><b>${esc(t('face.' + c.face))}</b>
      <span>${esc(t('sensor.' + c.sensor))} ${c.op === '<' ? '&lt;' : '&gt;'} ${esc(fmtV(c.sensor, c.threshold))}</span>
      <span class="now" dir="ltr">${esc(fmtV(c.sensor, c.value))}</span>${c.match ? icon('check') : ''}</li>`).join('') +
      `<li class="${d.pot_face === 'HAPPY' ? 'fired hit' : ''}"><span class="order">6</span><b>${esc(t('face.HAPPY'))}</b><span>${esc(t('faceRule.HAPPY'))}</span></li>`;
    $('#explainBody').innerHTML = `
      <div class="ex-top"><canvas id="exOled" width="128" height="64" aria-hidden="true"></canvas><p class="ex-head"></p></div>
      ${range ? `<p class="caption ex-range"></p>` : ''}
      ${!d.pot_rules && d.worst ? `<p class="ex-note"></p>` : ''}
      <h3 data-i18n="explain.order"></h3>
      <ol class="ex-rules">${rows}</ol>
      <p class="caption" data-i18n="explain.foot"></p>
      <div class="row-btns"><button type="button" class="btn small" id="exAsk">${icon('chat')}<span data-i18n="explain.ask"></span></button></div>`;
    I18N.apply($('#explainBody'));
    $('#explainBody .ex-head').textContent = head;
    if (range) $('#explainBody .ex-range').textContent = t('explain.range', { s: t('sensor.' + fired.sensor), lo: fmtV(fired.sensor, range.ideal[0]), hi: fmtV(fired.sensor, range.ideal[1]) });
    if (!d.pot_rules && d.worst) $('#explainBody .ex-note').textContent = t('explain.profile', { s: t('sensor.' + d.worst), lo: fmtV(d.worst, sens[d.worst].ideal[0]), hi: fmtV(d.worst, sens[d.worst].ideal[1]), v: fmtV(d.worst, sens[d.worst].value) });
    if (live && live.reading) Oled.render($('#exOled'), d.pot_face, live.via === 'usb' ? 'NO WIFI' : '', Oled.bottomLine(live.reading));
    $('#exAsk').addEventListener('click', () => { UI.closeModal($('#explainModal')); openPanel(); ask(t('chip.why')); });
    openModal($('#explainModal'));
  }
  ['#statePill', '#whyBtn', '#oledBtn'].forEach(s => $(s).addEventListener('click', openExplain));
  S.openExplain = openExplain;

  // ---- daily summary ------------------------------------------------------------
  let summaryAt = 0, summaryLang = null;
  async function loadSummary(force) {
    if (!S.user || (!force && Date.now() - summaryAt < 10 * 60e3 && summaryLang === I18N.lang())) return;
    summaryAt = Date.now(); summaryLang = I18N.lang();
    try {
      const d = await api('/api/ai/summary?lang=' + I18N.lang());
      $('#todayText').textContent = d.text;
      $('#todayText').classList.remove('sk-lines');
      $('#todayMode').hidden = d.mode !== 'basic';
      if (d.pending) setTimeout(() => loadSummary(true), 15000);   // the AI version is being written
    } catch (err) { }
  }

  // ---- plant doctor ---------------------------------------------------------------
  let photo = null;
  $('#docFile').addEventListener('change', async e => {
    const f = e.target.files[0];
    $('#docAnswer').hidden = true; $('#docActions').hidden = true;
    try {
      photo = await UI.resizeImage(f);
      $('#docPreview').src = photo; $('#docPreview').hidden = false; $('#docSend').disabled = false;
    } catch (err) { photo = null; $('#docSend').disabled = true; toast(err.message, '', 'warn'); }
  });
  $('#docSend').addEventListener('click', async () => {
    if (!photo) return;
    const btn = $('#docSend'); btn.disabled = true; btn.textContent = t('doc.looking');
    try {
      const d = await post('/api/ai/doctor', { image: photo, note: $('#docNote').value, lang: I18N.lang() });
      const box = $('#docAnswer');
      box.innerHTML = '<p class="doc-text" dir="auto"></p><p class="doc-warn"></p>';
      box.querySelector('.doc-text').textContent = d.reply;
      box.querySelector('.doc-warn').textContent = t('doc.guess');
      box.insertAdjacentHTML('beforeend', S.voteButtons('ai', 'doctor-' + Date.now()));
      box.hidden = false; $('#docActions').hidden = false;
      $('#docSave').dataset.text = d.reply;
    } catch (err) { toast(err.message, '', 'bad'); }
    finally { btn.disabled = false; btn.textContent = t('doc.send'); }
  });
  $('#docSave').addEventListener('click', async e => {
    if (!S.saveDiary) return;
    const note = [$('#docNote').value, t('doc.diaryNote'), e.currentTarget.dataset.text].filter(Boolean).join('\n\n');
    if (await S.saveDiary(note.slice(0, 1000), photo)) toast(t('doc.saved'), '', 'good', 'book');
  });

  // ---- wiring ------------------------------------------------------------------
  async function loadStatus() {
    try { status = await api('/api/ai/status'); } catch (err) { return; }
    $('#doctorCard').hidden = !status.enabled;
    paintSub();
  }
  document.addEventListener('sprout:user', () => { loadStatus(); paintChips(); });
  document.addEventListener('sprout:live', e => { if (e.detail.eval) loadSummary(); });
  document.addEventListener('sprout:page', e => { place(); if (e.detail.page === 'ask') ensureLoaded(); });
  I18N.onChange(() => { paintChips(); paintSub(); if (loaded) { loaded = false; ensureLoaded(); } loadSummary(true); });
  paintChips();
})();
