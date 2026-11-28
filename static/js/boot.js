// Runs before the page paints: apply the saved theme, language and motion choice,
// so the page never flashes the wrong colours or direction.
(function () {
  let s = {};
  try { s = JSON.parse(localStorage.getItem('sprout-ui') || '{}'); } catch (err) { }
  const p = new URLSearchParams(location.search);
  const lang = p.get('lang') === 'ar' || p.get('lang') === 'en' ? p.get('lang') : s.lang || ((navigator.language || '').startsWith('ar') ? 'ar' : 'en');
  const root = document.documentElement;
  root.lang = lang;
  root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  root.dataset.theme = s.theme === 'light' || s.theme === 'dark' ? s.theme : (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  root.dataset.themeChoice = s.theme || 'auto';
  if (s.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches) root.classList.add('reduce-motion');
})();
