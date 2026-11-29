// Customer service: WhatsApp button, help center, the assistant as first-line support,
// support tickets ("My requests" and lookup by reference number) and the weekly survey.
(function () {
  const { $, esc, api, post, icon, toast } = UI;
  const { t } = I18N;
  const S = window.Sprout;
  const TOPICS = ['question', 'hardware', 'website', 'feedback', 'other'];
  // The server stores the English topic names (the existing support form's values).
  const TOPIC_VALUE = { question: 'Question about my pot', hardware: 'Sensor or hardware problem', website: 'Website problem', feedback: 'Feedback or suggestion', other: 'Other' };
  const TOPIC_KEY = Object.fromEntries(Object.entries(TOPIC_VALUE).map(([k, v]) => [v, k]));

  // ---- WhatsApp: the number comes from the server (SUPPORT_WHATSAPP), never from this file ----
  let waNumber = '';
  function paintWa() {
    const a = $('#waFab');
    a.hidden = !waNumber;
    if (!waNumber) return;
    const who = S.user ? t('wa.user', { u: S.user.username }) : '';
    a.href = `https://wa.me/${waNumber}?text=${encodeURIComponent(t('wa.text') + who)}`;
  }
  api('/api/support/config').then(d => { waNumber = d.whatsapp; paintWa(); }).catch(() => { });

  // ---- help center ------------------------------------------------------------
  let articles = [];
  async function loadArticles() {
    try { articles = (await api('/api/help?lang=' + I18N.lang())).articles; } catch (err) { articles = []; }
    renderFaq();
  }
  function renderFaq() {
    const q = $('#helpSearch').value.trim().toLowerCase();
    const list = articles.filter(a => !q || (a.q + ' ' + a.a).toLowerCase().includes(q));
    $('#faq').innerHTML = list.length ? list.map(a => `
      <details id="help-${esc(a.id)}"><summary>${icon(a.icon)}<span></span></summary><p></p>${S.voteButtons ? S.voteButtons('help', a.id) : ''}</details>`).join('')
      : `<p class="caption">${esc(t('help.none'))}</p>`;
    list.forEach(a => {
      const d = $('#help-' + a.id);
      d.querySelector('summary span').textContent = a.q;
      d.querySelector('p').textContent = a.a;
    });
    openFromHash();
  }
  function openFromHash() {
    const sub = location.hash.split('/')[1];
    const d = sub && document.getElementById('help-' + sub);
    if (d) { d.open = true; setTimeout(() => d.scrollIntoView({ block: 'center', behavior: UI.reducedMotion() ? 'auto' : 'smooth' }), 60); }
  }
  $('#helpSearch').addEventListener('input', renderFaq);

  // ---- the assistant tries first; "Still need help" opens a ticket with the conversation ----
  const helpTurns = [];
  function helpBubble(role, text) {
    const p = document.createElement('p');
    p.className = 'msg ' + role; p.dir = 'auto'; p.textContent = text;
    $('#helpChat').appendChild(p);
    $('#helpChat').scrollTop = $('#helpChat').scrollHeight;
  }
  $('#helpForm').addEventListener('submit', async e => {
    e.preventDefault();
    const text = $('#helpIn').value.trim();
    if (!text) return;
    helpBubble('user', text); $('#helpIn').value = '';
    if (!S.user) {   // visitors: search the guides in the browser (the assistant needs an account)
      const words = text.toLowerCase().split(/\s+/).filter(w => w.length > 2);
      const hits = articles.map(a => [words.filter(w => (a.q + ' ' + a.a).toLowerCase().includes(w)).length, a]).filter(x => x[0]).sort((a, b) => b[0] - a[0]);
      helpBubble('assistant', hits.length ? hits.slice(0, 2).map(([, a]) => a.q + '\n' + a.a).join('\n\n') : t('help.none'));
      $('#stillHelp').hidden = false;
      return;
    }
    try {
      const d = await post('/api/ai/help', { message: text, history: helpTurns.slice(-6) });
      helpBubble('assistant', d.reply);
      helpTurns.push({ role: 'user', text }, { role: 'assistant', text: d.reply });
      (d.articles || []).forEach(id => { const el = document.getElementById('help-' + id); if (el) el.classList.add('suggested'); });
    } catch (err) { helpBubble('assistant', err.message); }
    $('#stillHelp').hidden = false;
  });
  $('#stillHelp').addEventListener('click', () => {
    const convo = helpTurns.map(m => `${m.role === 'user' ? t('help.you') : 'Sprout'}: ${m.text}`).join('\n');
    form.elements.message.value = (helpTurns[0] ? helpTurns[0].text : '').slice(0, 1000);
    form.elements.topic.value = TOPIC_VALUE.question;
    form.dataset.chat = convo;
    $('#sfCount').textContent = `${form.elements.message.value.length} / 1000`;
    $('#supportCard').scrollIntoView({ behavior: UI.reducedMotion() ? 'auto' : 'smooth' });
    (form.elements.name.value ? form.elements.email : form.elements.name).focus();
    toast(t('help.prefilled'), '', 'info', 'mail');
  });

  // ---- support form (same checks and reference number as before) ------------------
  const form = $('#supportForm'), msg = $('#sfMessage');
  function paintTopics() {
    const v = form.elements.topic.value;
    form.elements.topic.innerHTML = `<option value="">${esc(t('sup.choose'))}</option>` + TOPICS.map(k => `<option value="${esc(TOPIC_VALUE[k])}">${esc(t('topic.' + k))}</option>`).join('');
    form.elements.topic.value = v;
  }
  const setErr = (name, text) => {
    form.querySelector(`.err[data-for="${name}"]`).textContent = text || '';
    form.elements[name].closest('.field').classList.toggle('invalid', !!text);
  };
  function checkForm(v) {
    const e = {};
    if (v.name.length < 2) e.name = t('err.name');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email)) e.email = t('err.email');
    const digits = v.phone.replace(/\D/g, '');
    if (v.phone && (!/^\+?[\d\s()-]+$/.test(v.phone) || digits.length < 7 || digits.length > 15)) e.phone = t('err.phone');
    if (!v.topic) e.topic = t('err.topic');
    if (v.message.length < 10) e.message = t('err.message');
    return e;
  }
  const values = () => Object.fromEntries(['name', 'email', 'phone', 'topic', 'message'].map(k => [k, form.elements[k].value.trim()]));
  form.addEventListener('input', e => {
    if (e.target === msg) $('#sfCount').textContent = `${msg.value.length} / 1000`;
    if (e.target.name) setErr(e.target.name, '');
    $('#sfError').hidden = true;
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const v = values(), errs = checkForm(v);
    ['name', 'email', 'phone', 'topic', 'message'].forEach(k => setErr(k, errs[k]));
    if (Object.keys(errs).length) { form.querySelector('.field.invalid input, .field.invalid select, .field.invalid textarea').focus(); return; }
    const btn = $('#sfSend'); btn.disabled = true; btn.textContent = t('sup.sending');
    try {
      const d = await post('/api/support', { ...v, chat: form.dataset.chat || '' });
      $('#sentText').textContent = t('sup.sentT', { name: v.name.split(' ')[0], ref: d.ref, email: v.email });
      form.hidden = true; $('#supportSent').hidden = false; delete form.dataset.chat;
      loadTickets();
    } catch (err) {
      Object.entries((err.data && err.data.errors) || {}).forEach(([k, m]) => setErr(k, m));
      $('#sfError').textContent = err.message === 'Failed to fetch' ? t('err.offline') : err.message;
      $('#sfError').hidden = false;
    } finally { btn.disabled = false; btn.textContent = t('sup.send'); }
  });
  $('#sfAgain').addEventListener('click', () => {
    form.reset(); $('#sfCount').textContent = '0 / 1000'; form.hidden = false; $('#supportSent').hidden = true; prefill(); $('#sfName').focus();
  });
  function prefill() {
    if (S.user && !form.elements.name.value) form.elements.name.value = S.user.name;
  }

  // ---- tickets ------------------------------------------------------------------
  function ticketHtml(tk, canReply) {
    const replies = (tk.replies || []).map(r => `<li class="reply ${r.author}"><b>${esc(r.author === 'admin' ? t('tick.team') : t('help.you'))}</b><span dir="ltr">${esc(r.created_at.replace('T', ' '))}</span><p dir="auto">${esc(r.text)}</p></li>`).join('');
    return `<li class="ticket" data-ref="${esc(tk.ref)}">
      <div class="ticket-top"><b dir="ltr">${esc(tk.ref)}</b><span class="status s-${esc(tk.status)}">${esc(t('status.' + tk.status))}</span><span class="caption" dir="ltr">${esc(tk.created_at.replace('T', ' '))}</span></div>
      <p class="caption">${esc(t('topic.' + (TOPIC_KEY[tk.topic] || 'other')))}</p>
      <details><summary>${esc(t('tick.view'))}</summary><p class="ticket-msg" dir="auto">${esc(tk.message)}</p><ol class="replies">${replies}</ol>
      ${canReply ? `<form class="inline-form t-reply"><input maxlength="1000" aria-label="${esc(t('tick.reply'))}" placeholder="${esc(t('tick.reply'))}"><button class="btn small" type="submit">${esc(t('chat.send'))}</button></form>` : ''}</details></li>`;
  }
  async function loadTickets() {
    $('#myTickets').hidden = !S.user;
    if (!S.user) return;
    try {
      const d = await api('/api/tickets/mine');
      $('#ticketList').innerHTML = d.tickets.length ? d.tickets.map(tk => ticketHtml(tk, true)).join('') : `<li class="caption">${esc(t('tick.none'))}</li>`;
    } catch (err) { }
  }
  $('#ticketList').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target.closest('.t-reply'), ref = e.target.closest('.ticket').dataset.ref, inp = f.querySelector('input');
    try { await post(`/api/tickets/${ref}/reply`, { text: inp.value }); toast(t('tick.sent'), '', 'good'); loadTickets(); }
    catch (err) { toast(err.message, '', 'bad'); }
  });
  $('#lookupForm').addEventListener('submit', async e => {
    e.preventDefault();
    try {
      const d = await post('/api/tickets/lookup', { ref: $('#lkRef').value, email: $('#lkEmail').value });
      $('#lookupOut').innerHTML = `<ul class="tickets">${ticketHtml(d.ticket, false)}</ul>`;
      $('#lookupOut details').open = true;
    } catch (err) { $('#lookupOut').innerHTML = `<p class="form-error">${esc(err.message)}</p>`; }
  });

  // ---- survey: three questions, at most once a week ------------------------------------
  const QS = ['easy', 'useful', 'recommend'];
  async function maybeSurvey() {
    if (!S.user) return;
    try { if (!(await api('/api/survey/due')).due) return; } catch (err) { return; }
    $('#surveyForm').innerHTML = QS.map(q => `<fieldset class="scale"><legend>${esc(t('survey.' + q))}</legend>
      ${[1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="${q}" value="${n}" required><span>${n}</span></label>`).join('')}</fieldset>`).join('') +
      `<div class="field"><label for="svComment">${esc(t('survey.comment'))}</label><input id="svComment" name="comment" maxlength="500"></div>
       <div class="row-btns"><button class="btn primary small" type="submit">${esc(t('survey.send'))}</button><span class="caption">${esc(t('survey.note'))}</span></div>`;
    $('#survey').hidden = false;
  }
  $('#surveyForm').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, v = Object.fromEntries(QS.map(q => [q, +(f.querySelector(`input[name=${q}]:checked`) || {}).value || 0]));
    try { await post('/api/survey', { ...v, comment: f.elements.comment.value }); $('#survey').hidden = true; toast(t('survey.thanks'), '', 'good', 'star'); }
    catch (err) { toast(err.message, '', 'bad'); }
  });
  $('#surveyClose').addEventListener('click', () => { $('#survey').hidden = true; post('/api/survey', { dismiss: true }).catch(() => { }); });

  document.addEventListener('sprout:user', () => { paintWa(); prefill(); loadTickets(); setTimeout(maybeSurvey, 20000); });
  document.addEventListener('sprout:visitor', () => { $('#myTickets').hidden = true; });
  document.addEventListener('sprout:page', e => { if (e.detail.page === 'help') { if (!articles.length) loadArticles(); else openFromHash(); loadTickets(); } });
  I18N.onChange(() => { paintTopics(); paintWa(); loadArticles(); loadTickets(); });
  paintTopics();
  loadArticles();
})();
