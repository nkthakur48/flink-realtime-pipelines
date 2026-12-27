// The Swiper: build a fraud pipeline, watch it catch a thief, watch it go blind, fix it.
const LAP_AT = [[-240, 0], [240, 0], [240, -160], [-240, -160]], SEGS = LAP_AT.map((a, i) => { const b = LAP_AT[(i + 1) % 4], len = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, len, dx: (b[0] - a[0]) / len, dz: (b[1] - a[1]) / len }; });
const LAP = SEGS.reduce((n, g) => n + g.len, 0);
function lapPoint(s) { s = ((s % LAP) + LAP) % LAP; for (const g of SEGS) { if (s < g.len) return { x: g.a[0] + g.dx * s, z: g.a[1] + g.dz * s, h: Math.atan2(g.dx, g.dz) }; s -= g.len; } }
function lapCar(s, lat) { const a = lapPoint(s - 7), b = lapPoint(s + 7), h = Math.atan2(b.x - a.x, b.z - a.z); return [(a.x + b.x) / 2 - Math.cos(h) * lat, (a.z + b.z) / 2 + Math.sin(h) * lat, h]; } // corners come out rounded
function lapNear(x, z, last) { // how far round the lap the rider is, counting laps
  let best = null, from = 0;
  for (const g of SEGS) { const t = clamp((x - g.a[0]) * g.dx + (z - g.a[1]) * g.dz, 0, g.len), d = Math.hypot(x - g.a[0] - g.dx * t, z - g.a[1] - g.dz * t); if (!best || d < best.d) best = { d, s: from + t }; from += g.len; }
  const step = (((best.s - last + LAP / 2) % LAP) + LAP) % LAP - LAP / 2; return last + step;
}

const coupe = (() => { // a low black car with one red light across the back
  const b = new Batch(); b.box(-1.15, 1.15, .3, .95, -2.4, 2.4, 0xffffff).box(-.95, .95, .95, 1.5, -1.5, .9, 0x141830).box(-1.1, 1.1, 1.15, 1.25, -2.35, -1.9, 0xffffff);
  b.box(-1.05, 1.05, .68, .82, -2.48, -2.4, C(0xff2010).multiplyScalar(4)); for (const s of [-1, 1]) b.box(s * .85 - .22, s * .85 + .22, .6, .8, 2.4, 2.48, C(0xfff2cc).multiplyScalar(4)); return b.geo();
})();
const ROWS = ['#7df5d6', '#8fb4ff', '#ffcf55', '#ff9cc6'];
const BUILD = [
  { at: 150, big: 'Group payments by what?', opts: ['RESTAURANT', 'CARD', 'AMOUNT'], want: 1, no: 'One thief means one card, so count per card' },
  { at: 290, big: 'How many in 10 seconds is fraud?', opts: ['1 PAYMENT', '3 PAYMENTS', '10 PAYMENTS'], want: 1, no: 'One is normal, ten is far too late. Three it is' },
  { at: 430, big: 'When should the alert go out?', opts: ['AT NIGHT', 'NEXT MONTH', 'RIGHT NOW'], want: 2, no: 'Late is useless. Block the card while he is paying' },
];
const FIX = { big: 'How do you catch him?', opts: ['5 SECONDS', 'SLIDING', 'ALERT AT 2'], want: 1, no: ['Smaller windows still have edges. He just splits again', '', 'Honest people pay twice too. You would block them all'] };
let swipe = null;

missions.swiper = () => {
  clearMission(); show(); $('hud').hidden = false; mission = 'swiper'; mode = 'swipe'; only(); carMesh.forEach(m => m.visible = false); $('trap').hidden = false; $('trap').querySelector('canvas').hidden = true;
  swipe = { phase: 'build', built: 0, me: 2, slips: 0, clock: 0, pays: [], due: [], kind: 'tumbling', nextEnd: 10, round: 1, hits: 0, left: 0, thief: 2, alertAt: -9, coins: [], gate: null, gateAt: 0, chased: 0,
    cars: [0, 1, 2, 3].map(i => { const m = new THREE.Mesh(coupe, new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x59608c })); scene.add(m); return { i, m, s: 560 + i * 16, v: 0, lat: i % 2 ? 4.4 : -4.4, spin: 0, stun: 0, tag: null, card: '' }; }) };
  dealCards(); place(-238, 0, Math.PI / 2); setGate(BUILD[0], BUILD[0].at, 11);
  goal(BUILD[0].big, 'Ride through the gate that fits.'); say(['Manager', 'A thief is using stolen cards. We need a trap: a query that never stops running.'], ['Manager', 'Ride through three gates to build it.']); drawSql();
};
function setGate(q, s, lane) { const S = swipe; if (S.gate) discard(S.gate); const p = lapPoint(s); S.gate = gates(p.x, p.z, p.h, lane, q.opts, KIND_COLORS, lane > 8 ? 1.8 : 1.15); S.gateAt = s; S.q = q; S.lane = lane; }
function dealCards() { shuffle([12, 27, 41, 58, 63, 76, 89, 94]).slice(0, 4).forEach((n, i) => { const c = swipe.cars[i]; if (c.tag) { c.m.remove(c.tag); c.tag.material.map.dispose(); } c.card = `Card ${n}`; c.tag = label(c.card, { h: 1.3, color: ROWS[i] }); c.tag.position.y = 3; c.m.add(c.tag); }); }
function drawSql() {
  const S = swipe, on = n => S.built > n, hop = S.kind === 'sliding';
  $('trap').children[0].innerHTML = `${on(2) ? '<b>INSERT INTO fraud_alerts</b>\n' : ''}SELECT card_id, COUNT(*) FROM TABLE(\n  ${hop ? "<b>HOP(payments, ts, 2 SEC, 10 SEC)</b>" : 'TUMBLE(payments, ts, 10 SECONDS)'})\nGROUP BY window, ${on(0) ? '<b>card_id</b>' : '...'}\nHAVING COUNT(*) >= ${on(1) ? '<b>3</b>' : '...'}`;
}
function plan(thief) { // who pays when, from now on. Honest cards never reach three in ten seconds.
  const S = swipe; S.due = [];
  S.cars.forEach(c => { if (c.i === S.thief) return; for (let t = S.clock + rand2(.5, 4); t < S.clock + 240; t += rand2(6.6, 8.6)) S.due.push({ t, c }); });
  thief.forEach(t => S.due.push({ t, c: S.cars[S.thief] })); S.due.sort((a, b) => a.t - b.t);
}
const rand2 = (a, b) => a + Math.random() * (b - a);
const splitAt = b => [b - 2.5, b - 1, b + 1, b + 2.5];
const nextCut = pad => Math.ceil((swipe.clock + pad) / 10) * 10;

hooks.swipe = dt => {
  const S = swipe, was = S.me; S.me = lapNear(pos.x, pos.z, S.me);
  if (S.gate && was < S.gateAt && S.me >= S.gateAt) throughGate();
  if (S.phase !== 'build') { S.clock += dt; payments(); }
  drive(dt);
  if (S.phase === 'chase') { boost = clamp(boost + dt * .12); if ((S.left -= dt) <= 0) return endSwiper(false); goal('Ram the red car', `${Math.ceil(S.left)} s before he gets away. Hold Shift to boost.`); }
  for (const o of [...S.coins]) { o.age += dt; o.m.position.y += dt * 5; o.m.scale.setScalar(Math.max(.01, 1 - o.age)); if (o.age > 1) { scene.remove(o.m); S.coins.splice(S.coins.indexOf(o), 1); } }
  drawStrip();
};
function throughGate() {
  const S = swipe, p = lapPoint(S.gateAt), lat = -(pos.x - p.x) * Math.cos(p.h) + (pos.z - p.z) * Math.sin(p.h); if (Math.abs(lat) > 18) return;
  const pick = lat < -S.lane / 2 ? 0 : lat > S.lane / 2 ? 2 : 1, ok = pick === S.q.want, q = S.q; if (!ok) S.slips++; sound.fx(ok ? 'pick' : 'wrong');
  const g = S.gate; S.gate = null; discard(g);
  if (S.phase === 'build') {
    toast(ok ? q.opts[pick] : `Not ${q.opts[pick].toLowerCase()}`, ok ? 'Added to your trap' : q.no, 1.9); S.built++; drawSql();
    const n = BUILD[S.built]; if (n) { setGate(n, n.at, 11); goal(n.big, 'Ride through the gate that fits.'); return later(1.2, () => toast(n.big, '', 2)); }
    S.phase = 'watch'; $('trap').querySelector('canvas').hidden = false; plan([3, 5.5, 8]);
    goal('Follow the four cars', 'One of them is the thief. Let the trap find him.'); say(['Manager', 'The trap is live. Four cars, four cards. Do not touch anyone before the alert.']); return;
  }
  if (!ok) { toast('That will not do it', q.no[pick], 2.8); return later(4, () => S.phase === 'blind' && offerFix()); }
  S.kind = 'sliding'; S.nextEnd = Math.ceil(S.clock / 2) * 2; S.phase = 'watch'; drawSql(); plan(splitAt(nextCut(3)));
  toast('Sliding window', 'A new 10-second window every 2 seconds', 2.6); goal('Stay on them', 'Every cut is now covered by another window.'); say(['Manager', 'Now the windows overlap. Let him try his trick again.']);
}
function payments() {
  const S = swipe;
  while (S.due.length && S.due[0].t <= S.clock) {
    const { t, c } = S.due.shift(); S.pays.push({ t, card: c.i }); sound.fx('drop');
    const m = new THREE.Mesh(ball(.55), new THREE.MeshBasicMaterial({ color: C(ROWS[c.i]).multiplyScalar(2) })); m.position.copy(c.m.position).setY(2.6); scene.add(m); S.coins.push({ m, age: 0 });
  }
  while (S.clock >= S.nextEnd) { // a window closes: the only moment a windowed query can answer
    const hit = suspects(S.pays, S.nextEnd); const end = S.nextEnd; S.nextEnd += S.kind === 'sliding' ? 2 : 10;
    if (S.phase === 'watch' && hit.length) return alertOn(end);
    if (S.phase === 'watch' && S.round === 2 && S.kind === 'tumbling' && end >= S.cut + 10) { S.phase = 'blind'; sound.fx('wrong'); toast('No alert', 'He paid 4 times in 5 seconds and nobody noticed', 3.4); say(['Manager', 'He pays twice before the cut and twice after. Each window only sees two!'], ['Manager', 'Fix the trap. A gate is coming up.']); goal('The trap is blind', 'His payments fall on both sides of the cut.'); return later(3, offerFix); }
  }
}
function offerFix() { // a gate on the next straight, clear of the corners
  let s = swipe.me + 150; const { in: at, len } = localOf(s);
  if (at < 40) s += 40 - at; else if (len - at < 30) s += len - at + 40;
  setGate(FIX, s, lapPoint(s).z === 0 ? 11 : 7); goal(FIX.big, 'Ride through the gate that fits.');
}
function localOf(s) { s = ((s % LAP) + LAP) % LAP; for (const g of SEGS) { if (s < g.len) return { in: s, len: g.len }; s -= g.len; } }
function alertOn(end) {
  const S = swipe, c = S.cars[S.thief]; S.phase = 'chase'; S.alertAt = S.clock; S.alertEnd = end; S.hits = 0; S.left = 60; S.due = S.due.filter(d => d.c !== c); only('thief'); boost = 1;
  c.m.material.color.set(0xff3a28); sound.fx('siren'); toast('Fraud alert', `${c.card}: 3 payments in 10 seconds`, 2.6); goal('Ram the red car', 'Hold Shift to boost into him.'); say(['Manager', S.round === 1 ? 'That is him! Bump him off the road!' : 'Got him! The sliding window saw it. Do not lose him now!']);
}
function drive(dt) {
  const S = swipe, speed = vel.length();
  for (const c of S.cars) {
    const gap = c.s - S.me, him = c.i === S.thief && S.phase === 'chase';
    let v = S.phase === 'build' ? (S.me > 360 ? 24 : 0) : him ? gap < 4 ? 58 /* overtaken: he shoots past again */ : clamp(27 + (18 - gap) * .3, 18, 32 - S.hits * 2) /* every hit tires him */ : S.phase === 'chase' ? 15 : clamp(28 + (34 + c.i * 13 - gap) * .5, 9, 54);
    if (T < c.stun) v = 13;
    c.v += (v - c.v) * Math.min(1, dt * 3); c.s += c.v * dt;
    const lat = him ? Math.sin(T * 1.25) * 5 : S.phase === 'chase' ? Math.sign(c.lat) * 7 : c.lat; c.now = c.now === undefined ? lat : c.now + (lat - c.now) * Math.min(1, dt * 3);
    c.spin = Math.max(0, c.spin - dt * 1.1); const [x, z, h] = lapCar(c.s, c.now); c.m.position.set(x, 0, z); c.m.rotation.y = h + ease(c.spin) * Math.PI * 2; c.x = x; c.z = z;
    const dx = pos.x - x, dz = pos.z - z, d = Math.hypot(dx, dz);
    if (d < 4.2 && d > 0) {
      pos.x += dx / d * (4.2 - d); pos.z += dz / d * (4.2 - d); if (T < (c.safe || 0)) continue; c.safe = T + 1.2;
      const rammed = gap > 0 && speed > c.v + 2; bump(.5); vel.multiplyScalar(.75);
      if (him && rammed) hitThief(c); else if (rammed && c.i !== S.thief) { S.slips++; sound.fx('wrong'); toast('Innocent driver', 'No alert, no ramming', 1.8); } else if (rammed && S.phase !== 'chase') toast('No proof yet', 'Wait for the alert', 1.6);
    }
  }
  if (S.phase === 'chase') { const c = S.cars[S.thief]; Object.assign(marks.thief, { x: c.x, z: c.z }); marks.thief.g.position.set(c.x, 0, c.z); }
}
function hitThief(c) {
  const S = swipe, need = S.round === 1 ? 2 : 3; S.hits++; shake = 1; boost = clamp(boost + .5); c.spin = 1; c.stun = T + .9; post.u.flash.value = calm ? .1 : .3; sound.fx('shut');
  for (let n = 0; n < 30; n++) { const q = puffs[nextPuff++ % SPRAY]; q.life = 1; q.p.set(c.x, 1, c.z); q.v.set(vel.x * .6 + (Math.random() - .5) * 24, Math.random() * 11, vel.z * .6 + (Math.random() - .5) * 24); }
  if (S.hits < need) return S.left += 8, toast(`Hit ${S.hits} of ${need}`, '', 1.2);
  if (S.round === 2) return endSwiper(true);
  // he gets away once, and comes back smarter
  S.round = 2; S.phase = 'watch'; only(); c.m.material.color.set(0x59608c); S.thief = pick([0, 1, 2, 3].filter(i => i !== c.i)); S.pays = []; dealCards(); S.cut = nextCut(6); plan(splitAt(S.cut));
  toast('He swapped cars', 'New car, new card', 3); goal('Follow the four cars', 'He knows about your trap now.'); say(['Swiper', 'Three in one window? Cute. I know where your windows end.'], ['Manager', 'New cards. Watch the strip and wait for the alert.']);
}
function drawStrip() {
  const S = swipe, cv = $('trap').children[1], g = cv.getContext('2d'); if (cv.hidden) return;
  const X = t => 118 + (t - S.clock + 18) / 21 * 520, chasing = S.phase === 'chase', end = chasing ? S.alertEnd : S.nextEnd, start = end - 10;
  g.clearRect(0, 0, 720, 280); g.save(); g.beginPath(); g.rect(114, 0, 530, 280); g.clip();
  g.fillStyle = chasing ? 'rgba(255,74,46,.35)' : S.kind === 'sliding' ? 'rgba(255,111,174,.28)' : 'rgba(79,232,192,.22)'; g.fillRect(X(start), 22, X(end) - X(start), 236);
  g.strokeStyle = '#ffffff90'; g.lineWidth = 3; g.setLineDash([8, 7]);
  if (S.kind === 'tumbling') for (let t = Math.floor((S.clock - 18) / 10) * 10; t <= S.clock + 4; t += 10) { g.beginPath(); g.moveTo(X(t), 10); g.lineTo(X(t), 268); g.stroke(); }
  g.setLineDash([]);
  S.pays.forEach(p => { if (p.t < S.clock - 19) return; g.fillStyle = ROWS[p.card]; g.beginPath(); g.arc(X(p.t), 52 + p.card * 59, 13, 0, 7); g.fill(); });
  g.fillStyle = '#fff'; g.fillRect(X(S.clock) - 2, 10, 4, 258); g.restore(); g.textBaseline = 'middle';
  S.cars.forEach(c => { const y = 54 + c.i * 59, n = S.pays.filter(p => p.card === c.i && p.t >= start && p.t < end).length; g.font = '600 27px "Plex Sans", sans-serif'; g.fillStyle = ROWS[c.i]; g.fillText(c.card, 0, y); g.font = '600 38px "Plex Sans", sans-serif'; g.fillStyle = n > 2 ? '#ff4a2e' : '#fff'; g.fillText(n, 672, y); });
}
function endSwiper(ok) {
  const S = swipe, c = S.cars[S.thief]; mode = 'cine'; only(); vel.multiplyScalar(.15); lines = []; $('say').hidden = true; sound.fx(ok ? 'win' : 'fail'); if (ok) sound.fx('siren');
  const [x, z, h] = lapCar(c.s, 0); shot = ok ? { p: new THREE.Vector3(x - Math.sin(h) * 11 + Math.cos(h) * 4, 5, z - Math.cos(h) * 11 - Math.sin(h) * 4), l: new THREE.Vector3(c.x, 1, c.z) } : { p: new THREE.Vector3(pos.x - Math.sin(heading) * 14, 9, pos.z - Math.cos(heading) * 14), l: new THREE.Vector3(x, 1, z) };
  toast(ok ? 'Caught' : 'He got away', ok ? 'One query, running all the time' : 'Boost into him before the time runs out', 3.4); goal(ok ? 'The Swiper is off the road' : 'The Swiper escaped', ok ? "Riya's money is safe." : 'Try again.');
  later(3.8, () => { mode = 'result'; card(ok ? 3 - (S.slips > 0) - (S.slips > 2) : 0, ok ? 'You caught the Swiper' : 'The Swiper got away', ok ? `Same rule, same payments. The tumbling window missed him because its edge split four payments into two and two. ${S.slips ? `Slips on the way: ${S.slips}.` : 'And you did not make a single wrong call.'}` : 'The trap worked: the alert came in time. The chase did not. Save your boost for when he is close.',
    { 'The pipeline': 'Payments in, grouped by card, counted in a window, alerts out.', 'The blind spot': 'A tumbling window can cut one burst into two harmless halves.', 'The fix': 'Overlapping windows. The price is more windows to keep in memory, and repeat alerts for one burst.' },
    "INSERT INTO fraud_alerts SELECT window_end, card_id, COUNT(*), SUM(amount) FROM TABLE(HOP(TABLE orders, DESCRIPTOR(ts), INTERVAL '2' SECOND, INTERVAL '10' SECOND)) GROUP BY window_start, window_end, card_id HAVING COUNT(*) >= 3;", 'Ride again'); });
}
WHO.Swiper = '#ff4a2e';
cleaners.push(() => { $('trap').hidden = true; if (!swipe) return; swipe.cars.forEach(c => { c.tag.material.map.dispose(); scene.remove(c.m); }); swipe.coins.forEach(o => scene.remove(o.m)); if (swipe.gate) discard(swipe.gate); swipe = null; });
