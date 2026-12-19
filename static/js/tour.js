// The judges' tour: one button, about three minutes. Minty walks through the site and tells its story out
// loud: each stop opens a page and Minty presents it, pointing at what it talks about; the tour moves on when
// Minty has finished. A bar shows the stop and has back, pause, next and stop. The step is kept in
// sessionStorage, so a reload continues the tour. The lines are prepared (not AI), the same every time.
// Inspired by the judges' tour in the team's VEX project.
(function () {
  const S = window.Sprout || {};
  const t = (k, v) => I18N.t(k, v);
  // route: the page's hash; target: what Minty points at for each line; user: only for a signed-in owner
  const STOPS = [
    { id: 'intro', route: 'welcome', target: ['demo', 'how'] },   // the visitors' home page, also when signed in
    { id: 'story', route: 'story', target: ['story', 'wiring', 'wiring'] },
    { id: 'lab', route: 'lab', target: ['sliders', 'faces', 'oled'] },
    { id: 'dash', route: 'dashboard', target: ['scene', 'health'], user: true },
    { id: 'minty', route: 'explore', target: ['hero', 'hero', 'hero'] },
    { id: 'missions', route: 'explore', target: ['missions', 'oman'] },
    { id: 'water', route: 'water', target: ['falaj', 'falaj', 'falaj'] },
    { id: 'forest', route: 'forest', target: ['map', 'count'] },
    { id: 'impact', route: 'about', target: ['flow', 'faces'] },
  ];
  const LEAD = 1000;        // let the page appear before Minty speaks (pages open in under half a second)
  const MAX_STOP = 70000;   // a stop never holds the tour longer than this
  const KEY = 'sprout-tour';
  // Simple view skips the stops on pages it hides (Explore, the lab, water, the forest).
  const stops = () => STOPS.filter(s => (!s.user || S.user) && !(window.FOCUS && (window.FOCUS_HIDDEN || []).includes(s.route)));
  const get = () => { try { const v = sessionStorage.getItem(KEY); return v == null ? null : Math.max(0, Math.min(stops().length - 1, +v || 0)); } catch (err) { return null; } };
  const set = i => { try { if (i == null) sessionStorage.removeItem(KEY); else sessionStorage.setItem(KEY, String(i)); } catch (err) { } };
  S.tourOn = () => get() != null;

  const bar = document.createElement('div');
  bar.className = 'judge-tour'; bar.hidden = true; bar.setAttribute('role', 'region');
  bar.innerHTML = `<b class="jt-title"></b><span class="jt-n"></span><span class="jt-bar" aria-hidden="true"><i></i></span>
    <button type="button" class="icon-btn small" data-jt="back">${UI.icon('prev')}</button><button type="button" class="icon-btn small" data-jt="pause">${UI.icon('pause')}</button>
    <button type="button" class="icon-btn small" data-jt="next">${UI.icon('next')}</button><button type="button" class="icon-btn small" data-jt="stop">${UI.icon('x')}</button>`;
  document.body.appendChild(bar);

  let timers = [], paused = false, tourLang = null;
  const tl = k => (I18N.dict[tourLang || I18N.lang()] || {})[k] || t(k);   // a line in the tour's language
  const clear = () => { timers.forEach(clearTimeout); timers = []; };
  function paint() {
    const i = get(), L = stops();
    bar.hidden = i == null;
    document.body.classList.toggle('touring', i != null);
    if (i == null) return;
    bar.setAttribute('aria-label', t('jt.label'));
    bar.querySelector('.jt-title').textContent = t('jt.' + L[i].id + '.title');
    bar.querySelector('.jt-n').textContent = (i + 1) + '/' + L.length;
    bar.querySelector('.jt-bar i').style.width = ((i + 1) / L.length * 100) + '%';
    const lab = { back: 'jt.back', pause: paused ? 'jt.play' : 'jt.pause', next: 'jt.next', stop: 'jt.stop' };
    bar.querySelectorAll('[data-jt]').forEach(b => { const k = lab[b.dataset.jt]; b.setAttribute('aria-label', t(k)); b.title = t(k); });
    bar.querySelector('[data-jt="pause"]').innerHTML = UI.icon(paused ? 'play' : 'pause');
    bar.querySelector('[data-jt="back"]').disabled = i === 0;
  }
  function present(i) {   // Minty presents this stop; when done, the next one
    if (paused || get() !== i || !S.minty) return;
    const s = stops()[i];
    const lines = s.target.map((target, k) => ({ text: tl(`jt.${s.id}.l${k + 1}`), target }));
    S.minty.present(lines, { voice: true, lang: tourLang, onDone: () => { if (get() === i && !paused) timers.push(setTimeout(() => go(i + 1), 700)); } });
    timers.push(setTimeout(() => { if (get() === i && !paused) go(i + 1); }, MAX_STOP));
  }
  function go(i) {
    clear();
    if (S.minty) { S.minty.stopPresent(); if (i === 0 && S.minty.calm) S.minty.calm(); }   // the tour starts in a quiet room
    const L = stops();
    if (i == null || i >= L.length) {
      set(null); paused = false; paint();
      const home = () => { if (S.minty && S.minty.setGuided) S.minty.setGuided(false); };
      if (i != null && S.minty) S.minty.say(tl('jt.bye'), 0, { voice: true, lang: tourLang }).then(() => setTimeout(home, 1200));   // goodbye, then home
      else home();
      tourLang = null;
      return;
    }
    if (i === 0) { tourLang = I18N.lang(); if (S.minty && S.minty.setGuided) S.minty.setGuided(true); }
    set(i); paused = false; paint();
    if (i === 0 && S.minty && S.minty.preload) stops().forEach(st => st.target.forEach((x, k) => S.minty.preload(tl(`jt.${st.id}.l${k + 1}`), tourLang)));
    const want = L[i].route, now = location.hash.slice(1).split('/')[0];
    if (now !== want) location.hash = want;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    timers.push(setTimeout(() => present(i), LEAD));
  }
  bar.addEventListener('click', e => {
    const b = e.target.closest('[data-jt]'), i = get();
    if (!b || i == null) return;
    const k = b.dataset.jt;
    if (k === 'back') go(Math.max(0, i - 1));
    else if (k === 'next') go(i + 1);
    else if (k === 'stop') go(null);
    else if (k === 'pause') {
      paused = !paused; clear();
      if (S.minty) S.minty.stopPresent();
      if (!paused) timers.push(setTimeout(() => present(i), 400));
      paint();
    }
  });
  document.addEventListener('click', e => { if (e.target.closest('[data-judge-tour]')) go(0); });
  S.startTour = () => go(0);
  addEventListener('keydown', e => { if (e.key === 'Escape' && get() != null && !document.querySelector('.modal:not([hidden])')) go(null); });
  I18N.onChange(() => {   // the visitor changed the language: the tour follows, from the start of this stop
    paint();
    const i = get();
    if (i == null || I18N.lang() === tourLang) return;
    tourLang = I18N.lang(); clear();
    if (S.minty) S.minty.stopPresent();
    if (!paused) timers.push(setTimeout(() => present(i), 500));
  });
  if (get() != null) { paint(); timers.push(setTimeout(() => go(get()), 600)); }   // a reload continues the tour
})();
