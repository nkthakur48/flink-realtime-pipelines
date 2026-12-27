// Head Count (filter, keyBy, state) and Rush Hour (windows).
const shopNames = ['Biryani', 'Pizza', 'Burger'], shopColors = [RED, BLUE, YELLOW];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function discard(g) { scene.remove(g); g.traverse(o => { if (o.isMesh) o.geometry.dispose(); if (o.isSprite) o.material.map.dispose(); }); }
function takeOrb(o) { const k = orbs.indexOf(o); if (k >= 0) orbs.splice(k, 1); scene.remove(o.m); }

/* ---------- three gates side by side: posts, a lit beam and a pane of glass per lane ---------- */
function gates(x, z, h, lane, names, colors, size) {
  const g = new THREE.Group(), b = new Batch();
  names.forEach((name, i) => {
    const c = C(colors[i]).multiplyScalar(1.7), at = -(i - 1) * lane, e = lane / 2 - .15; // local -x is the rider's right
    b.box(at - e - .15, at - e + .1, 0, 8, -.2, .2, c).box(at + e - .1, at + e + .15, 0, 8, -.2, .2, c).box(at - e, at + e, 7.6, 8, -.2, .2, c);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(lane - .5, 7.6), new THREE.MeshBasicMaterial(additive({ color: colors[i], opacity: .16, side: THREE.DoubleSide }))); pane.position.set(at, 3.8, 0); g.add(pane);
    const l = label(name, { h: size, color: '#' + C(colors[i]).lerp(C(0xffffff), .35).getHexString() }); l.position.set(at, 8.4 + size / 2, 0); g.add(l);
  });
  g.add(b.mesh()); g.position.set(x, 0, z); g.rotation.y = h; scene.add(g); return g;
}

/* ---------- Head Count ---------- */
// One order per block of a ride through town that ends on the boulevard.
const RIDE = [[-240, 160], [240, 160], [240, -160], [-160, -160], [-160, 0], [80, 0]];
const LEGS = RIDE.slice(1).flatMap(([bx, bz], i) => {
  const [ax, az] = RIDE[i], n = Math.round(Math.hypot(bx - ax, bz - az) / 80), dx = (bx - ax) / n / 80, dz = (bz - az) / n / 80;
  return Array.from({ length: n }, (_, k) => ({ x: ax + dx * 80 * k, z: az + dz * 80 * k, dx, dz, h: Math.atan2(dx, dz), pick: i && !k ? 38 : 24, gate: k === n - 1 ? 58 : 68, corner: !k })); // more room around the turns
});
const LANE = 7, COUNT_TIME = 90;
const onLeg = (l, s, lat) => [l.x + l.dx * s - Math.cos(l.h) * lat, l.z + l.dz * s + Math.sin(l.h) * lat];
let heads = null;

missions.heads = () => {
  clearMission(); show(); $('hud').hidden = false; mission = 'heads'; mode = 'count'; carMesh.forEach(m => m.visible = false);
  const shops = shuffle([...Array(9).fill(0), ...Array(7).fill(1), ...Array(LEGS.length - 16).fill(2)]);
  heads = { k: 0, picked: false, left: COUNT_TIME, carry: [], counts: [0, 0, 0], right: 0, bad: 0, missed: 0, done: 0, view: [], stack: new THREE.Group(),
    plan: shops.map((shop, i) => { // never more than one lane to cross at a time, and after a turn the order waits mid-road
      const near = (a, b) => Math.abs(a - b) < 2, lanes = shuffle([-1, 0, 1]);
      const lane = LEGS[i].corner ? 0 : lanes.find(n => near(n, shop - 1) && near(n, shops[i - 1] - 1));
      return { shop, lane, cancelled: i === 1 || (i > 2 && Math.random() < .55) ? lanes.find(n => n !== lane) : null };
    }) };
  scene.add(heads.stack); $('count').hidden = false; only('next');
  place(-246, 160, Math.PI / 2); showBlock(); showBlock();
  goal('Sort the orders', 'Pick one up, then ride through the gate with its colour.'); toast('Head Count', 'Which restaurant is busiest?', 2.6);
  say(['Manager', 'Each restaurant has its own lane. Same colour, same lane, every time.']);
};
function showBlock() { // draws the block after the last one shown
  const i = heads.k + heads.view.length, l = LEGS[i], p = heads.plan[i]; if (!l) return;
  const at = (lane, shop) => { const o = addOrb(0, shop, true); [o.x, o.z] = onLeg(l, l.pick, lane * LANE); return o; };
  const v = { order: at(p.lane, p.shop), dud: null, gate: null };
  if (p.cancelled !== null) {
    v.dud = at(p.cancelled, p.shop); v.dud.m.material.color.setHex(0x6b7190); v.dud.m.children[0].visible = false;
    const t = label('CANCELLED', { h: 1.1, color: '#c3c8de' }); t.position.y = 2.2; v.dud.m.add(t);
  }
  v.redraw = () => { if (v.gate) discard(v.gate); const [x, z] = onLeg(l, l.gate, 0); v.gate = gates(x, z, l.h, LANE, shopNames.map((n, j) => `${n} ${heads.counts[j]}`), shopColors, 1.35); };
  v.redraw(); heads.view.push(v);
}
hooks.count = dt => {
  const H = heads, l = LEGS[H.k], v = H.view[0], p = H.plan[H.k], rx = pos.x - l.x, rz = pos.z - l.z;
  const s = rx * l.dx + rz * l.dz, lat = -rx * Math.cos(l.h) + rz * Math.sin(l.h), here = Math.abs(lat) < 13 && s > 0 && s < 80;
  const touch = (o, r) => o && Math.hypot(pos.x - o.x, pos.z - o.z) < r;
  if (touch(v.order, 4.6)) { H.carry.push(p.shop); takeOrb(v.order); v.order = null; H.picked = true; sound.fx('pick'); hero.cargo.visible = true; hero.cargo.material.color.set(shopColors[p.shop]).multiplyScalar(2.4); }
  if (touch(v.dud, 3)) { H.carry.push(-1); takeOrb(v.dud); v.dud = null; H.bad++; sound.fx('wrong'); toast('That one was cancelled', 'Now it will be counted too', 1.8); }
  if (here && s > l.pick + 6 && !H.picked) { H.picked = true; H.missed++; sound.fx('wrong'); toast('Missed one', 'A stream does not come round again', 1.8); }
  if (here && s >= l.gate) {
    const lane = lat < -LANE / 2 ? 0 : lat > LANE / 2 ? 2 : 1;
    for (const c of H.carry) {
      const [bx, bz] = [170, (lane - 1) * 11], n = H.counts[lane]++;
      const b = new THREE.Mesh(box(6, 2.1, 6), new THREE.MeshBasicMaterial({ color: C(c < 0 ? 0x6b7190 : shopColors[c]).multiplyScalar(.8) })); b.position.set(bx, 1.2 + n * 2.4, bz); H.stack.add(b);
      if (c === lane) { H.right++; sound.fx('drop'); } else if (c >= 0) { sound.fx('wrong'); toast('Wrong lane', `${shopNames[c]}'s count is now split between two lanes`, 2); }
    }
    H.carry = []; hero.cargo.visible = false; H.picked = false; H.k++;
    [v.order, v.dud].forEach(o => o && takeOrb(o)); const old = H.view.shift(); H.passed && discard(H.passed); H.passed = old.gate; // keep the gate behind us for a block
    if (H.view[0]) H.view[0].redraw(); showBlock();
    if (H.k === 1) { goal('Leave the grey ones', 'Cancelled orders must not be counted. Ride round them.'); say(['Manager', 'Grey means cancelled. Filter those out before the gate.']); }
    if (H.k === 2) { goal('Sort the orders', 'Match the colour. Skip the grey.'); say(['Manager', 'See the numbers? Every gate knows its own total so far. That memory is called state.']); }
    if (H.k === LEGS.length) return endHeads(true);
  }
  if ((H.left -= dt) <= 0) { H.left = 0; return endHeads(false); }
  // the trail points at the order, then at the gates; it gives the lane away only on the first two
  const q = H.plan[H.k], [tx, tz] = onLeg(LEGS[H.k], H.picked ? LEGS[H.k].gate : LEGS[H.k].pick, H.picked ? (H.k < 2 && H.carry.length ? (q.shop - 1) * LANE : 0) : q.lane * LANE);
  marks.next.x = tx; marks.next.z = tz; marks.next.g.position.set(tx, 0, tz); marks.next.g.visible = false; // the orbs are easy to see, a pillar of light would hide the lanes
  tallyHeads();
};
function tallyHeads() {
  const out = $('count').querySelectorAll('output');
  $('count').children[0].textContent = 'Rush ends in'; $('cLeft').textContent = `${Math.ceil(heads.left)} s`; $('cLeft').classList.toggle('soon', heads.left <= 15);
  $('cAll').textContent = `${heads.right} of ${LEGS.length}`; heads.counts.forEach((n, i) => out[i + 2].textContent = n);
  $('cLast').textContent = 'Cancelled let in'; $('cSave').textContent = heads.bad;
}
function endHeads(done) {
  const H = heads, n = LEGS.length; tallyHeads(); mode = 'cine'; only(); vel.multiplyScalar(.3); lines = []; $('say').hidden = true; sound.fx(done ? 'win' : 'fail');
  H.counts.forEach((c, i) => { const l = label(`${shopNames[i]} ${c}`, { h: 3 }); l.position.set(170, c * 2.4 + 3.5, (i - 1) * 11); H.stack.add(l); });
  camPos.set(80, 9, 0); camLook.set(170, 4, 0); shot = { p: new THREE.Vector3(106, 24, 0), l: new THREE.Vector3(170, 18, 0) };
  const top = H.counts.indexOf(Math.max(...H.counts));
  toast(`${shopNames[top]} is busiest`, H.right === n && !H.bad ? 'Every block is one order' : top && done ? 'Or is it? Biryani had the most orders. Look at the stripes' : 'Look for blocks in the wrong tower', 4);
  later(4.5, () => {
    mode = 'result';
    card(!done || H.right < n * .7 ? 0 : 1 + (H.bad === 0) + (H.right === n), done ? `${H.right} of ${n} orders in the right lane` : 'The rush ended before you did',
      `Cancelled orders let in: ${H.bad}. Orders missed: ${H.missed}. ` + (H.right === n && !H.bad ? 'So you can trust all three totals.' : H.right + H.missed < n && done ? 'An order in the wrong lane makes two totals wrong at once.' : 'Every slip leaves a total that is a little bit wrong.'),
      { Filter: 'Drop what you do not need before counting it.', keyBy: 'Same restaurant, same lane, always. So one place holds its whole count.', State: 'The total a lane remembers from one order to the next.' },
      "SELECT restaurant, COUNT(*) FROM orders WHERE status <> 'cancelled' GROUP BY restaurant;", 'Ride again');
  });
}
hero.cargo.material = hero.cargo.material.clone();
cleaners.push(() => {
  carMesh.forEach(m => m.visible = true); hero.cargo.material.color.set(RED).multiplyScalar(2.4);
  if (heads) { heads.view.forEach(v => discard(v.gate)); if (heads.passed) discard(heads.passed); discard(heads.stack); heads = null; }
});

/* ---------- Rush Hour ---------- */
const hourX = t => -120 + 40 * t, KINDS = ['tumbling', 'sliding', 'session'], KIND_COLORS = [MINT, PINK, YELLOW];
const ASKS = [
  { who: 'Manager', title: 'Orders in every 2-minute slot', ask: 'For the bill: how many orders in each 2-minute slot? Count every order exactly once.', want: 'tumbling', say: {
    tumbling: '3 + 3 + 3 + 2 = 11. Slots sit back to back, so every order is billed once.',
    sliding: 'These windows overlap, so the same order lands in two of them. The bill says 22 orders. There were 11.',
    session: 'These windows start and stop with the orders. I asked for every 2 minutes, on the clock.' } },
  { who: 'Riya', title: 'How big was each rush?', ask: 'How many orders came in each rush? A rush is over when it has been quiet for a minute.', want: 'session', say: {
    tumbling: 'The big rush got cut in half at 7:04: 3 on one side and 3 on the other. It was one rush of 6.',
    sliding: 'You got 7 answers, but there were only 3 rushes. The same orders keep showing up.',
    session: '3 rushes, of 3, 6 and 2 orders. Each window stayed open until it went quiet.' } },
  { who: 'Manager', title: 'Alarm: 5 orders within 2 minutes', ask: 'Warn the kitchen if ANY 2 minutes has 5 orders or more. Do not miss one.', want: 'sliding', say: {
    tumbling: 'No alarm! The rush fell across 7:04, so each slot only saw 3. The kitchen was swamped.',
    sliding: 'Alarm at 7:05! The window from 7:03 to 7:05 saw all 6. Overlap leaves nowhere to hide.',
    session: 'It found the 6, but only after everything went quiet. And a session has no fixed length, so it is not "within 2 minutes".' } },
];
let hour = null;
const hourMarks = new THREE.Group(); hourMarks.visible = false; scene.add(hourMarks);
for (let t = 0; t <= 8; t++) { const l = label(clock(t), { h: 3.4 }); l.position.set(hourX(t), 3, 17); hourMarks.add(l); }

function glass(w, i, kind) { // one window as a hall of glass; overlapping ones get different sizes so both stay visible
  const x0 = hourX(w.start) + .4, x1 = hourX(w.end) - .4, odd = i % 2, color = KIND_COLORS[KINDS.indexOf(kind)], half = kind === 'sliding' && odd ? 11 : 15, h = kind === 'sliding' && odd ? 9 : 13;
  const g = new THREE.Group(), b = new Batch(), tint = kind === 'sliding' && odd ? 0x8fb4ff : color, c = C(tint).multiplyScalar(1.7), t = .35;
  for (const x of [x0, x1 - t]) b.box(x, x + t, 0, h, -half, -half + t, c).box(x, x + t, 0, h, half - t, half, c).box(x, x + t, h - t, h, -half, half, c);
  for (const z of [-half, half - t]) b.box(x0, x1, h - t, h, z, z + t, c);
  const pane = new THREE.Mesh(box(x1 - x0, h, half * 2), new THREE.MeshBasicMaterial(additive({ color: tint, opacity: .05, side: THREE.DoubleSide }))); pane.position.set((x0 + x1) / 2, h / 2, 0);
  const n = w.orders.length, l = label(String(n), { h: 9, through: true, color: n > 4 ? '#ff8a72' : '#' + C(tint).getHexString() }); l.position.set((x0 + x1) / 2, h + 5, odd && kind === 'sliding' ? 24 : -24);
  g.add(b.mesh(), pane, l); g.scale.y = .01; g.born = T; scene.add(g); hour.glass.push(g);
}
const wipe = () => hour.glass.splice(0).forEach(discard);
const OVERHEAD = { p: new THREE.Vector3(40, 205, 9), l: new THREE.Vector3(40, 0, 0) };
function layOrders() { orbs.splice(0).forEach(o => scene.remove(o.m)); HOUR.forEach((t, i) => { const o = addOrb(t, i, true); o.x = hourX(t); o.z = [-5, 4, -1, 6, -4, 1][i % 6]; }); }

missions.hour = () => {
  clearMission(); show(); $('hud').hidden = false; mission = 'hour'; only(); hourMarks.visible = true;
  hour = { q: 0, wrong: 0, kind: null, wins: [], glass: [], portal: null }; layOrders(); place(-238, 0, Math.PI / 2);
  if (missions.hour.seen) return ask(); // the demo plays once
  missions.hour.seen = true; mode = 'demo2'; shot = OVERHEAD; camPos.set(40, 120, 40); camLook.set(40, 0, 0);
  goal('Three ways to group', 'Same orders each time. Press Enter to skip.');
  const showKind = (at, kind, big, small) => later(at, () => { wipe(); group(kind, HOUR).forEach((w, i) => later(i * .22, () => { glass(w, i, kind); sound.fx('drop'); })); toast(big, small, 4.4); });
  toast('One street, eight minutes', 'Each light is an order', 2.8);
  showKind(3, 'tumbling', 'Tumbling', 'Back to back, 2 minutes each');
  showKind(8, 'sliding', 'Sliding', '2 minutes each, a new one every minute');
  showKind(13.5, 'session', 'Session', 'Open until it goes quiet for a minute');
  later(18.5, ask);
};
function ask() {
  after = []; wipe(); layOrders(); shot = null; mode = 'sort'; hour.kind = null; only(); $('toast').textContent = '';
  const a = ASKS[hour.q]; place(-238, 0, Math.PI / 2);
  if (hour.portal) discard(hour.portal);
  hour.portal = gates(-150, 0, Math.PI / 2, 11, ['TUMBLING', 'SLIDING', 'SESSION'], KIND_COLORS, 2.4);
  goal(`${hour.q + 1} of 3: ${a.title}`, 'Ride through the gate that answers it.'); say([a.who, a.ask]); lineEnd = T + 14;
}
hooks.sort = () => {
  const H = hour, a = ASKS[H.q];
  if (!H.kind) {
    if (pos.x < -150 || Math.abs(pos.z) > 18) return;
    H.kind = KINDS[pos.z < -5.5 ? 0 : pos.z > 5.5 ? 2 : 1]; H.wins = group(H.kind, HOUR).map((w, i) => ({ ...w, i })); sound.fx('whoosh'); only('end');
    goal(a.title, `Your ${H.kind} windows close behind you as you ride.`); $('say').hidden = true;
    toast(H.kind[0].toUpperCase() + H.kind.slice(1), 'Ride to 7:08 and see what comes out', 2);
  }
  if (Math.abs(pos.z) < 18) {
    for (const o of [...orbs]) if (pos.x > o.x && !o.seen) { o.seen = true; o.m.scale.setScalar(.6); boost = clamp(boost + .06); sound.fx('drop'); }
    while (H.wins.length && pos.x > hourX(H.wins[0].end)) { const w = H.wins.shift(); glass(w, w.i, H.kind); sound.fx('pick'); toast(`${w.orders.length} orders`, '', .9); }
    if (pos.x > 203) verdict();
  }
};
function verdict() {
  const H = hour, a = ASKS[H.q], ok = H.kind === a.want; mode = 'cine'; only(); vel.multiplyScalar(.2); shot = OVERHEAD;
  H.wins.splice(0).forEach(w => glass(w, w.i, H.kind)); orbs.forEach(o => o.m.scale.setScalar(1)); if (!ok) H.wrong++;
  sound.fx(ok ? 'win' : 'fail'); toast(ok ? 'That answers it' : 'Not the right window', group(H.kind, HOUR).map(w => w.orders.length).join(', '), 7);
  goal(a.title, ok ? 'Question answered.' : 'Same orders, try another gate.'); say([a.who, a.say[H.kind]]); lineEnd = T + 8;
  later(8, () => {
    if (!ok) return ask();
    if (++H.q < ASKS.length) return ask();
    mode = 'result'; $('say').hidden = true;
    card(Math.max(1, 3 - H.wrong), H.wrong ? 'Three questions answered' : 'Three questions, three right windows', `The same 11 orders every time. Only the grouping changed, and so did the answer.${H.wrong ? ` Wrong gates: ${H.wrong}.` : ''}`,
      { Tumbling: 'Back to back. Every order counts once.', Sliding: 'Overlapping. Catches a rush that crosses a boundary, and an order can count twice.', Session: 'Stays open while orders keep coming, closes after a quiet gap.' },
      "FROM TABLE(HOP(TABLE orders, DESCRIPTOR(ts), INTERVAL '1' MINUTE, INTERVAL '2' MINUTE))  -- HOP is sliding. The others are TUMBLE and SESSION.", 'Ride again');
  });
}
addEventListener('keydown', e => { if (e.code === 'Enter' && mode === 'demo2' && !e.repeat) ask(); });
const growGlass = () => { if (hour) for (const g of hour.glass) g.scale.y = calm ? 1 : ease((T - g.born) / .35) || .01; };
for (const m of ['sort', 'demo2', 'cine']) { const f = hooks[m]; hooks[m] = dt => { if (f) f(dt); growGlass(); }; }
cleaners.push(() => { hourMarks.visible = false; if (hour) { wipe(); if (hour.portal) discard(hour.portal); hour = null; } });
