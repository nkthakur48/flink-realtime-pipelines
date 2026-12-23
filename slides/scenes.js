// Animated scenes. Each scene builds its SVG once and returns frame(t, step, at):
//   t    = seconds since the slide was entered
//   step = data-base + number of fragments shown (arrow keys advance it)
//   at   = { step: t when that step began }
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const INK = '#12161c', MUTED = '#56606b', LINE = '#d5dae0', SOFT = '#f2f4f6', WHITE = '#fff';
  const RED = '#d4311c', BLUE = '#1d4fd7', YELLOW = '#e0a106', GREY = '#a7aeb7';
  const SHOPS = [['Biryani House', RED], ['Pizza Palace', BLUE], ['Burger Barn', YELLOW]];

  const set = (e, a) => { for (const k in a) e.setAttribute(k, a[k]); return e; };
  const mk = (p, tag, a, text) => {
    const e = set(document.createElementNS(NS, tag), a || {});
    if (text != null) e.textContent = text;
    return p.appendChild(e);
  };
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const lerp = (a, b, k) => a + (b - a) * k;
  const show = (e, on) => e.setAttribute('opacity', on ? 1 : 0);
  const pool = (p, n, tag, a) => Array.from({ length: n }, () => mk(p, tag, a));

  const scenes = {
    // A1: orders pile up and leave once (batch) vs handled one by one (stream)
    batch(svg) {
      mk(svg, 'text', { x: 40, y: 30, class: 'lab' }, 'Batch');
      mk(svg, 'path', { d: 'M80 80 V300 H320 V80', fill: 'none', stroke: INK, 'stroke-width': 2.5 });
      const report = mk(svg, 'rect', { x: 400, y: 140, width: 100, height: 120, fill: WHITE, stroke: INK, 'stroke-width': 2.5 });
      const rText = mk(svg, 'text', { x: 450, y: 208, 'text-anchor': 'middle', class: 'num' }, '');
      mk(svg, 'text', { x: 450, y: 290, 'text-anchor': 'middle', class: 'lab' }, 'Report');
      mk(svg, 'text', { x: 40, y: 360, class: 'body' }, 'The answer arrives at the end of the day');
      const pile = pool(svg, 12, 'circle', { r: 16, fill: RED });

      const g = mk(svg, 'g');
      mk(g, 'text', { x: 600, y: 30, class: 'lab' }, 'Stream');
      mk(g, 'line', { x1: 600, x2: 1060, y1: 200, y2: 200, stroke: LINE, 'stroke-width': 2.5 });
      const flow = pool(g, 8, 'circle', { r: 16, stroke: RED, 'stroke-width': 3 });
      mk(g, 'rect', { x: 815, y: 140, width: 30, height: 120, fill: INK });
      mk(g, 'text', { x: 830, y: 290, 'text-anchor': 'middle', class: 'lab' }, 'Process');
      const handled = mk(g, 'text', { x: 1060, y: 130, 'text-anchor': 'end', class: 'num' }, '');
      mk(g, 'text', { x: 600, y: 360, class: 'body' }, 'The answer arrives now');

      return (t, step, at) => {
        const tc = t % 9, out = ease((tc - 6) / 1);
        pile.forEach((d, i) => {
          const born = i * 0.5, x = 125 + (i % 4) * 50, y = 270 - Math.floor(i / 4) * 50;
          const drop = ease((tc - born) / 0.35);
          set(d, { cx: lerp(x, 450, out), cy: lerp(lerp(y - 70, y, drop), 200, out), opacity: tc < born ? 0 : 1 - out });
        });
        const done = tc >= 7;
        set(report, { fill: done ? RED : WHITE });
        set(rText, { fill: done ? WHITE : INK });
        rText.textContent = done ? '12' : t > 9 ? '12' : '';

        set(g, { opacity: step >= 1 ? ease((t - at[1]) / 0.4) : 0 });
        const age = step >= 1 ? t - at[1] : 0;
        flow.forEach((d, j) => {
          const i = Math.floor(age / 0.5) - j, x = 600 + 150 * (age - i * 0.5);
          set(d, { cx: x, cy: 200, fill: x > 830 ? RED : WHITE, opacity: i < 0 || x > 1060 ? 0 : 1 });
        });
        handled.textContent = 'handled: ' + Math.max(0, Math.floor((age - 230 / 150) / 0.5) + 1);
      };
    },

    // A2: dots travel source -> process -> sink; the sink counts them
    pipeline(svg, ds) {
      const boxes = ds.variant === 'demo'
        ? [['Fake orders', 'Source'], ['Flink SQL', 'Process'], ['Counts + alerts', 'Sink']]
        : [['App', 'Source'], ['Kafka', 'Transport'], ['Flink', 'Process'], ['Dashboard', 'Sink']];
      const W = 210, H = 120, Y = 110, n = boxes.length, gap = (1100 - 80 - n * W) / (n - 1);
      const X = i => 40 + i * (W + gap), x0 = X(0) + W, x1 = X(n - 1), V = 190, EVERY = 0.6;
      mk(svg, 'line', { x1: x0, x2: x1, y1: Y + H / 2, y2: Y + H / 2, stroke: LINE, 'stroke-width': 2.5 });
      const dots = pool(svg, 10, 'circle', { r: 14 });
      const roles = mk(svg, 'g');
      let count;
      boxes.forEach(([name, role], i) => {
        const last = i === n - 1;
        mk(svg, 'rect', { x: X(i), y: Y, width: W, height: H, fill: WHITE, stroke: INK, 'stroke-width': 2.5 });
        mk(svg, 'text', { x: X(i) + W / 2, y: Y + (last ? 50 : 70), 'text-anchor': 'middle', class: 'big', style: 'font-size:26px' }, name);
        if (last) count = mk(svg, 'text', { x: X(i) + W / 2, y: Y + 90, 'text-anchor': 'middle', class: 'num hot' }, '');
        mk(roles, 'text', { x: X(i) + W / 2, y: Y + H + 44, 'text-anchor': 'middle', class: 'lab' }, role);
      });
      const trip = (x1 - x0) / V;
      return (t, step, at) => {
        dots.forEach((d, j) => {
          const i = Math.floor(t / EVERY) - j, x = x0 + V * (t - i * EVERY);
          set(d, { cx: x, cy: Y + H / 2, fill: SHOPS[Math.abs(i * 7 + (i >> 1)) % 3][1], opacity: i < 0 || x > x1 ? 0 : 1 });
        });
        count.textContent = Math.max(0, Math.floor((t - trip) / EVERY) + 1) + ' orders';
        set(roles, { opacity: step >= 1 ? ease((t - at[1]) / 0.4) : 0 });
      };
    },

    // A3: filter drops cancelled orders, keyBy sorts into lanes, count keeps a total per lane (state)
    operators(svg) {
      const LANES = [110, 200, 290], KINDS = [0, 1, 3, 0, 2, 1, 0, 3, 2, 0, 1, 2], V = 170, EVERY = 0.4;
      mk(svg, 'line', { x1: 40, x2: 560, y1: 200, y2: 200, stroke: LINE, 'stroke-width': 2.5 });
      const straight = mk(svg, 'line', { x1: 560, x2: 1060, y1: 200, y2: 200, stroke: LINE, 'stroke-width': 2.5 });
      const lanes = mk(svg, 'g');
      LANES.forEach(y => mk(lanes, 'path', { d: `M560 200 C600 200 600 ${y} 640 ${y} H1060`, fill: 'none', stroke: LINE, 'stroke-width': 2.5 }));
      const dots = pool(svg, 18, 'circle', { r: 13 });
      const op = (x, label, sub) => {
        const g = mk(svg, 'g');
        mk(g, 'rect', { x: x - 5, y: 150, width: 10, height: 100, fill: INK });
        mk(g, 'text', { x, y: 34, 'text-anchor': 'middle', class: 'num' }, label);
        mk(g, 'text', { x, y: 58, 'text-anchor': 'middle', class: 'lab' }, sub);
        return g;
      };
      const gFilter = op(300, 'filter', 'cancelled out');
      const gKey = op(560, 'keyBy', 'one lane per restaurant');
      const gCount = mk(svg, 'g');
      mk(gCount, 'text', { x: 950, y: 34, 'text-anchor': 'middle', class: 'num hot' }, 'count');
      mk(gCount, 'text', { x: 950, y: 58, 'text-anchor': 'middle', class: 'lab hot' }, 'state: what Flink remembers');
      const totals = LANES.map((y, k) => {
        mk(gCount, 'rect', { x: 840, y: y - 30, width: 220, height: 60, fill: WHITE, stroke: INK, 'stroke-width': 2.5 });
        mk(gCount, 'circle', { cx: 866, cy: y, r: 9, fill: SHOPS[k][1] });
        mk(gCount, 'text', { x: 886, y: y + 7, class: 'body', style: 'font-size:19px;fill:' + INK }, SHOPS[k][0]);
        return mk(gCount, 'text', { x: 1046, y: y + 8, 'text-anchor': 'end', class: 'num' }, '0');
      });
      return (t, step, at) => {
        show(gFilter, step >= 1); show(gKey, step >= 2); show(lanes, step >= 2); show(straight, step < 2); show(gCount, step >= 3);
        const newest = Math.floor(t / EVERY);
        dots.forEach((d, j) => {
          const i = newest - j, kind = KINDS[((i % 12) + 12) % 12], x = 40 + V * (t - i * EVERY);
          let y = 200, o = i < 0 || x > 1060 ? 0 : 1;
          if (kind === 3 && step >= 1 && x > 300) { y += (x - 300) * 0.9; o *= 1 - (x - 300) / 110; }
          else if (step >= 2 && x > 560 && kind < 3) y = lerp(200, LANES[kind], ease((x - 560) / 80));
          if (step >= 3 && x >= 826) o = 0;
          set(d, { cx: x, cy: y, fill: kind === 3 ? GREY : SHOPS[kind][1], opacity: Math.max(0, o) });
        });
        if (step >= 3) {
          const sum = [0, 0, 0];
          for (let i = 0; i <= newest; i++) {
            const kind = KINDS[i % 12], hit = i * EVERY + 800 / V;
            if (kind < 3 && hit > at[3] && hit <= t) sum[kind]++;
          }
          totals.forEach((e, k) => { e.textContent = sum[k]; });
        }
      };
    },

    // A4: the same events grouped three ways
    windows(svg) {
      const EV = [0.3, 0.8, 1.1, 1.6, 2.4, 2.7, 3.1, 4.6, 4.9, 5.2, 5.5, 5.9, 6.3, 8.4, 8.8, 9.1, 9.6];
      const X = m => 60 + 98 * m, inside = (a, b) => EV.filter(m => m >= a && m < b).length;
      const head = mk(svg, 'text', { x: 60, y: 40, class: 'big' });
      const sub = mk(svg, 'text', { x: 60, y: 76, class: 'body' });
      mk(svg, 'line', { x1: 60, x2: 1040, y1: 290, y2: 290, stroke: INK, 'stroke-width': 2.5 });
      for (let m = 0; m <= 10; m++) {
        mk(svg, 'line', { x1: X(m), x2: X(m), y1: 290, y2: 300, stroke: INK, 'stroke-width': 2.5 });
        mk(svg, 'text', { x: X(m), y: 326, 'text-anchor': 'middle', class: 'lab' }, '7:' + String(m).padStart(2, '0'));
      }
      const rects = pool(svg, 5, 'rect', { y: 190, height: 90, fill: RED, 'fill-opacity': .1, stroke: RED, 'stroke-width': 2.5 });
      const nums = pool(svg, 5, 'text', { y: 172, 'text-anchor': 'middle', class: 'num hot' });
      EV.forEach(m => mk(svg, 'circle', { cx: X(m), cy: 235, r: 11, fill: INK }));
      const TEXT = [
        ['Events on a timeline', 'Each dot is one order for Biryani House.'],
        ['Tumbling window', 'Fixed size, back to back. “Orders every 2 minutes.”'],
        ['Sliding window', 'Fixed size, moves in steps. “Orders in the last 2 minutes, updated every minute.”'],
        ['Session window', 'Closes after a quiet gap. “One burst of activity.”'],
      ];
      const SESSIONS = [[0.3, 3.1], [4.6, 6.3], [8.4, 9.6]];
      return (t, step, at) => {
        [head.textContent, sub.textContent] = TEXT[Math.min(step, 3)];
        let boxes = [];
        if (step === 1) boxes = [0, 2, 4, 6, 8].map(a => [a, a + 2, inside(a, a + 2)]);
        if (step === 2) {
          const s = (t - at[2]) / 1.4, k = Math.floor(s) % 9, a = k + ease((s % 1 - 0.7) / 0.3) * (k === 8 ? -8 : 1);
          boxes = [[a, a + 2, inside(Math.round(a), Math.round(a) + 2)]];
        }
        if (step >= 3) boxes = SESSIONS.map(([a, b]) => [a - 0.18, b + 0.18, inside(a, b + 0.01)]);
        rects.forEach((r, i) => {
          const b = boxes[i];
          show(r, !!b); show(nums[i], !!b);
          if (!b) return;
          set(r, { x: X(b[0]), width: X(b[1]) - X(b[0]) });
          set(nums[i], { x: (X(b[0]) + X(b[1])) / 2 }).textContent = b[2];
        });
      };
    },

    // A5: one event is stuck in a tunnel; the watermark decides how long the window waits for it
    watermark(svg) {
      const X = m => 60 + 98 * m;
      // [event time in minutes, step in which it arrives, order within that step]
      const EV = [[0.4, 0, 0], [2.2, 0, 1], [3.1, 0, 2], [3.8, 0, 3], [4.6, 1, 0], [5.5, 1, 1], [6.2, 1, 2], [7.3, 3, 0], [8.1, 3, 1]];
      const win = mk(svg, 'rect', { x: X(0), y: 170, width: X(5) - X(0), height: 120, fill: RED, stroke: INK, 'stroke-width': 2.5 });
      mk(svg, 'rect', { x: X(5), y: 170, width: X(10) - X(5), height: 120, fill: 'none', stroke: LINE, 'stroke-width': 2.5 });
      const winText = mk(svg, 'text', { x: X(0) + 14, y: 158, class: 'num' });
      mk(svg, 'line', { x1: 60, x2: 1040, y1: 300, y2: 300, stroke: INK, 'stroke-width': 2.5 });
      for (let m = 0; m <= 10; m++) mk(svg, 'text', { x: X(m), y: 330, 'text-anchor': 'middle', class: 'lab' }, '7:' + String(m).padStart(2, '0'));
      mk(svg, 'text', { x: 1040, y: 30, 'text-anchor': 'end', class: 'lab' }, 'Timeline = event time: when it happened');
      const dots = EV.map(([m]) => mk(svg, 'circle', { cx: X(m), r: 12, fill: INK }));
      const tunnel = mk(svg, 'rect', { x: X(1) - 34, y: 36, width: 150, height: 56, rx: 28, fill: INK });
      const late = mk(svg, 'circle', { cx: X(1), r: 12, fill: RED, stroke: WHITE, 'stroke-width': 2 });
      const lateText = mk(svg, 'text', { x: X(1) + 134, y: 71, class: 'body' });
      const wm = mk(svg, 'g');
      mk(wm, 'line', { x1: 0, x2: 0, y1: 170, y2: 306, stroke: BLUE, 'stroke-width': 3.5 });
      mk(wm, 'text', { x: 0, y: 362, 'text-anchor': 'middle', class: 'num', style: 'fill:' + BLUE }, 'watermark');
      return (t, step, at) => {
        const since = t - at[step];
        let count = 0;
        EV.forEach(([m, s, k], i) => {
          const a = step > s ? 1 : step === s ? ease((since - k * 0.7) / 0.35) : 0;
          set(dots[i], { cy: lerp(140, 230, a), opacity: a });
          if (a >= 1 && m < 5) count++;
        });
        const fall = step > 2 ? 1 : step === 2 ? ease(since / 0.6) : 0;
        set(late, { cy: lerp(64, 230, fall) });
        if (fall >= 1) count++;
        set(tunnel, { opacity: step >= 2 ? .15 : 1 });
        lateText.textContent = step >= 2 ? 'arrived late, still counted for 7:01' : 'rider in a tunnel · order picked up at 7:01';

        // watermark = newest event seen minus 2 minutes: 4.2 after step 1, 6.1 after step 3
        const [from, to] = [[0, 0], [0, 4.2], [4.2, 4.2], [4.2, 6.1]][Math.min(step, 3)];
        const pos = lerp(from, to, ease((since - 0.8) / 1.6));
        show(wm, step >= 1);
        set(wm, { transform: `translate(${X(pos)} 0)` });
        const closed = step >= 1 && pos >= 5;
        set(win, { 'fill-opacity': closed ? .16 : 0, stroke: closed ? RED : INK });
        winText.textContent = closed ? `window closed · result: ${count} orders` : `window 7:00 to 7:05 · ${count} so far`;
        set(winText, { class: closed ? 'num hot' : 'num' });
      };
    },

    // A6: live counters, a saved copy, a crash, and a restore
    checkpoint(svg) {
      const Y = [70, 150, 230], BASE = [12, 9, 7], EVERY = [0.7, 1.1, 1.6];
      const card = (p, x, k, dashed) => {
        const r = mk(p, 'rect', { x, y: Y[k], width: 320, height: 62, fill: WHITE, stroke: INK, 'stroke-width': 2.5, 'stroke-dasharray': dashed ? '7 6' : '' });
        mk(p, 'circle', { cx: x + 28, cy: Y[k] + 31, r: 9, fill: SHOPS[k][1] });
        mk(p, 'text', { x: x + 50, y: Y[k] + 38, class: 'body', style: 'fill:' + INK }, SHOPS[k][0]);
        return [r, mk(p, 'text', { x: x + 300, y: Y[k] + 39, 'text-anchor': 'end', class: 'num' })];
      };
      mk(svg, 'text', { x: 60, y: 44, class: 'lab' }, 'Live state, in memory');
      const live = [0, 1, 2].map(k => card(svg, 60, k));
      const saved = mk(svg, 'g');
      const link = mk(saved, 'line', { x1: 400, x2: 700, y1: 181, y2: 181, stroke: LINE, 'stroke-width': 2.5 });
      const linkText = mk(saved, 'text', { x: 550, y: 168, 'text-anchor': 'middle', class: 'lab' });
      mk(saved, 'text', { x: 720, y: 44, class: 'lab' }, 'Checkpoint, on disk');
      const disk = [0, 1, 2].map(k => card(saved, 720, k, true));
      const status = mk(svg, 'text', { x: 60, y: 350, class: 'big' });
      const STATUS = ['Counting orders as they arrive', 'Every few seconds, Flink saves a copy', 'Crash. The worker dies and its memory is gone', 'Restore the copy, replay what came after, carry on'];
      const val = (k, time) => BASE[k] + Math.floor(time / EVERY[k]);
      return (t, step, at) => {
        const end = step >= 2 ? at[2] : t;                                         // time stops for live state at the crash
        const ck = step >= 1 ? at[1] + 3 * Math.floor((end - at[1]) / 3) : 0;      // last checkpoint time
        const flash = step === 1 && t - ck < 0.6;
        show(saved, step >= 1);
        set(link, { stroke: flash || step === 3 ? RED : LINE });
        linkText.textContent = step === 3 ? '← restore' : flash ? 'save →' : '';
        set(linkText, { class: flash || step === 3 ? 'lab hot' : 'lab' });
        [0, 1, 2].forEach(k => {
          const snap = val(k, ck), lost = val(k, end) - snap, s = t - at[3];
          const now = step < 2 ? val(k, t) : step === 2 ? '—'
            : snap + Math.min(lost, Math.floor(s / 0.2)) + Math.floor(Math.max(0, s - 1.2) / EVERY[k]);
          live[k][1].textContent = now;
          set(live[k][0], { stroke: step === 2 ? RED : INK, 'stroke-dasharray': step === 2 ? '3 7' : '' });
          disk[k][1].textContent = snap;
          set(disk[k][0], { stroke: flash ? RED : INK });
        });
        status.textContent = STATUS[Math.min(step, 3)];
        set(status, { class: step === 2 ? 'big hot' : 'big' });
      };
    },
  };

  // Engine: run the scene on the current slide, nothing else.
  const built = new Map();
  let raf;
  function start() {
    cancelAnimationFrame(raf);
    const slide = Reveal.getCurrentSlide(), svg = slide && slide.querySelector('svg[data-scene]');
    if (!svg) return;
    if (!built.has(svg)) built.set(svg, scenes[svg.dataset.scene](svg, svg.dataset));
    const frame = built.get(svg), base = +svg.dataset.base || 0, t0 = performance.now(), at = {};
    const warp = +new URLSearchParams(location.search).get('warp') || 0;   // ?warp=5 skips 5 s ahead, for screenshots
    let last = -1;
    const loop = now => {
      const t = (now - t0) / 1000, step = base + slide.querySelectorAll('.fragment.visible').length;
      if (step !== last) { for (let s = last + 1; s <= step; s++) at[s] = t; if (step < last) at[step] = t; last = step; }
      frame(t + warp, step, at);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }

  // Slide counter: show on every move, fade after two seconds.
  let hide;
  function counter() {
    const el = document.querySelector('.reveal .slide-number');
    if (!el) return;
    el.classList.add('show');
    clearTimeout(hide);
    hide = setTimeout(() => el.classList.remove('show'), 2000);
  }

  Reveal.on('ready', () => { start(); counter(); });
  Reveal.on('slidechanged', () => { start(); counter(); });
})();
