// The Share page: the link this copy of the site is opened on, a QR code with the leaf in the middle,
// WhatsApp, the phone's share sheet, a card to save (PNG) or print. Open without an account, so judges
// and visitors can scan it from the stand and open Sprout on their own phones.
// Inspired by the Share page of the team's Mansoorah project.
(function () {
  const { $, toast } = UI;
  const { t } = I18N;
  const LEAF = 'M12 21v-8M12 13C12 8 8.5 5.5 4 5.5 4 10 6.5 13 12 13zM12 15.5c0-4 3-6.5 8-6.5 0 4.2-2.8 6.5-8 6.5z';
  const SHORT = { 'saeed559.pythonanywhere.com': 'tinyurl.com/smartplantpot' };   // the short link printed on the poster
  const url = () => location.origin + '/';
  const green = '#0f3d27';

  function rr(g, x, y, w, h, r) {   // rounded rectangle path
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  // QR modules on a canvas context at (x, y), size s, with the leaf badge in the middle (level H keeps it readable).
  function paintQr(g, value, x, y, s) {
    const qr = qrcode(0, 'H'); qr.addData(value); qr.make();
    const n = qr.getModuleCount(), cell = s / n;
    g.fillStyle = green;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect(x + c * cell, y + r * cell, Math.ceil(cell), Math.ceil(cell));
    const b = s * 0.22, bx = x + (s - b) / 2, by = y + (s - b) / 2;
    g.fillStyle = '#fff'; rr(g, bx - s * 0.02, by - s * 0.02, b + s * 0.04, b + s * 0.04, b * 0.3); g.fill();
    const grad = g.createLinearGradient(bx, by, bx + b, by + b);
    grad.addColorStop(0, '#2fcf75'); grad.addColorStop(1, '#13804a');
    g.fillStyle = grad; rr(g, bx, by, b, b, b * 0.26); g.fill();
    g.save(); g.translate(bx + b * 0.18, by + b * 0.18); g.scale(b * 0.64 / 24, b * 0.64 / 24);
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(new Path2D(LEAF)); g.restore();
  }

  function drawPageQr() {
    if (typeof qrcode !== 'function') return;
    const c = $('#shareQr'), css = Math.min(240, c.parentElement.clientWidth - 24 || 240), dpr = Math.min(2, window.devicePixelRatio || 1);
    c.style.width = c.style.height = css + 'px';
    c.width = c.height = Math.round(css * dpr);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    const m = Math.round(c.width * 0.07);   // a wider white edge: phones read the code faster
    paintQr(g, url(), m, m, c.width - 2 * m);
  }

  // A 1080×1350 card for the poster, the stand or a phone's photos.
  async function cardPng() {
    const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), ar = I18N.lang() === 'ar';
    const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#0b2a1c'); bg.addColorStop(1, '#13804a');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    try { await document.fonts.ready; } catch (err) { }
    const font = ar ? "'IBM Plex Sans Arabic', 'Noto Sans Arabic', system-ui, sans-serif" : "'Inter', system-ui, sans-serif";
    // logo + name
    const lg = g.createLinearGradient(W / 2 - 60, 70, W / 2 + 60, 190); lg.addColorStop(0, '#2fcf75'); lg.addColorStop(1, '#0f9f5a');
    g.fillStyle = lg; rr(g, W / 2 - 60, 70, 120, 120, 34); g.fill();
    g.save(); g.translate(W / 2 - 40, 90); g.scale(80 / 24, 80 / 24); g.strokeStyle = '#fff'; g.lineWidth = 2; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(new Path2D(LEAF)); g.restore();
    g.textAlign = 'center'; g.direction = ar ? 'rtl' : 'ltr';
    g.fillStyle = '#fff'; g.font = `800 72px ${font}`; g.fillText('Sprout', W / 2, 278);
    g.fillStyle = '#bff3d4'; g.font = `600 38px ${font}`; g.fillText(t('sp.tag'), W / 2, 338);
    // QR on a white card
    const box = 700, bx = (W - box) / 2, by = 390;
    g.fillStyle = '#fff'; rr(g, bx, by, box, box, 48); g.fill();
    paintQr(g, url(), bx + 56, by + 56, box - 112);
    g.fillStyle = '#fff'; g.font = `700 42px ${font}`; g.fillText(t('sp.scan'), W / 2, by + box + 80);
    g.fillStyle = '#bff3d4'; g.font = `500 34px ${font}`; g.direction = 'ltr';
    g.fillText(SHORT[location.hostname] || location.host, W / 2, by + box + 140);
    g.fillStyle = 'rgba(255,255,255,.6)'; g.font = `500 28px ${font}`; g.fillText('Smart Plant Pot · D28', W / 2, H - 50);
    return new Promise(ok => c.toBlob(ok, 'image/png'));
  }

  function paint() {
    const u = url(), short = SHORT[location.hostname];
    $('#shareUrl').value = u;
    $('#shareHost').textContent = short || location.host;
    $('#shareShortRow').hidden = !short;
    if (short) $('#shareShort').textContent = short;
    $('#shareWa').href = 'https://wa.me/?text=' + encodeURIComponent(t('sp.wa') + ' ' + (short ? 'https://' + short : u));
    $('#shareNative').hidden = !navigator.share;
    drawPageQr();
  }

  $('#shareCopy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(url()); toast(t('share.copied'), url(), 'good', 'link'); }
    catch (err) { $('#shareUrl').select(); toast(url(), '', 'info', 'link'); }
  });
  $('#shareUrl').addEventListener('focus', e => e.target.select());
  $('#shareSave').addEventListener('click', async () => {
    const blob = await cardPng(); if (!blob) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'sprout-qr.png';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  $('#shareNative').addEventListener('click', async () => {
    try { await navigator.share({ title: 'Smart Plant Pot · Sprout', text: t('sp.wa'), url: url() }); } catch (err) { }
  });
  $('#sharePrint').addEventListener('click', () => window.print());

  document.addEventListener('sprout:page', e => { if (e.detail.page === 'share') paint(); });
  I18N.onChange(() => { if (document.body.dataset.page === 'share') paint(); });
  addEventListener('resize', () => { if (document.body.dataset.page === 'share') drawPageQr(); });
  // Opened straight from a link (…/#share): the page was shown before this file loaded.
  if (document.body.dataset.page === 'share') paint();
  addEventListener('load', () => { if (document.body.dataset.page === 'share') paint(); });
})();
