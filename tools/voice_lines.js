// Lists the lines Minty always says the same way (the judges' tour, "Meet Minty", the exhibition answers),
// in both languages, exactly as the page sends them to the voice. tools/make_voice.py records each one once,
// so the site can play them at once and without internet.
// Usage: node tools/voice_lines.js static > lines.json
const fs = require('fs'), path = require('path');
const dir = process.argv[2] || 'static';
global.document = { documentElement: { lang: 'en' }, addEventListener() {}, querySelectorAll: () => [] };
global.window = {};
for (const f of ['i18n.js', 'i18n-content.js', 'i18n-minty.js', 'i18n-oman.js']) eval(fs.readFileSync(path.join(dir, 'js', f), 'utf8'));
const I = window.I18N;
// the same clean-up as minty.js (plain): no emoji, single spaces
const plain = t => String(t).replace(/[\u{1F300}-\u{1FAFF}\u{1F000}-\u{1F2FF}☀-➿️‍]/gu, '').replace(/\s+/g, ' ').trim();
const keys = [];
const all = I.keys ? I.keys('en') : Object.keys(I.dict ? I.dict('en') : {});
const want = k => /^jt\.[a-z]+\.l\d$/.test(k) || /^mb\.intro\.\d$/.test(k) || /^ex\.a\./.test(k) || ['jt.bye', 'mb.voiceHi'].includes(k);
for (const k of all) if (want(k)) keys.push(k);
// recorded in this order, so if the quota runs out half way the judges' tour is complete first
const rank = k => (/^jt\./.test(k) ? 0 : /^mb\.intro/.test(k) ? 2 : /^ex\./.test(k) ? 3 : 4);
const out = [];
for (const lang of ['ar', 'en']) {
  I.set(lang);
  for (const k of keys) { const text = plain(I.t(k)); if (text && text !== k) out.push({ key: k, lang, text }); }
}
out.sort((a, b) => rank(a.key) - rank(b.key) || (a.lang === 'ar' ? 0 : 1) - (b.lang === 'ar' ? 0 : 1));
process.stdout.write(JSON.stringify(out, null, 1));
