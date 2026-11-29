// Where Minty appears: the companion card on the dashboard (tap it or send a reaction), the chat
// header, the landing page, the 404 page and the sticker pack. Its mood follows the plant's.
(function () {
  const { $, esc, toast } = UI;
  const { t } = I18N;
  const S = window.Sprout;
  if (!window.Mascot) return;

  // Until a real reading arrives Minty shows a neutral face (never a made-up mood).
  const buddy = Mascot.create($('#buddyStage'), { mood: 'neutral', label: t('buddy.title') });
  const chatFace = document.querySelector('.chat-face');
  chatFace.innerHTML = '';
  const mini = Mascot.create(chatFace, { mood: 'neutral' });
  const lost = Mascot.create($('#lostMascot'), { mood: 'dark' });
  const hello = Mascot.create($('#landMascot'), { mood: 'happy' });
  setTimeout(() => hello.react('hello'), 1200);
  let mood = 'neutral', hasData = false, bubbleTimer = null;

  function say(text) {
    const b = $('#buddyBubble');
    b.textContent = text;
    b.hidden = false; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    clearTimeout(bubbleTimer); bubbleTimer = setTimeout(() => { b.hidden = true; }, 4200);
  }
  const pick = key => { const lines = t(key).split('|'); return lines[Math.floor(Math.random() * lines.length)]; };

  // Tap Minty: it waves and says how it feels (same lines as tapping the plant in the scene).
  $('#buddyStage').addEventListener('click', () => { buddy.react('hello'); say(hasData ? pick('tap.' + mood) : t('buddy.noData')); });
  $('#buddyStage').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#buddyStage').click(); } });
  // Reactions: just for fun, they never change the plant. Real watering is "I watered it".
  $('#buddyReact').addEventListener('click', e => {
    const b = e.target.closest('button[data-r]'); if (!b) return;
    const r = b.dataset.r;
    buddy.react(r);
    if (r === 'water') say(t(mood === 'thirsty' ? 'buddy.waterThirsty' : mood === 'drowning' ? 'buddy.waterWet' : 'buddy.waterFull'));
    else say(pick('buddy.' + r));
  });

  document.addEventListener('sprout:live', e => {
    const d = e.detail;
    hasData = !!d.eval;
    if (!d.eval) { mood = 'neutral'; buddy.setMood(mood); mini.setMood(mood); return; }
    mood = d.eval.mood;
    buddy.setMood(mood); mini.setMood(mood);
    $('#buddyName').textContent = d.display_name || t('buddy.title');
  });
  document.addEventListener('sprout:asked', () => mini.react('wow'));

  // ---- sticker pack: each expression as a picture to save and share ----------------------
  const STICKERS = ['happy', 'love', 'wow', 'thirsty', 'hot', 'cold', 'sleeping', 'sad', 'drowning', 'dazzled'];
  async function paintStickers() {
    const grid = $('#stickers');
    if (grid.dataset.done) return;
    grid.dataset.done = '1';
    for (const m of STICKERS) {
      const url = await Mascot.sticker(m, 360);
      const a = document.createElement('a');
      a.className = 'sticker'; a.href = url; a.download = `minty-${m}.png`;
      a.title = t('buddy.mood.' + m); a.setAttribute('aria-label', t('sticker.save', { m: t('buddy.mood.' + m) }));
      a.innerHTML = `<img alt="" src="${url}"><span>${esc(t('buddy.mood.' + m))}</span>`;
      grid.appendChild(a);
    }
  }
  document.addEventListener('sprout:page', e => { if (e.detail.page === 'plant') paintStickers(); });
  I18N.onChange(() => {
    const g = $('#stickers'); g.innerHTML = ''; delete g.dataset.done;
    if (document.body.dataset.page === 'plant') paintStickers();
  });
  S.mascot = buddy;
})();
