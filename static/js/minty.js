// Minty, the site's little guide (like VEX in the team's analog project): a leaf robot in the corner of every
// page. It blinks, its eyes follow the pointer, it listens while you type and thinks while it waits.
// Tap it to open Ask Minty (AI replies with a mood and the page element they are about), the missions and the news.
// Calm by design: it stays where it is and only moves when you ask (double-click an empty spot, or carry it).
// It naps when nobody moves, gets dizzy if you shake it or poke it too much, and says a word about each page.
// It can present the dashboard line by line (the dashboard's own text, not AI).
(function () {
  const { $, $$, esc, post, api, icon, toast } = UI;
  const { t } = I18N;
  const S = window.Sprout;
  if (!window.Mascot) return;

  // ---- settings kept in this browser -------------------------------------------------------
  const KEY = 'sprout-minty';
  let P = { size: 'normal', hidden: false, free: true, pos: null };
  try { P = Object.assign(P, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (err) { }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (err) { } };
  const reduced = () => document.documentElement.classList.contains('reduce-motion');
  const pick = (key, recent = []) => {
    const lines = t(key).split('|').filter(Boolean);
    const fresh = lines.filter(l => !recent.includes(l));
    const pool = fresh.length ? fresh : lines;
    return pool[Math.floor(Math.random() * pool.length)] || '';
  };
  const page = () => document.body.dataset.page || 'landing';

  // ---- the buddy ------------------------------------------------------------------------
  const root = document.createElement('div');
  root.className = 'mb';
  root.innerHTML = `
    <p class="mb-say" id="mbSay" hidden aria-live="polite"></p>
    <button type="button" class="mb-body" id="mbBody" aria-haspopup="dialog" aria-expanded="false" aria-controls="mbPanel"><span class="mb-zzz" aria-hidden="true">z<i>z</i><b>Z</b></span></button>`;
  document.body.appendChild(root);
  const showBtn = document.createElement('button');
  showBtn.type = 'button'; showBtn.className = 'mb-show'; showBtn.innerHTML = icon('leaf');
  document.body.appendChild(showBtn);
  const body = root.querySelector('#mbBody'), sayBox = root.querySelector('#mbSay');
  const minty = Mascot.create(body, { mood: 'happy', label: 'Minty' });
  document.body.classList.add('mb-on');

  let base = 'happy', moodTimer = null;
  function setMood(m, ms) {
    clearTimeout(moodTimer); moodTimer = null;
    minty.setMood(m);
    if (ms) moodTimer = setTimeout(() => { moodTimer = null; if (!napping) minty.setMood(base); }, ms);
  }
  const AI_MOOD = { happy: ['happy', 'love'], excited: ['love', 'dance'], worried: ['sad', null], thinking: ['think', null], unsure: ['dark', null] };

  function paintSettings() {
    root.dataset.size = P.size;
    root.hidden = P.hidden;
    showBtn.hidden = !P.hidden;
    showBtn.setAttribute('aria-label', t('mb.show'));
    body.setAttribute('aria-label', t('mb.open'));
    place();
  }
  const dims = () => ({ w: root.offsetWidth || 92, h: root.offsetHeight || 106 });
  function clampPos(x, y) {
    const { w, h } = dims();
    return { x: Math.min(innerWidth - w - 6, Math.max(6, x)), y: Math.min(innerHeight - h - 6, Math.max(60, y)) };
  }
  function place() {
    if (P.pos && P.free && !reduced()) {
      const p = clampPos(P.pos.x, P.pos.y);
      root.style.left = p.x + 'px'; root.style.top = p.y + 'px'; root.classList.add('free');
    } else {
      root.style.left = root.style.top = ''; root.classList.remove('free');
    }
  }
  addEventListener('resize', place);


  // ---- Minty's voice: a cheerful child of about 11, in Arabic and English --------------------------
  // As in the team's VEX project: the voice is Gemini's text to speech (the "Leda" voice, asked to read as a
  // young child) through /api/tts, played whole so it flows without breaks, and the words follow the sound as
  // it plays. Lines are cut only at the end of a sentence, and only when long. When the natural voice is not
  // available (no key, the free quota used up, no network) the browser's own voice speaks, tuned young.
  // With the voice button on, everything Minty says is spoken, on every page.
  const canSpeak = 'speechSynthesis' in window;
  let voiceOn = false, voices = [], speakId = 0, cpsSeen = {};
  try { voiceOn = localStorage.getItem('sprout-minty-voice') !== '0'; } catch (err) { voiceOn = true; }   // on unless turned off
  const speechLang = l => (l || I18N.lang()) === 'ar' ? 'ar-OM' : 'en-US';
  const loadVoices = () => { try { voices = speechSynthesis.getVoices() || []; } catch (err) { voices = []; } };
  if (canSpeak) { loadVoices(); try { speechSynthesis.addEventListener('voiceschanged', loadVoices); } catch (err) { speechSynthesis.onvoiceschanged = loadVoices; } }
  const CHILD = /\b(junior|child|kid|kids|boy|girl|ana|ana online|maisie|xiaoyou|xiaoshuang)\b/i;
  const MALE = /\b(male|man|david|mark|guy|james|george|daniel|alex|fred|tom|aaron|arthur|oliver|ryan|eric|christopher|andrew|brian|roger|thomas|rishi|reed|hamed|naayf|fahed|shakir|majed|maged|tarik|hamdan|bassel|omar|zayd|saleh|moaz|taim|abdullah)\b/i;
  const FEMALE = /\b(female|woman|zira|hazel|susan|samantha|victoria|karen|moira|tessa|fiona|aria|jenny|libby|sonia|hoda|salma|laila|zariyah|amina|mariam|fatima|sana|layla|nora|google)\b/i;
  const kindOf = v => !v ? 'none' : CHILD.test(v.name) ? 'child' : FEMALE.test(v.name) ? 'female' : MALE.test(v.name) ? 'male' : 'other';
  function pickVoice(lang) {
    const two = lang.slice(0, 2), list = voices.filter(v => v.lang && v.lang.toLowerCase().replace('_', '-').startsWith(two));
    // a child's voice first; then a female voice (closer to a child's when raised); then any
    const rank = { child: 6, female: 4, other: 3, male: 2 };
    // as in VEX: the natural (neural) voices sound far less robotic, so they come first within each kind
    const natural = v => (/natural|neural|premium|enhanced|online/i.test(v.name) ? 1.5 : 0);
    const score = v => rank[kindOf(v)] + natural(v) + (v.lang.toLowerCase().replace('_', '-') === lang.toLowerCase() ? .5 : 0);
    const v = list.sort((a, b) => score(b) - score(a))[0] || null;
    return { v, kind: kindOf(v) };
  }
  // how much to raise the pitch and speed for each kind of voice (pitch goes from 0 to 2; 1 is normal)
  const KID = { child: [1.1, 1.05], female: [1.75, 1.08], other: [1.8, 1.08], male: [2, 1.1], none: [1.75, 1.08] };   // VEX: 1.7
  const plain = text => String(text).replace(/[\u{1F300}-\u{1FAFF}\u{1F000}-\u{1F2FF}☀-➿️‍]/gu, '').replace(/\s+/g, ' ').trim();
  // One natural take per line sounds smooth, so a line is spoken whole. Only long answers are cut, and only at
  // the end of a sentence, into a few large pieces (never at commas).
  function splitSpeech(text, max) {
    max = max || 300;
    if (text.length <= max) return [text];
    const sentences = (text.match(/[^.!?؟…\n]+[.!?؟…]*\s*/g) || [text]).map(x => x.trim()).filter(Boolean);
    const out = [];
    let cur = '';
    sentences.forEach(x => { if (cur && (cur + ' ' + x).length > max) { out.push(cur); cur = x; } else cur = cur ? cur + ' ' + x : x; });
    if (cur) out.push(cur);
    return out;
  }
  // The pieces asked of the server. The website has one worker that answers one request at a time, and a
  // long piece takes seconds to make, so a long first piece is cut after its first sentence: Minty starts
  // talking sooner and the rest is made while it speaks.
  function speechPieces(text) {
    const p = splitSpeech(text);
    if (p[0].length <= 160) return p;
    const sentences = (p[0].match(/[^.!?؟…\n]+[.!?؟…]*\s*/g) || [p[0]]).map(x => x.trim()).filter(Boolean);
    let head = '', k = 0;
    while (k < sentences.length && head.length < 40) head = head ? head + ' ' + sentences[k++] : sentences[k++];   // a whole sentence or two
    const rest = sentences.slice(k).join(' ');
    if (!rest || head.length > 200) return p;
    return [head, rest, ...p.slice(1)];
  }
  const FIRST_WAIT = 6000;   // ms to wait for the natural voice before the browser's own voice speaks instead
  // ---- the natural voice: Gemini text to speech through /api/tts, kept per sentence for this visit ----
  let serverOk = null, audio = null, endNow = null;   // serverOk: null = not tried, false = not available now
  const clips = new Map(), blobs = new Map(), VOICE_V = 6;   // VOICE_V: bump when the clips change
  function serverClip(text, two) {
    const k = two + '|' + text;
    if (clips.has(k)) return clips.get(k);
    if (serverOk === false) return Promise.resolve(null);
    const pause = r => { serverOk = false; if (!r || r.status !== 503) setTimeout(() => { serverOk = null; }, 180000); clips.delete(k); return null; };
    const job = (async () => {
      const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 20000);
      try {
        const r = await fetch('/api/tts?v=' + VOICE_V + '&lang=' + two + '&text=' + encodeURIComponent(text), { signal: ctl.signal });
        if (!r.ok || !(r.headers.get('content-type') || '').includes('audio')) return pause(r);
        serverOk = true;
        const blob = await r.blob(), url = URL.createObjectURL(blob);
        blobs.set(url, blob);
        return url;
      } catch (err) { return pause(null); } finally { clearTimeout(tm); }
    })();
    clips.set(k, job);
    return job;
  }
  // ---- recorded lines: the tour, "Meet Minty" and the exhibition answers are recorded once with the same
  // voice (static/voice, made by tools/make_voice.py), so they play at once and work without internet (the
  // service worker keeps them). Any other line is made by /api/tts as before.
  let ready = null;
  const readyIndex = () => ready || (ready = fetch('/voice/index.json').then(r => (r.ok ? r.json() : {})).catch(() => { ready = null; return {}; }));
  readyIndex();
  function readyClip(clean, two) {
    return readyIndex().then(idx => {
      const f = idx[two + '|' + clean];
      if (!f) return null;
      const k = 'ready|' + f;
      if (clips.has(k)) return clips.get(k);
      const job = fetch('/voice/' + f).then(r => (r.ok ? r.blob() : null)).then(b => {
        if (!b) { clips.delete(k); return null; }
        const url = URL.createObjectURL(b); blobs.set(url, b); return url;
      }).catch(() => { clips.delete(k); return null; });
      clips.set(k, job);
      return job;
    });
  }
  function preloadVoice(text, l) {   // fetch a line's voice ahead of time (the next line of a presentation)
    const c = plain(text || ''), two = (l || I18N.lang()) === 'ar' ? 'ar' : 'en';
    if (c) readyClip(c, two).then(u => { if (!u && serverOk !== false) serverClip(speechPieces(c)[0], two); });   // only the first piece: one request at a time
  }
  // Web Audio: one audio output for the whole visit. An <audio> element opens and closes the sound output for
  // every line, and on some devices (Windows, Bluetooth) that leaves a small click or hiss at the end. Here the
  // output stays open, each line fades in over 15 ms and fades to silence over its last 60 ms, and a stop
  // fades out instead of cutting. A touch younger: played 7 % faster with the pitch following, as in VEX.
  const RATE = 1.07;
  let actx = null;
  // iPhone and iPad: Web Audio counts as "ambient" sound, which the silent switch mutes; as "playback" it plays
  // like a video, also on silent (Safari 16.4+, the Audio Session API).
  const playbackSession = () => { try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (err) { } };
  playbackSession();
  const audioCtx = () => {
    if (!actx) { const C = window.AudioContext || window.webkitAudioContext; if (C) try { actx = new C(); } catch (err) { actx = null; } }
    return actx;
  };
  // Browsers (Safari above all) start sound only from a tap, but Minty's voice comes a moment after it, once the
  // clip has loaded. So the first tap anywhere unlocks the sound: it starts the audio output with a silent
  // sample and gives the browser's own voice a silent word; after that, Minty can speak whenever it needs to.
  let unlocked = false;
  function unlockSound() {
    playbackSession();
    const c = audioCtx();
    if (c) {
      if (c.state !== 'running') c.resume().catch(() => { });   // 'suspended', or 'interrupted' on iOS after a call
      if (!unlocked) { try { const b = c.createBuffer(1, 1, 22050), src = c.createBufferSource(); src.buffer = b; src.connect(c.destination); src.start(0); } catch (err) { } }
    }
    if (!unlocked && canSpeak) { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (err) { } }
    unlocked = true;
  }
  ['pointerdown', 'touchend', 'click', 'keydown'].forEach(ev => addEventListener(ev, unlockSound, { passive: true, capture: true }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) unlocked = false; });   // iOS may suspend it in the background
  const decoded = new Map();
  async function playClip(url, id, onFrac) {   // resolves true when played to the end (or stopped), false when it could not play
    if (id !== speakId) return true;
    const c = audioCtx(), blob = blobs.get(url);
    if (c && blob) {
      try {
        if (c.state !== 'running') await Promise.race([c.resume(), wait(800)]);
        if (c.state === 'running') {
          let buf = decoded.get(url);
          if (!buf) {
            const bytes = await blob.arrayBuffer();
            buf = await new Promise((ok, no) => { const p = c.decodeAudioData(bytes, ok, no); if (p && p.catch) p.catch(no); });
            decoded.set(url, buf);
          }
          if (id !== speakId) return true;
          return await playBuffer(c, buf, onFrac);
        }
      } catch (err) { /* fall back to the <audio> element */ }
    }
    return playElement(url, id, onFrac);
  }
  function playBuffer(c, buf, onFrac) {
    return new Promise(res => {
      const src = c.createBufferSource(), gain = c.createGain();
      src.buffer = buf; src.playbackRate.value = RATE;
      src.connect(gain); gain.connect(c.destination);
      const t0 = c.currentTime + .03, dur = buf.duration / RATE, end = t0 + dur;
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(1, t0 + .015);
      gain.gain.setValueAtTime(1, Math.max(t0 + .02, end - .06));
      gain.gain.linearRampToValueAtTime(0, end);
      let raf = 0, over = false;
      const done = ok => { if (over) return; over = true; cancelAnimationFrame(raf); if (endNow === stop) endNow = null; res(ok); };
      const stop = () => {   // fade out quickly instead of cutting the wave
        const now = c.currentTime;
        try { gain.gain.cancelScheduledValues(now); gain.gain.setValueAtTime(gain.gain.value, now); gain.gain.linearRampToValueAtTime(0, now + .05); src.stop(now + .06); } catch (err) { }
        done(true);
      };
      const tick = () => { onFrac(Math.min(1, Math.max(0, (c.currentTime - t0) / dur))); raf = requestAnimationFrame(tick); };
      endNow = stop;
      src.onended = () => { onFrac(1); setTimeout(() => { try { src.disconnect(); gain.disconnect(); } catch (err) { } }, 50); done(true); };
      src.start(t0);
      src.stop(end + .02);   // the gain is already at zero here
      tick();
    });
  }
  function playElement(url, id, onFrac) {
    return new Promise(res => {
      if (id !== speakId) return res(true);
      const a = audio = new Audio(url);
      a.preservesPitch = false; a.mozPreservesPitch = false; a.webkitPreservesPitch = false; a.playbackRate = RATE;
      let raf = 0, over = false;
      const end = ok => { if (over) return; over = true; cancelAnimationFrame(raf); if (endNow === stop) endNow = null; res(ok); };
      const stop = () => { a.pause(); end(true); };
      const tick = () => {
        if (a.duration > 0 && isFinite(a.duration)) {
          onFrac(Math.min(1, a.currentTime / a.duration));
          const left = a.duration - a.currentTime;   // fade the last 80 ms
          a.volume = left < .08 ? Math.max(0, left / .08) : 1;
        }
        raf = requestAnimationFrame(tick);
      };
      endNow = stop;
      a.onplaying = () => { cancelAnimationFrame(raf); tick(); };
      a.onended = () => { onFrac(1); end(true); };
      a.onerror = () => end(false);
      a.play().catch(() => end(false));
    });
  }
  function stopSound() {
    if (audio) { try { audio.pause(); } catch (err) { } audio = null; }
    if (endNow) { const f = endNow; endNow = null; f(); }
    if (canSpeak) try { speechSynthesis.cancel(); } catch (err) { }
  }
  // Speak text and report how much of it has been said (0..1). Resolves true when it was spoken (or stopped),
  // false when nothing could speak it (the caller then types it out).
  async function speakSync(text, l, onShare) {
    const id = ++speakId, two = (l || I18N.lang()) === 'ar' ? 'ar' : 'en', clean = plain(text);
    stopSound();
    if (!clean) return false;
    const pieces = splitSpeech(clean), total = pieces.reduce((n, x) => n + x.length, 0);
    const report = n => { if (id === speakId && onShare) onShare(Math.min(1, n / total)); };
    const rec = await readyClip(clean, two);   // a recorded line: no waiting
    if (id !== speakId) return true;
    if (rec) {
      root.classList.add('talking');
      const ok = await playClip(rec, id, f => report(f * total));
      if (id === speakId) root.classList.remove('talking');
      if (ok || id !== speakId) { report(total); return true; }
    }
    if (serverOk !== false) {
      // One request at a time (the site's single worker would otherwise be busy with voices while pages and
      // history wait): the next piece is asked for while the current one plays.
      const sp = speechPieces(clean);
      const first = await Promise.race([serverClip(sp[0], two), wait(FIRST_WAIT).then(() => null)]);
      if (id !== speakId) return true;
      if (first) {
        root.classList.add('talking');
        let base = 0, ok = true;
        for (let i = 0; i < sp.length && ok && id === speakId; i++) {
          const u = i ? await serverClip(sp[i], two) : first, b = base;
          if (u && i + 1 < sp.length) serverClip(sp[i + 1], two);   // made while this piece plays
          ok = !!u && await playClip(u, id, f => report(b + f * sp[i].length));
          if (ok) base += sp[i].length;
        }
        if (id === speakId) root.classList.remove('talking');
        if (ok || id !== speakId) { report(total); return true; }
        if (base > 0) return false;   // it stopped half way: the rest is typed
      }
    }
    if (id !== speakId) return true;
    return browserSync(clean, two, onShare);
  }
  // The browser's own voice, tuned young (the fallback). Resolves true when it was spoken,
  // false when the browser could not speak (no voice, or no tap on the page yet).
  function browserSync(text, l, onShare) {
    if (!canSpeak) return Promise.resolve(false);
    const id = ++speakId, lang = speechLang(l), clean = plain(text);
    if (!clean) return Promise.resolve(false);
    try { speechSynthesis.cancel(); } catch (err) { }
    const pv = pickVoice(lang), [pitch, r0] = KID[pv.kind], rate = lang.startsWith('ar') ? r0 - .04 : r0;
    // no voice for this language on the device (often Arabic): show the words rather than read them in a
    // wrong voice and accent
    if (!pv.v) { speakId++; return Promise.resolve(false); }
    const parts = splitSpeech(clean), total = clean.length;
    let base = 0, started = false;
    const report = n => { if (id === speakId && onShare) onShare(Math.min(1, n / total)); };
    return new Promise(done => {
      const keep = [];
      const finish = ok => { if (id === speakId) root.classList.remove('talking'); done(ok); };
      const startGuard = setTimeout(() => { if (!started && id === speakId) { try { speechSynthesis.cancel(); } catch (err) { } speakId++; finish(false); } }, 2500);
      const sayPart = k => {
        if (id !== speakId) return finish(true);
        if (k >= parts.length) { report(total); return finish(true); }
        const part = parts[k], u = new SpeechSynthesisUtterance(part);
        keep.push(u);
        u.lang = lang; u.pitch = pitch; u.rate = rate;
        try { if (pv.v) u.voice = pv.v; } catch (err) { }
        let t0 = 0, timer = null, bounds = false;
        const cps = (cpsSeen[lang] || (lang.startsWith('ar') ? 12.5 : 14.5)) * rate;
        u.onstart = () => {
          started = true; clearTimeout(startGuard); t0 = performance.now();
          if (id === speakId) root.classList.add('talking');
          timer = setInterval(() => { if (!bounds) report(base + Math.min(part.length, (performance.now() - t0) / 1000 * cps)); }, 60);
        };
        u.onboundary = e => {
          if (e.name && e.name !== 'word') return;
          bounds = true;
          const rest = part.slice(e.charIndex), m = rest.match(/^\S+/);
          report(base + e.charIndex + (e.charLength || (m ? m[0].length : 1)));
        };
        u.onend = () => {
          clearInterval(timer);
          const secs = (performance.now() - t0) / 1000;
          if (secs > .6 && part.length > 12) cpsSeen[lang] = (part.length / secs) / rate;   // learn this voice's pace
          base += part.length + 1; report(base); sayPart(k + 1);
        };
        u.onerror = e => { clearInterval(timer); clearTimeout(startGuard); finish(started || e.error === 'interrupted' || e.error === 'canceled'); };
        try { speechSynthesis.speak(u); } catch (err) { clearTimeout(startGuard); finish(false); }
      };
      sayPart(0);
    });
  }
  const shutUp = () => { speakId++; stopSound(); root.classList.remove('talking'); };
  // how much of the original text (with its emoji) to show for a share of the spoken words
  const upto = (text, share) => { if (share >= 1) return text; let n = Math.round(text.length * share); const sp = text.indexOf(' ', n); return text.slice(0, sp < 0 ? text.length : sp); };
  // ---- speech bubble, typed out (and spoken, with the voice on) ----------------------------------
  let sayTimer = null, typeTimer = null, chatSpeaking = false;
  function say(text, ms, opts) {
    if (!text || P.hidden) return Promise.resolve();
    const o = opts || {};
    clearTimeout(sayTimer); clearInterval(typeTimer);
    sayBox.hidden = false; sayBox.classList.remove('pop'); void sayBox.offsetWidth; sayBox.classList.add('pop');
    sayBox.classList.toggle('left', root.getBoundingClientRect().left > innerWidth / 2);
    const hideLater = d => { if (ms !== 60000) sayTimer = setTimeout(() => { sayBox.hidden = true; }, d); };
    const typeOut = () => new Promise(done => {
      if (reduced()) { sayBox.textContent = text; hideLater(ms || Math.max(3800, 2200 + text.length * 55)); return done(); }
      let i = 0; sayBox.textContent = '';
      typeTimer = setInterval(() => { i += 2; sayBox.textContent = text.slice(0, i); if (i >= text.length) { clearInterval(typeTimer); done(); } }, 22);
      hideLater(ms || Math.max(3800, 2200 + text.length * 55));
    });
    if ((voiceOn || o.voice) && !chatSpeaking && unlocked) {   // before the first tap the browser would not let it speak
      sayBox.textContent = '…';
      return speakSync(text, o.lang, share => { sayBox.textContent = upto(text, share); }).then(ok => {
        if (!ok) return typeOut();
        sayBox.textContent = text; hideLater(1800); return true;
      });
    }
    return typeOut();
  }
  const hush = () => { clearTimeout(sayTimer); clearInterval(typeTimer); sayBox.hidden = true; if (!chatSpeaking) shutUp(); };

  // ---- eyes follow the pointer; activity, naps --------------------------------------------
  let last = Date.now(), napping = false;
  function wake() {
    last = Date.now();
    if (!napping) return;
    napping = false; root.classList.remove('nap');
    setMood(base);
    say(pick('mb.wake'), 2600);
  }
  addEventListener('pointermove', e => {
    wake();
    if (e.pointerType !== 'mouse' || reduced()) return;
    const r = body.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), d = Math.hypot(dx, dy) || 1;
    minty.el.style.setProperty('--lx', (dx / d * Math.min(3, d / 60)).toFixed(2) + 'px');
    minty.el.style.setProperty('--ly', (dy / d * Math.min(2.5, d / 60)).toFixed(2) + 'px');
  }, { passive: true });
  ['keydown', 'scroll', 'touchstart'].forEach(ev => addEventListener(ev, wake, { passive: true }));
  setInterval(() => {
    if (napping || panelOpen() || presenting || dragging || document.hidden) return;
    if (Date.now() - last > 35000) {
      napping = true; root.classList.add('nap'); hush();
      minty.setMood('sleeping');
    }
  }, 2000);

  // ---- carry it, poke it, shake it ---------------------------------------------------------
  let dragging = false, down = null, pokes = [], shakes = [], lastVx = 0, justDragged = false;
  function dizzy() {
    root.classList.add('dizzy'); setMood('dizzy', 2600);
    say(pick('mb.dizzy'), 2600);
    setTimeout(() => root.classList.remove('dizzy'), 2600);
  }
  body.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const r = root.getBoundingClientRect();
    down = { x: e.clientX, y: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top, px: e.clientX, t: Date.now() };
    shakes = []; lastVx = 0;
  });
  addEventListener('pointermove', e => {
    if (!down) return;
    if (!dragging && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 && P.free && !reduced()) {
      dragging = true; root.classList.add('drag', 'free'); hush();
      try { body.setPointerCapture(e.pointerId); } catch (err) { }
      setMood('wow');
      say(pick('mb.carry'), 2000);
    }
    if (!dragging) return;
    const p = clampPos(e.clientX - down.ox, e.clientY - down.oy);
    root.style.left = p.x + 'px'; root.style.top = p.y + 'px';
    const vx = e.clientX - down.px; down.px = e.clientX;
    if (Math.abs(vx) > 10 && Math.sign(vx) !== Math.sign(lastVx)) { shakes.push(Date.now()); lastVx = vx; }
    shakes = shakes.filter(s => Date.now() - s < 900);
    if (shakes.length >= 6) { shakes = []; dizzy(); }
  });
  addEventListener('pointerup', () => {
    if (!down) return;
    if (dragging) {
      const r = root.getBoundingClientRect();
      P.pos = { x: r.left, y: r.top }; save();
      dragging = false; root.classList.remove('drag');
      justDragged = true; setTimeout(() => { justDragged = false; }, 50);
      if (!root.classList.contains('dizzy')) setMood(base);
    }
    down = null;
  });
  body.addEventListener('click', () => {
    if (justDragged) return;
    wake();
    const now = Date.now();
    pokes = pokes.filter(p => now - p < 3000).concat(now);
    if (pokes.length >= 5) { pokes = []; closePanel(); dizzy(); return; }
    if (presenting) { stopPresent(); return; }
    togglePanel();
  });

  // Double-click (or double-tap) an empty spot of the page: Minty goes there and stays.
  const BUSY = 'a, button, input, textarea, select, label, summary, canvas, svg, img, video, [contenteditable], .mb, .mb-panel, .modal, .chat-panel, .card';
  function emptySpot(el) {
    if (!el || el.closest(BUSY)) return false;
    return ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
  }
  function goTo(x, y) {
    if (!P.free || reduced() || P.hidden) return;
    const { w, h } = dims(), p = clampPos(x - w / 2, y - h / 2);
    root.classList.add('free', 'fly');
    root.style.left = p.x + 'px'; root.style.top = p.y + 'px';
    P.pos = p; save();
    setTimeout(() => root.classList.remove('fly'), 700);
    minty.react('hello');
    say(pick('mb.landed'), 2600);
  }
  addEventListener('dblclick', e => {
    if (!emptySpot(e.target)) return;
    const sel = getSelection(); if (sel) sel.removeAllRanges();
    goTo(e.clientX, e.clientY);
  });
  let lastTap = null;
  addEventListener('pointerup', e => {
    if (e.pointerType !== 'touch') return;
    const now = Date.now();
    if (lastTap && now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30 && emptySpot(e.target)) { goTo(e.clientX, e.clientY); lastTap = null; return; }
    lastTap = { t: now, x: e.clientX, y: e.clientY };
  });

  // ---- what Minty can point at on each page -------------------------------------------------
  const MARK = {
    landing: { intro: '#mintyIntro', demo: '.land-demo', how: '.how3', features: '#featGrid', team: '#landTeam', start: '.land-cta', play: '.qx-play-btn' },
    dashboard: { weather: '#weatherCard', scene: '#scene', health: '#ringBox', oled: '#oledBtn', headline: '#headline', 'sensor-soil': '#s-soil', 'sensor-temp': '#s-temp',
      'sensor-light': '#s-light', 'sensor-humidity': '#s-humidity', watered: '#factWater', today: '#todayCard', challenge: '#challengeCard', why: '#whyBtn' },
    history: { inspect: '#inspectCard', charts: '#charts', range: '#rangeSeg', compare: '#compareCard', calendar: '#calendar', csv: '#csvBtn' },
    plant: { name: '#nameForm', badges: '#badges', care: '#care', diary: '#diaryForm', accessories: '#accs', stickers: '#stickers' },
    explore: { hero: '#qxMinty', level: '#qxLevel', missions: '#qxPath', oman: '#qxOman', honour: '#qxHonour', code: '#gardenCode' },
    forest: { map: '#forestMap', count: '.forest-count', regions: '#forestRegions' }, map: { map: '#omanMap', info: '#mapInfo', calendar: '#seasonCal' },
    water: { falaj: '#falajSvg', saved: '#waterSaved' }, palm: { cards: '#palmCards', quiz: '#palmQuiz' }, photo: { lab: '#photoSvg', sliders: '#photoSliders' },
    lightmeter: { camera: '.lm-cam', result: '.lm-result' }, identify: { photo: '.id-pick', result: '#idResult' },
    about: { faces: '#faceCards', flow: '#flow' },
    lab: { presets: '#labPresets', faces: '#labFaces', oled: '#labOled', goal: '#labGoal', sliders: '#labSliders' },
    quiz: { question: '#qsBubble', answers: '#qsOpts', hint: '#qsHelp' },
    help: { search: '#helpSearch', faq: '#faq', support: '#supportCard' },
    settings: { alerts: '#alertsForm', profile: '#profileForm' },
    glossary: { cards: '#glossary' }, story: { story: '#story', wiring: '#wiring' }, oman: { plants: '#omanPlants' }, defense: { deck: '#defDeck' },
  };
  function targets() {
    const m = MARK[page()] || {};
    return Object.keys(m).filter(k => { const el = document.querySelector(m[k]); return el && el.offsetParent !== null; });
  }
  function pointAt(id, quiet) {   // quiet: scroll to it only (the guide's spotlight shows it)
    const sel = (MARK[page()] || {})[id], el = sel && document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.top < topLimit() || r.bottom > innerHeight - (innerWidth <= 600 ? 190 : 20)) el.scrollIntoView({ block: r.height > innerHeight * .6 ? 'start' : 'center', behavior: reduced() ? 'auto' : 'smooth' });
    $$('.mb-glow').forEach(n => n.classList.remove('mb-glow'));
    if (quiet && !reduced()) return el;
    el.classList.add('mb-glow');
    setTimeout(() => el.classList.remove('mb-glow'), 4500);
    return el;
  }

  // ---- Minty as a guide ------------------------------------------------------------------------------
  // While presenting, Minty goes next to what it explains: to a part close by it glides, otherwise it vanishes
  // in a little puff of leaf mist and appears beside the next part. Once it has landed it raises the hand on
  // that side to point, and only then speaks. It stays where it is between lines and between the tour's stops
  // (no flying back and forth); it goes home to its corner, the same way, only when the presentation (or the
  // whole tour) ends. A spotlight dims the page around the part being explained. With reduced motion there is
  // no movement: the spotlight only.
  let guideEl = null, guideRaf = 0, guided = false, moving = false;
  const spot = document.createElement('div');
  spot.className = 'mb-spot'; spot.hidden = true; spot.setAttribute('aria-hidden', 'true');
  document.body.appendChild(spot);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const topLimit = () => (document.body.classList.contains('touring') ? (innerWidth <= 600 ? 118 : 132) : 70);   // below the tour bar
  function placeSpot() {
    if (!guideEl || !guideEl.isConnected) { spot.hidden = true; return; }
    const r = guideEl.getBoundingClientRect(), pad = 10;
    Object.assign(spot.style, { left: (r.left - pad) + 'px', top: (r.top - pad) + 'px', width: (r.width + pad * 2) + 'px', height: (r.height + pad * 2) + 'px' });
    spot.hidden = false;
  }
  function spotFor(el) {   // the spotlight on this element (the green outline is not needed with it)
    guideEl = el;
    spot.classList.toggle('on', !!el);
    placeSpot();
  }
  const narrow = () => innerWidth <= 600;
  function guideSpot() {   // where Minty stands for guideEl, and which hand points
    const r = guideEl.getBoundingClientRect(), { w, h } = dims(), gap = 14, lim = topLimit();
    // On a phone there is no room beside the content: Minty stays in its corner and points up at the
    // spotlit part (it never stands on the text).
    if (narrow()) { const home = clampPos(innerWidth - w - 10, innerHeight - h - 14); return { x: home.x, y: home.y, dir: 'up' }; }
    const top = Math.max(r.top, lim), bottom = Math.min(r.bottom, innerHeight - 10);
    const midY = (top + Math.min(bottom, top + 240)) / 2 - h / 2;
    let x, y, dir;
    if (innerWidth > 600 && innerWidth - r.right >= w + gap * 2) { x = r.right + gap; y = midY; dir = 'left'; }   // room on the right: point left
    else if (innerWidth > 600 && r.left >= w + gap * 2) { x = r.left - w - gap; y = midY; dir = 'right'; }        // room on the left: point right
    else if (top - h - gap > lim) { x = r.left + r.width * .62 - w / 2; y = top - h - 4; dir = 'down'; }          // above it: point down
    else if (innerHeight - Math.min(r.bottom, innerHeight) > h + gap) { x = r.left + r.width * .62 - w / 2; y = r.bottom + gap; dir = 'up'; }   // below it: point up
    else { x = r.right - w - 8; y = top + 8; dir = 'left'; }                                                        // tuck into its corner
    const p = clampPos(x, y);
    return { x: p.x, y: Math.max(p.y, lim), dir };
  }
  function puff(x, y) {   // a little burst of leaf mist where Minty vanishes or appears
    const box = document.createElement('div');
    box.className = 'mb-puff'; box.style.left = x + 'px'; box.style.top = y + 'px';
    let html = '<i class="mist"></i>';
    for (let k = 0; k < 9; k++) {
      const a = k / 9 * 6.283 + Math.random() * .5, d = 26 + Math.random() * 22;
      html += `<b style="--dx:${(Math.cos(a) * d).toFixed(1)}px;--dy:${(Math.sin(a) * d * .8).toFixed(1)}px;--r:${Math.round(Math.random() * 360)}deg;--d:${(Math.random() * 90).toFixed(0)}ms"></b>`;
    }
    box.innerHTML = html;
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 900);
  }
  function setPos(x, y, dir) {
    root.classList.add('free');
    root.style.left = x + 'px'; root.style.top = y + 'px';
    sayBox.classList.toggle('left', x + dims().w / 2 > innerWidth / 2);
    root.classList.toggle('say-below', y < 190);
    if (dir) root.dataset.point = dir;
  }
  // Go next to el; resolves once Minty has landed (so the line starts after the movement, never during it).
  async function guideTo(el) {
    if (!el || P.hidden) return;
    spotFor(el);
    if (reduced()) return;
    root.classList.add('guide');
    const to = guideSpot(), from = root.getBoundingClientRect();
    const dist = Math.hypot(to.x - from.left, to.y - from.top);
    if (dist < 6 && root.dataset.point) { root.dataset.point = to.dir; return; }
    moving = true;
    sayBox.hidden = true; delete root.dataset.point;
    const { w, h } = dims();
    if (dist < 260 && root.classList.contains('free')) {   // close by: a short, smooth glide
      root.classList.add('glide');
      setPos(to.x, to.y);
      await wait(520);
      root.classList.remove('glide');
    } else {   // further: vanish in a puff of leaf mist and appear beside the next part
      root.classList.add('poof-out');
      puff(from.left + w / 2, from.top + h * .55);
      await wait(260);
      root.classList.remove('poof-out'); root.classList.add('poof-hide');
      setPos(to.x, to.y);
      await wait(120);
      puff(to.x + w / 2, to.y + h * .55);
      root.classList.remove('poof-hide'); root.classList.add('poof-in');
      await wait(380);
      root.classList.remove('poof-in');
    }
    moving = false;
    if (guideEl === el) setPos(to.x, to.y, to.dir);   // landed: raise the hand
    await wait(180);
  }
  function positionGuide() {   // follow the element while the page scrolls (no animation)
    if (!guideEl || moving) return;
    placeSpot();
    if (!root.classList.contains('guide')) return;
    const to = guideSpot();
    setPos(to.x, to.y, to.dir);
  }
  // Back to the corner (the same puff), when the presentation or the whole tour is over.
  async function endGuide() {
    spotFor(null); spot.hidden = true;
    if (!root.classList.contains('guide')) return;
    if (narrow() || reduced()) { delete root.dataset.point; root.classList.remove('guide', 'say-below'); place(); return; }   // already home
    const { w, h } = dims(), from = root.getBoundingClientRect();
    delete root.dataset.point; sayBox.hidden = true;
    if (!reduced()) {
      root.classList.add('poof-out'); puff(from.left + w / 2, from.top + h * .55);
      await wait(260);
      root.classList.remove('poof-out'); root.classList.add('poof-hide');
    }
    root.classList.remove('guide', 'say-below');
    place();
    if (!reduced()) {
      await wait(120);
      const r = root.getBoundingClientRect();
      puff(r.left + w / 2, r.top + h * .55);
      root.classList.remove('poof-hide'); root.classList.add('poof-in');
      await wait(380);
      root.classList.remove('poof-in');
      minty.react('hello');   // a wave, back home
    }
  }
  // The judges' tour keeps Minty out as a guide from the first stop to the last.
  function setGuided(on) { guided = on; if (!on && !presenting) endGuide(); }
  addEventListener('scroll', () => { if (guideEl && !guideRaf) guideRaf = requestAnimationFrame(() => { guideRaf = 0; positionGuide(); }); }, { passive: true });
  addEventListener('resize', () => { if (guideEl) positionGuide(); });
  // Small facts from the page for context (never sensor readings: the server has those).
  // today's and tomorrow's weather in the visitor's city (Open-Meteo, fetched by the browser), for advice
  async function weatherNow() {
    if (!S.oman || !S.oman.weatherFor) return null;
    const id = S.oman.city();
    const w = await Promise.race([S.oman.weatherFor(id), new Promise(r => setTimeout(() => r(null), 1500))]);
    if (!w) return null;
    const city = t('map.r.' + id + '.city');
    return `${city}: now ${Math.round(w.now)} C, humidity ${Math.round(w.hum)} %, today max ${Math.round(w.max)} C, rain ${w.rain} mm` +
      (w.max2 != null ? `; tomorrow max ${Math.round(w.max2)} C, rain ${w.rain2} mm` : '');
  }
  function pageInfo() {
    const p = page(), info = { title: document.title.slice(0, 120) };
    if (p === 'quiz' && $('#qsQ')) info.quiz_question = $('#qsQ').textContent;
    if (p === 'lab') ['soil', 'temp', 'humidity', 'hour'].forEach(k => { const el = document.getElementById('lab-' + k); if (el) info['lab_' + k] = +(+el.value).toFixed(1); });
    if (p === 'lab' && $('#labHead')) info.lab_result = $('#labHead').textContent;
    if (window.Quest) { const L = Quest.level(); info.visitor_level = L.key; info.visitor_xp = L.xp; }
    return info;
  }

  // ---- the panel: Ask Minty, missions, news ---------------------------------------------------
  const panel = document.createElement('div');
  panel.className = 'mb-panel card';
  panel.id = 'mbPanel';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.innerHTML = `
    <div class="mb-head"><div class="mb-head-minty" id="mbHeadMinty"></div>
      <div class="mb-title"><b>${esc(t('mb.name'))}</b><small id="mbSub"></small></div>
      <button type="button" class="icon-btn small" id="mbLevel">${icon('chat')}</button>
      <button type="button" class="icon-btn small" id="mbVoice" aria-pressed="false">${icon('speakerOff')}</button>
      <button type="button" class="icon-btn small" id="mbSize"></button>
      <button type="button" class="icon-btn small" id="mbFree" aria-pressed="true">${icon('move')}</button>
      <button type="button" class="icon-btn small" id="mbHide">${icon('eyeOff')}</button>
      <button type="button" class="icon-btn small" id="mbClose">${icon('x')}</button></div>
    <div class="seg mb-tabs" role="tablist">
      <button type="button" role="tab" data-tab="ask"></button><button type="button" role="tab" data-tab="missions"></button><button type="button" role="tab" data-tab="news"></button></div>
    <div class="mb-tab" data-tab="ask">
      <div role="log" aria-live="polite" class="mb-log-wrap"><ol class="mb-log" id="mbLog"></ol></div>
      <div class="chips mb-chips" id="mbChips"></div>
      <form class="chat-form mb-form" id="mbForm"><button type="button" class="icon-btn talk" id="mbTalk" hidden aria-pressed="false">${icon('headphones')}</button><button type="button" class="icon-btn mic" id="mbMic" hidden>${icon('mic')}</button><button type="button" class="icon-btn photo" id="mbPhoto" hidden>${icon('camera')}</button><input type="file" id="mbPhotoIn" accept="image/*" capture="environment" hidden><textarea id="mbIn" rows="1" maxlength="500"></textarea>
        <button type="submit" class="icon-btn send" id="mbSend">${icon('send')}</button></form>
      <p class="caption mb-foot"><span id="mbFoot"></span> <button type="button" class="link-btn" id="mbForget" hidden></button></p>
    </div>
    <div class="mb-tab" data-tab="missions" hidden><div id="mbMissions"></div></div>
    <div class="mb-tab" data-tab="news" hidden><ul class="mb-news" id="mbNews"></ul></div>`;
  document.body.appendChild(panel);
  const headMinty = Mascot.create(panel.querySelector('#mbHeadMinty'), { mood: 'happy' });
  const log = panel.querySelector('#mbLog'), input = panel.querySelector('#mbIn');
  let tab = 'ask', status = { enabled: false };
  const panelOpen = () => !panel.hidden;

  function paintPanel() {
    panel.setAttribute('aria-label', t('mb.name'));
    panel.querySelector('#mbSub').textContent = status.enabled ? t('mb.aiOn') : t('mb.basic');
    const b = (id, label) => { const el = panel.querySelector(id); el.setAttribute('aria-label', label); el.title = label; };
    b('#mbSize', t(P.size === 'small' ? 'mb.bigger' : 'mb.smaller')); panel.querySelector('#mbSize').innerHTML = icon(P.size === 'small' ? 'zoomIn' : 'zoomOut');
    b('#mbFree', t('mb.free')); panel.querySelector('#mbFree').setAttribute('aria-pressed', P.free); panel.querySelector('#mbFree').classList.toggle('on', P.free);
    b('#mbHide', t('mb.hide')); b('#mbClose', t('common.close')); b('#mbMic', t('chat.mic'));
    b('#mbLevel', t('mb.level.' + (level || 'normal'))); panel.querySelector('#mbLevel').innerHTML = icon({ kid: 'smile', expert: 'cap' }[level] || 'chat');
    panel.querySelector('#mbLevel').classList.toggle('on', !!level);
    b('#mbTalk', t(talkOn ? 'mb.talkStop' : 'mb.talk')); panel.querySelector('#mbTalk').classList.toggle('on', talkOn); panel.querySelector('#mbTalk').setAttribute('aria-pressed', talkOn);
    b('#mbVoice', t(voiceOn ? 'mb.voiceOff' : 'mb.voiceOn')); panel.querySelector('#mbVoice').innerHTML = icon(voiceOn ? 'speaker' : 'speakerOff');
    panel.querySelector('#mbVoice').setAttribute('aria-pressed', voiceOn); panel.querySelector('#mbVoice').classList.toggle('on', voiceOn);
    panel.querySelector('#mbVoice').hidden = !canSpeak;
    panel.querySelectorAll('.mb-tabs [data-tab]').forEach(x => { x.textContent = t('mb.tab.' + x.dataset.tab); x.classList.toggle('on', x.dataset.tab === tab); x.setAttribute('aria-selected', x.dataset.tab === tab); });
    panel.querySelectorAll('.mb-tab').forEach(x => { x.hidden = x.dataset.tab !== tab; });
    input.placeholder = t('mb.ph'); input.setAttribute('aria-label', t('mb.ph'));
    panel.querySelector('#mbSend').setAttribute('aria-label', t('chat.send'));
    panel.querySelector('#mbFoot').textContent = t('mb.foot');
    const fg = panel.querySelector('#mbForget'); fg.hidden = !S.user; fg.textContent = t('mb.forget');
    const ph = panel.querySelector('#mbPhoto'); ph.hidden = !(S.user && status.enabled); ph.setAttribute('aria-label', t('mb.photo')); ph.title = t('mb.photo');
    const chips = (t('mb.chips.' + page()) !== 'mb.chips.' + page() ? t('mb.chips.' + page()) : t('mb.chips.default')).split('|');
    panel.querySelector('#mbChips').innerHTML = chips.map(c => `<button type="button" class="chip-btn">${esc(c)}</button>`).join('')
      + `<button type="button" class="chip-btn faq-chip" data-faq>${icon('list')} ${esc(t('ex.title'))}</button>`;
    if (tab === 'missions') paintMissions();
    if (tab === 'news') paintNews();
  }
  function openPanel(t0) {
    if (P.hidden) return;
    if (t0) tab = t0;
    hush();
    panel.hidden = false; body.setAttribute('aria-expanded', 'true');
    root.classList.add('open'); document.body.classList.add('mb-panel-open');
    paintPanel(); restoreLog();
    headMinty.react('hello');
    if (tab === 'ask') setTimeout(() => input.focus(), 40);
  }
  function closePanel() {
    panel.hidden = true; body.setAttribute('aria-expanded', 'false');
    root.classList.remove('open', 'listen'); document.body.classList.remove('mb-panel-open');
  }
  const togglePanel = () => (panelOpen() ? closePanel() : openPanel());
  panel.querySelector('#mbClose').addEventListener('click', () => { closePanel(); body.focus(); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (presenting) stopPresent();
    else if (panelOpen()) { closePanel(); body.focus(); }
  });
  panel.querySelector('.mb-tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; paintPanel(); } });
  panel.querySelector('#mbSize').addEventListener('click', () => { P.size = P.size === 'small' ? 'normal' : 'small'; save(); paintSettings(); paintPanel(); });
  panel.querySelector('#mbFree').addEventListener('click', () => { P.free = !P.free; if (!P.free) P.pos = null; save(); paintSettings(); paintPanel(); });
  panel.querySelector('#mbHide').addEventListener('click', () => { P.hidden = true; save(); closePanel(); paintSettings(); toast(t('mb.hidden'), '', 'info', 'leaf'); });
  showBtn.addEventListener('click', () => { P.hidden = false; save(); paintSettings(); minty.react('hello'); say(pick('mb.back'), 2600); });

  // ---- Minty's voice: ask by speaking, and hear the answers (the browser's own speech, where it has it) ----
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  function setVoice(on, hello) {
    voiceOn = on;
    try { localStorage.setItem('sprout-minty-voice', voiceOn ? '1' : '0'); } catch (err) { }
    if (!voiceOn) shutUp();
    paintPanel();
    if (voiceOn && hello) say(t('mb.voiceHi'), 0, { voice: true });
  }
  panel.querySelector('#mbVoice').addEventListener('click', () => setVoice(!voiceOn, true));
  // ---- listening: the mic asks once; the headphones button is a hands-free talk (listen, answer out loud, listen again) ----
  let level = '';
  try { level = localStorage.getItem('sprout-minty-level') || ''; } catch (err) { }
  panel.querySelector('#mbLevel').addEventListener('click', () => {
    level = { '': 'kid', kid: 'expert', expert: '' }[level];
    try { localStorage.setItem('sprout-minty-level', level); } catch (err) { }
    paintPanel();
    toast(t('mb.level.' + (level || 'normal')), t('mb.levelHint'), 'info', 'chat');
  });
  let talkOn = false, talkMiss = 0;
  function listenOnce(onText, onEnd) {   // one question by voice; onEnd(heard) when the listening stops
    if (!Rec || rec) return false;
    const mic = panel.querySelector('#mbMic');
    rec = new Rec();
    rec.lang = speechLang(); rec.interimResults = true;
    let heard = false;
    mic.classList.add('on'); root.classList.add('listen'); panel.classList.add('listening');
    rec.onresult = e => {
      input.value = [...e.results].map(r => r[0].transcript).join(' ');
      if (e.results[e.results.length - 1].isFinal && input.value.trim()) { heard = true; onText(input.value); }
    };
    rec.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') { toast(t('chat.micError'), '', 'warn'); stopTalk(); } };
    rec.onend = () => { mic.classList.remove('on'); root.classList.remove('listen'); panel.classList.remove('listening'); rec = null; if (onEnd) onEnd(heard); };
    try { rec.start(); } catch (err) { rec = null; mic.classList.remove('on'); panel.classList.remove('listening'); return false; }
    return true;
  }
  function talkLoop() {
    if (!talkOn || !panelOpen()) { stopTalk(); return; }
    listenOnce(async q => { talkMiss = 0; await ask(q); if (talkOn) setTimeout(talkLoop, 350); },
      heard => { if (!heard && talkOn) { if (++talkMiss >= 2) { stopTalk(); line('assistant', t('mb.talkIdle'), { cls: 'act' }); } else setTimeout(talkLoop, 250); } });
  }
  function startTalk() {
    if (!Rec) return;
    talkOn = true; talkMiss = 0;
    if (!voiceOn) setVoice(true);
    paintPanel(); minty.react('hello');
    say(t('mb.talkHello'), 0, { voice: true }).then(() => { if (talkOn) talkLoop(); });
  }
  function stopTalk() {
    if (!talkOn) return;
    talkOn = false;
    if (rec) try { rec.abort(); } catch (err) { }
    paintPanel();
  }
  if (Rec) {
    const mic = panel.querySelector('#mbMic'), talk = panel.querySelector('#mbTalk');
    mic.hidden = false; talk.hidden = false;
    mic.addEventListener('click', () => { if (rec) { rec.stop(); return; } listenOnce(q => ask(q)); minty.react('wow'); });
    talk.addEventListener('click', () => (talkOn ? stopTalk() : startTalk()));
  }

  // chat history for this visit only (the AI keeps nothing)
  const HKEY = 'sprout-minty-chat';
  let history = [];
  try { history = JSON.parse(sessionStorage.getItem(HKEY) || '[]'); } catch (err) { }
  const saveHistory = () => { try { sessionStorage.setItem(HKEY, JSON.stringify(history.slice(-20))); } catch (err) { } };
  function line(role, text, meta) {
    const li = document.createElement('li');
    li.className = 'msg ' + role + (meta && meta.cls ? ' ' + meta.cls : '');
    const p = document.createElement('p'); p.textContent = text; p.dir = 'auto'; li.appendChild(p);
    if (role === 'assistant' && meta && meta.mode) {
      const m = document.createElement('div'); m.className = 'msg-meta';
      const tag = meta.mode === 'ready' ? ['ready', 'ex.tag'] : meta.mode === 'basic' ? ['basic', 'ai.basic'] : ['ai', 'mb.aiTag'];
      m.innerHTML = `<span class="tag ${tag[0]}">${esc(t(tag[1]))}</span>`;
      if (meta.q && meta.mode !== 'ready') {   // was the answer good? (the admin sees the answers people disliked)
        m.insertAdjacentHTML('beforeend', `<span class="mb-thumbs"><button type="button" data-v="1" aria-label="${esc(t('mb.thumbUp'))}" title="${esc(t('mb.thumbUp'))}">${icon('thumbUp')}</button><button type="button" data-v="-1" aria-label="${esc(t('mb.thumbDown'))}" title="${esc(t('mb.thumbDown'))}">${icon('thumbDown')}</button></span>`);
        m.querySelector('.mb-thumbs').addEventListener('click', async e => {
          const b = e.target.closest('button');
          if (!b) return;
          m.querySelectorAll('.mb-thumbs button').forEach(x => x.classList.toggle('on', x === b));
          try { await post('/api/minty/feedback', { vote: +b.dataset.v, question: meta.q, answer: text }); toast(t('mb.thumbThanks'), '', 'good', 'check'); } catch (err) { toast(err.message, '', 'bad'); }
        });
      }
      li.appendChild(m);
    }
    log.appendChild(li); log.scrollTop = log.scrollHeight;
    return li;
  }
  function restoreLog() {
    if (log.childElementCount) return;
    line('assistant', S.user ? t('mb.helloUser') : t('mb.hello'));
    history.forEach(h => line(h.role, h.text, { mode: h.mode }));
  }
  // The answer appears word by word while Minty talks. With the voice on, the words follow the speech.
  function typeLine(text, meta, lang) {
    const li = line('assistant', reduced() && !voiceOn ? text : '', meta), p = li.querySelector('p');
    const typeOut = from => new Promise(done => {
      if (reduced()) { p.textContent = text; return done(); }
      root.classList.add('talking'); panel.classList.add('talking');
      const words = text.split(/(\s+)/);
      let i = Math.max(0, words.findIndex((w, k) => words.slice(0, k + 1).join('').length >= from));
      const step = () => {
        i += 2; p.textContent = words.slice(0, i).join(''); log.scrollTop = log.scrollHeight;
        if (i < words.length) setTimeout(step, 45);
        else { root.classList.remove('talking'); panel.classList.remove('talking'); done(); }
      };
      step();
    });
    if (!voiceOn) return typeOut(0);
    chatSpeaking = true; panel.classList.add('talking'); hush(); p.textContent = '…';
    return speakSync(text, lang, share => { p.textContent = upto(text, share); log.scrollTop = log.scrollHeight; })
      .then(ok => { panel.classList.remove('talking'); chatSpeaking = false; if (ok) { p.textContent = text; return null; } const shown = p.textContent === '…' ? 0 : p.textContent.length; return typeOut(shown); });
  }
  // ---- Minty does what you ask: an action the server allowed for your account ----------------------
  // It goes through the same endpoints as the page's own buttons, with your session, so the server checks
  // your rights again. A note in the chat says what changed, with an Undo button where it can be undone.
  const setTheme = th => { UI.applyTheme(th); UI.saveLocal({ theme: th }); return S.user ? post('/api/account', { theme: th }) : null; };
  const setLang = l => { I18N.set(l); UI.saveLocal({ lang: l }); return S.user ? post('/api/account', { lang: l }) : null; };
  async function setPrefs(change) {
    const prefs = JSON.parse(JSON.stringify((S.user && S.user.prefs) || {}));
    prefs.alerts = prefs.alerts || {}; prefs.quiet = prefs.quiet || {}; prefs.morning = prefs.morning || {};
    change(prefs);
    const d = await post('/api/account', { prefs });
    S.user = d.user;
    document.dispatchEvent(new CustomEvent('sprout:user', { detail: d.user }));
  }
  const copy = x => JSON.parse(JSON.stringify(x || {}));
  async function doAction(a) {
    let undo = null, note = '';
    const prefs = copy(S.user && S.user.prefs);
    try {
      switch (a.type) {
        case 'go': note = t('act.go', { p: t('title.' + a.page) }); setTimeout(() => { location.hash = a.page; }, 400); break;
        case 'lang': { const old = I18N.lang(); await setLang(a.lang); undo = () => setLang(old); note = t('act.lang'); break; }
        case 'theme': { const old = document.documentElement.dataset.themeChoice || 'auto'; await setTheme(a.theme); undo = () => setTheme(old); note = t('theme.' + a.theme); break; }
        case 'voice': setVoice(a.on); undo = () => setVoice(!a.on); note = t(a.on ? 'act.voiceOn' : 'act.voiceOff'); break;
        case 'tour': note = t('act.tour'); setTimeout(() => { closePanel(); if (S.startTour) S.startTour(); }, 900); break;
        case 'plant_type': {
          const old = S.live && S.live.profile && S.live.profile.id;
          await post('/api/profile', { id: a.id });
          if (old && old !== a.id) undo = () => post('/api/profile', { id: old });
          note = t('lib.switched', { n: t('plantName.' + a.id) }); break;
        }
        case 'plant_name': {
          const old = (S.live && S.live.plant_name) || '';
          await post('/api/plant', { name: a.name });
          undo = () => post('/api/plant', { name: old });
          note = t('act.name', { n: a.name }); break;
        }
        case 'morning':
          await setPrefs(p => { p.morning = { on: a.on, time: a.time || p.morning.time || '08:00' }; if (a.on) p.alerts.morning = true; });
          undo = () => setPrefs(p => { p.morning = prefs.morning; p.alerts.morning = (prefs.alerts || {}).morning; });
          note = a.on ? t('act.morning', { t: a.time }) : t('act.morningOff'); break;
        case 'quiet':
          await setPrefs(p => { p.quiet = { on: a.on, from: a.from || p.quiet.from || '22:00', to: a.to || p.quiet.to || '07:00' }; });
          undo = () => setPrefs(p => { p.quiet = prefs.quiet; });
          note = a.on ? t('act.quiet', { f: a.from, t: a.to }) : t('act.quietOff'); break;
        case 'alert':
          await setPrefs(p => { p.alerts[a.key] = a.on; });
          undo = () => setPrefs(p => { p.alerts[a.key] = !a.on; });
          note = t(a.on ? 'act.alertOn' : 'act.alertOff', { k: t('act.al.' + a.key) }); break;
        case 'watered': await post('/api/water/manual'); if (S.scene && S.scene.water) S.scene.water(); note = t('act.watered'); break;
        case 'care': await post('/api/care/done', { task: a.task }); note = t('act.care', { k: t('care.' + a.task) }); break;
        default: return;
      }
    } catch (err) {
      line('assistant', t('act.failed', { e: err.message }), { cls: 'error' });
      setMood('sad', 3000);
      return;
    }
    const li = line('assistant', note, { cls: 'act' });
    if (undo) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip-btn act-undo'; b.textContent = t('act.undo');
      b.addEventListener('click', async () => {
        b.disabled = true;
        try { await undo(); b.textContent = t('act.undone'); }
        catch (err) { b.disabled = false; toast(err.message, '', 'bad'); }
      }, { once: false });
      li.appendChild(b);
    }
    minty.react('dance');
    document.dispatchEvent(new CustomEvent('sprout:minty-did', { detail: a }));
  }
  // A mood-shaped burst around Minty: sparkles when excited, hearts when happy, a sweat drop when worried…
  const FX = { excited: ['sparkle', 'star'], happy: ['heart', 'leaf'], worried: ['drop'], thinking: ['chat'], unsure: ['help'] };   // line icons
  function feel(mood) {
    root.dataset.feel = mood;
    root.classList.remove('feel'); void root.offsetWidth; root.classList.add('feel');
    setTimeout(() => root.classList.remove('feel'), 1600);
    if (reduced() || P.hidden) return;
    const chars = FX[mood] || FX.thinking, n = mood === 'excited' ? 8 : 4;
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span');
      s.className = 'mb-fx'; s.innerHTML = icon(chars[i % chars.length]);
      s.style.setProperty('--a', (i / n * 360 + Math.random() * 30) + 'deg');
      s.style.setProperty('--r', (55 + Math.random() * 35) + 'px');
      s.style.animationDelay = (i * 60) + 'ms';
      root.appendChild(s);
      setTimeout(() => s.remove(), 1500 + i * 60);
    }
  }
  // The AI's suggested next question, as a button under the answer.
  function offer(q) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip-btn mb-follow'; b.textContent = q;
    b.addEventListener('click', () => ask(q));
    const li = document.createElement('li'); li.className = 'msg follow'; li.appendChild(b);
    log.appendChild(li); log.scrollTop = log.scrollHeight;
  }
  // ---- a photo of a leaf: the plant doctor looks at it with the plant's readings (a guess, not a diagnosis) ----
  function shrink(file) {   // at most 1024 px, as a JPEG data URL
    return new Promise((ok, no) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, 1024 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', .85));
      };
      img.onerror = () => { URL.revokeObjectURL(url); no(new Error(t('mb.photoBad'))); };
      img.src = url;
    });
  }
  panel.querySelector('#mbPhoto').addEventListener('click', () => panel.querySelector('#mbPhotoIn').click());
  panel.querySelector('#mbPhotoIn').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f || sending) return;
    sending = true;
    const note = input.value.trim(); input.value = '';
    const li = line('user', note || t('mb.photoSent'));
    try {
      const image = await shrink(f);
      const im = document.createElement('img'); im.src = image; im.alt = ''; im.className = 'mb-shot'; li.appendChild(im);
      const typing = line('assistant', '…', { cls: 'typing' });
      root.classList.add('think'); setMood('think');
      const d = await post('/api/ai/doctor', { image, note });
      typing.remove();
      setMood('think', 5000);
      await typeLine(d.reply + '\n\n' + t('mb.photoNote'), { mode: 'ai', q: note || 'photo' }, I18N.lang());
    } catch (err) {
      panel.querySelectorAll('.msg.typing').forEach(n => n.remove());
      line('assistant', err.message, { cls: 'error' });
    } finally { sending = false; root.classList.remove('think'); }
  });
  panel.querySelector('#mbForget').addEventListener('click', async () => {
    try { await post('/api/minty/forget'); history = []; saveHistory(); log.innerHTML = ''; restoreLog(); toast(t('mb.forgot'), '', 'good', 'check'); }
    catch (err) { toast(err.message, '', 'bad'); }
  });

  // ---- a morning hello: the first time the app opens each day, Minty says how the plant is (from the rules) ----
  let greeted = false;
  document.addEventListener('sprout:live', e => {
    const d = e.detail;
    if (greeted || !S.user || !d || !d.eval || page() !== 'dashboard' || (S.tourOn && S.tourOn())) return;
    greeted = true;
    const day = new Date().toDateString();
    try { if (localStorage.getItem('sprout-greet') === day) return; localStorage.setItem('sprout-greet', day); } catch (err) { return; }
    const h = new Date().getHours(), name = (S.user.name || '').split(' ')[0];
    setTimeout(() => {
      if (panelOpen() || presenting) return;
      const head = ($('#headline') && $('#headline').textContent) || '';
      say(t(h < 12 ? 'mb.greetMorning' : h < 18 ? 'mb.greetDay' : 'mb.greetEvening', { n: name }) + ' ' + head, 9000);
      minty.react('hello');
    }, 2500);
  });

  // ---- the exhibition's questions: prepared answers (recorded voice), instant, no AI and no internet needed ----
  const EX_N = 12;
  const norm = x => String(x).toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 1);
  function exMatch(q) {   // the closest prepared question, with a score from 0 to 1 (both languages)
    const A = new Set(norm(q));
    let best = null;
    for (let n = 1; n <= EX_N; n++) for (const lang of ['ar', 'en']) {
      const text = (I18N.dict[lang] || {})['ex.q.' + n];
      if (!text) continue;
      const B = new Set(norm(text)), both = [...A].filter(w => B.has(w)).length;
      const score = A.size && B.size ? 2 * both / (A.size + B.size) : 0;
      if (!best || score > best.score) best = { n, score };
    }
    return best;
  }
  async function readyAnswer(n, offline) {
    const text = t('ex.a.' + n);
    history.push({ role: 'assistant', text }); saveHistory();
    setMood('happy', 5000); feel('happy');
    await typeLine(text, { mode: offline ? 'basic' : 'ready' }, I18N.lang());
  }
  function showFaq() {
    openPanel('ask');
    line('assistant', t('ex.intro'));
    for (let n = 1; n <= EX_N; n++) offer(t('ex.q.' + n));
  }
  // what asking for a walk through the whole site sounds like, in Arabic and English (also briefly / fully)
  const TOUR_ASK = new RegExp([
    'جول[ةه]', 'كل (ال)?(صفحات|واجهات|اقسام|أقسام)', 'جميع (ال)?(صفحات|واجهات|اقسام|أقسام)',
    '(اشرح|إشرح|اشرحي|وضح|وضّح|عرف|عرّف|عرفني|عرّفني|قدم|قدّم|فرجني|ورني|أرني)\\s*(لي|لنا|ني)?\\s*(عن|على)?\\s*(ال)?(موقع|منصه|منصة|تطبيق|سبراوت|sprout)',
    '(شرح|فكرة|نبذة)\\s*(مختصر[ةه]?|سريع[ةه]?|كامل[ةه]?|شامل[ةه]?)?\\s*(عن|لل|ل)?\\s*(ال)?(موقع|تطبيق)',
    '(ال)?(موقع|تطبيق)\\s*(بشكل|بصوره|بصورة)\\s*(مختصر|كامل|سريع|شامل)',
    '\\btour\\b', 'walk ?(me )?through', 'show me around',
    '(explain|describe|present|introduce|overview of|summari[sz]e)\\\s+(me\\\s+)?(the\\\s+)?(whole\\\s+|entire\\\s+|full\\\s+)?(site|website|app|platform|sprout)',
    'tell me (all )?about (the )?(site|website|app|platform)', 'all (the )?(pages|screens)',
  ].join('|'), 'i');
  let sending = false;
  async function ask(q) {
    q = (q || '').trim();
    if (!q || sending) return;
    sending = true;
    log.querySelectorAll('.msg.follow').forEach(n => n.remove());
    openPanel('ask');
    line('user', q);
    input.value = ''; root.classList.remove('listen');
    if (TOUR_ASK.test(q) && S.startTour) {   // "explain the whole site": the judges' tour, at once
      history.push({ role: 'user', text: q });
      line('assistant', t('act.tour'), { cls: 'act' });
      sending = false;
      setTimeout(() => S.startTour(), 700);
      return;
    }
    const hit = exMatch(q);
    if (hit && hit.score >= .82) {   // a prepared question: answer at once with the recorded voice
      history.push({ role: 'user', text: q });
      try { await readyAnswer(hit.n); } finally { sending = false; }
      document.dispatchEvent(new CustomEvent('sprout:minty-asked'));
      return;
    }
    const typing = line('assistant', '…', { cls: 'typing' });
    root.classList.add('think'); setMood('think');
    try {
      const info = pageInfo(), wx = await weatherNow();
      if (wx) info.weather = wx;
      const d = await post('/api/minty/ask', { question: q, lang: I18N.lang(), page: page(), targets: targets(), info, level,
        history: history.slice(-6).map(h => ({ role: h.role, text: h.text })) });
      typing.remove();
      history.push({ role: 'user', text: q }, { role: 'assistant', text: d.answer, mode: d.mode }); saveHistory();
      // Minty acts out the AI's mood while it "speaks" the answer, then points at what it talked about.
      const [m, act] = AI_MOOD[d.mood] || AI_MOOD.thinking;
      setMood(m, 7000); if (act) minty.react(act);
      headMinty.setMood(m); if (act) headMinty.react(act);
      feel(d.mood);
      await typeLine(d.answer, { mode: d.mode, q }, d.lang);
      if (d.action) await doAction(d.action);
      if (d.point_to) pointAt(d.point_to);
      if (d.follow_up) offer(d.follow_up);
      document.dispatchEvent(new CustomEvent('sprout:minty-asked'));
    } catch (err) {
      typing.remove();
      const offline = err.message === 'Failed to fetch' || !navigator.onLine;
      if (offline && hit && hit.score >= .4) { await readyAnswer(hit.n, true); return; }   // no internet: the closest prepared answer
      line('assistant', offline ? t('err.offline') : err.message, { cls: 'error' });
      setMood('sad', 3000);
    } finally { sending = false; root.classList.remove('think'); }
  }
  panel.querySelector('#mbForm').addEventListener('submit', e => { e.preventDefault(); ask(input.value); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input.value); } });
  input.addEventListener('input', () => {
    input.style.height = 'auto'; input.style.height = Math.min(110, input.scrollHeight) + 'px';
    root.classList.toggle('listen', !!input.value);   // Minty leans in while you type
  });
  panel.querySelector('#mbChips').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-faq')) showFaq(); else ask(b.textContent);
  });

  function paintMissions() {
    const box = panel.querySelector('#mbMissions');
    if (!window.Quest || window.FOCUS) { box.innerHTML = ''; box.hidden = true; return; }
    const L = Quest.level(), list = Quest.missions();
    box.innerHTML = `<div class="mb-lvl"><span class="qx-lvl-chip">${icon(L.ic)} ${esc(t('qx.lvl.' + L.key))}</span><span class="qx-xpbar"><i style="width:${L.pct}%"></i></span><small>${L.xp} XP</small></div>
      <ul class="mb-missions">${list.map(m => `<li class="${m.done ? 'done' : ''}"><a href="${m.href}"><span>${icon(m.done ? 'check' : m.ic)}</span><b>${esc(t('qx.m.' + m.k))}</b><small>${m.b > 1 ? `${m.a}/${m.b}` : m.done ? '' : '→'}</small></a></li>`).join('')}</ul>
      <a class="btn small primary" href="#explore">${icon('map')} ${esc(t('qx.missions'))}</a>`;
  }
  panel.querySelector('#mbMissions').addEventListener('click', e => { if (e.target.closest('a')) closePanel(); });

  // News: worked out here from the site's own data and today's date. No AI writes these.
  function news() {
    const out = [], live = S.live;
    if (S.user && live) {
      if (live.reading) out.push({ e: 'wifi', c: live.online ? 'on' : 'off', text: live.online ? t('mb.n.online', { a: UI.ago(live.age) }) : t('mb.n.offline', { a: UI.ago(live.age) }), src: t('mb.src.pot') });
      else out.push({ e: 'signal', text: t('mb.n.waiting'), src: t('mb.src.pot') });
      if (live.eval) out.push({ e: 'heart', text: t('mb.n.health', { s: live.eval.score, st: t('state.' + (live.eval.mood === 'sleeping' ? 'sleeping' : live.eval.state)) }), src: t('mb.src.rules') });
      if (live.last_watered) out.push({ e: 'drop', text: t('mb.n.watered', { a: UI.ago(live.now - live.last_watered) }), src: t('mb.src.pot') });
    }
    if (window.Quest) {
      const left = Quest.missions().filter(m => !m.done);
      out.push({ e: 'map', text: left.length ? t('mb.n.missions', { n: left.length, m: t('qx.m.' + left[0].k) }) : t('qx.allDone'), src: t('mb.src.device') });
    }
    const mo = new Date().getMonth() + 1;
    out.push({ e: mo >= 5 && mo <= 9 ? 'sun' : mo >= 11 || mo <= 2 ? 'cloud' : 'leaf', text: t(mo >= 5 && mo <= 9 ? 'mb.n.summer' : mo >= 11 || mo <= 2 ? 'mb.n.winter' : 'mb.n.spring'), src: t('mb.src.tips') });
    const facts = t('mb.facts').split('|'), day = Math.floor(Date.now() / 864e5);
    out.push({ e: 'bulb', text: facts[day % facts.length], src: t('mb.src.project') });
    return out;
  }
  function paintNews() {
    panel.querySelector('#mbNews').innerHTML = news().map(n => `<li><span class="mb-news-e ${n.c || ''}">${icon(n.e)}</span><span><b>${esc(n.text)}</b><small>${esc(n.src)}</small></span></li>`).join('');
  }

  // ---- talk: a word about each page, and small talk now and then -------------------------------
  const seen = new Set(), recent = [];
  let chatter = null;
  function plan() {
    clearTimeout(chatter);
    chatter = setTimeout(() => {
      if (!panelOpen() && !napping && !presenting && !dragging && !document.hidden && !P.hidden) {
        const pool = Math.random() < 0.5 ? news().map(n => n.text) : t('mb.facts').split('|');
        const l = pool.filter(x => !recent.includes(x));
        const text = (l.length ? l : pool)[Math.floor(Math.random() * (l.length || pool.length))];
        recent.push(text); if (recent.length > 6) recent.shift();
        say(text);
      }
      plan();
    }, 60000 + Math.random() * 40000);
  }
  document.addEventListener('sprout:page', e => {
    const p = e.detail.page;
    if (presenting) stopPresent();
    if (guided) { spotFor(null); spot.hidden = true; }
    if (panelOpen()) paintPanel();
    $$('.mb-glow').forEach(n => n.classList.remove('mb-glow'));
    root.classList.toggle('tv-hide', p === 'tv');
    if (seen.has(p) || napping) return;
    seen.add(p);
    const key = 'mb.page.' + p;
    if (t(key) !== key) setTimeout(() => { if (!panelOpen() && page() === p && !(S.tourOn && S.tourOn())) say(pick(key)); }, 900);
  });
  let lastLive = null;
  document.addEventListener('sprout:live', e => {
    const d = e.detail;
    base = d.eval ? d.eval.mood : 'happy';
    if (!napping && !moodTimer && !dragging) minty.setMood(base);
    // The plant's mood changed (real readings): Minty says how it feels now.
    if (d.eval && lastLive && lastLive !== d.eval.mood && !panelOpen() && !presenting) {
      wake(); minty.react(d.eval.mood === 'happy' ? 'dance' : 'wow');
      say(pick('tap.' + d.eval.mood));
    }
    if (d.eval) lastLive = d.eval.mood;
  });
  let cheerAt = 0;
  document.addEventListener('sprout:xp', e => {
    if (napping) wake();
    minty.react('love');
    if (Date.now() - cheerAt > 9000 && !panelOpen() && !presenting) { cheerAt = Date.now(); say(pick('mb.cheer') + ' +' + e.detail.n + ' XP', 2400); }
  });
  // On the quiz, a player who has been stuck for a while gets a friendly nudge.
  let stuckTimer = null;
  const watchQuiz = () => {
    clearTimeout(stuckTimer);
    if (page() !== 'quiz') return;
    stuckTimer = setTimeout(() => {
      const open = document.querySelector('#qsOpts .qs-opt:not([disabled])');
      if (page() === 'quiz' && open && !panelOpen()) { minty.react('wow'); say(pick('mb.quizNudge')); }
    }, 25000);
  };
  document.addEventListener('click', e => { if (e.target.closest('#quiz')) watchQuiz(); });
  document.addEventListener('sprout:page', watchQuiz);
  document.addEventListener('sprout:asked', () => minty.react('wow'));

  // ---- Minty presents the dashboard (the dashboard's own words, not AI) ----------------------
  let presenting = false, presTimer = null;
  function presentLines() {
    const live = S.live, L = [];
    if (!live || !live.eval) return [{ text: t('mb.p.noData'), target: 'headline' }];
    L.push({ text: t('mb.p.intro', { name: live.display_name || 'Sprout' }), target: 'scene' });
    L.push({ text: $('#headline').textContent + '. ' + $('#subline').textContent, target: 'headline' });
    L.push({ text: t('mb.p.health', { s: live.eval.score }), target: 'health' });
    L.push({ text: t('mb.p.face', { f: t('face.' + (live.eval.display && Oled.faces.includes(live.eval.display) ? live.eval.display : 'HAPPY')) }), target: 'oled' });
    const lv = live.eval.levels;
    const bad = ['soil', 'temp', 'light', 'humidity'].filter(k => lv[k].level !== 'good');
    ['soil', 'temp', 'light', 'humidity'].sort((a, b) => bad.includes(b) - bad.includes(a)).forEach(k => {
      const v = live.reading[k], val = UI.num(v, k === 'temp' ? 1 : 0) + (k === 'temp' ? ' °C' : k === 'light' ? ' ' + t('unit.lux') : '%');
      L.push({ text: t(lv[k].level === 'good' ? 'mb.p.good' : 'mb.p.watch', { s: t('sensor.' + k), v: val }), target: 'sensor-' + k });
    });
    if (live.last_watered) L.push({ text: t('mb.n.watered', { a: UI.ago(live.now - live.last_watered) }), target: 'watered' });
    L.push({ text: t('mb.p.end'), target: 'why' });
    return L;
  }
  function present(custom, opts) {
    if (!custom && page() !== 'dashboard') return;
    const o = opts || {};
    closePanel(); wake();
    if (P.hidden) { P.hidden = false; save(); paintSettings(); }
    const lines = Array.isArray(custom) ? custom : presentLines();
    presenting = true; root.classList.add('presenting');
    let i = 0;
    const next = () => {
      if (!presenting) return;
      if (i >= lines.length) { stopPresent(); if (o.onDone) o.onDone(); return; }
      const l = lines[i++], n = i;
      if (voiceOn || o.voice) preloadVoice((lines[i] || {}).text, o.lang);   // the next line, while this one plays
      (async () => {
        const el = l.target ? pointAt(l.target, true) : null;   // scrolls it into view
        if (el) { await wait(reduced() ? 0 : 420); if (!presenting) return; await guideTo(el); }   // move first...
        if (!presenting) return;
        const said = say(l.text, 60000, { voice: o.voice, lang: o.lang });   // ...then speak
        minty.react(n === 1 ? 'hello' : n === lines.length ? 'dance' : 'wow');
        // with the voice, the next line waits until this one has been said; otherwise there is time to read it
        said.then(ok => { if (presenting) presTimer = setTimeout(next, ok === true ? 550 : Math.max(1300, l.text.length * 55)); });
      })();
    };
    next();
  }
  function stopPresent() {
    presenting = false; clearTimeout(presTimer); root.classList.remove('presenting'); hush();
    if (!guided) endGuide();   // in the tour Minty stays out as a guide until the very end
    $$('.mb-glow').forEach(n => n.classList.remove('mb-glow'));
  }
  const presBtn = $('#mintyPresent');
  if (presBtn) presBtn.addEventListener('click', () => (presenting ? stopPresent() : present()));

  // ---- start ---------------------------------------------------------------------------------
  async function loadStatus() { try { status = await api('/api/minty'); } catch (err) { } if (panelOpen()) paintPanel(); }
  I18N.onChange(() => { paintSettings(); if (panelOpen()) paintPanel(); log.innerHTML = ''; if (panelOpen()) restoreLog(); });
  paintSettings(); loadStatus(); plan();
  // ---- "Meet Minty": Minty introduces itself and the whole site, out loud ---------------------------
  // Prepared lines (not AI), so the tour is the same every time and works with the AI switched off.
  function introLines() {
    const at = { landing: ['intro', 'demo', 'how', 'demo', 'features', 'play', 'start', 'team'],
      dashboard: ['scene', 'scene', 'health', 'oled', 'sensor-soil', 'challenge', 'why', 'scene'] }[page()] || [];
    return [1, 2, 3, 4, 5, 6, 7, 8].map((n, k) => ({ text: t('mb.intro.' + n), target: at[k] }));
  }
  function intro() { stopPresent(); const L = introLines(); preloadVoice(L[0].text); present(L, { voice: true }); }
  document.querySelectorAll('[data-minty-intro]').forEach(b => b.addEventListener('click', () => (presenting ? stopPresent() : intro())));

  const calm = () => { stopTalk(); if (rec) try { rec.abort(); } catch (err) { } closePanel(); hush(); };
  S.minty = { say, ask, present, stopPresent, openPanel, intro, calm, setGuided, preload: preloadVoice, react: k => minty.react(k) };
})();
