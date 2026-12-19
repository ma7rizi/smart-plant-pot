/* Back button and the path you took ("Home › Explore › Lab") on every page but the home page.
   The path lives for this tab only, so a new visit starts from home. */
(() => {
  const KEY = 'sprout-trail', MAX = 6;
  const HOME = ['dashboard', 'landing'];
  let trail = [];
  try { trail = JSON.parse(sessionStorage.getItem(KEY)) || []; } catch (err) { }
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(trail)); } catch (err) { } };

  const bar = document.createElement('nav');
  bar.className = 'trail no-print'; bar.id = 'trail'; bar.hidden = true;
  const main = document.getElementById('main');
  main.insertBefore(bar, main.firstChild);

  const homeHash = () => (document.body.classList.contains('app') ? '#dashboard' : '#');
  const t = (k, o) => I18N.t(k, o);
  const label = p => t(HOME.includes(p) ? 'trail.home' : 'title.' + p);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function paint() {
    const cur = trail[trail.length - 1];
    bar.hidden = !cur || HOME.includes(cur.p);
    if (bar.hidden) return;
    const steps = [{ p: 'dashboard', h: homeHash() }].concat(trail.filter(s => !HOME.includes(s.p)));
    bar.setAttribute('aria-label', t('trail.label'));
    bar.innerHTML = `<button type="button" class="btn small trail-back" id="trailBack">${UI.icon("chev")}<span>${esc(t('trail.back'))}</span></button>
      <ol class="trail-path">${steps.map((s, i) => i === steps.length - 1
        ? `<li aria-current="page">${esc(label(s.p))}</li>`
        : `<li><a href="${esc(s.h)}">${esc(label(s.p))}</a></li>`).join('')}</ol>`;
    const path = bar.querySelector('.trail-path');
    path.scrollLeft = document.documentElement.dir === 'rtl' ? -path.scrollWidth : path.scrollWidth;   // keep the current page in view
  }

  document.addEventListener('sprout:page', e => {
    const p = e.detail.page, h = location.hash || homeHash();
    if (HOME.includes(p)) trail = [{ p, h }];
    else {
      const at = trail.findIndex(s => s.p === p);
      if (at >= 0) { trail = trail.slice(0, at + 1); trail[at].h = h; }   // went back to a page on the path
      else trail.push({ p, h });
      if (trail.length > MAX) trail = trail.slice(-MAX);
    }
    save(); paint();
  });

  bar.addEventListener('click', e => {
    if (!e.target.closest('#trailBack')) return;
    const prev = trail[trail.length - 2];
    location.hash = prev && !HOME.includes(prev.p) ? prev.h : homeHash();
  });
  if (window.I18N) I18N.onChange(paint);
})();
