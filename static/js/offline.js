// Offline screen: shows the last reading this browser saw, so the app is still useful without internet.
(function () {
  let ui = {}, last = null;
  try { ui = JSON.parse(localStorage.getItem('sprout-ui') || '{}'); last = JSON.parse(localStorage.getItem('sprout-last') || 'null'); } catch (err) { }
  const ar = ui.lang === 'ar';
  const T = ar
    ? { t: 'أنت غير متصل بالإنترنت', s: 'يحتاج Sprout إلى الإنترنت ليعرض نبتتك. الأصيص يواصل العمل وسيلحق بالقراءات عند عودتك.', b: 'حاول مرة أخرى', last: 'آخر قراءة معروفة', soil: 'رطوبة التربة', temp: 'الحرارة', hum: 'رطوبة الهواء', light: 'الضوء', health: 'الصحة', at: 'حُفظت ' }
    : { t: "You're offline", s: "Sprout needs the internet to show your plant. Your pot keeps working and will catch up when you're back online.", b: 'Try again', last: 'Last known reading', soil: 'Soil moisture', temp: 'Temperature', hum: 'Air humidity', light: 'Light', health: 'Health', at: 'Saved ' };
  document.documentElement.lang = ar ? 'ar' : 'en';
  document.documentElement.dir = ar ? 'rtl' : 'ltr';
  document.getElementById('t').textContent = T.t;
  document.getElementById('s').textContent = T.s;
  document.getElementById('b').textContent = T.b;
  if (!last || !last.reading) return;
  const r = last.reading, box = document.getElementById('last');
  const rows = [[T.soil, Math.round(r.soil) + '%'], [T.temp, (+r.temp).toFixed(1) + ' °C'], [T.hum, Math.round(r.humidity) + '%'], [T.light, Math.round(r.light) + ' lx']];
  if (last.eval) rows.push([T.health, last.eval.score + ' / 100']);
  box.innerHTML = '<b></b><dl></dl><small></small>';
  box.querySelector('b').textContent = (last.local && last.local.headline) || T.last;
  rows.forEach(([k, v]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k; dd.textContent = v;
    box.querySelector('dl').append(dt, dd);
  });
  box.querySelector('small').textContent = T.at + new Date(last.at).toLocaleString(ar ? 'ar-OM-u-nu-latn' : 'en-GB') + ' · ' + T.last;
  box.hidden = false;
})();
