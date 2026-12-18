// Minty: the plant's own character, a little mint-leaf robot with a screen for a face.
// Its expression follows the plant's mood from rules.py (it never decides anything itself),
// and it reacts when people tap it or send it a reaction. Drawn as inline SVG, no images.
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  // mood -> [eyes, mouth, extra, body tint]
  const LOOKS = {
    happy: ['arc', 'smile', null, 'g'], neutral: ['dot', 'flat', null, 'g'], sad: ['dot', 'frown', 'tear', 'y'],
    thirsty: ['tired', 'open', 'drop', 'y'], drowning: ['spin', 'o', 'bubbles', 'b'], hot: ['line', 'open', 'sweat', 'r'],
    cold: ['dot', 'zigzag', 'snow', 'b'], dark: ['look', 'o', 'question', 'g'], dazzled: ['squint', 'wavy', 'sun', 'y'],
    sleeping: ['closed', 'small', 'zzz', 'g'], love: ['heart', 'smile', null, 'g'], wow: ['big', 'o', null, 'g'],
    dizzy: ['spin', 'wavy', null, 'g'], think: ['look', 'flat', 'question', 'g'],
  };
  const TINTS = { g: ['#5fd68c', '#2f9e5e'], y: ['#c9d66a', '#8f9e35'], r: ['#f0a070', '#c8603a'], b: ['#7fc9e0', '#3d8fb0'] };
  let uid = 0;

  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };

  function eyes(g, kind) {
    const L = 47, R = 73, Y = 66, s = { fill: 'none', stroke: 'currentColor', 'stroke-width': 3.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    const both = f => [L, R].forEach((x, i) => f(x, i ? 1 : -1));
    switch (kind) {
      case 'arc': both(x => el('path', { d: `M${x - 5} ${Y + 2} Q${x} ${Y - 5} ${x + 5} ${Y + 2}`, ...s }, g)); break;
      case 'closed': both(x => el('path', { d: `M${x - 5} ${Y} Q${x} ${Y + 4} ${x + 5} ${Y}`, ...s }, g)); break;
      case 'line': both(x => el('path', { d: `M${x - 5} ${Y} L${x + 5} ${Y}`, ...s }, g)); break;
      case 'tired': both((x, d) => el('path', { d: `M${x - 5} ${Y - 2 * d} L${x + 5} ${Y + 2 * d}`, ...s }, g)); both(x => el('circle', { cx: x, cy: Y + 3, r: 2.3, fill: 'currentColor' }, g)); break;
      case 'squint': both((x, d) => el('path', { d: `M${x - 5 * d} ${Y - 4} L${x + 4 * d} ${Y} L${x - 5 * d} ${Y + 4}`, ...s }, g)); break;
      case 'spin': both(x => el('path', { d: `M${x} ${Y} m-4 0 a4 4 0 1 1 4 4 a2 2 0 1 1 -2 -2`, ...s, 'stroke-width': 2.4 }, g)); break;
      case 'heart': both(x => el('path', { d: `M${x} ${Y + 4} l-5 -5 a3 3 0 0 1 5 -3.5 a3 3 0 0 1 5 3.5 z`, fill: '#ff6b8b' }, g)); break;
      case 'big': both(x => { el('circle', { cx: x, cy: Y, r: 5.5, fill: 'currentColor' }, g); el('circle', { cx: x + 1.8, cy: Y - 1.8, r: 1.7, fill: '#06120c' }, g); }); break;
      case 'look': both(x => el('circle', { cx: x + 2.5, cy: Y - 1, r: 3.2, fill: 'currentColor', class: 'mx-look' }, g)); break;
      default: both(x => el('circle', { cx: x, cy: Y, r: 3.6, fill: 'currentColor' }, g));
    }
  }

  function mouth(g, kind) {
    const s = { fill: 'none', stroke: 'currentColor', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, Y = 80;
    const d = {
      smile: `M51 ${Y - 2} Q60 ${Y + 7} 69 ${Y - 2}`, frown: `M52 ${Y + 4} Q60 ${Y - 3} 68 ${Y + 4}`, flat: `M53 ${Y + 1} L67 ${Y + 1}`,
      zigzag: `M50 ${Y + 1} l4 -3 l4 3 l4 -3 l4 3 l4 -3`, wavy: `M51 ${Y + 1} q3 -4 6 0 t6 0 t6 0`, small: `M57 ${Y + 1} Q60 ${Y + 3} 63 ${Y + 1}`,
    }[kind];
    if (d) el('path', { d, ...s }, g);
    else el('ellipse', { cx: 60, cy: Y + 1, rx: kind === 'o' ? 3.6 : 5, ry: kind === 'o' ? 4 : 4.6, ...s }, g);
  }

  function extra(g, kind) {
    const a = cls => ({ class: 'mx-fx ' + cls });
    switch (kind) {
      case 'drop': el('path', { d: 'M92 44 q5 7 0 10 q-5 -3 0 -10z', fill: '#7cc8ff', ...a('mx-fall') }, g); break;
      case 'tear': el('path', { d: 'M45 72 q3 5 0 7 q-3 -2 0 -7z', fill: '#7cc8ff', ...a('mx-fall') }, g); break;
      case 'sweat': el('path', { d: 'M90 46 q5 7 0 10 q-5 -3 0 -10z M28 50 q4 6 0 8 q-4 -2 0 -8z', fill: '#9fd8ff', ...a('mx-fall') }, g); break;
      case 'bubbles': [[92, 50, 3], [98, 40, 2.2], [90, 32, 1.6]].forEach(([x, y, r], i) => el('circle', { cx: x, cy: y, r, fill: 'none', stroke: '#9fd8ff', 'stroke-width': 1.5, ...a('mx-rise d' + i) }, g)); break;
      case 'snow': el('path', { d: 'M96 40 v12 M90 46 h12 M92 42 l8 8 M100 42 l-8 8', stroke: '#e6f4ff', 'stroke-width': 1.8, 'stroke-linecap': 'round', ...a('mx-spin') }, g); break;
      case 'zzz': ['z', 'z', 'Z'].forEach((t, i) => { const n = el('text', { x: 88 + i * 6, y: 46 - i * 8, 'font-size': 8 + i * 2, 'font-weight': 700, fill: '#c9d4ff', ...a('mx-rise d' + i) }, g); n.textContent = t; }); break;
      case 'question': { const n = el('text', { x: 92, y: 44, 'font-size': 16, 'font-weight': 800, fill: '#ffe08a', ...a('mx-bob') }, g); n.textContent = '?'; break; }
      case 'sun': el('circle', { cx: 98, cy: 36, r: 6, fill: '#ffd34d', ...a('mx-pulse') }, g); break;
    }
  }

  // Accessories, unlocked with badges. Drawn over the head, after the face.
  function accessory(svg, acc) {
    svg.querySelectorAll('.mx-acc').forEach(n => n.remove());
    if (!acc || acc === 'none') return;
    const g = el('g', { class: 'mx-acc' }, svg.querySelector('.mx-body'));
    if (acc === 'cap') {
      el('path', { d: 'M34 42 C36 22 84 22 86 42 Z', fill: '#e2463c' }, g);
      el('path', { d: 'M84 40 C96 40 104 44 104 47 C96 47 88 46 82 44 Z', fill: '#b8302a' }, g);
      el('circle', { cx: 60, cy: 25, r: 3, fill: '#b8302a' }, g);
    } else if (acc === 'glasses') {
      el('rect', { x: 37, y: 58, width: 20, height: 14, rx: 5, fill: 'rgba(10,10,30,.55)', stroke: '#1d1d2b', 'stroke-width': 2.5 }, g);
      el('rect', { x: 63, y: 58, width: 20, height: 14, rx: 5, fill: 'rgba(10,10,30,.55)', stroke: '#1d1d2b', 'stroke-width': 2.5 }, g);
      el('path', { d: 'M57 64 h6 M37 62 l-6 -2 M83 62 l6 -2', stroke: '#1d1d2b', 'stroke-width': 2.5, 'stroke-linecap': 'round' }, g);
      el('path', { d: 'M41 61 l5 0', stroke: 'rgba(255,255,255,.6)', 'stroke-width': 2, 'stroke-linecap': 'round' }, g);
    } else if (acc === 'flower') {
      const c = [86, 36];
      [0, 72, 144, 216, 288].forEach(a => {
        const r = a * Math.PI / 180;
        el('circle', { cx: c[0] + Math.cos(r) * 6, cy: c[1] + Math.sin(r) * 6, r: 5, fill: '#ff8fb1' }, g);
      });
      el('circle', { cx: c[0], cy: c[1], r: 4, fill: '#ffd34d' }, g);
    } else if (acc === 'massar') {
      // the Omani massar: a wrapped turban in purple, red and white
      el('path', { d: 'M32 44 C30 24 90 24 88 44 C78 38 42 38 32 44 Z', fill: '#6d3fa0' }, g);
      el('path', { d: 'M34 40 C46 33 74 33 86 40', fill: 'none', stroke: '#d8324c', 'stroke-width': 3.5 }, g);
      el('path', { d: 'M38 33 C50 27 70 27 82 33', fill: 'none', stroke: '#f3e9ff', 'stroke-width': 2.2, 'stroke-dasharray': '4 3' }, g);
      el('path', { d: 'M78 32 C86 26 92 30 90 36 C88 32 84 31 80 34 Z', fill: '#d8324c' }, g);
    } else if (acc === 'grad') {
      el('path', { d: 'M40 36 C40 28 80 28 80 36 L80 42 C70 38 50 38 40 42 Z', fill: '#1d2533' }, g);
      el('path', { d: 'M60 18 L94 29 L60 40 L26 29 Z', fill: '#2b3547' }, g);
      el('path', { d: 'M60 29 L90 32 L90 44', fill: 'none', stroke: '#ffd34d', 'stroke-width': 2 }, g);
      el('circle', { cx: 90, cy: 46, r: 3, fill: '#ffd34d' }, g);
    }
  }

  function draw(svg, mood) {
    const look = LOOKS[mood] || LOOKS.neutral;
    const [hi, lo] = TINTS[look[3]];
    svg.querySelectorAll('.mx-var').forEach(n => n.remove());
    svg.style.setProperty('--mx-hi', hi); svg.style.setProperty('--mx-lo', lo);
    const face = el('g', { class: 'mx-var mx-face' }, svg.querySelector('.mx-body'));
    eyes(el('g', { class: 'mx-eyes' }, face), look[0]);
    mouth(face, look[1]);
    if (look[2]) extra(el('g', { class: 'mx-var' }, svg), look[2]);
    svg.dataset.mood = mood;
  }

  function create(host, opts = {}) {
    const id = 'mx' + (++uid);
    const svg = el('svg', { viewBox: '0 0 120 140', class: 'mascot', role: 'img', 'aria-label': opts.label || 'Minty' });
    const defs = el('defs', {}, svg);
    const grad = el('linearGradient', { id: id + 'g', x1: 0, y1: 0, x2: 1, y2: 1 }, defs);
    el('stop', { offset: 0, 'stop-color': 'var(--mx-hi)' }, grad);
    el('stop', { offset: 1, 'stop-color': 'var(--mx-lo)' }, grad);
    el('ellipse', { cx: 60, cy: 134, rx: 26, ry: 4, class: 'mx-shadow' }, svg);
    const body = el('g', { class: 'mx-body' }, svg);
    // antenna: a stem with a sprouting leaf
    const ant = el('g', { class: 'mx-antenna' }, body);
    el('path', { d: 'M60 30 Q60 18 62 12', fill: 'none', stroke: 'var(--mx-lo)', 'stroke-width': 3, 'stroke-linecap': 'round' }, ant);
    el('path', { d: 'M62 13 C66 4 78 3 82 6 C78 14 68 17 62 13z', fill: `url(#${id}g)` }, ant);
    // arms (the right one waves)
    el('path', { d: 'M24 82 Q12 86 14 98', fill: 'none', stroke: 'var(--mx-lo)', 'stroke-width': 6, 'stroke-linecap': 'round', class: 'mx-arm-l' }, body);
    el('path', { d: 'M96 82 Q108 86 106 98', fill: 'none', stroke: 'var(--mx-lo)', 'stroke-width': 6, 'stroke-linecap': 'round', class: 'mx-arm-r' }, body);
    // feet: two little terracotta pots
    el('path', { d: 'M38 116 h16 l-2 12 h-12z M66 116 h16 l-2 12 h-12z', fill: '#c8714a' }, body);
    // the leaf-shaped body with a vein
    el('path', { d: 'M60 26 C92 30 104 60 98 88 C93 110 76 120 60 120 C44 120 27 110 22 88 C16 60 28 30 60 26z', fill: `url(#${id}g)` }, body);
    el('path', { d: 'M60 30 Q57 75 60 116', fill: 'none', stroke: 'rgba(255,255,255,.25)', 'stroke-width': 2 }, body);
    // the screen face, like the pot's own OLED
    el('rect', { x: 34, y: 52, width: 52, height: 40, rx: 12, fill: '#06120c', class: 'mx-screen' }, body);
    el('circle', { cx: 38, cy: 88, r: 4, fill: '#ff8aa3', opacity: 0.35 }, body);
    el('circle', { cx: 82, cy: 88, r: 4, fill: '#ff8aa3', opacity: 0.35 }, body);
    host.appendChild(svg);
    let mood = opts.mood || 'happy', acc = opts.acc || 'none';
    draw(svg, mood);
    accessory(svg, acc);

    function burst(char, n = 6) {   // little floating hearts, drops or notes
      if (document.documentElement.classList.contains('reduce-motion')) return;
      for (let i = 0; i < n; i++) {
        const s = document.createElement('span');
        s.className = 'mx-burst'; s.innerHTML = UI.icon(char);
        s.style.setProperty('--dx', (Math.random() * 90 - 45) + 'px');
        s.style.animationDelay = (i * 70) + 'ms';
        host.appendChild(s);
        setTimeout(() => s.remove(), 1600 + i * 70);
      }
    }
    function play(cls, ms = 900) {
      svg.classList.remove(cls); void svg.getBoundingClientRect(); svg.classList.add(cls);
      setTimeout(() => svg.classList.remove(cls), ms);
    }
    return {
      el: svg,
      setMood(m) { if (m && m !== mood) { mood = m; draw(svg, m); accessory(svg, acc); play('mx-pop', 500); } },
      setAcc(a) { acc = a || 'none'; accessory(svg, acc); play('mx-pop', 500); },
      mood: () => mood,
      // A short expression change and animation; the plant's real mood comes back after it.
      react(kind) {
        const showFor = (m, ms) => { draw(svg, m); accessory(svg, acc); setTimeout(() => { draw(svg, mood); accessory(svg, acc); }, ms); };
        if (kind === 'love') { showFor('love', 1800); burst('heart'); play('mx-jump'); }
        else if (kind === 'water') { burst('drop', 7); play('mx-jump'); if (mood !== 'drowning') showFor('happy', 1600); }
        else if (kind === 'sun') { burst('sparkle', 5); showFor(mood === 'hot' || mood === 'dazzled' ? 'dazzled' : 'happy', 1600); play('mx-pop', 500); }
        else if (kind === 'dance') { burst('music', 5); play('mx-dance', 1600); showFor('happy', 1600); }
        else if (kind === 'wow') { showFor('wow', 1200); play('mx-jump'); }
        else { play('mx-wave', 1300); }
      },
    };
  }

  // A still picture of one expression (for the sticker pack), as a PNG data URL.
  function sticker(mood, size = 512, acc = 'none') {
    return new Promise(resolve => {
      const box = document.createElement('div');
      box.style.cssText = 'position:fixed;left:-9999px;top:0;';
      document.body.appendChild(box);
      const m = create(box, { mood, acc });
      const svg = m.el.cloneNode(true);
      svg.setAttribute('width', size); svg.setAttribute('height', size * 140 / 120);
      svg.querySelectorAll('.mx-shadow').forEach(n => n.remove());   // a sticker has no floor
      svg.querySelectorAll('.mx-fx').forEach(n => n.removeAttribute('class'));
      const cs = getComputedStyle(m.el);
      const xml = new XMLSerializer().serializeToString(svg)
        .replace(/var\(--mx-hi\)/g, cs.getPropertyValue('--mx-hi').trim() || '#5fd68c')
        .replace(/var\(--mx-lo\)/g, cs.getPropertyValue('--mx-lo').trim() || '#2f9e5e')
        .replace(/currentColor/g, '#5ff0a0');
      box.remove();
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = size; c.height = Math.round(size * 140 / 120);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/png'));
      };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
    });
  }

  window.Mascot = { create, sticker, moods: Object.keys(LOOKS), accessories: ['none', 'cap', 'glasses', 'flower', 'massar', 'grad'] };
})();
