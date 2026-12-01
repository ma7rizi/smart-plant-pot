// Lists translation keys used in the page and scripts that are missing from either language.
// Usage: node tests/i18n_check.js static   (exit code 1 when something is missing)
const fs = require('fs'), path = require('path');
const dir = process.argv[2];
global.document = { documentElement: { lang: 'en' }, addEventListener() {}, querySelectorAll: () => [] };
global.window = {};
eval(fs.readFileSync(path.join(dir, 'js/i18n.js'), 'utf8'));
eval(fs.readFileSync(path.join(dir, 'js/i18n-content.js'), 'utf8'));
eval(fs.readFileSync(path.join(dir, 'js/i18n-minty.js'), 'utf8'));
eval(fs.readFileSync(path.join(dir, 'js/i18n-oman.js'), 'utf8'));
const { en, ar } = window.I18N.dict;
const used = new Set();
const files = ['index.html', ...fs.readdirSync(path.join(dir, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f)];
for (const f of files) {
  const s = fs.readFileSync(path.join(dir, f), 'utf8');
  for (const m of s.matchAll(/data-i18n="([^"]+)"/g)) used.add(m[1]);
  for (const m of s.matchAll(/data-i18n-attr="([^"]+)"/g)) m[1].split(';').forEach(p => used.add(p.split(':')[1]));
  for (const m of s.matchAll(/\bt\(\s*'([^'+]+)'\s*[,)]/g)) used.add(m[1]);
}
const fam = {
  alertKind: 'soil temp light humidity watered reminders other morning replies', care: 'fertilise rotate clean repot', chip: 'why water day spot',
  demo: 'happy happyT thirsty thirstyT watered wateredT night nightT', fbKind: 'advice ai help minty', 'pot': 'classic terracotta concrete glazed',
  pres: 'happy drying thirsty watering achievement done', season: 'national ramadan eid', sensor: 'soil temp light humidity',
  slider: 'soil temp exposure humidity hour', speed: '0 1 2 3 4', spot: '0 1 2 3 4', state: 'healthy normal unhealthy sleeping',
  status: 'open in_progress answered closed all', survey: 'easy useful recommend', theme: 'auto light dark',
  tap: 'happy neutral sad thirsty drowning hot cold dark dazzled sleeping', title: 'history ask plant library report help about settings admin 404 setup explore lab quiz story oman glossary defense pots tv',
  ch: 'no_thirst diary ask care', cmp: 'score healthy soil_min temp waterings', acc: 'none cap glasses flower massar grad',
  wire: 'soil dht bh oled', 'qx.lvl': 'seed sprout leaf bloom tree', 'lab.p': 'perfect noon thirsty flood ac night', quiz: 'next finish perfect good tryAgainT',
  'buddy.mood': 'happy love wow thirsty hot cold sleeping sad drowning dazzled',
  fault: 'soil_zero soil_full temp_stuck temp_error humidity_stuck light_zero',
  topic: 'question hardware website feedback other', plantName: 'mint basil rosemary peace_lily pot',
  stat: 'pot last readings db uploads users phones tickets ai push whatsapp mode',
  face: 'SLEEPY THIRSTY OVERWATERED HOT COLD HAPPY', faceRule: 'SLEEPY THIRSTY OVERWATERED HOT COLD HAPPY', faceTip: 'SLEEPY THIRSTY OVERWATERED HOT COLD HAPPY',
  level: 'warn.low warn.high bad.low bad.high',
};
for (const [p, list] of Object.entries(fam)) list.split(' ').forEach(k => used.add(p + '.' + k));
const withT = { badge: 'first_watering first_reading readings_1000 happy_7 perfect_day heat_wave cold_snap rescuer night_owl chatterbox diarist week_one quiz_master challenger',
  feat: 'ask doctor anim badges diary family alerts help', flow: 'sensors esp wifi api db web', part: 'esp soil dht bh oled flask',
  step: 'measure decide send show', team: 'leader hardware analyst database web tester', test: 'water wet hot cold dark watered', tour: 'profile alerts ask sim plant',
  scn: 'perfect drought overwatered heatwave cold closet night',
  exc: 'lab quiz challenge compare story oman glossary defense library pots tv report setup',
  'qx.m': 'quiz happy faces glossary story oman defense perfect' };
fam['mb.tab'] = 'ask missions news';
fam['mb.chips'] = 'default landing dashboard history plant explore lab quiz glossary story oman defense help settings';
fam['mb.n'] = 'summer winter spring';
fam['diag'] = 'none noneT ok okT stopped stoppedT wrong_key wrong_keyT no_key no_keyT missing missingT bad_values bad_valuesT';
fam['diag.r'] = 'ok no_key wrong_key missing bad_values';
const REG = 'musandam batinah dhahirah muscat dakhiliyah sharqiyah wusta dhofar'.split(' ');
REG.forEach(r => ['n', 'city', 'c', 'p', 't'].forEach(f => used.add(`map.r.${r}.${f}`)));
[1, 2, 3, 4].forEach(i => ['', 'm', 'T'].forEach(f => used.add(`cal.s${i}${f}`)));
[1, 2, 3, 4].forEach(i => { used.add(`water.s${i}`); used.add(`water.s${i}T`); used.add(`water.tip${i}`); });
['dubas', 'weevil', 'salt'].forEach(k => ['', 'T', 'S', 'D'].forEach(f => used.add(`palm.${k}${f}`)));
[1, 2, 3].forEach(i => ['q', 'a', 'why'].forEach(f => used.add(`palm.q${i}.${f}`)));
['dark', 'low', 'medium', 'bright', 'sun'].forEach(b => { used.add(`lm.b.${b}`); used.add(`lm.b.${b}T`); });
['low', 'medium', 'high'].forEach(c => used.add(`id.conf.${c}`));
['forest', 'map', 'water', 'palm', 'photo', 'lightmeter', 'identify'].forEach(k => { used.add('om.' + k); used.add('om.' + k + 'T'); used.add('title.' + k); });
['water', 'palm', 'photo', 'identify'].forEach(k => { used.add('qx.m.' + k); used.add('qx.m.' + k + 'T'); });
['light', 'water', 'co2'].forEach(k => used.add('photo.' + k));
[1, 2, 3, 4, 5, 6, 7].forEach(i => used.add('tour.' + i));
const R = n => Array.from({ length: n }, (_, i) => i + 1);
R(10).forEach(i => ['q', 'a', 'why'].forEach(f => used.add(`quiz.${i}.${f}`)));
R(9).forEach(i => ['t', 'd'].forEach(f => used.add(`story.${i}.${f}`)));
R(16).forEach(i => ['t', 'd'].forEach(f => used.add(`gl.${i}.${f}`)));
R(12).forEach(i => ['q', 'a'].forEach(f => used.add(`def.${i}.${f}`)));
R(5).forEach(i => used.add('oman.tip.' + i));
R(8).forEach(i => ['n', 'l', 'd'].forEach(f => used.add(`oman.p.${i}.${f}`)));
for (const [p, list] of Object.entries(withT)) list.split(' ').forEach(k => { used.add(p + '.' + k); used.add(p + '.' + k + 'T'); });
const missEn = [...used].filter(k => !(k in en)).sort(), missAr = [...used].filter(k => !(k in ar)).sort();
const extraAr = Object.keys(ar).filter(k => !(k in en));
console.log('used', used.size, 'en', Object.keys(en).length, 'ar', Object.keys(ar).length);
console.log('missing EN:', missEn.join(' ') || 'none'); console.log('missing AR:', missAr.join(' ') || 'none'); console.log('AR not in EN:', extraAr.join(' ') || 'none');
process.exit(missEn.length || missAr.length ? 1 : 0);
