// Flink's rules, with no graphics: event time, checkpoints and windows. Times are minutes after 7:00.
// Self-check: node game/logic.js
const WINDOW = 5;
// [when it happened, when Flink hears about it]. 7:04.9 arrives out of order on purpose.
const EVENTS = [
  [0.3, 0.4], [1.6, 1.7], [2.2, 2.3], [2.9, 3], [3.7, 3.8], [4.3, 4.35], [5.1, 5.15], [4.9, 5.25],
  [5.6, 5.65], [6, 6.05], [6.4, 6.45], [6.7, 6.75], [7.05, 7.1], [7.5, 7.55], [8, 8.05], [8.4, 8.45],
  [8.9, 8.95], [9.5, 9.55], [10.05, 10.1],
];
const RIYA = 1; // picked up at 7:01, reported whenever the player gets there

function eventTime(wait) {
  const s = { max: -Infinity, watermark: -Infinity, windows: {}, dropped: [] };
  s.closed = start => s.watermark >= start + WINDOW;
  s.add = ts => {
    const start = Math.floor(ts / WINDOW) * WINDOW;
    if (s.closed(start)) { s.dropped.push(ts); return false; }
    (s.windows[start] ||= []).push(ts);
    s.max = Math.max(s.max, ts);
    s.watermark = s.max - wait;
    return true;
  };
  return s;
}

// Counting orders per restaurant. A save keeps the counts AND the place in the stream, together.
function countingJob() {
  let saved = { offset: 0, counts: [0, 0, 0] };
  const s = { offset: 0, counts: [0, 0, 0], seen: 0, replayed: 0, saves: 0 };
  s.next = () => { const i = s.offset++; s.counts[i % 3]++; if (i < s.seen) s.replayed++; else s.seen = i + 1; };
  s.save = () => { saved = { offset: s.offset, counts: [...s.counts] }; s.saves++; };
  s.crash = () => { s.offset = saved.offset; s.counts = [...saved.counts]; };
  s.savedAt = () => saved.offset;
  return s;
}

// Which orders share a window. Times in minutes; a window is [start, end).
function group(kind, times, size = 2, step = kind === 'sliding' ? 1 : size, gap = 1) {
  const out = [];
  if (kind === 'session') {
    for (const t of times) { const w = out[out.length - 1]; if (w && t < w.end) { w.orders.push(t); w.end = t + gap; } else out.push({ start: t, end: t + gap, orders: [t] }); }
    return out;
  }
  for (let s = Math.floor(times[0] / step) * step - size + step; s <= times[times.length - 1]; s += step) {
    const orders = times.filter(t => t >= s && t < s + size); if (orders.length) out.push({ start: s, end: s + size, orders });
  }
  return out;
}
// The rush (six orders around 7:04) sits right across a tumbling boundary.
const HOUR = [1.1, 1.4, 1.7, 3.3, 3.5, 3.7, 4.2, 4.4, 4.6, 6.2, 6.7];

// Cards with at least `limit` payments in the window that ends now. pays: [{ t, card }], times in seconds.
function suspects(pays, end, size = 10, limit = 3) {
  const n = {};
  for (const p of pays) if (p.t >= end - size && p.t < end) n[p.card] = (n[p.card] || 0) + 1;
  return Object.keys(n).filter(c => n[c] >= limit);
}

if (typeof require !== 'undefined' && require.main === module) {
  const assert = require('assert');
  const run = (wait, riyaAt) => {
    const s = eventTime(wait);
    [...EVENTS, [RIYA, riyaAt]].sort((a, b) => a[1] - b[1]).forEach(e => s.add(e[0]));
    return [s.windows[0].length, s.closed(0)];
  };
  assert.deepStrictEqual(run(0, 6), [6, true]);   // drops Riya and the 7:04.9 straggler
  assert.deepStrictEqual(run(2, 6.5), [8, true]); // everyone counted
  assert.deepStrictEqual(run(2, 7.2), [7, true]); // Riya just missed it
  assert.deepStrictEqual(run(5, 9), [8, true]);
  for (let run = 0; run < 200; run++) { // crash and save at random: every order still counts exactly once
    const j = countingJob(); let crashes = 0;
    while (j.offset < 30) { j.next(); const r = Math.random(); if (r < .2) j.save(); else if (r < .3 && crashes++ < 5) j.crash(); }
    assert.deepStrictEqual(j.counts, [10, 10, 10]);
  }
  const j = countingJob(); for (let i = 0; i < 8; i++) { if (i === 5) j.save(); j.next(); } j.crash();
  assert.deepStrictEqual([j.offset, j.counts], [5, [2, 2, 1]]);
  const sizes = kind => group(kind, HOUR).map(w => w.orders.length);
  assert.deepStrictEqual(sizes('tumbling'), [3, 3, 3, 2]);
  assert.deepStrictEqual(sizes('sliding'), [3, 3, 3, 6, 3, 2, 2]);
  assert.deepStrictEqual(sizes('session'), [3, 6, 2]);
  const pay = (...ts) => ts.map(t => ({ t, card: 'x' })), caught = (pays, step, size, limit) => { for (let e = step; e <= 60; e += step) if (suspects(pays, e, size, limit).length) return e; return null; };
  assert.strictEqual(caught(pay(3, 5.5, 8), 10), 10);              // tumbling sees three in one window
  const split = pay(17.5, 19, 21, 22.5);                           // four payments across the 20 s cut
  assert.strictEqual(caught(split, 10), null);                     // tumbling: two and two, no alert
  assert.strictEqual(caught(split, 5, 5), null);                   // smaller windows cut it too
  assert.strictEqual(caught(split, 2), 22);                        // sliding every 2 s catches it
  console.log('event-time and checkpoint, window and fraud rules ok');
}
