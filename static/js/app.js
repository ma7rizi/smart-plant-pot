// Dashboard, history, about, routing, sign-in and the simulator drawer.
// Other pages live in assistant.js, support.js, garden.js and account.js; they listen to the
// "sprout:*" events sent from here and share state through window.Sprout.
(function () {
  const { $, $$, clamp, esc, post, api, icon, toast, openModal, closeModal, ago, num } = UI;
  const { t } = I18N;
  const S = window.Sprout;
  const emit = (name, detail) => document.dispatchEvent(new CustomEvent('sprout:' + name, { detail }));
  UI.paintIcons();

  // Opened from the home screen? Then use the app layout. ?app=1 and ?notch=1 let us test it in a browser.
  const params = new URLSearchParams(location.search);
  const appMode = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true || params.has('app');
  document.body.classList.toggle('app', appMode);
  // The header's blur traps fixed elements, so the bottom tab bar has to live outside it.
  const phoneSize = matchMedia('(max-width: 760px)');
  const placeTabs = () => {
    if (appMode && phoneSize.matches) document.body.appendChild($('#tabs'));
    else document.querySelector('.nav').insertBefore($('#tabs'), document.querySelector('.nav-right'));
  };
  placeTabs();
  phoneSize.addEventListener('change', placeTabs);
  document.body.classList.toggle('fake-notch', params.has('notch'));
  S.isAdmin = false; S.viewer = false; S.user = null;

  // ---- sensors --------------------------------------------------------
  const SENSORS = {
    soil: { unit: '%', dec: 0, color: '#4c9df5', icon: 'drop', min: 0, max: 100 },
    temp: { unit: '°C', dec: 1, color: '#f07b3a', icon: 'thermo', min: 0, max: 45 },
    light: { unit: 'lux', dec: 0, color: '#e6b422', icon: 'sun', min: 1, max: 100000, log: true },
    humidity: { unit: '%', dec: 0, color: '#2fc4b8', icon: 'cloud', min: 0, max: 100 },
  };
  const KEYS = Object.keys(SENSORS);
  S.SENSORS = SENSORS;
  const unit = k => k === 'light' ? t('unit.lux') : SENSORS[k].unit;
  const LEVEL_ICON = { good: 'check', warn: 'warn', bad: 'alert', info: 'info' };
  const STATE = {
    healthy: { icon: 'check', color: '#34d399' }, normal: { icon: 'warn', color: '#fbbf24' },
    unhealthy: { icon: 'alert', color: '#fb7185' }, sleeping: { icon: 'moon', color: '#a5b4fc' },
  };
  const fmt = (k, v) => num(v, SENSORS[k].dec);
  const short = v => v >= 1000 ? num(v / 1000, v >= 10000 ? 0 : 1) + 'k' : num(v);
  const pos = (k, v) => {
    const s = SENSORS[k];
    const f = s.log ? (Math.log10(Math.max(v, s.min)) - Math.log10(s.min)) / (Math.log10(s.max) - Math.log10(s.min)) : (v - s.min) / (s.max - s.min);
    return clamp(f) * 100;
  };
  const levelText = lv => lv.resting ? t('level.night') : lv.level === 'good' ? t('level.ideal') : t(`level.${lv.level}.${lv.dir}`);

  function buildSensorCards() {
    $('#sensors').innerHTML = KEYS.map(k => `
      <div class="card sensor" id="s-${k}" data-level="good" style="--c:${SENSORS[k].color}">
        <div class="sensor-top"><span class="sensor-ic anim-${k}">${icon(SENSORS[k].icon)}</span><span>${esc(t('sensor.' + k))}</span><span class="badge"></span></div>
        <div class="sensor-val"><b class="sk">--</b><span>${esc(unit(k))}</span></div>
        <div class="spark" role="img" aria-label="${esc(t('dash.sparkAria', { s: t('sensor.' + k) }))}"></div>
        <div class="range" aria-hidden="true"><i class="ok"></i><i class="ideal"></i><i class="mark"></i></div>
        <div class="range-legend"><span class="lo"></span><span class="mid"></span><span class="hi"></span></div>
      </div>`).join('');
  }
  buildSensorCards();

  // ---- scene ----------------------------------------------------------
  // Website moods that have a face on the pot (other plant profiles can pick moods the pot does not have)
  const MOOD_FACE = { happy: 'HAPPY', thirsty: 'THIRSTY', drowning: 'OVERWATERED', hot: 'HOT', cold: 'COLD', sleeping: 'SLEEPY' };
  const scene = PlantScene.createScene($('#scene'), { mood: 'neutral', color: '#fbbf24', vitality: 0.7 });
  S.scene = scene;

  // ---- smooth number animation (counts up from 0 the first time) -----------------
  const shown = {}, target = {};
  function animate() {
    requestAnimationFrame(animate);
    if (document.hidden) return;
    for (const k in target) {
      if (shown[k] == null) shown[k] = UI.reducedMotion() ? target[k] : 0;
      shown[k] += (target[k] - shown[k]) * (UI.reducedMotion() ? 1 : 0.14);
      if (Math.abs(target[k] - shown[k]) < 0.004 * Math.max(1, Math.abs(target[k]))) shown[k] = target[k];
      const el = k === 'score' ? $('#scoreNum') : $(`#s-${k} .sensor-val b`);
      const txt = k === 'score' ? num(Math.round(shown[k])) : fmt(k, shown[k]);
      if (el.textContent !== txt) el.textContent = txt;
    }
  }
  animate();

  // ---- live dashboard ---------------------------------------------------
  let lastEvent = 0, firstLoad = true, lastRecs = '', profileId = null, serverNow = 0, lastD = null, prevKey = null, prevMood = null;

  function swapText(el, text) {
    if (el.textContent === text) return;
    el.textContent = text;
    el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap');
  }

  // The notification list refreshes on a calm 5 second cycle: new items wait in a
  // queue, the bar fills, then they slide in. Nothing is rebuilt in between.
  const FEED_MS = 5000, feedEl = $('#feed'), queue = [];
  let cycle = null;
  const evTitle = e => e.title_local || e.title, evText = e => e.message_local || e.message;
  function addFeed(e, anim, delay = 0) {
    const empty = feedEl.querySelector('.empty');
    if (empty) empty.remove();
    const li = document.createElement('li');
    li.dataset.level = e.severity; li.dataset.t = e.received_at;
    if (anim) { li.className = 'enter'; li.style.animationDelay = delay + 'ms'; }
    li.innerHTML = `<span class="li-ic">${icon(e.title === 'Watered' ? 'drop' : LEVEL_ICON[e.severity] || 'info')}</span>
      <div><b></b><p></p></div><time>${esc(ago(serverNow - e.received_at))}</time>`;
    li.querySelector('b').textContent = evTitle(e);
    li.querySelector('p').textContent = evText(e);
    feedEl.prepend(li);
    while (feedEl.children.length > 30) feedEl.lastChild.remove();
  }
  function flushFeed() {
    queue.splice(0).forEach((e, i) => addFeed(e, true, i * 90));
    feedEl.querySelectorAll('li[data-t]').forEach(li => {
      const el = li.querySelector('time'), txt = ago(serverNow - li.dataset.t);
      if (el.textContent !== txt) el.textContent = txt;
    });
  }
  function clearFeed() {
    queue.length = 0;
    feedEl.innerHTML = `<li class="empty">${esc(t('dash.noNotifications'))}</li>`;
  }
  clearFeed();
  function startCycle() {
    if (cycle) return;
    if (UI.reducedMotion()) { cycle = { currentTime: 0 }; setInterval(() => { cycle.currentTime = 0; flushFeed(); }, FEED_MS); return; }
    cycle = $('#feedBar').animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: FEED_MS, easing: 'linear' });
    cycle.onfinish = () => { flushFeed(); cycle = null; startCycle(); };
  }
  setInterval(() => {
    if (!cycle) return;
    const left = Math.max(1, Math.ceil((FEED_MS - (cycle.currentTime || 0)) / 1000));
    const html = (queue.length ? `<b>${esc(t('dash.newN', { n: queue.length }))}</b> · ` : '') + esc(t('dash.refreshIn', { n: left }));
    if ($('#feedNext').innerHTML !== html) $('#feedNext').innerHTML = html;
  }, 200);

  function paintProfile(p) {
    $('#latin').textContent = p.latin;
    for (const k of KEYS) {
      const [okLo, okHi] = p[k].ok, [idLo, idHi] = p[k].ideal;
      const card = $(`#s-${k}`);
      card.querySelector('.ok').style.cssText = `inset-inline-start:${pos(k, okLo)}%;width:${pos(k, okHi) - pos(k, okLo)}%`;
      card.querySelector('.ideal').style.cssText = `inset-inline-start:${pos(k, idLo)}%;width:${pos(k, idHi) - pos(k, idLo)}%`;
      card.querySelector('.lo').textContent = short(SENSORS[k].min);
      card.querySelector('.mid').textContent = p[k].note ? t('range.sleepyNote') : t('range.ideal', { lo: short(idLo), hi: short(idHi), u: unit(k) });
      card.querySelector('.hi').textContent = short(SENSORS[k].max);
    }
  }

  // How the plant in the scene looks for a reading and its evaluation (also used by the big-screen page).
  function sceneParams(r, e) {
    const hour = +r.ts.slice(11, 13) + +r.ts.slice(14, 16) / 60;
    const lack = (k, dir) => e.levels[k].dir === dir ? 1 - e.levels[k].score / 100 : 0;
    const droop = Math.max(lack('soil', 'low') * 1.05, lack('temp', 'high') * 0.7, lack('temp', 'low') * 0.5,
      lack('soil', 'high') * 0.4, lack('light', 'low') * 0.45, e.night ? 0.1 : 0);
    const st = STATE[e.mood === 'sleeping' ? 'sleeping' : e.state];
    return {
      vitality: clamp((e.score - 12) / 82), droop: clamp(droop), hour, moist: r.soil / 100,
      bright: e.night ? 1 : clamp(Math.log10(Math.max(r.light, 1) / 40) / Math.log10(6000 / 40)),
      mood: e.mood, color: st.color, heat: lack('temp', 'high'), frost: lack('temp', 'low'),
    };
  }
  S.sceneParams = sceneParams;
  S.STATE = STATE;

  // the face the pot shows (also used by the share card on My plant, so both always match)
  S.potFace = e => (Oled.faces.includes(e.display) ? e.display : MOOD_FACE[e.mood]) || 'HAPPY';
  function render(d) {
    serverNow = d.now;
    lastD = d; S.live = d;
    if (document.body.dataset.page === 'plant' && S.drawShare) S.drawShare();   // keep the share card in step
    const conn = $('#conn');
    conn.className = 'conn ' + (d.online ? 'on' : d.reading ? 'off' : '');
    const via = { usb: ' · USB', wifi: ' · Wi-Fi' }[d.via] || '';
    $('#connText').textContent = d.online ? t('conn.online') + via : d.reading ? t('conn.offline', { ago: ago(d.age) }) + via : t('conn.waiting');
    document.body.classList.toggle('offline', !d.online && !!d.reading);
    $('#emptyState').hidden = !!d.reading;

    if (d.profile.id !== profileId) {
      profileId = d.profile.id;
      $('#profileSel').value = profileId;
      paintProfile(d.profile);
    }
    $('#plantName').hidden = !d.plant_name;
    $('#plantName').textContent = d.plant_name || '';

    for (const ev of d.events) {
      lastEvent = Math.max(lastEvent, ev.id);
      if (firstLoad) addFeed(ev, false);
      else {
        queue.push(ev); toast(evTitle(ev), evText(ev), ev.severity, ev.title === 'Watered' ? 'drop' : null); plantAlert(ev);
        if (ev.title === 'Watered') scene.water();
      }
    }
    if (firstLoad) { firstLoad = false; startCycle(); }

    $('#factWater').textContent = d.last_watered ? ago(d.now - d.last_watered) : t('dash.notYet');
    $('#factCount').textContent = num(d.total_readings);
    $('#factDevice').textContent = d.device_id || '--';
    try { localStorage.setItem('sprout-last', JSON.stringify({ reading: d.reading, local: d.local, eval: d.eval && { score: d.eval.score, state: d.eval.state, display: d.eval.display }, at: Date.now(), lang: d.lang })); } catch (err) { }
    if (!d.eval) {
      swapText($('#headline'), t('dash.waiting'));
      swapText($('#subline'), t('dash.waitingSub'));
      document.body.classList.remove('loading');
      return;
    }
    document.body.classList.remove('loading');

    const r = d.reading, e = d.eval, L = d.local;
    const key = e.mood === 'sleeping' ? 'sleeping' : e.state;
    const st = STATE[key];
    document.body.dataset.state = key;
    $('#statePill').innerHTML = icon(st.icon) + esc(t('state.' + key));
    swapText($('#headline'), L.headline);
    swapText($('#subline'), L.subline);
    target.score = e.score;
    $('#ringFg').style.strokeDashoffset = 314.16 * (1 - e.score / 100);
    $('#ringBox').setAttribute('aria-label', t('dash.ringAria', { n: e.score }));

    for (const k of KEYS) {
      const lv = e.levels[k], card = $(`#s-${k}`);
      target[k] = r[k];
      card.dataset.level = lv.level;
      const badge = card.querySelector('.badge');
      const html = icon(lv.resting ? 'moon' : LEVEL_ICON[lv.level]) + esc(levelText(lv));
      if (badge.dataset.h !== html) { badge.dataset.h = html; badge.innerHTML = html; }
      card.querySelector('.mark').style.insetInlineStart = pos(k, r[k]) + '%';
      const series = d.spark_hour && d.spark_hour[k] && d.spark_hour[k].length > 1 ? d.spark_hour[k] : d.spark[k];
      card.querySelector('.spark').innerHTML = Charts.sparkline(series, SENSORS[k].color);
    }

    const recs = JSON.stringify(L.recommendations) + I18N.lang();
    if (recs !== lastRecs) {
      lastRecs = recs;
      $('#recs').innerHTML = L.recommendations.length
        ? L.recommendations.map(x => `<li data-level="${x.severity}"><span class="li-ic">${icon(SENSORS[x.sensor].icon)}</span><div><b>${esc(x.title)}</b><p>${esc(x.text)}</p></div>${voteButtons('advice', `${x.sensor}:${e.levels[x.sensor].dir}:${x.severity}`)}</li>`).join('')
        : `<li data-level="good"><span class="li-ic">${icon('check')}</span><div><b>${esc(t('dash.nothing'))}</b><p>${esc(L.subline)}</p></div></li>`;
    }

    // pot screen preview: the same pixels the pot draws. Without Wi-Fi the pot shows NO WIFI at the top left.
    const potFace = S.potFace(e);
    Oled.render($('#oledScreen'), potFace, d.via === 'usb' ? 'NO WIFI' : '', Oled.bottomLine(r));

    // plant scene
    scene.set(sceneParams(r, e));
    // Back to HAPPY after being unhappy: celebrate.
    if (prevKey && prevKey !== 'healthy' && prevKey !== 'sleeping' && key === 'healthy' && e.mood === 'happy' && prevMood !== 'happy') {
      UI.confetti(); scene.celebrate();
      toast(t('dash.happyAgain'), L.headline, 'good', 'sparkle');
    }
    prevKey = key; prevMood = e.mood;
    const chip = $('#clockChip');
    chip.querySelector('b').textContent = r.ts.slice(11, 16);
    const want = e.night ? 'moon' : 'sun';
    if (chip.dataset.i !== want) { chip.dataset.i = want; chip.querySelector('svg').outerHTML = icon(want); }
    emit('live', d);
  }

  // Thumbs up / down on a piece of advice or an AI answer
  function voteButtons(kind, ref) {
    return `<span class="votes" data-kind="${kind}" data-ref="${esc(ref)}"><button type="button" data-v="1" aria-label="${esc(t('fb.up'))}" title="${esc(t('fb.up'))}">${icon('thumbUp')}</button><button type="button" data-v="-1" aria-label="${esc(t('fb.down'))}" title="${esc(t('fb.down'))}">${icon('thumbDown')}</button></span>`;
  }
  S.voteButtons = voteButtons;
  document.addEventListener('click', e => {
    const b = e.target.closest('.votes button'); if (!b) return;
    const box = b.parentElement;
    box.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    post('/api/feedback', { kind: box.dataset.kind, ref: box.dataset.ref, vote: +b.dataset.v })
      .then(() => toast(t('fb.thanks'), '', 'good')).catch(err => toast(err.message, '', 'bad'));
  });

  async function poll() {
    if (!document.hidden || !lastD) {
      try {
        const res = await fetch(`/api/live?after=${lastEvent}&lang=${I18N.lang()}`);
        if (res.status === 401) { location.reload(); return; }   // signed out in another tab
        render(await res.json());
      } catch (err) {
        $('#conn').className = 'conn off';
        $('#connText').textContent = t('conn.server');
      }
    }
    setTimeout(poll, document.hidden ? 6000 : 2000);   // the website has one worker: every 2 s is enough (the pot sends less often)
  }
  function relocalize() {   // language changed: fetch every notification again in the new language
    lastEvent = 0; firstLoad = true; lastRecs = ''; profileId = null; clearFeed();
    buildSensorCards();
    for (const k of KEYS) delete shown[k];
  }

  // Tap the plant: it wiggles and says a short line about how it feels.
  let bubbleTimer = null;
  $('#sceneHit').addEventListener('click', () => {
    if (window.FOCUS) return;   // focus mode: no tap reactions
    scene.wiggle();
    const mood = lastD && lastD.eval ? lastD.eval.mood : 'neutral';
    const lines = t('tap.' + mood).split('|');
    const b = $('#bubble');
    b.textContent = lines[Math.floor(Math.random() * lines.length)];
    b.hidden = false; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    clearTimeout(bubbleTimer); bubbleTimer = setTimeout(() => { b.hidden = true; }, 3600);
  });

  // ---- phone app and plant alerts -----------------------------------------
  // The service worker lets the site install as an app ("Add to Home Screen") and shows alerts.
  const swReady = 'serviceWorker' in navigator
    ? navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).catch(() => null)
    : Promise.resolve(null);
  const canAlert = 'Notification' in window && 'serviceWorker' in navigator;
  const alertsOn = () => {
    try { return canAlert && Notification.permission === 'granted' && localStorage.getItem('alerts') !== 'off'; } catch (err) { return false; }
  };
  function paintAlertBtn() {
    const b = $('#alertBtn');
    if (!canAlert) { b.hidden = true; return; }
    b.hidden = false;
    const blocked = Notification.permission === 'denied';
    b.classList.toggle('on', alertsOn());
    b.innerHTML = icon('bell') + esc(blocked ? t('alerts.blocked') : alertsOn() ? t('alerts.on') : t('alerts.turnOn'));
    b.title = blocked ? t('alerts.blockedT') : alertsOn() ? t('alerts.onT') : t('alerts.turnOnT');
  }
  async function showAlert(title, body, tag) {
    const reg = await swReady;
    const opts = { body, tag, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png' };
    if (reg) reg.showNotification(title, opts); else new Notification(title, opts);
  }
  // Alert for problems ("warn" or "bad") and waterings, only while the app is in the background.
  function plantAlert(ev) {
    if (!alertsOn() || !document.hidden || pushActive) return;   // with push, the server sends it
    if (ev.severity === 'warn' || ev.severity === 'bad' || ev.title === 'Watered') showAlert(evTitle(ev), evText(ev), 'plant-' + ev.id);
  }
  // Push: the server sends alerts to this phone even when the app is closed.
  // (On iPhone this works in the app added to the Home Screen, iOS 16.4 or newer.)
  let pushActive = false;
  const b64ToBytes = s => Uint8Array.from(atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function pushSubscribe() {
    try {
      const reg = await swReady;
      if (!reg || !('pushManager' in reg)) return false;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        const r = await fetch('/api/push/key'); if (!r.ok) return false;
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes((await r.json()).key) });
      }
      const res = await fetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: sub.toJSON() }) });
      pushActive = res.ok;
    } catch (err) { pushActive = false; }
    return pushActive;
  }
  async function pushUnsubscribe() {
    pushActive = false;
    try {
      const reg = await swReady; const sub = reg && reg.pushManager && await reg.pushManager.getSubscription();
      if (sub) { await post('/api/push/unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); }
    } catch (err) { }
  }
  async function toggleAlerts() {
    if (!canAlert) return;
    if (Notification.permission === 'denied') { paintAlertBtn(); return; }
    if (Notification.permission === 'default') {
      const p = await Notification.requestPermission();
      if (p !== 'granted') { paintAlertBtn(); return; }
      try { localStorage.setItem('alerts', 'on'); } catch (err) { }
      showAlert(t('alerts.welcome'), t('alerts.welcomeT'), 'alerts-on');
      pushSubscribe();
    } else {
      const turnOn = !alertsOn();
      try { localStorage.setItem('alerts', turnOn ? 'on' : 'off'); } catch (err) { }
      if (turnOn) pushSubscribe(); else pushUnsubscribe();
    }
    paintAlertBtn();
  }
  $('#alertBtn').addEventListener('click', toggleAlerts);
  S.alerts = { alertsOn, showAlert, isPush: () => pushActive, toggle: toggleAlerts };

  // ---- account ----------------------------------------------------------
  // Start the dashboard only for a signed-in user; otherwise show the landing page.
  async function startApp() {
    let user = null, lockOn = false;
    try { const res = await api('/api/session'); user = res.user; lockOn = !!res.mode_lock; } catch (err) { user = null; }
    // Exhibition lock: everyone but the admin stays in Simple view, without the switch.
    S.modeLock = lockOn;
    if (lockOn && !(user && user.role === 'admin') && window.SproutMode.full) { window.SproutMode.set(false, { quiet: true }); return; }
    paintMode();
    document.body.classList.remove('checking');
    const fail = document.querySelector('.boot-fail'); if (fail) fail.remove();
    if (!user) {
      document.body.classList.add('signed-out');
      S.user = null;
      route();
      emit('visitor');
      const invite = params.get('invite');
      if (invite) { S.invite = invite; openAuth('signup'); }
      return;
    }
    S.user = user;
    S.isAdmin = user.role === 'admin';
    S.viewer = user.access === 'viewer';
    // The server keeps the user's choices, so they follow them to every device.
    // The language on screen (a ?lang= link, or the choice made in this browser) wins over the one saved in the
    // account, and updates it: the site never switches language by itself. A new device takes the account's.
    const shown = new URLSearchParams(location.search).get('lang') || UI.local().lang;
    const lang = shown === 'ar' || shown === 'en' ? shown : user.lang;
    if (lang !== user.lang) { user.lang = lang; post('/api/account', { lang }).catch(() => { }); }
    UI.saveLocal({ lang, theme: user.theme, motion: user.reduce_motion ? 'reduce' : '' });
    if (lang !== I18N.lang()) I18N.set(lang);
    UI.applyTheme(user.theme || 'auto');
    UI.applyMotion(user.reduce_motion);
    UI.applySeason(user.seasonal);
    scene.set({ potStyle: user.pot_style });
    paintUser();
    $('#adminTab').hidden = !S.isAdmin;
    paintMode();
    document.body.classList.toggle('viewer', S.viewer);
    route();
    if (alertsOn()) pushSubscribe();   // keep this phone's push subscription up to date
    await loadProfiles();
    poll();
    emit('user', user);
  }
  // ---- site view: Simple or Full (focus.js) ------------------------------------
  // The header button shows the view that is on and opens a small menu with both views, a line about each.
  // Settings has the same choice; an admin can lock the site in Simple view (Admin > Status).
  const VIEWS = [{ k: 'simple', full: false, ic: 'list' }, { k: 'full', full: true, ic: 'sparkle' }];
  function paintMode() {
    const full = window.SproutMode.full, locked = S.modeLock && !S.isAdmin;
    const btn = $('#modeBtn');
    btn.hidden = locked;
    if (locked) closeModeMenu();
    btn.innerHTML = `${icon(full ? 'sparkle' : 'list')}<span class="lbl">${esc(t(full ? 'mode.btnFull' : 'mode.btnSimple'))}</span><span class="mode-chev">${icon('chev')}</span>`;
    btn.title = t('mode.title'); btn.setAttribute('aria-label', t('mode.title') + ': ' + t(full ? 'mode.btnFull' : 'mode.btnSimple'));
    btn.classList.toggle('on', full);
    $('#modeMenu').setAttribute('aria-label', t('mode.title'));
    $('#modeMenu').innerHTML = `<p class="mode-menu-h">${esc(t('mode.title'))}</p>` + VIEWS.map(v => `
      <button type="button" role="menuitemradio" class="mode-item${v.full === full ? ' on' : ''}" aria-checked="${v.full === full}" data-mode="${v.k}">
        <span class="mode-item-ic">${icon(v.ic)}</span>
        <span class="mode-item-t"><b>${esc(t('mode.' + v.k))}</b><small>${esc(t('mode.' + v.k + 'T'))}</small></span>
        <span class="mode-item-ok">${v.full === full ? icon('check') : ''}</span>
      </button>`).join('');
    document.querySelectorAll('#modeCard .mode-opt').forEach(b => {
      const on = (b.dataset.mode === 'full') === full;
      b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); b.disabled = locked;
    });
    $('#modeLockNote').hidden = !locked;
    $('#lockCard').hidden = !S.isAdmin;
    $('#modeLock').checked = !!S.modeLock;
  }
  function placeModeMenu() {   // under the button, kept inside the screen (phones, Arabic and English)
    const m = $('#modeMenu'), r = $('#modeBtn').getBoundingClientRect(), W = document.documentElement.clientWidth;
    const w = Math.min(290, W - 24);
    const rtl = document.documentElement.dir === 'rtl';
    let left = rtl ? r.left : r.right - w;
    left = Math.max(12, Math.min(W - 12 - w, left));
    m.style.width = w + 'px'; m.style.left = left + 'px'; m.style.top = (r.bottom + 8) + 'px';
  }
  function openModeMenu() {
    const m = $('#modeMenu'); m.hidden = false; placeModeMenu();
    $('#modeBtn').setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => m.classList.add('show'));
    (m.querySelector('.mode-item.on') || m.querySelector('.mode-item')).focus({ preventScroll: true });
  }
  function closeModeMenu(focusBtn) {
    const m = $('#modeMenu'); if (m.hidden) return;
    m.classList.remove('show'); m.hidden = true;
    $('#modeBtn').setAttribute('aria-expanded', 'false');
    if (focusBtn) $('#modeBtn').focus();
  }
  // The header is its own layer (z-index 20); out of it, the menu opens above the first-visit tips too.
  document.body.appendChild($('#modeMenu'));
  $('#modeBtn').addEventListener('click', e => { e.stopPropagation(); $('#modeMenu').hidden ? openModeMenu() : closeModeMenu(); });
  $('#modeMenu').addEventListener('click', e => {
    e.stopPropagation();
    const b = e.target.closest('.mode-item'); if (!b) return;
    const next = b.dataset.mode === 'full';
    closeModeMenu();
    window.SproutMode.set(next);
  });
  $('#modeMenu').addEventListener('keydown', e => {
    const items = [...$('#modeMenu').querySelectorAll('.mode-item')], i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus(); }
    if (e.key === 'Escape' || e.key === 'Tab') closeModeMenu(e.key === 'Escape');
  });
  document.addEventListener('click', () => closeModeMenu());
  addEventListener('resize', () => closeModeMenu());
  addEventListener('scroll', () => { if (!$('#modeMenu').hidden) placeModeMenu(); }, { passive: true });
  $('#modeCard').addEventListener('click', e => {
    const b = e.target.closest('.mode-opt'); if (!b || b.disabled) return;
    window.SproutMode.set(b.dataset.mode === 'full');
  });
  $('#modeLock').addEventListener('change', async e => {
    const on = e.target.checked;
    try { await post('/api/admin/mode-lock', { on }); S.modeLock = on; paintMode(); toast(t(on ? 'mode.lockedT' : 'mode.unlockedT'), '', 'good', 'key'); }
    catch (err) { e.target.checked = !on; toast(err.message, '', 'bad'); }
  });
  I18N.onChange(paintMode);
  try {   // after a switch, say which view is on
    const was = sessionStorage.getItem('sprout-mode-toast');
    if (was) { sessionStorage.removeItem('sprout-mode-toast'); setTimeout(() => toast(t(was === 'full' ? 'mode.nowFull' : 'mode.nowSimple'), '', 'good', was === 'full' ? 'sparkle' : 'list'), 600); }
  } catch (err) { }

  function paintUser() {
    const u = S.user;
    $('#userName').textContent = u.name;
    $('#userRole').textContent = u.role === 'admin' ? t('role.admin') : S.viewer ? t('role.viewer') : t('role.user');
    $('#userInitial').textContent = u.name.trim()[0].toUpperCase();
  }
  async function loadProfiles() {
    const d = await api('/api/profiles');
    S.profiles = d.profiles;
    $('#profileSel').innerHTML = d.profiles.map(p => `<option value="${esc(p.id)}">${esc(t('plantName.' + p.id))}</option>`).join('');
    $('#profileSel').value = profileId || d.current;
    $('#profileSel').disabled = S.viewer;
  }
  S.refreshUser = async () => { const d = await api('/api/me'); S.user = d.user; paintUser(); return d.user; };

  let authMode = 'login';
  const authForm = $('#authForm');
  const setAuthErr = (name, text) => {
    authForm.querySelector(`.err[data-for="${name}"]`).textContent = text || '';
    authForm.elements[name].closest('.field').classList.toggle('invalid', !!text);
  };
  function setAuthMode(mode) {
    authMode = mode;
    const signup = mode === 'signup';
    $('#authSeg').querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.mode === mode); b.setAttribute('aria-selected', b.dataset.mode === mode); });
    $('#afNameField').hidden = !signup;
    $('#authTitle').textContent = t(signup ? 'auth.createTitle' : 'auth.welcome');
    $('#authSub').textContent = t(signup ? 'auth.createSub' : 'auth.welcomeSub');
    $('#afSubmit').textContent = t(signup ? 'auth.create' : 'auth.signin');
    $('#afHint').textContent = signup ? t('auth.pwHint') : '';
    $('#afUserHint').textContent = signup ? t('auth.userHint') : '';
    $('#afPassword').autocomplete = signup ? 'new-password' : 'current-password';
    $('#inviteNote').hidden = !(signup && S.invite);
    ['name', 'username', 'password'].forEach(k => setAuthErr(k, ''));
    $('#afError').hidden = true;
    setTimeout(() => (signup ? $('#afName') : $('#afUser')).focus(), 40);
  }
  function openAuth(mode) { openModal($('#authPage')); setAuthMode(mode); }
  S.openAuth = openAuth;
  document.addEventListener('click', e => { const b = e.target.closest('[data-auth]'); if (b) openAuth(b.dataset.auth); });
  $('#authSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setAuthMode(b.dataset.mode); });
  authForm.addEventListener('input', e => { if (e.target.name) setAuthErr(e.target.name, ''); $('#afError').hidden = true; });
  authForm.addEventListener('submit', async e => {
    e.preventDefault();
    const v = Object.fromEntries(['name', 'username', 'password'].map(k => [k, authForm.elements[k].value]));
    const errs = {};
    if (authMode === 'signup' && v.name.trim().length < 2) errs.name = t('err.name');
    if (authMode === 'signup' && !/^[a-z0-9_.]{3,20}$/i.test(v.username.trim().replace(/\s+/g, '_'))) errs.username = t('err.username');
    if (authMode === 'login' && !v.username.trim()) errs.username = t('err.enterUsername');
    if (authMode === 'signup' ? v.password.length < 8 : !v.password) errs.password = authMode === 'signup' ? t('err.pwShort') : t('err.enterPassword');
    ['name', 'username', 'password'].forEach(k => setAuthErr(k, errs[k]));
    if (Object.keys(errs).length) return;
    const btn = $('#afSubmit'), label = btn.textContent;
    btn.disabled = true; btn.textContent = t(authMode === 'signup' ? 'auth.creating' : 'auth.signingIn');
    try {
      await api(authMode === 'signup' ? '/api/signup' : '/api/login', { ...v, lang: I18N.lang(), invite: S.invite || undefined });
      if (authMode === 'signup') { try { localStorage.setItem('sprout-tour', 'start'); } catch (err) { } }
      location.href = '/#dashboard';
      location.reload();
    } catch (err) {
      Object.entries((err.data && err.data.errors) || {}).forEach(([k, m]) => setAuthErr(k, m));
      $('#afError').textContent = err.message === 'Failed to fetch' ? t('err.offline') : err.message;
      $('#afError').hidden = false;
      btn.disabled = false; btn.textContent = label;
    }
  });
  const signOut = async () => { await post('/api/logout'); location.href = '/'; };
  $('#logoutBtn').addEventListener('click', signOut);
  document.addEventListener('click', e => { if (e.target.closest('[data-signout]')) signOut(); });   // Settings has one too (phones hide the header button)
  $('#profileSel').addEventListener('change', e => post('/api/profile', { id: e.target.value }).catch(err => toast(err.message, '', 'bad')));

  // ---- language and theme buttons in the header ------------------------------
  const saveChoice = patch => { if (S.user) post('/api/account', patch).catch(() => { }); };
  $('#langBtn').addEventListener('click', () => {
    const next = I18N.lang() === 'ar' ? 'en' : 'ar';
    I18N.set(next); UI.saveLocal({ lang: next }); saveChoice({ lang: next });
  });
  $('#themeBtn').addEventListener('click', () => {
    const order = ['auto', 'light', 'dark'];
    const next = order[(order.indexOf(document.documentElement.dataset.themeChoice || 'auto') + 1) % 3];
    UI.applyTheme(next); UI.saveLocal({ theme: next }); saveChoice({ theme: next });
    toast(t('theme.' + next), '', 'info', next === 'auto' ? 'contrast' : next === 'light' ? 'sun' : 'moon');
  });
  UI.applyTheme(UI.local().theme || 'auto');
  I18N.onChange(() => {
    $('#langMark').textContent = I18N.lang() === 'ar' ? 'EN' : 'ع';
    relocalize();
    if (S.profiles) loadProfiles();
    if (S.user) paintUser();
    if (authMode) setAuthModeLabels();
    paintAlertBtn(); renderAbout(); buildCharts(); loadHistory().catch(() => { }); renderSimOptions();
    if (S.user) UI.applySeason(S.user.seasonal);
  });
  function setAuthModeLabels() { if (!$('#authPage').hidden) setAuthMode(authMode); }
  $('#langMark').textContent = I18N.lang() === 'ar' ? 'EN' : 'ع';

  // ---- history ----------------------------------------------------------
  let histN = 360, histRange = null, histView = 'charts', hoverIdx = null, charts = [];
  const CHARTS = [...KEYS.map(k => ({ k, ...SENSORS[k] })), { k: 'score', unit: '/ 100', dec: 0, color: '#a78bfa', wide: true }];
  function buildCharts() {
    $('#charts').innerHTML = CHARTS.map(c => `
      <div class="card chart-card ${c.wide ? 'wide' : ''}" style="--c:${c.color}">
        <div class="chart-head"><i></i><b>${esc(t(c.k === 'score' ? 'hist.score' : 'sensor.' + c.k))}</b><span>${esc(c.k === 'score' ? c.unit : unit(c.k))}</span><strong id="cv-${c.k}"></strong></div>
        <div class="chart" id="c-${c.k}"></div>
      </div>`).join('');
  }
  buildCharts();

  async function loadHistory() {
    if ($('#page-history').hidden || !S.user) return;
    let url = '/api/history?limit=' + histN;
    if (histRange) {
      url = '/api/history?range=' + histRange;
      if (histRange === 'custom') {
        if (!$('#rangeFrom').value || !$('#rangeTo').value) return;
        url += `&from=${$('#rangeFrom').value}&to=${$('#rangeTo').value}`;
      }
    }
    const d = await api(url);
    const rows = d.readings;
    const multiDay = rows.length > 1 && rows[0].ts.slice(0, 10) !== rows[rows.length - 1].ts.slice(0, 10);
    const marks = new Set(d.waterings || []);
    const markIdx = rows.map((r, i) => marks.has(r.ts) ? i : -1).filter(i => i >= 0);
    $('#histNote').textContent = histRange ? t('hist.note', { n: num(d.total), from: d.from, to: d.to }) + (markIdx.length ? ' · ' + t('hist.waterMarks', { n: markIdx.length }) : '') : '';
    charts = CHARTS.map(c => {
      const last = rows[rows.length - 1];
      $(`#cv-${c.k}`).textContent = last ? num(last[c.k], c.dec) : '';
      return Charts.lineChart($(`#c-${c.k}`), {
        points: rows.map(r => ({ ts: r.ts, v: r[c.k] })), color: c.color, unit: c.k === 'score' ? c.unit : unit(c.k), dec: c.dec,
        band: c.k === 'score' ? null : d.profile[c.k].ideal, multiDay, markers: markIdx,
        labels: { empty: t('hist.empty'), band: t('hist.band'), watered: t('hist.watered') },
        title: t(c.k === 'score' ? 'hist.score' : 'sensor.' + c.k),
        min: c.k === 'temp' ? null : 0, max: c.k === 'score' ? 100 : null,
        onHover: i => { hoverIdx = i; charts.forEach(ch => ch.setHover(i)); },
        onPick: i => document.dispatchEvent(new CustomEvent('sprout:inspect', { detail: rows[i] })),
      });
    });
    if (hoverIdx != null) charts.forEach(ch => ch.setHover(hoverIdx));
    const lv = { healthy: 'good', normal: 'warn', unhealthy: 'bad' };
    $('#histTable').innerHTML = `<thead><tr><th>${esc(t('dash.potClock'))}</th><th>${esc(t('sensor.soil'))} %</th><th>${esc(t('sensor.temp'))} °C</th><th>${esc(t('sensor.humidity'))} %</th><th>${esc(t('sensor.light'))} ${esc(t('unit.lux'))}</th><th>${esc(t('dash.health'))}</th><th>${esc(t('hist.state'))}</th></tr></thead><tbody>` +
      rows.slice(-60).reverse().map(r => `<tr><td dir="ltr">${esc(r.ts.replace('T', ' '))}</td><td>${num(r.soil, 1)}</td><td>${num(r.temp, 1)}</td><td>${num(r.humidity, 1)}</td><td>${num(Math.round(r.light))}</td><td>${num(r.score)}</td>
        <td><span class="badge" data-level="${lv[r.state]}">${icon(LEVEL_ICON[lv[r.state]])}${esc(t('state.' + r.state))}</span></td></tr>`).join('') + '</tbody>';
  }
  // Only while History is on screen (it reloads on opening the page): less work for the phone and the one worker.
  setInterval(() => { if (document.hidden || $('#page-history').hidden) return; if (!histRange || histRange === 'today') loadHistory().catch(() => { }); }, 5000);   // as often as the pot sends (every 5 s), not more
  $('#rangeSeg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $('#rangeSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    hoverIdx = null;
    if (b.dataset.n) { histN = +b.dataset.n; histRange = null; } else histRange = b.dataset.r;
    $('#customRange').hidden = histRange !== 'custom';
    if (histRange === 'custom' && !$('#rangeFrom').value) {
      const today = new Date().toISOString().slice(0, 10);
      $('#rangeTo').value = today; $('#rangeFrom').value = new Date(Date.now() - 6 * 86400e3).toISOString().slice(0, 10);
    }
    loadHistory().catch(err => toast(err.message, '', 'bad'));
  });
  $('#rangeApply').addEventListener('click', () => loadHistory().catch(err => toast(err.message, '', 'bad')));
  $('#viewSeg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $('#viewSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    histView = b.dataset.v; $('#charts').hidden = histView !== 'charts'; $('#tableWrap').hidden = histView !== 'table'; loadHistory();
  });
  // CSV export of a chosen date range
  function exportCsv() {
    const from = $('#rangeFrom').value, to = $('#rangeTo').value;
    if (!from || !to) { $('#customRange').hidden = false; $('#rangeFrom').focus(); toast(t('hist.pickDates'), '', 'warn'); return; }
    location.href = `/api/export.csv?from=${from}&to=${to}`;
  }
  $('#csvBtn').addEventListener('click', exportCsv);
  $('#csvOpen').addEventListener('click', () => {
    const today = new Date().toISOString().slice(0, 10);
    if (!$('#rangeTo').value) { $('#rangeTo').value = today; $('#rangeFrom').value = new Date(Date.now() - 29 * 86400e3).toISOString().slice(0, 10); }
    $('#customRange').hidden = false; $('#csvBtn').focus();
  });

  // Health calendar: one square per day, coloured by the day's average health score.
  async function loadCalendar() {
    if (!S.user) return;
    const d = await api('/api/calendar?days=126');
    const byDate = Object.fromEntries(d.days.map(x => [x.date, x]));
    const last = d.days.length ? new Date(d.days[d.days.length - 1].date + 'T12:00') : new Date();
    const cells = [];
    const start = new Date(last); start.setDate(start.getDate() - 125 - start.getDay());
    for (let day = new Date(start); day <= last; day.setDate(day.getDate() + 1)) {
      const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
      const x = byDate[iso];
      const q = !x ? -1 : x.score >= 90 ? 4 : x.score >= 75 ? 3 : x.score >= 55 ? 2 : x.score >= 35 ? 1 : 0;
      const label = x ? t('cal.day', { d: day.toLocaleDateString(I18N.locale(), { dateStyle: 'medium' }), s: x.score, h: x.healthy }) : t('cal.noData', { d: day.toLocaleDateString(I18N.locale(), { dateStyle: 'medium' }) });
      cells.push(`<i data-q="${q}" title="${esc(label)}" role="listitem" aria-label="${esc(label)}"></i>`);
    }
    $('#calendar').innerHTML = `<div class="cal-grid" role="list">${cells.join('')}</div>`;
  }

  // ---- about --------------------------------------------------------------
  const TEAM = ['leader', 'hardware', 'analyst', 'database', 'web', 'tester'];
  S.TEAM = TEAM;
  const FACES = [
    ['SLEEPY', 'rest', 'resting', { temp: 22, light: 3, soil: 50 }],
    ['THIRSTY', 'warn', 'normal', { temp: 24, light: 3200, soil: 12 }],
    ['OVERWATERED', 'bad', 'unhealthy', { temp: 23, light: 2900, soil: 93 }],
    ['HOT', 'bad', 'unhealthy', { temp: 34, light: 9000, soil: 45 }],
    ['COLD', 'warn', 'normal', { temp: 11, light: 2500, soil: 50 }],
    ['HAPPY', 'good', 'healthy', { temp: 24, light: 3200, soil: 55 }],
  ];
  function renderAbout() {
    const team = TEAM.map((k, i) => `<div class="card member"><div class="avatar">${i + 1}</div><b>${esc(t('team.' + k))}</b><p>${esc(t('team.' + k + 'T'))}</p></div>`).join('');
    $('#team').innerHTML = team; $('#landTeam').innerHTML = team;
    $('#faceCards').innerHTML = FACES.map(([f, lv, st], i) => `
      <div class="card face-card">
        <canvas data-face="${f}" width="128" height="64" aria-label="${esc(t('face.' + f))}"></canvas>
        <div class="face-top"><span class="order">${i + 1}</span><b>${esc(t('face.' + f))}</b><span class="badge" data-level="${lv}">${esc(t('state.' + (st === 'resting' ? 'sleeping' : st)))}</span></div>
        <p class="rule">${esc(t('faceRule.' + f))}</p><p class="tip">${esc(t('faceTip.' + f))}</p>
      </div>`).join('');
    FACES.forEach(([f, , , r]) => Oled.render(document.querySelector(`canvas[data-face="${f}"]`), f, '', Oled.bottomLine({ humidity: 50, ...r })));
    $('#flow').innerHTML = [['drop', 'sensors'], ['chip', 'esp'], ['wifi', 'wifi'], ['server', 'api'], ['db', 'db'], ['screen', 'web']]
      .map(([ic, k], i) => (i ? '<div class="pipe"></div>' : '') + `<div class="node">${icon(ic)}<b>${esc(t('flow.' + k))}</b><small>${esc(t('flow.' + k + 'T'))}</small></div>`).join('');
    $('#steps').innerHTML = ['measure', 'decide', 'send', 'show'].map(k => `<li><b>${esc(t('step.' + k))}</b> ${esc(t('step.' + k + 'T'))}</li>`).join('');
    $('#parts').innerHTML = ['esp', 'soil', 'dht', 'bh', 'oled', 'flask'].map(k => `<div class="card pad"><h3>${esc(t('part.' + k))}</h3><p>${esc(t('part.' + k + 'T'))}</p></div>`).join('');
    const feats = [['chat', 'ask'], ['camera', 'doctor'], ['sparkle', 'anim'], ['trophy', 'badges'], ['book', 'diary'], ['users', 'family'], ['bell', 'alerts'], ['help', 'help']]
      .filter(([, k]) => !(window.FOCUS && ['anim', 'badges', 'diary', 'family'].includes(k)));
    const html = feats.map(([ic, k]) => `<div class="card pad feat">${icon(ic)}<h3>${esc(t('feat.' + k))}</h3><p>${esc(t('feat.' + k + 'T'))}</p></div>`).join('');
    $('#featGrid').innerHTML = html; $('#aboutFeat').innerHTML = html;
  }
  renderAbout();

  // ---- pages ----------------------------------------------------------------
  const PUBLIC = ['about', 'help', 'share', 'explore', 'lab', 'quiz', 'story', 'glossary', 'oman', 'defense', 'forest', 'map', 'water', 'palm', 'photo', 'lightmeter', 'identify'];   // open without an account
  const PAGES = ['dashboard', 'history', 'ask', 'plant', 'library', 'report', 'help', 'about', 'share', 'settings', 'setup',
    'explore', 'lab', 'quiz', 'story', 'oman', 'glossary', 'defense', 'pots', 'tv', 'forest', 'map', 'water', 'palm', 'photo', 'lightmeter', 'identify'];
  function route() {
    const hash = location.hash.slice(1);
    let [page, sub] = hash.split('/');
    if (page === 'support') page = 'help';   // the old Support page is now part of the Help center
    if (window.FOCUS && (window.FOCUS_HIDDEN || []).includes(page)) page = 'dashboard';   // focus mode
    const signedOut = !S.user;
    const pages = PAGES.concat(S.isAdmin ? ['admin'] : []);
    const welcome = page === 'welcome';   // the visitors' home page, shown even when signed in (the judges' tour starts there)
    if (welcome) page = 'landing';
    if (!page) page = signedOut ? 'landing' : 'dashboard';
    else if (signedOut && !PUBLIC.includes(page)) page = 'landing';
    else if (!pages.includes(page) && page !== 'landing') page = '404';
    if (!signedOut && page === 'landing' && !welcome) page = 'dashboard';
    document.body.dataset.page = page;
    $('#landing').hidden = page !== 'landing';
    $$('.page').forEach(p => { p.hidden = p.id !== 'page-' + page; });
    $$('#tabs a').forEach(a => {
      const EXPLORE = ['lab', 'quiz', 'story', 'oman', 'glossary', 'defense', 'pots', 'tv', 'forest', 'map', 'water', 'palm', 'photo', 'lightmeter', 'identify'];
      const on = a.dataset.page === page || (page === 'library' || page === 'report') && a.dataset.page === 'plant' || EXPLORE.includes(page) && a.dataset.page === 'explore';
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
    if (page === 'history') { loadHistory().catch(() => { }); loadCalendar().catch(() => { }); }
    document.title = (page === 'landing' || page === 'dashboard' ? '' : t('title.' + page) + ' · ') + 'Sprout · ' + t('brand.sub');
    emit('page', { page, sub });
  }
  S.route = route;
  window.addEventListener('hashchange', route);
  startApp();

  // ---- simulator drawer -------------------------------------------------------
  const hhmm = h => String(Math.floor(h) % 24).padStart(2, '0') + ':' + String(Math.round((h % 1) * 60) % 60).padStart(2, '0');
  const SLIDERS = [
    { k: 'soil', min: 0, max: 100, step: 1, color: SENSORS.soil.color, fmt: v => num(Math.round(v)) + '%' },
    { k: 'temp', min: 0, max: 45, step: 0.5, color: SENSORS.temp.color, fmt: v => num(v, 1) + ' °C' },
    { k: 'exposure', min: 0, max: 1, step: 0.01, color: SENSORS.light.color, fmt: v => t('spot.' + Math.min(4, Math.floor(v * 5))) },
    { k: 'humidity', min: 10, max: 95, step: 1, color: SENSORS.humidity.color, fmt: v => num(Math.round(v)) + '%' },
    { k: 'hour', min: 0, max: 23.75, step: 0.25, color: '#a78bfa', fmt: v => hhmm(+v) },
  ];
  function buildSliders() {
    $('#sliders').innerHTML = SLIDERS.map(s => `
      <div class="slider-row"><label for="sl-${s.k}">${esc(t('slider.' + s.k))}<output id="out-${s.k}"></output></label>
        <input type="range" id="sl-${s.k}" min="${s.min}" max="${s.max}" step="${s.step}" style="--c:${s.color}"></div>`).join('');
    SLIDERS.forEach(s => {
      const input = $(`#sl-${s.k}`);
      input.addEventListener('input', () => { busy[s.k] = Date.now(); paint(s, +input.value); send({ [s.k]: +input.value }); });
    });
  }
  const busy = {};      // sliders the user is dragging: do not overwrite them from the server
  const pending = {}; let sendTimer = null, simOptions = null, lastSim = null;
  function paint(s, v) {
    const input = $(`#sl-${s.k}`);
    input.style.setProperty('--p', ((v - s.min) / (s.max - s.min) * 100) + '%');
    $(`#out-${s.k}`).textContent = s.fmt(v);
  }
  function send(values) {
    Object.assign(pending, values);
    if (sendTimer) return;
    sendTimer = setTimeout(() => { sendTimer = null; const body = { ...pending }; for (const k in pending) delete pending[k]; post('/api/sim', body).then(renderSim); }, 90);
  }
  buildSliders();

  function renderSim(sim) {
    lastSim = sim;
    for (const s of SLIDERS) {
      if (busy[s.k] && Date.now() - busy[s.k] < 1200) continue;
      $(`#sl-${s.k}`).value = sim[s.k];
      paint(s, sim[s.k]);
    }
    $('#dayCycle').checked = sim.day_cycle;
    $('#wifiTgl').checked = sim.wifi;
    $('#speedSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', Math.abs(+b.dataset.s - sim.speed) < 1e-6));
    $('#payload').textContent = sim.last_payload ? JSON.stringify(sim.last_payload, null, 2) : '--';
  }
  async function pollSim() {
    if (document.body.classList.contains('sim-open') && !document.hidden) {
      try { renderSim(await (await fetch('/api/sim')).json()); } catch (err) { }
    }
    setTimeout(pollSim, 1000);
  }
  function renderSimOptions() {
    if (!simOptions) return;
    $('#scenarios').innerHTML = simOptions.scenarios.map(s => `<button type="button" data-id="${esc(s.id)}"><b>${esc(t('scn.' + s.id, null, s.label))}</b><span>${esc(t('scn.' + s.id + 'T', null, s.desc))}</span></button>`).join('');
    $('#speedSeg').innerHTML = simOptions.speeds.map((s, i) => `<button type="button" data-s="${s.value}">${esc(t('speed.' + i, null, s.label))}</button>`).join('');
    buildSliders();
    if (lastSim) renderSim(lastSim);
  }

  fetch('/api/sim/options').then(r => { if (!r.ok) throw new Error(); return r.json(); }).then(o => {
    simOptions = o; S.hasSim = true;
    renderSimOptions();
    openSimIfWanted();   // only now: online there is no simulator, so the panel never flashes open
    pollSim();
    emit('sim');
  }).catch(() => {   // real pot mode: the backend has no simulator
    $('#simBtn').hidden = true;
    document.body.classList.remove('sim-open');
  });
  $('#scenarios').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    for (const k in busy) delete busy[k];
    post('/api/sim/scenario', { id: b.dataset.id }).then(renderSim);
  });
  $('#speedSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) post('/api/sim', { speed: +b.dataset.s }).then(renderSim); });
  $('#dayCycle').addEventListener('change', e => post('/api/sim', { day_cycle: e.target.checked }).then(renderSim));
  $('#wifiTgl').addEventListener('change', e => post('/api/sim', { wifi: e.target.checked }).then(renderSim));
  $('#waterBtn').addEventListener('click', () => { delete busy.soil; scene.water(); post('/api/sim/water').then(renderSim); });
  $('#resetBtn').addEventListener('click', async () => {
    if (!confirm(t('sim.resetSure'))) return;
    try { await post('/api/reset'); clearFeed(); loadHistory().catch(() => { }); } catch (err) { toast(err.message, '', 'bad'); }
  });

  const setSim = open => {
    document.body.classList.toggle('sim-open', open);
    $('#simBtn').setAttribute('aria-expanded', open);
    try { localStorage.setItem('sim-open', open ? '1' : '0'); } catch (err) { }
  };
  S.setSim = setSim;
  $('#simBtn').addEventListener('click', () => setSim(!document.body.classList.contains('sim-open')));
  $('#simClose').addEventListener('click', () => setSim(false));
  function openSimIfWanted() {
    if (!S.user) return;
    let saved = null;
    try { saved = localStorage.getItem('sim-open'); } catch (err) { }
    const forced = params.get('sim');
    if (forced ? forced === '1' : saved ? saved === '1' : window.innerWidth >= 1500) document.body.classList.add('sim-open');
  }
})();
