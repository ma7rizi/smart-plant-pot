// Two views of the site, picked with the button in the header or the card in Settings:
//  - Simple (the default): the plant monitoring only. It hides the extras (games, badges, stickers, seasonal
//    themes, background animations, diary, family sharing and the Explore pages) and is lighter and faster.
//  - Full: everything.
// The code for the extras always stays in place. The choice is kept in this browser (localStorage) and in a
// cookie, so the server opens the extras' API too. ?full=1 / ?full=0 in the address still pick a view.
// An admin can lock the site in Simple view for the exhibition (see app.js and /api/admin/mode-lock).
(function () {
  const KEY = 'sprout-mode';
  const read = () => { try { return localStorage.getItem(KEY); } catch (err) { return null; } };
  function write(mode) {
    try { localStorage.setItem(KEY, mode); } catch (err) { }
    document.cookie = 'sprout_full=' + (mode === 'full' ? '1' : '0') + '; path=/; max-age=31536000; SameSite=Lax';
  }
  try {
    const p = new URLSearchParams(location.search).get('full');
    if (p === '1') write('full');
    if (p === '0') write('simple');
    if (!read() && sessionStorage.getItem('sprout-full') === '1') write('full');   // the older ?full=1 choice
  } catch (err) { }
  const full = read() === 'full';
  write(full ? 'full' : 'simple');   // keeps the cookie in step with the choice
  window.FOCUS = !full;
  // Pages hidden in Simple view: links to them go to the dashboard.
  window.FOCUS_HIDDEN = ['explore', 'lab', 'quiz', 'oman', 'defense', 'pots', 'tv', 'forest', 'map', 'water', 'palm',
    'photo', 'lightmeter', 'identify'];
  if (window.FOCUS) document.documentElement.classList.add('focus');

  // Switch view: keep the page you are on (or go to the dashboard if Simple view hides it), reload,
  // and say so once the page is back.
  window.SproutMode = {
    full,
    set(next, opts = {}) {
      if (next === full) return;
      write(next ? 'full' : 'simple');
      try { if (!opts.quiet) sessionStorage.setItem('sprout-mode-toast', next ? 'full' : 'simple'); } catch (err) { }
      const page = (location.hash || '').replace('#', '').split('?')[0];
      if (!next && window.FOCUS_HIDDEN.includes(page)) location.hash = '#dashboard';
      if (/[?&]full=/.test(location.search)) {   // drop ?full= from the address, or it would pick the old view again
        const u = new URL(location.href); u.searchParams.delete('full'); history.replaceState(null, '', u);
      }
      location.reload();
    },
  };

  // Words that mention the hidden extras, said without them.
  if (window.FOCUS) addEventListener('DOMContentLoaded', () => {
    if (!window.I18N) return;
    I18N.add({
      'plant.sub': 'Give your plant a name, see when it needs care, find the best spot for it and share how it is doing.',
      'tour.plantT': 'Name your plant, see its care reminders and share a card of how it is doing under My plant.',
      'jt.start': "Judges' tour (1.5 min)",   // Simple view: 4 stops instead of 9
    }, {
      'plant.sub': 'سمِّ نبتتك، واعرف متى تحتاج إلى العناية، وابحث عن أفضل مكان لها، وشارك حالتها.',
      'tour.plantT': 'سمِّ نبتتك، وتابع تذكيرات العناية، وشارك بطاقة عن حالتها في «نبتتي».',
      'jt.start': 'جولة الحكّام (دقيقة ونصف)',
    });
  });
})();
