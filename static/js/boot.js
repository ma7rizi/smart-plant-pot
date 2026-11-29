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

// Safety net: if the app has not started after 12 seconds (no internet, the server restarting,
// or a script that failed to load), never leave a blank page: say so and offer to try again.
(function () {
  setTimeout(() => {
    const body = document.body;
    if (!body || !body.classList.contains('checking')) return;
    const ar = document.documentElement.lang === 'ar';
    const box = document.createElement('div');
    box.className = 'boot-fail';
    box.setAttribute('role', 'alert');
    const p = document.createElement('p');
    p.textContent = ar ? 'تعذّر تحميل الموقع. قد يكون الخادم يُعاد تشغيله أو الاتصال ضعيفًا.' : "Sprout didn't load. The server may be restarting or the connection is weak.";
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn primary';
    b.textContent = ar ? 'حاول مرة أخرى' : 'Try again';
    b.addEventListener('click', () => location.reload());
    box.append(p, b);
    body.appendChild(box);
  }, 12000);
})();
