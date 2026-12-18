// "Install the app": Sprout is a web app (manifest + service worker), so it installs straight from the site,
// with no app store. Inspired by the install button in the team's VEX project, and fuller:
//  - Chrome / Edge (Android, Windows, Mac, ChromeOS): one tap opens the browser's own install window;
//  - iPhone / iPad (no install prompt there): a short sheet shows the steps for Safari, or for Chrome / Edge;
//  - a link opened inside another app (WhatsApp, Instagram...): open it in the browser first (copy the link);
//  - Firefox on a computer cannot install web apps: it says so plainly.
// Every [data-install] button opens it; [data-install-only] parts hide once the app is installed. On a phone,
// from the second visit, a small card suggests it (dismissed for 14 days with "Not now").
(function () {
  const { $, $$, toast, openModal, closeModal, icon } = UI;
  const t = (k, v) => I18N.t(k, v);
  const S = window.Sprout || {};
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /android/i.test(ua);
  const phone = ios || android;
  const inApp = /FBAN|FBAV|Instagram|Line\/|Snapchat|TikTok|WhatsApp|GSA\//i.test(ua) || (android && /; wv\)/.test(ua));
  const iosSafari = ios && /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua) && !inApp;
  const firefoxDesktop = /firefox/i.test(ua) && !phone;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: minimal-ui)').matches || navigator.standalone === true;
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (err) { return null; } };
  let deferred = null;

  const sheet = $('#installPage');
  function paint() {
    const off = standalone() || (store('sprout-installed') === '1' && !deferred);
    $$('[data-install], [data-install-only]').forEach(el => { el.hidden = off; });
    document.documentElement.classList.toggle('is-app', off);
  }

  // what to show in the sheet when the browser has no install prompt to offer
  function how() {
    const share = `<span class="inst-ic">${icon('share')}</span>`;
    const steps = list => `<ol class="inst-steps">${list.map((x, i) => `<li><b>${i + 1}</b><span>${x}</span></li>`).join('')}</ol>`;
    if (inApp) {
      return `<p class="inst-warn">${t('app.inApp')}</p><button type="button" class="btn primary wide" id="instCopy">${icon('link')}<span>${t('app.copy')}</span></button>`;
    }
    if (iosSafari) return steps([t('app.ios1', { i: share }), t('app.ios2'), t('app.ios3')]);
    if (ios) return steps([t('app.iosOther', { i: share }), t('app.ios3')]);
    if (android) return steps([t('app.android'), t('app.ios3')]);
    if (firefoxDesktop) return `<p class="inst-warn">${t('app.firefox')}</p>`;
    return steps([t('app.desktop')]);
  }
  function open() {
    $('#instHow').innerHTML = deferred
      ? `<button type="button" class="btn primary wide" id="instNow">${icon('download')} <span>${t('app.now')}</span></button>`
      : how();
    openModal(sheet);
  }
  async function prompt() {
    const e = deferred;
    if (!e) return open();
    deferred = null;
    try {
      e.prompt();
      const choice = await e.userChoice;
      if (choice && choice.outcome === 'accepted') closeModal(sheet);
    } catch (err) { open(); }
  }

  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; store('sprout-installed', '0'); paint(); });   // offered again: not installed (any more)
  addEventListener('appinstalled', () => {
    deferred = null; store('sprout-installed', '1'); paint(); hideNudge();
    if (!sheet.hidden) closeModal(sheet);
    toast(t('app.done'), t('app.doneSub'), 'good', 'check');
    if (S.minty) S.minty.say(t('app.doneMinty'));
  });
  document.addEventListener('click', e => {
    if (e.target.closest('[data-install]')) { e.preventDefault(); deferred ? prompt() : open(); hideNudge(true); return; }
    if (e.target.closest('#instNow')) { prompt(); return; }
    if (e.target.closest('#instCopy')) {
      const url = location.origin + '/';
      (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(
        () => toast(t('app.copied'), url, 'good', 'link'), () => toast(url, '', 'info', 'link'));
    }
  });

  // ---- a small suggestion on phones, from the second visit ----------------------------------------------
  let nudge = null;
  function hideNudge(forLater) {
    if (forLater) store('sprout-install-later', String(Date.now()));
    if (nudge) { nudge.classList.add('out'); setTimeout(() => { if (nudge) { nudge.hidden = true; } }, 300); }
  }
  function maybeNudge() {
    if (!phone || standalone() || (S.tourOn && S.tourOn())) return;
    if (Date.now() - (+store('sprout-install-later') || 0) < 14 * 86400000) return;
    if ((+store('sprout-visits') || 0) < 2) return;
    nudge = document.createElement('div');
    nudge.className = 'install-nudge'; nudge.setAttribute('role', 'region'); nudge.setAttribute('aria-label', t('app.nudge'));
    nudge.innerHTML = `<img src="/icons/icon-192.png" alt="" width="44" height="44"><div><b>${t('app.nudge')}</b><small>${t('app.nudgeSub')}</small></div>
      <button type="button" class="btn small primary" data-install>${t('app.installShort')}</button>
      <button type="button" class="icon-btn small" data-later aria-label="${t('app.later')}" title="${t('app.later')}">${icon('x')}</button>`;
    nudge.querySelector('[data-later]').addEventListener('click', () => hideNudge(true));
    document.body.appendChild(nudge);
  }
  try {   // count visits (one per browser session)
    if (!sessionStorage.getItem('sprout-visit')) { sessionStorage.setItem('sprout-visit', '1'); store('sprout-visits', String((+store('sprout-visits') || 0) + 1)); }
  } catch (err) { }
  I18N.onChange(() => { if (!sheet.hidden) open(); if (nudge && !nudge.hidden) { nudge.remove(); nudge = null; maybeNudge(); } });
  paint();
  setTimeout(maybeNudge, 20000);
  S.install = { open, standalone };
})();
