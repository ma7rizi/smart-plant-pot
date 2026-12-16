// Focus mode: the demo shows the plant monitoring and hides the extras (games, badges, stickers,
// seasonal themes, background animations, diary, family sharing and the Explore pages).
// The code for the extras stays in place; add ?full=1 to the address to see everything again.
(function () {
  let full = false;
  try {
    const p = new URLSearchParams(location.search).get('full');
    if (p === '1') sessionStorage.setItem('sprout-full', '1');
    if (p === '0') sessionStorage.removeItem('sprout-full');
    full = sessionStorage.getItem('sprout-full') === '1';
  } catch (err) { }
  window.FOCUS = !full;
  // Pages hidden in focus mode: links to them go to the dashboard.
  window.FOCUS_HIDDEN = ['explore', 'lab', 'quiz', 'oman', 'defense', 'pots', 'tv', 'forest', 'map', 'water', 'palm',
    'photo', 'lightmeter', 'identify'];
  if (window.FOCUS) document.documentElement.classList.add('focus');
})();
