// Minty's missions: the Explore page as a path of missions with points (XP) and levels, the quiz as a
// game show hosted by Minty, the "What if?" lab where Minty reacts live and pot faces are collected,
// and playful learning pages (flip cards, a timeline, plant cards, a defense practice deck).
// Points are kept on this device only (they are just for fun); the plant's state always comes from
// the fixed rules on the server, never from here.
(function () {
  const { $, $$, esc, api, post, icon, toast, num } = UI;
  const { t } = I18N;
  const S = window.Sprout;
  if (!window.Mascot) return;
  const on = (page, fn) => document.addEventListener('sprout:page', e => { if (e.detail.page === page) fn(); });
  const range = n => Array.from({ length: n }, (_, i) => i + 1);
  const reduced = () => document.documentElement.classList.contains('reduce-motion');
  const pick = key => { const l = t(key).split('|'); return l[Math.floor(Math.random() * l.length)]; };
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const PLAY = ['explore', 'lab', 'quiz', 'story', 'oman', 'glossary', 'defense', 'forest', 'map', 'water', 'palm', 'photo', 'lightmeter', 'identify'];

  // ---- progress on this device ---------------------------------------------------------
  const KEY = 'sprout-quest';
  const blank = () => ({ xp: 0, done: {}, faces: [], flips: [], plants: [], def: {}, quizBest: 0, games: 0, planted: {} });
  let Q = blank();
  try { Q = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (err) { }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(Q)); } catch (err) { } };

  const LEVELS = [[0, 'seed', 'seed'], [40, 'sprout', 'leaf'], [120, 'leaf', 'pot'], [250, 'bloom', 'flower'], [420, 'tree', 'tree']];
  // The admin sees a chosen level (the Mighty tree by default) to preview the final look. Display only:
  // the real points are not changed, and nobody else is affected.
  const PKEY = 'sprout-admin-preview';
  function previewLevel() {
    if (!S.isAdmin) return null;
    let v = '4';
    try { v = localStorage.getItem(PKEY) || '4'; } catch (err) { }
    return v === 'real' ? null : Math.max(0, Math.min(4, +v));
  }
  function shownXP() {
    const p = previewLevel();
    if (p === null) return Q.xp;
    return p === 4 ? Math.max(Q.xp, 500) : LEVELS[p][0] + Math.round((LEVELS[p + 1][0] - LEVELS[p][0]) * .6);
  }
  function level(xp = shownXP()) {
    let i = 0;
    LEVELS.forEach((l, j) => { if (xp >= l[0]) i = j; });
    return { i, key: LEVELS[i][1], ic: LEVELS[i][2], emoji: icon(LEVELS[i][2]), from: LEVELS[i][0], to: LEVELS[i + 1] ? LEVELS[i + 1][0] : null };
  }
  const levelPct = L => L.to ? Math.round(100 * (shownXP() - L.from) / (L.to - L.from)) : 100;

  function award(n, from) {
    if (window.FOCUS) return;   // focus mode: no XP or levels
    const before = level().i;
    Q.xp += n; save();
    floatXP(n, from);
    paintHud(true); paintLevel();
    document.dispatchEvent(new CustomEvent('sprout:xp', { detail: { n, xp: Q.xp } }));
    setTimeout(plantCheck, 600);
    const L = level();
    if (L.i <= before) return;
    // In the middle of a quiz the celebration waits for the result screen, so it never hides a question.
    if (document.body.dataset.page === 'quiz' && G && !G.done) pendingLevel = L;
    else setTimeout(() => levelUp(L), 700);
  }
  let pendingLevel = null;
  function floatXP(n, from) {
    const el = document.createElement('span');
    el.className = 'qx-float'; el.textContent = `+${n} XP`;
    const r = from && from.getBoundingClientRect ? from.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0 };
    el.style.left = (r.left + r.width / 2 + scrollX) + 'px';
    el.style.top = (r.top + scrollY) + 'px';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1400);
  }

  // The XP chip in the corner of the play pages.
  function paintHud(bump) {
    const hud = $('#qxHud'), L = level();
    hud.innerHTML = `<span class="qx-hud-emoji">${L.emoji}</span><span class="qx-hud-text"><b>${esc(t('qx.lvl.' + L.key))}</b><small>${num(shownXP())} XP</small></span>
      <span class="qx-hud-bar"><i style="width:${levelPct(L)}%"></i></span>`;
    hud.setAttribute('aria-label', t('qx.hudLabel', { l: t('qx.lvl.' + L.key), xp: shownXP() }));
    if (bump) { hud.classList.remove('bump'); void hud.offsetWidth; hud.classList.add('bump'); }
  }

  // Level up: Minty celebrates in a small dialog.
  let lvMinty = null, shownLevel = level().i;
  function levelUp(L) {
    if (window.FOCUS) return;
    shownLevel = L.i;
    const box = $('#qxLevelUp');
    if (!lvMinty) lvMinty = Mascot.create($('#qxLvMinty'), { mood: 'love' });
    $('#qxLvTitle').innerHTML = `${L.emoji} ${esc(t('qx.lvl.' + L.key))}`;
    $('#qxLvText').textContent = t('qx.levelText', { l: t('qx.lvl.' + L.key) });
    box.hidden = false;
    lvMinty.react('dance');
    UI.confetti();
    $('#qxLvOk').focus();
  }
  const closeLevelUp = () => { $('#qxLevelUp').hidden = true; };
  $('#qxLvOk').addEventListener('click', closeLevelUp);
  $('#qxLevelUp').addEventListener('click', e => { if (e.target.id === 'qxLevelUp') closeLevelUp(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#qxLevelUp').hidden) closeLevelUp(); });

  // ---- the missions page ---------------------------------------------------------------
  const MISSIONS = [
    { k: 'quiz', href: '#quiz', ic: 'target', xp: 150, upTo: true, p: () => [Q.games ? 1 : 0, 1] },
    { k: 'happy', href: '#lab', ic: 'smile', xp: 20, p: () => [Q.done.happy ? 1 : 0, 1] },
    { k: 'faces', href: '#lab', ic: 'search', xp: 60, p: () => [Q.faces.length, 6] },
    { k: 'glossary', href: '#glossary', ic: 'book', xp: 32, p: () => [Q.flips.length, 16] },
    { k: 'story', href: '#story', ic: 'tool', xp: 15, p: () => [Q.done.story ? 1 : 0, 1] },
    { k: 'oman', href: '#oman', ic: 'palm', xp: 16, p: () => [Q.plants.length, 8] },
    { k: 'defense', href: '#defense', ic: 'mic', xp: 36, p: () => [Object.keys(Q.def).length, 12] },
    { k: 'perfect', href: '#quiz', ic: 'trophy', xp: 30, p: () => [Q.quizBest >= 10 ? 1 : 0, 1] },
    { k: 'water', href: '#water', ic: 'drop', xp: 15, p: () => [Q.done.water ? 1 : 0, 1] },
    { k: 'palm', href: '#palm', ic: 'palm', xp: 20, p: () => [Q.done.palm ? 1 : 0, 1] },
    { k: 'photo', href: '#photo', ic: 'sun', xp: 20, p: () => [Q.done.photo ? 1 : 0, 1] },
    { k: 'identify', href: '#identify', ic: 'camera', xp: 15, p: () => [Q.done.identify ? 1 : 0, 1] },
  ];
  // Every finished mission plants one tree in the Sprout forest (once per mission, in the visitor's region).
  function plantCheck() {
    if (!S.plantTree) return;
    const fresh = MISSIONS.filter(m => isDone(m) && !Q.planted[m.k]);
    if (!fresh.length) return;
    fresh.forEach(m => { Q.planted[m.k] = true; }); save();
    S.plantTree(fresh.length);
  }
  // A page reports a finished mission (water, palm, photo, identify).
  function mark(k) {
    if (Q.done[k]) return;
    Q.done[k] = true; save();
    const m = MISSIONS.find(x => x.k === k);
    award(m ? m.xp : 10, null);
    if (!window.FOCUS) toast(t('qx.missionDone'), t('qx.m.' + k), 'good', 'star');
  }
  const isDone = m => { const [a, b] = m.p(); return a >= b; };
  let heroMinty = null;
  const TAPS = ['hello', 'dance', 'love', 'wow'];
  let tapN = 0;
  function paintLevel() {
    const box = $('#qxLevel'); if (!box) return;
    const L = level(), done = MISSIONS.filter(isDone).length;
    box.innerHTML = `<span class="qx-lvl-chip">${L.emoji} ${esc(t('qx.lvl.' + L.key))}</span>
      <div class="qx-xpbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${levelPct(L)}" aria-label="XP"><i style="width:${levelPct(L)}%"></i></div>
      <small>${esc(L.to ? t('qx.toNext', { xp: num(shownXP()), to: num(L.to) }) : t('qx.maxLevel', { xp: num(shownXP()) }))} · ${esc(t('qx.missionsDone', { n: done, total: MISSIONS.length }))}</small>`;
  }
  function paintHub() {
    if (!heroMinty) {
      heroMinty = Mascot.create($('#qxMinty'), { mood: 'happy', acc: S.user && S.user.minty_acc });
      setTimeout(() => heroMinty.react('hello'), 400);
    }
    const next = MISSIONS.find(m => !isDone(m));
    $('#qxBubble').textContent = next ? t('qx.nextUp', { m: t('qx.m.' + next.k) }) : t('qx.allDone');
    paintLevel();
    $('#qxPath').innerHTML = MISSIONS.map((m, i) => {
      const [a, b] = m.p(), done = a >= b, cls = done ? 'done' : m === next ? 'next' : 'todo';
      return `<li class="qx-node ${cls}" style="--i:${i}">
        <a class="qx-node-card" href="${m.href}">
          <span class="qx-node-dot" aria-hidden="true">${icon(done ? 'check' : m.ic)}</span>
          <span class="qx-node-body"><b>${esc(t('qx.m.' + m.k))}</b><span>${esc(t('qx.m.' + m.k + 'T'))}</span>
            ${b > 1 ? `<span class="qx-meter"><i style="width:${Math.min(100, 100 * a / b)}%"></i></span><small>${num(Math.min(a, b))} / ${num(b)}</small>` : ''}</span>
          <span class="qx-reward">${done ? esc(t('qx.doneTag')) : esc(m.upTo ? t('qx.upTo', { n: m.xp }) : `+${m.xp} XP`)}</span>
        </a></li>`;
    }).join('');
    const tools = [['challenge', 'trophy', '#dashboard'], ['compare', 'chart', '#history'], ['library', 'leaf', '#library'], ['pots', 'pot', '#pots'],
      ['tv', 'screen', '#tv'], ['report', 'print', '#report'], ['setup', 'wifi', '#setup']];
    $('#qxTools').innerHTML = `<h2 class="section">${esc(t('qx.tools'))}</h2><div class="qx-tools">` +
      (S.user ? tools.map(([k, ic, href]) => `<a class="qx-tool" href="${href}">${icon(ic)}<span><b>${esc(t('exc.' + k))}</b><small>${esc(t('exc.' + k + 'T'))}</small></span></a>`).join('') : '') +
      `<button type="button" class="qx-tool" data-share-site>${icon('share')}<span><b>${esc(t('share.btn'))}</b><small>${esc(t('share.cardT'))}</small></span></button></div>`;
    $('#qxNote').textContent = S.user ? t('qx.savedHere') : t('qx.visitorNote');
    paintHonour($('#qxHonour'), 5);
    const OMAN = [['forest', 'tree'], ['map', 'map'], ['water', 'drop'], ['palm', 'palm'], ['photo', 'sun'], ['lightmeter', 'camera'], ['identify', 'search']];
    $('#qxOman').innerHTML = OMAN.map(([k, e], i) => `<a class="qx-tool om-card" href="#${k}" style="--d:${i * 50}ms"><span class="om-e" aria-hidden="true">${icon(e)}</span><span><b>${esc(t('om.' + k))}</b><small>${esc(t('om.' + k + 'T'))}</small></span></a>`).join('');
    paintCode();
    plantCheck();
    let toured = false;
    try { toured = localStorage.getItem('sprout-toured') === '1'; } catch (err) { }
    if (!toured && S.minty && !reduced()) setTimeout(() => { if (document.body.dataset.page === 'explore') tour(); }, 1800);
  }
  // Minty's guided tour of the missions page.
  function tour() {
    try { localStorage.setItem('sprout-toured', '1'); } catch (err) { }
    if (!S.minty) return;
    S.minty.present([
      { text: t('tour.1'), target: 'hero' }, { text: t('tour.2'), target: 'level' }, { text: t('tour.3'), target: 'missions' },
      { text: t('tour.4'), target: 'oman' }, { text: t('tour.5'), target: 'honour' }, { text: t('tour.6'), target: 'code' }, { text: t('tour.7') },
    ]);
  }
  $('#qxTour').addEventListener('click', tour);

  // ---- the garden code: carry your points and missions to another device (no account) ----------
  const CODE = 'SPR1-';
  function encode() {
    const json = JSON.stringify(Q), b64 = btoa(unescape(encodeURIComponent(json)));
    let h = 0; for (const ch of b64) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return CODE + b64 + '-' + (h % 9973);
  }
  function decode(code) {
    const m = String(code).trim().match(/^SPR1-([A-Za-z0-9+/=]+)-(\d+)$/);
    if (!m) return null;
    let h = 0; for (const ch of m[1]) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    if (h % 9973 !== +m[2]) return null;
    try { return JSON.parse(decodeURIComponent(escape(atob(m[1])))); } catch (err) { return null; }
  }
  function paintCode() {
    $('#gardenCode').innerHTML = `<h3>${icon('key')} ${esc(t('code.title'))}</h3><p class="caption">${esc(t('code.sub'))}</p>
      <div class="code-row"><button type="button" class="btn small" id="codeCopy">${icon('list')} ${esc(t('code.copy'))}</button>
      <input id="codeIn" dir="ltr" placeholder="SPR1-…" aria-label="${esc(t('code.paste'))}"><button type="button" class="btn small primary" id="codeUse">${esc(t('code.use'))}</button></div>`;
  }
  document.addEventListener('click', async e => {
    if (e.target.closest('#codeCopy')) {
      const code = encode();
      try { await navigator.clipboard.writeText(code); toast(t('code.copied'), '', 'good', 'link'); } catch (err) { window.prompt(t('code.copy'), code); }
    }
    if (e.target.closest('#codeUse')) {
      const q = decode($('#codeIn').value);
      if (!q || typeof q.xp !== 'number') { toast(t('code.bad'), '', 'warn'); return; }
      // merge: keep the best of both devices, never lose progress
      Q.xp = Math.max(Q.xp, q.xp); Q.quizBest = Math.max(Q.quizBest, q.quizBest || 0); Q.games = Math.max(Q.games, q.games || 0);
      ['faces', 'flips', 'plants'].forEach(k => { Q[k] = [...new Set([...(Q[k] || []), ...((q[k] || []).slice(0, 40))])]; });
      Object.assign(Q.done, q.done || {}); Object.assign(Q.def, q.def || {}); Object.assign(Q.planted, q.planted || {});
      save(); paintHub(); paintHud(true);
      toast(t('code.done'), '', 'good', 'star'); UI.confetti();
    }
  });
  async function paintHonour(box, n) {
    if (!box) return;
    let d;
    try { d = await api('/api/honour'); } catch (err) { return; }
    const medal = i => `${i + 1}.`;
    box.innerHTML = d.top.length ? d.top.slice(0, n).map((r, i) => `<li style="--d:${i * 60}ms"><span class="hb-medal">${medal(i)}</span><bdi>${esc(r.nickname)}</bdi><b>${r.score}/10</b></li>`).join('')
      : `<li class="empty caption">${esc(t('hb.empty'))}</li>`;
  }
  window.Honour = { paint: paintHonour };
  function tapMinty() {
    if (!heroMinty) return;
    heroMinty.react(TAPS[tapN++ % TAPS.length]);
    const b = $('#qxBubble');
    b.textContent = pick('qx.tapLines');
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  }
  $('#qxMinty').addEventListener('click', tapMinty);
  $('#qxMinty').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapMinty(); } });

  // ---- the quiz: Minty's game show -----------------------------------------------------
  const ANSWERS = [1, 0, 2, 1, 2, 0, 1, 2, 0, 1];   // the right option of questions 1 to 10
  const LETTERS = { en: ['A', 'B', 'C', 'D'], ar: ['أ', 'ب', 'ج', 'د'] };
  let G = null, host = null;
  function startQuiz() {
    G = { order: shuffle(range(10)), i: 0, score: 0, streak: 0, bestStreak: 0, xp: 0, answered: false, help: 1, res: [] };
    $('#quiz').innerHTML = `
      <div class="qs-top">
        <ol class="qs-dots" id="qsDots" aria-label="${esc(t('qs.progressLabel'))}">${range(10).map(() => '<li></li>').join('')}</ol>
        <div class="qs-stats"><span class="qs-streak" id="qsStreak" title="${esc(t('qs.streak'))}">${icon('flame')} 0</span><span class="qs-xp" id="qsXp">0 XP</span></div>
      </div>
      <div class="qs-stage">
        <div class="qs-host" id="qsHost"></div>
        <div class="qs-bubble" id="qsBubble" aria-live="polite"><small id="qsNum"></small><h2 id="qsQ"></h2></div>
      </div>
      <div class="qs-opts" id="qsOpts"></div>
      <p class="qs-why" id="qsWhy" hidden aria-live="polite"></p>
      <div class="qs-foot">
        <button type="button" class="btn small ghost" id="qsHelp">${icon('bulb')} <span>${esc(t('qs.help'))}</span></button>
        <button type="button" class="btn primary" id="qsNext" hidden></button>
      </div>`;
    host = Mascot.create($('#qsHost'), { mood: 'happy', acc: S.user && S.user.minty_acc });
    host.react('hello');
    showQ();
  }
  function showQ() {
    const n = G.order[G.i], opts = t(`quiz.${n}.a`).split('|'), L = LETTERS[I18N.lang()] || LETTERS.en;
    G.answered = false; G.lang = I18N.lang();
    $('#qsNum').textContent = t('qs.num', { i: G.i + 1, n: 10 });
    $('#qsQ').textContent = t(`quiz.${n}.q`);
    const bubble = $('#qsBubble'); bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop');
    $('#qsOpts').innerHTML = opts.map((o, i) => `<button type="button" class="qs-opt c${i}" data-i="${i}" style="--d:${i * 70}ms">
      <span class="qs-letter">${L[i]}</span><span class="qs-text">${esc(o)}</span></button>`).join('');
    $('#qsWhy').hidden = true; $('#qsNext').hidden = true;
    $('#qsHelp').hidden = G.help < 1;
    $$('#qsDots li').forEach((d, i) => { d.className = G.res[i] || (i === G.i ? 'now' : ''); });
    $('#qsOpts .qs-opt').focus({ preventScroll: true });
  }
  function answer(btn) {
    if (G.answered || btn.disabled) return;
    G.answered = true;
    const n = G.order[G.i], right = ANSWERS[n - 1], ok = +btn.dataset.i === right;
    $$('#qsOpts .qs-opt').forEach(b => { b.disabled = true; if (+b.dataset.i === right) b.classList.add('right'); });
    const why = $('#qsWhy');
    if (ok) {
      G.score++; G.streak++; G.bestStreak = Math.max(G.bestStreak, G.streak);
      const xp = 10 + (G.streak >= 3 ? 5 : 0);
      G.xp += xp; award(xp, btn);
      host.react(G.streak >= 3 ? 'dance' : 'love');
      if (G.streak === 5) UI.confetti();
      why.innerHTML = `<b>${esc(pick('qs.right'))}${G.streak >= 3 ? ' ' + esc(t('qs.streakNow', { n: G.streak })) : ''}</b> ${esc(t(`quiz.${n}.why`))}`;
    } else {
      G.streak = 0;
      btn.classList.add('wrong');
      host.setMood('sad'); setTimeout(() => host.setMood('happy'), 1700);
      why.innerHTML = `<b>${esc(pick('qs.wrong'))}</b> ${esc(t(`quiz.${n}.why`))}`;
    }
    G.res[G.i] = ok ? 'right' : 'wrong';
    $$('#qsDots li')[G.i].className = G.res[G.i];
    $('#qsStreak').innerHTML = `${icon('flame')} ${G.streak}`;
    $('#qsStreak').classList.toggle('hot', G.streak >= 3);
    $('#qsXp').textContent = `${num(G.xp)} XP`;
    why.hidden = false;
    $('#qsHelp').hidden = true;
    const next = $('#qsNext');
    next.textContent = t(G.i === 9 ? 'quiz.finish' : 'quiz.next');
    next.hidden = false; next.focus({ preventScroll: true });
  }
  function useHelp() {
    if (G.help < 1 || G.answered) return;
    G.help--;
    const right = ANSWERS[G.order[G.i] - 1];
    const wrong = $$('#qsOpts .qs-opt').filter(b => +b.dataset.i !== right && !b.disabled);
    const gone = wrong[Math.floor(Math.random() * wrong.length)];
    if (gone) { gone.disabled = true; gone.classList.add('gone'); }
    host.react('wow');
    $('#qsHelp').hidden = true;
    toast(t('qs.helpUsed'), '', 'info', 'sparkle');
  }
  async function finishQuiz() {
    Q.games++;
    const first = !Q.done.quiz; Q.done.quiz = true;
    const prevBest = Q.quizBest; Q.quizBest = Math.max(Q.quizBest, G.score); save();
    let bonus = 0;
    if (first) bonus += 10;
    if (G.score === 10 && !Q.done.perfect) { Q.done.perfect = true; bonus += 30; }
    let best = Q.quizBest;
    if (S.user) { try { best = Math.max(best, (await post('/api/quiz', { score: G.score })).best); } catch (err) { } }
    const stars = G.score >= 9 ? 3 : G.score >= 6 ? 2 : G.score >= 3 ? 1 : 0;
    const msg = G.score === 10 ? 'quiz.perfect' : G.score >= 7 ? 'quiz.good' : G.score >= 4 ? 'qs.okay' : 'quiz.tryAgainT';
    $('#quiz').innerHTML = `<div class="qs-end">
      <div class="qs-end-minty" id="qsEndMinty"></div>
      <div class="qs-stars" aria-label="${esc(t('qs.stars', { n: stars }))}">${[0, 1, 2].map(i => `<span class="${i < stars ? 'on' : ''}" style="--d:${300 + i * 250}ms">★</span>`).join('')}</div>
      <h2>${esc(t('quiz.result', { s: G.score, n: 10 }))}</h2>
      <p class="subline">${esc(t(msg))}</p>
      <div class="qs-end-stats">
        <div><b>${num(G.score)}/10</b><small>${esc(t('qs.correct'))}</small></div>
        <div><b>${icon('flame')} ${num(G.bestStreak)}</b><small>${esc(t('qs.bestStreak'))}</small></div>
        <div><b>+${num(G.xp + bonus)}</b><small>XP</small></div>
      </div>
      ${best > prevBest && prevBest > 0 ? `<p class="qs-record">${icon('sparkle')} ${esc(t('qs.newRecord'))}</p>` : `<p class="caption">${esc(t('quiz.best', { b: best }))}</p>`}
      ${G.score >= 1 ? `<form class="qs-honour" id="qsHonour"><label for="qsNick">${icon('medal')} ${esc(t('hb.join'))}</label>
        <div><input id="qsNick" maxlength="16" autocomplete="nickname" placeholder="${esc(t('hb.ph'))}" value="${esc(savedNick())}">
        <button type="submit" class="btn small primary">${esc(t('hb.add'))}</button></div><small>${esc(t('hb.note'))}</small></form>` : ''}
      <div class="row-btns qs-end-btns">
        <button type="button" class="btn primary" id="quizAgain">${icon('repeat')} ${esc(t('quiz.again'))}</button>
        <button type="button" class="btn" id="quizShare">${icon('share')} ${esc(t('qs.share'))}</button>
        <a class="btn ghost" href="#explore">${icon('map')} ${esc(t('qx.back'))}</a>
      </div></div>`;
    const m = Mascot.create($('#qsEndMinty'), { mood: stars === 3 ? 'love' : stars >= 1 ? 'happy' : 'wow', acc: S.user && S.user.minty_acc });
    setTimeout(() => m.react(stars >= 2 ? 'dance' : 'hello'), 300);
    if (stars === 3) UI.confetti();
    G.done = true;
    if (bonus) setTimeout(() => award(bonus, $('.qs-end-stats')), 900);
    if (pendingLevel) { pendingLevel = null; setTimeout(() => { if (shownLevel < level().i) levelUp(level()); }, 1800); }
  }
  const savedNick = () => { try { return localStorage.getItem('sprout-nick') || ''; } catch (err) { return ''; } };
  document.addEventListener('submit', async e => {
    if (e.target.id !== 'qsHonour') return;
    e.preventDefault();
    const nick = $('#qsNick').value.trim();
    try {
      await post('/api/honour', { nickname: nick, score: G.score });
      try { localStorage.setItem('sprout-nick', nick); } catch (err) { }
      e.target.innerHTML = `<p class="qs-record">${icon('check')} ${esc(t('hb.added', { n: nick }))}</p>`;
      UI.confetti();
    } catch (err) { toast(err.message, '', 'warn'); }
  });
  async function shareResult() {
    const text = t('qs.shareText', { s: G.score, n: 10 }), url = location.origin + '/';
    if (navigator.share) { try { await navigator.share({ title: 'Smart Plant Pot · Sprout', text, url }); return; } catch (err) { if (err.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text + ' ' + url); toast(t('share.copied'), '', 'good', 'link'); } catch (err) { window.prompt(t('share.copy'), text + ' ' + url); }
  }
  $('#quiz').addEventListener('click', e => {
    const opt = e.target.closest('.qs-opt');
    if (opt) { answer(opt); return; }
    if (e.target.closest('#qsHelp')) { useHelp(); return; }
    if (e.target.closest('#qsNext')) { G.i++; if (G.i < 10) showQ(); else finishQuiz(); return; }
    if (e.target.closest('#quizAgain')) { startQuiz(); return; }
    if (e.target.closest('#quizShare')) shareResult();
  });
  document.addEventListener('keydown', e => {
    if (document.body.dataset.page !== 'quiz' || !G || G.done || e.target.matches('input, textarea, select')) return;
    const L = LETTERS[I18N.lang()] || LETTERS.en;
    const idx = ['1', '2', '3', '4'].indexOf(e.key) >= 0 ? +e.key - 1 : L.indexOf(e.key.toUpperCase());
    if (idx >= 0 && !G.answered) { const b = $$('#qsOpts .qs-opt')[idx]; if (b) answer(b); }
  });

  // ---- the "What if?" lab --------------------------------------------------------------
  const FACE_EMOJI = { HAPPY: 'smile', THIRSTY: 'drop', OVERWATERED: 'wave', HOT: 'flame', COLD: 'snow', SLEEPY: 'moon' };
  const MOOD_FACE = { happy: 'HAPPY', thirsty: 'THIRSTY', drowning: 'OVERWATERED', hot: 'HOT', cold: 'COLD', sleeping: 'SLEEPY' };
  const LAB = [
    { k: 'soil', e: 'drop', min: 0, max: 100, step: 1, v: 14, fmt: v => num(v) + '%' },
    { k: 'temp', e: 'thermo', min: 0, max: 45, step: 0.5, v: 26, fmt: v => num(v, 1) + ' °C' },
    { k: 'light', e: 'sun', min: 0, max: 5, step: 0.01, v: 4, fmt: v => num(Math.round(lux(v))) + ' ' + t('unit.lux') },   // a log scale, 1 to 100,000 lux
    { k: 'humidity', e: 'fog', min: 0, max: 100, step: 1, v: 45, fmt: v => num(v) + '%' },
    { k: 'hour', e: 'clock', min: 0, max: 23.75, step: 0.25, v: 11, fmt: v => String(Math.floor(v)).padStart(2, '0') + ':' + String(Math.round((v % 1) * 60)).padStart(2, '0') },
  ];
  const PRESETS = [
    ['perfect', 'leaf', { soil: 55, temp: 24, light: 4, humidity: 55, hour: 10 }],
    ['noon', 'sun', { soil: 32, temp: 43, light: 4.8, humidity: 20, hour: 13 }],
    ['thirsty', 'drop', { soil: 12, temp: 28, light: 4, humidity: 30, hour: 11 }],
    ['flood', 'wave', { soil: 96, temp: 25, light: 3.5, humidity: 70, hour: 9 }],
    ['ac', 'snow', { soil: 50, temp: 12, light: 2.6, humidity: 40, hour: 15 }],
    ['night', 'moon', { soil: 50, temp: 24, light: 0.3, humidity: 50, hour: 23 }],
  ];
  const lux = v => v <= 0 ? 0 : Math.pow(10, v);
  let labMinty = null, labTimer = null, labBuilt = false, labMood = null, touched = false;
  function buildLab() {
    if (!labMinty) labMinty = Mascot.create($('#labMascot'), { mood: 'thirsty', acc: S.user && S.user.minty_acc });
    const profiles = S.profiles && S.profiles.length ? S.profiles : [{ id: 'pot' }];
    $('#labProfile').innerHTML = profiles.map(p => `<option value="${esc(p.id)}">${esc(t('plantName.' + p.id))}</option>`).join('');
    $('#labProfile').value = (S.live && S.live.profile && S.live.profile.id) || 'pot';
    $('#labNow').hidden = !S.user;
    const prev = {};   // keep the numbers when the page is painted again in another language
    LAB.forEach(s => { const el = document.getElementById('lab-' + s.k); if (el) prev[s.k] = el.value; });
    $('#labSliders').innerHTML = LAB.map(s => `<div class="slider-row lab-slider"><label for="lab-${s.k}"><span class="lab-emoji" aria-hidden="true">${icon(s.e)}</span>${esc(t(s.k === 'hour' ? 'slider.hour' : 'sensor.' + s.k))}<output id="labo-${s.k}"></output></label>
      <input type="range" id="lab-${s.k}" min="${s.min}" max="${s.max}" step="${s.step}" value="${prev[s.k] ?? s.v}"></div>`).join('');
    LAB.forEach(s => $('#lab-' + s.k).addEventListener('input', () => { touched = true; runLab(); }));
    $('#labPresets').innerHTML = PRESETS.map(([k, e]) => `<button type="button" class="lab-preset" data-p="${k}"><span aria-hidden="true">${icon(e)}</span>${esc(t('lab.p.' + k))}</button>`).join('');
    paintFaces(); paintGoal();
    labBuilt = I18N.lang();
    if (!labMood) $('#labBubble').textContent = t('lab.hello');
    runLab();
  }
  function paintFaces(fresh) {
    $('#labFaces').innerHTML = Object.keys(FACE_EMOJI).map(f => {
      const got = Q.faces.includes(f);
      return `<span class="lab-face ${got ? 'got' : ''} ${f === fresh ? 'fresh' : ''}" title="${esc(got ? t('face.' + f) : '?')}">
        <span aria-hidden="true">${icon(got ? FACE_EMOJI[f] : 'help')}</span><small>${esc(got ? t('face.' + f) : '???')}</small></span>`;
    }).join('');
    $('#labFaces').setAttribute('aria-label', t('lab.facesCount', { n: Q.faces.length }));
  }
  function paintGoal() {
    const done = !!Q.done.happy;
    $('#labGoal').innerHTML = `<span class="lab-goal-ic">${icon(done ? 'check' : 'target')}</span><span><b>${esc(t('lab.goal'))}</b><small>${esc(t(done ? 'lab.goalDone' : 'lab.goalT'))}</small></span>
      <span class="lab-goal-count">${num(Q.faces.length)} / 6 ${esc(t('lab.facesShort'))}</span>`;
    $('#labGoal').classList.toggle('done', done);
  }
  function runLab() {
    LAB.forEach(s => {
      const inp = $('#lab-' + s.k);
      inp.style.setProperty('--p', ((inp.value - s.min) / (s.max - s.min) * 100) + '%');
      $('#labo-' + s.k).textContent = s.fmt(+inp.value);
    });
    clearTimeout(labTimer);
    labTimer = setTimeout(evaluate, 110);
  }
  async function evaluate() {
    const v = k => +$('#lab-' + k).value;
    let d;
    try { d = await post('/api/lab/evaluate', { soil: v('soil'), temp: v('temp'), light: lux(v('light')), humidity: v('humidity'), hour: v('hour'), profile: $('#labProfile').value, lang: I18N.lang() }); }
    catch (err) { return; }
    const e = d.eval, key = e.mood === 'sleeping' ? 'sleeping' : e.state;
    $('#labState').innerHTML = icon(S.STATE[key].icon) + esc(t('state.' + key));
    $('#labState').style.setProperty('--mood', S.STATE[key].color);
    $('#labHead').textContent = d.local.headline;
    $('#labSub').textContent = d.local.subline;
    $('#labScore').textContent = num(e.score);
    $('#labRing').style.strokeDashoffset = 314.16 * (1 - e.score / 100);
    $('#labRing').style.stroke = S.STATE[key].color;
    const face = d.explain.pot_face || (Oled.faces.includes(e.display) ? e.display : MOOD_FACE[e.mood]);
    Oled.render($('#labOled'), face, '', Oled.bottomLine({ soil: v('soil'), temp: v('temp'), light: lux(v('light')) }));
    const f = d.explain.fired;
    $('#labWhy').textContent = f
      ? t('explain.fired', { face: t('face.' + d.explain.pot_face), s: t('sensor.' + f.sensor), v: num(f.value, f.sensor === 'temp' ? 1 : 0), op: t(f.op === '<' ? 'explain.under' : 'explain.over'), th: f.threshold })
      : t('explain.happy');
    const stage = $('.lab-stage');
    stage.dataset.mood = e.mood;
    if (e.mood !== labMood) {
      labMinty.setMood(e.mood);
      if (labMood !== null) say(pick('tap.' + e.mood) || t('lab.hello'));
      labMood = e.mood;
    }
    if (!touched) return;   // only what the visitor does counts for the missions
    if (face && !Q.faces.includes(face)) {
      Q.faces.push(face); save();
      paintFaces(face); paintGoal();
      labMinty.react('wow');
      say(t('lab.newFace', { f: t('face.' + face) }));
      award(5, $('#labFaces'));
      if (Q.faces.length === 6 && !Q.done.faces) { Q.done.faces = true; save(); setTimeout(() => { award(30, $('#labFaces')); UI.confetti(); say(t('lab.allFaces')); }, 900); }
    }
    if (e.state === 'healthy' && e.mood === 'happy' && !Q.done.happy) {
      Q.done.happy = true; save(); paintGoal();
      labMinty.react('dance');
      say(t('lab.madeHappy'));
      award(20, $('#labGoal'));
    }
  }
  let sayTimer = null;
  function say(text) {
    const b = $('#labBubble');
    b.textContent = text;
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    clearTimeout(sayTimer);
  }
  // A preset moves the sliders smoothly to its numbers.
  function applyPreset(vals) {
    touched = true;
    const start = {}, t0 = performance.now(), dur = reduced() ? 0 : 450;
    LAB.forEach(s => { start[s.k] = +$('#lab-' + s.k).value; });
    const step = now => {
      const k = dur ? Math.min(1, (now - t0) / dur) : 1, ease = 1 - Math.pow(1 - k, 3);
      LAB.forEach(s => { $('#lab-' + s.k).value = start[s.k] + (vals[s.k] - start[s.k]) * ease; });
      runLab();
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  $('#labPresets').addEventListener('click', e => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    $$('#labPresets .lab-preset').forEach(x => x.classList.toggle('on', x === b));
    applyPreset(PRESETS.find(p => p[0] === b.dataset.p)[2]);
  });
  $('#labProfile').addEventListener('change', runLab);
  $('#labNow').addEventListener('click', () => {
    const r = S.live && S.live.reading;
    if (!r) { toast(t('empty.noReadings'), '', 'warn'); return; }
    applyPreset({ soil: r.soil, temp: r.temp, humidity: r.humidity, light: r.light > 0 ? Math.log10(r.light) : 0, hour: +r.ts.slice(11, 13) + +r.ts.slice(14, 16) / 60 });
  });
  $('#labRandom').addEventListener('click', () => {
    const vals = {};
    LAB.forEach(s => { vals[s.k] = s.min + Math.random() * (s.max - s.min); });
    $$('#labPresets .lab-preset').forEach(x => x.classList.remove('on'));
    applyPreset(vals);
  });
  $('#labMascot').addEventListener('click', () => { labMinty.react('hello'); say(pick('tap.' + (labMood || 'happy'))); });

  // ---- glossary: flip cards -----------------------------------------------------------
  const GL_EMOJI = ['chip', 'signal', 'thermo', 'bulb', 'sun', 'drop', 'drop', 'screen', 'link', 'wifi', 'db', 'link', 'key', 'book', 'db', 'sliders'];
  function paintGlossary() {
    const q = $('#glSearch').value.trim().toLowerCase();
    const items = range(16).filter(i => !q || (t(`gl.${i}.t`) + ' ' + t(`gl.${i}.d`)).toLowerCase().includes(q));
    $('#glossary').innerHTML = items.length ? items.map((i, n) => `<button type="button" class="gl-card ${Q.flips.includes(i) ? 'seen' : ''}" data-i="${i}" aria-pressed="false" style="--d:${n * 40}ms">
      <span class="gl-inner"><span class="gl-front"><span class="gl-emoji" aria-hidden="true">${icon(GL_EMOJI[i - 1])}</span><b>${esc(t(`gl.${i}.t`))}</b><small>${esc(t('gl.tap'))}</small></span>
      <span class="gl-back"><b>${esc(t(`gl.${i}.t`))}</b><span>${esc(t(`gl.${i}.d`))}</span></span></span></button>`).join('')
      : `<p class="caption">${esc(t('help.none'))}</p>`;
    $('#glCount').textContent = t('gl.count', { n: Q.flips.length, total: 16 });
  }
  $('#glSearch').addEventListener('input', paintGlossary);
  $('#glossary').addEventListener('click', e => {
    const c = e.target.closest('.gl-card'); if (!c) return;
    const flipped = c.classList.toggle('flipped');
    c.setAttribute('aria-pressed', flipped);
    const i = +c.dataset.i;
    if (flipped && !Q.flips.includes(i)) {
      Q.flips.push(i); save(); c.classList.add('seen');
      award(2, c);
      $('#glCount').textContent = t('gl.count', { n: Q.flips.length, total: 16 });
      if (Q.flips.length === 16) { UI.confetti(); toast(t('gl.allDone'), '', 'good', 'star'); }
    }
  });

  // ---- the story: a timeline that appears as you scroll -----------------------------------
  const STORY_ICONS = ['help', 'chip', 'link', 'screen', 'shield', 'server', 'leaf', 'check', 'star'];
  let storyObs = null;
  function paintStory() {
    $('#story').innerHTML = range(9).map(i => `<li class="story-step reveal ${i % 2 ? 'odd' : 'even'}"><span class="story-ic">${icon(STORY_ICONS[i - 1])}<i>${i}</i></span>
      <div class="card pad"><h3>${esc(t(`story.${i}.t`))}</h3><p>${esc(t(`story.${i}.d`))}</p></div></li>`).join('');
    const W = [['wire.soil', 'D32 (VCC 3V3, GND)'], ['wire.dht', 'D4'], ['wire.bh', 'SDA D21 · SCL D22'], ['wire.oled', 'SDA D21 · SCL D22']];
    $('#wiring').innerHTML = `<thead><tr><th>${esc(t('wire.part'))}</th><th>${esc(t('wire.pin'))}</th></tr></thead><tbody>` +
      W.map(([k, pin]) => `<tr><td>${esc(t(k))}</td><td dir="ltr">${esc(pin)}</td></tr>`).join('') + '</tbody>';
    $('#storyEnd').innerHTML = Q.done.story ? `<p class="caption">${icon('check')} ${esc(t('story.doneT'))}</p>` : '';
    if (storyObs) storyObs.disconnect();
    if (!('IntersectionObserver' in window) || reduced()) { $$('#story .reveal').forEach(n => n.classList.add('in')); }
    storyObs = 'IntersectionObserver' in window ? new IntersectionObserver(entries => entries.forEach(en => {
      if (!en.isIntersecting) return;
      if (en.target.id === 'storyEnd') { storyRead(); return; }
      en.target.classList.add('in'); storyObs.unobserve(en.target);
    }), { threshold: 0.2 }) : null;
    if (storyObs) { $$('#story .reveal').forEach(n => storyObs.observe(n)); storyObs.observe($('#storyEnd')); }
  }
  function storyRead() {
    if (Q.done.story) return;
    Q.done.story = true; save();
    $('#storyEnd').innerHTML = `<p class="caption">${icon('check')} ${esc(t('story.doneT'))}</p>`;
    award(15, $('#storyEnd'));
    toast(t('story.done'), '', 'good', 'star');
  }

  // ---- plants for Oman: cards to open ---------------------------------------------------
  const OMAN = [['palm', 5, 1], ['pot', 5, 1], ['leaf', 2, 4], ['seed', 3, 3], ['flower', 4, 3], ['leaf', 5, 2], ['flower', 5, 2], ['leaf', 3, 3]];   // icon, heat, water
  const meter = (n, ch) => `<span class="op-meter" aria-hidden="true">${range(5).map(i => `<i class="${i <= n ? 'on' : ''}">${ch}</i>`).join('')}</span>`;
  function paintOman() {
    $('#omanTips').innerHTML = range(5).map(i => `<li>${esc(t('oman.tip.' + i))}</li>`).join('');
    $('#omanPlants').innerHTML = OMAN.map(([e, heat, water], n) => {
      const i = n + 1, met = Q.plants.includes(i);
      return `<button type="button" class="op-card ${met ? 'met' : ''}" data-i="${i}" aria-expanded="false" style="--d:${n * 50}ms">
        <span class="op-emoji" aria-hidden="true">${icon(e)}</span>
        <b>${esc(t(`oman.p.${i}.n`))}</b><i class="latin">${esc(t(`oman.p.${i}.l`))}</i>
        <span class="op-row"><small>${esc(t('oman.heat'))}</small>${meter(heat, icon('sun'))}<span class="sr">${heat}/5</span></span>
        <span class="op-row"><small>${esc(t('oman.water'))}</small>${meter(water, icon('drop'))}<span class="sr">${water}/5</span></span>
        <span class="op-more">${esc(t(`oman.p.${i}.d`))}</span>
        <small class="op-hint">${esc(t(met ? 'oman.met' : 'oman.tapToMeet'))}</small></button>`;
    }).join('');
  }
  $('#omanPlants').addEventListener('click', e => {
    const c = e.target.closest('.op-card'); if (!c) return;
    const open = c.classList.toggle('open');
    c.setAttribute('aria-expanded', open);
    const i = +c.dataset.i;
    if (open && !Q.plants.includes(i)) {
      Q.plants.push(i); save();
      c.classList.add('met'); c.querySelector('.op-hint').textContent = t('oman.met');
      award(2, c);
      if (Q.plants.length === 8) toast(t('oman.allMet'), '', 'good', 'star');
    }
  });

  // ---- defense: a practice deck ----------------------------------------------------------
  let D = { i: 1, shown: false }, defMinty = null;
  function nextUnrated(from) {
    for (let k = 0; k < 12; k++) { const i = ((from - 1 + k) % 12) + 1; if (!Q.def[i]) return i; }
    return null;
  }
  function paintDeck() {
    const rated = Object.keys(Q.def).length, knew = Object.values(Q.def).filter(v => v === 'k').length;
    if (D.i === null) {
      $('#defDeck').innerHTML = `<div class="def-card card pad def-summary"><div class="def-minty" id="defMinty"></div>
        <h2>${esc(t('def.summary', { k: knew, n: 12 }))}</h2><p class="subline">${esc(t(knew >= 10 ? 'def.ready' : 'def.keepGoing'))}</p>
        <button type="button" class="btn primary" id="defAgain">${icon('repeat')} ${esc(t('def.again'))}</button></div>`;
      defMinty = Mascot.create($('#defMinty'), { mood: knew >= 10 ? 'love' : 'happy' });
      defMinty.react('dance');
      return;
    }
    const i = D.i;
    $('#defDeck').innerHTML = `<div class="def-progress"><span>${esc(t('def.progress', { n: rated, total: 12 }))}</span><span class="qx-meter"><i style="width:${100 * rated / 12}%"></i></span></div>
      <div class="def-card card pad ${D.shown ? 'shown' : ''}">
        <div class="def-minty" id="defMinty"></div>
        <small class="eyebrow">${esc(t('def.qn', { i, n: 12 }))}</small>
        <h2>${esc(t(`def.${i}.q`))}</h2>
        ${D.shown ? `<p class="def-answer">${esc(t(`def.${i}.a`))}</p>
          <div class="row-btns"><button type="button" class="btn primary" data-rate="k">${icon('thumbUp')} ${esc(t('def.knew'))}</button><button type="button" class="btn" data-rate="r">${icon('repeat')} ${esc(t('def.review'))}</button></div>`
        : `<p class="caption">${esc(t('def.think'))}</p><button type="button" class="btn primary" id="defShow">${icon('help')} ${esc(t('def.reveal'))}</button>`}
        <button type="button" class="btn small ghost def-skip" id="defSkip">${esc(t('def.skip'))}</button>
      </div>`;
    defMinty = Mascot.create($('#defMinty'), { mood: D.shown ? 'wow' : 'neutral' });
  }
  $('#defDeck').addEventListener('click', e => {
    if (e.target.closest('#defShow')) { D.shown = true; paintDeck(); $('#defDeck [data-rate]').focus(); return; }
    const r = e.target.closest('[data-rate]');
    if (r) {
      const first = !Q.def[D.i];
      Q.def[D.i] = r.dataset.rate; save();
      if (first) award(3, r);
      defMinty.react(r.dataset.rate === 'k' ? 'love' : 'wow');
      setTimeout(() => { D = { i: nextUnrated(D.i + 1 > 12 ? 1 : D.i + 1), shown: false }; paintDeck(); }, reduced() ? 0 : 650);
      return;
    }
    if (e.target.closest('#defSkip')) { D = { i: (D.i % 12) + 1, shown: false }; paintDeck(); return; }
    if (e.target.closest('#defAgain')) { Q.def = {}; save(); D = { i: 1, shown: false }; paintDeck(); }
  });
  function paintDefense() {
    if (D.i !== null && Q.def[D.i]) D.i = nextUnrated(D.i);
    paintDeck();
    $('#defense').innerHTML = range(12).map(i => `<details><summary><span>${esc(t(`def.${i}.q`))}</span></summary><p>${esc(t(`def.${i}.a`))}</p></details>`).join('');
  }
  $('#defOpenAll').addEventListener('click', () => {
    const list = $('#defense'), show = list.hidden;
    list.hidden = !show; $('#defDeck').hidden = show;
    $$('#defense details').forEach(d => { d.open = show; });
    $('#defOpenAll').textContent = t(show ? 'def.practice' : 'def.showAll');
  });

  // For Minty's panel: the missions with their progress, and the level.
  window.Quest = {
    missions: () => MISSIONS.map(m => { const [a, b] = m.p(); return { k: m.k, ic: m.ic, emoji: icon(m.ic), href: m.href, a: Math.min(a, b), b, done: a >= b }; }),
    level: () => ({ ...level(), xp: shownXP(), pct: levelPct(level()), preview: previewLevel() }),
    mark,
  };

  // ---- admin: preview any level of the vines ----------------------------------------------------
  function paintPreview() {
    const box = $('#adminPreview'); if (!box) return;
    box.hidden = !S.isAdmin;
    if (!S.isAdmin) return;
    const cur = previewLevel(), opts = ['real', 0, 1, 2, 3, 4];
    box.querySelector('.seg').innerHTML = opts.map(o => `<button type="button" data-p="${o}" class="${(o === 'real' ? cur === null : cur === o) ? 'on' : ''}">${o === 'real' ? esc(t('adm.pvReal')) : icon(LEVELS[o][2]) + ' ' + esc(t('qx.lvl.' + LEVELS[o][1]))}</button>`).join('');
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('#adminPreview [data-p]'); if (!b) return;
    try { localStorage.setItem(PKEY, b.dataset.p); } catch (err) { }
    paintPreview(); paintHud(true); paintLevel();
    document.dispatchEvent(new CustomEvent('sprout:quest-preview'));
    toast(t('adm.pvSaved'), '', 'good', 'leaf');
  });

  // ---- wiring ---------------------------------------------------------------------------
  document.addEventListener('sprout:page', e => {
    const p = e.detail.page;
    closeLevelUp();
    $('#qxHud').hidden = !PLAY.includes(p) || p === 'explore';
    document.body.classList.toggle('qx-hud-on', !$('#qxHud').hidden);
    if (PLAY.includes(p)) paintHud();
  });
  on('explore', paintHub);
  on('lab', () => { if (labBuilt !== I18N.lang()) buildLab(); else runLab(); });
  on('quiz', () => { if (!G || G.done) startQuiz(); else if (G.lang !== I18N.lang() && !G.answered) showQ(); });
  on('glossary', paintGlossary);
  on('story', paintStory);
  on('oman', paintOman);
  on('defense', paintDefense);
  on('admin', paintPreview);
  document.addEventListener('sprout:user', () => {
    paintPreview(); document.dispatchEvent(new CustomEvent('sprout:quest-preview'));
    const a = S.user && S.user.minty_acc;
    [heroMinty, labMinty].forEach(m => { if (m && a) m.setAcc(a); });
    if (document.body.dataset.page === 'explore') paintHub();
  });
  I18N.onChange(() => {
    const p = document.body.dataset.page;
    ({ explore: paintHub, glossary: paintGlossary, story: paintStory, oman: paintOman, defense: paintDefense }[p] || (() => { }))();
    if (p === 'lab' && labBuilt) buildLab();
    if (p === 'quiz' && G && !G.done && !G.answered) showQ();
    if (PLAY.includes(p)) paintHud();
  });
})();
