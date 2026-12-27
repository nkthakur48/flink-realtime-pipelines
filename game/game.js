const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MINUTE = 22;          // real seconds per story minute
const START = 4;            // the mission starts at 7:04
const clock = t => `7:${String(Math.max(0, Math.floor(t + 1e-6))).padStart(2, '0')}`;

/* ---------- renderer with a small hand-made bloom ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), powerPreference: 'high-performance' });
const camera = new THREE.PerspectiveCamera(62, 1, .3, 2000);
const post = (() => {
  const rt = (samples = 0) => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples, depthBuffer: samples > 0 });
  const main = rt(4), a = rt(), b = rt(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const mat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D t;' + fragmentShader });
  const bright = mat({ t: { value: null } }, 'void main(){ vec3 c=min(texture2D(t,v).rgb,vec3(6.)); float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(.55,1.3,l),1.); }');
  const blur = mat({ t: { value: null }, d: { value: new THREE.Vector2() } }, 'uniform vec2 d; void main(){ vec3 c=texture2D(t,v).rgb*.227; c+=(texture2D(t,v+d*1.38).rgb+texture2D(t,v-d*1.38).rgb)*.316; c+=(texture2D(t,v+d*3.23).rgb+texture2D(t,v-d*3.23).rgb)*.0703; gl_FragColor=vec4(c,1.); }');
  const final = mat({ t: { value: null }, g: { value: null }, rush: { value: 0 }, grey: { value: 0 }, flash: { value: 0 }, speed: { value: 0 }, seed: { value: 0 } }, `uniform sampler2D g; uniform float rush, grey, flash, speed, seed;
    void main(){ vec2 o=(v-.5)*rush*.02; vec3 c=vec3(texture2D(t,v+o).r,texture2D(t,v).g,texture2D(t,v-o).b);
      float edge=smoothstep(.27,.7,length((v-vec2(.5,.4))*vec2(1.25,1.))); float dither=fract(sin(dot(v,vec2(12.99,78.23))+seed)*43758.5);
      if(speed>.01&&edge>.01){ vec2 d=(vec2(.5,.55)-v)*speed*edge*.13; vec3 s=c; for(int i=1;i<10;i++) s+=min(texture2D(t,v+d*(float(i)-dither)/9.).rgb,vec3(5.)); c=s/10.; } // the edges streak, the rider stays sharp
      c+=texture2D(g,v).rgb*.75;
      c*=1.12; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2));
      c=mix(c*vec3(.95,.99,1.06),c*vec3(1.05,1.01,.95),smoothstep(.15,.75,dot(c,vec3(.3,.6,.1))))+(dither-.5)*.022; // cool shadows, warm lights, a little grain
      c=mix(c,vec3(dot(c,vec3(.3,.6,.1)))*vec3(.8,.92,1.15),grey);
      c*=1.-.55*pow(length(v-.5)*1.25,2.6); gl_FragColor=vec4(mix(c,vec3(.8,1.,.93),flash),1.); }`);
  const pass = (m, src, dst) => { quad.material = m; m.uniforms.t.value = src.texture; renderer.setRenderTarget(dst); renderer.render(quad, cam); };
  return {
    u: final.uniforms,
    size(w, h) { main.setSize(w, h); a.setSize(w >> 2, h >> 2); b.setSize(w >> 2, h >> 2); },
    render() {
      renderer.setRenderTarget(main); renderer.render(scene, camera);
      pass(bright, main, a);
      for (const r of [1, 2, 4]) { blur.uniforms.d.value.set(r / a.width, 0); pass(blur, a, b); blur.uniforms.d.value.set(0, r / a.height); pass(blur, b, a); }
      final.uniforms.g.value = a.texture; pass(final, main, null);
    },
  };
})();
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight, false);
  post.size(renderer.domElement.width, renderer.domElement.height);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

/* ---------- mission props ---------- */
// The watermark: a wall of light across the whole city.
const wall = new THREE.Mesh(new THREE.PlaneGeometry(500, 130), new THREE.ShaderMaterial(additive({
  side: THREE.DoubleSide, uniforms: { time: { value: 0 } },
  vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 p; uniform float time; void main(){ float y=p.y+65.; float near=1.-smoothstep(17.,24.,abs(p.x));
    float a=exp(-y*.03)*(.14+.34*near); a*=.75+.25*sin(y*1.6-time*5.); a+=near*(exp(-y*1.2)*2.+.12*step(.93,fract(p.x*.25+sin(floor(y*.3))*.3)));
    gl_FragColor=vec4(vec3(.16,.42,1.5)*a,1.); }`,
})));
wall.rotation.y = Math.PI / 2; wall.position.y = 65; wall.visible = false; scene.add(wall);
const ghost = professor.clone(); // the Professor, giant, walking with her wall
ghost.traverse(o => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial(additive({ color: C(0x3f78ff).multiplyScalar(.5) })); });
ghost.scale.setScalar(8); ghost.rotation.y = Math.PI / 2; ghost.visible = false; scene.add(ghost);

// The two windows: glass halls over the boulevard, five minutes each.
const halls = [0, 5].map(start => {
  const color = start ? PINK : MINT, x0 = roadX(start), x1 = roadX(start + 5), g = new THREE.Group();
  const frame = new Batch(), c = C(color).multiplyScalar(1.7);
  for (let k = 0; k <= 5; k++) {
    const x = lerp(x0 + .8, x1 - .8, k / 5), w = k % 5 ? .15 : .5;
    frame.box(x - w, x + w, 0, 22, -17.4, -16.9, c).box(x - w, x + w, 0, 22, 16.9, 17.4, c).box(x - w, x + w, 21.6, 22, -17.4, 17.4, c);
  }
  g.add(frame.mesh());
  const glass = new THREE.Mesh(box(x1 - x0 - 1, 22, 34.4), new THREE.MeshBasicMaterial(additive({ color, opacity: .035, side: THREE.DoubleSide })));
  glass.position.set((x0 + x1) / 2, 11, 0); g.add(glass);
  const hall = { start, g, glass, x: (x0 + x1) / 2, sign: null };
  hall.setSign = text => { if (hall.sign) { hall.sign.material.map.dispose(); g.remove(hall.sign); } hall.sign = label(text, { h: 7, color: start ? '#ff9cc6' : '#7df5d6' }); hall.sign.position.set(hall.x, 30, 0); g.add(hall.sign); };
  hall.setSign(`${clock(start)} to ${clock(start + 5)}`);
  scene.add(g); return hall;
});
for (let t = 0; t <= 10; t++) { const l = label(clock(t), { h: 2 }); l.position.set(roadX(t), 2.6, -15.4); halls[0].g.add(l); }

function marker(color, text, x, z, r) {
  const g = new THREE.Group(), glow = C(color).multiplyScalar(1.4);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r, .28, 8, 48), new THREE.MeshBasicMaterial({ color: glow })); ring.rotation.x = Math.PI / 2; ring.position.y = .3;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 60, 32, 1, true), new THREE.MeshBasicMaterial(additive({ color: glow, side: THREE.DoubleSide, opacity: .2,
    map: canvasTex(4, 128, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#000'); s.addColorStop(1, '#fff'); c.fillStyle = s; c.fillRect(0, 0, w, h); }) })));
  beam.position.y = 30;
  const l = label(text, { h: 1, through: true }); l.ratio = l.scale.x; l.position.y = 9;
  g.add(ring, beam, l); g.position.set(x, 0, z); g.visible = false; scene.add(g);
  return { g, ring, l, x, z, r, color, on: false, hit: () => Math.hypot(pos.x - x, pos.z - z) < r + 1 };
}
const marks = {
  prof: marker(BLUE, 'Professor Watermark', -150, 0, 9),
  bittu: marker(YELLOW, 'Bittu', 0, TUNNEL_Z, 9),
  a: marker(MINT, 'Deliver to 7:00–7:05', halls[0].x, 0, 10),
  b: marker(PINK, 'Deliver to 7:05–7:10', halls[1].x, 9, 7),
  manager: marker(YELLOW, 'The Manager: Blackout', -160, 190, 8),
  next: marker(0xdfe6ff, 'Next order', 0, 0, 5),
  heads: marker(RED, 'Head Count', -200, 160, 8),
  hour: marker(PINK, 'Rush Hour', -225, 0, 8),
  swiper: marker(RED, 'The Swiper', 0, 160, 8),
  thief: marker(RED, 'The Swiper', 0, 0, 3.6),
  end: marker(MINT, '7:08', 214, 0, 10),
};
const only = (...names) => Object.entries(marks).forEach(([n, m]) => m.g.visible = m.on = names.includes(n));

// Sat-nav: shortest way along the streets, drawn as moving chevrons on the road.
const nodes = [[-160, TUNNEL_Z], [0, TUNNEL_Z], [160, TUNNEL_Z]];
for (let x = -EDGE; x <= EDGE; x += PITCH) for (let z = -EDGE; z <= EDGE; z += PITCH) nodes.push([x, z]);
const linked = (a, b) => {
  const dx = Math.abs(a[0] - b[0]), dz = Math.abs(a[1] - b[1]), under = a[1] < -265 && b[1] < -265;
  return (dz < 14 && dx <= (under ? 161 : 81)) || (dx < 12 && dz <= 81);
};
function route(from, to) {
  const all = [from, ...nodes, to], end = all.length - 1, dist = all.map(() => Infinity), prev = [], open = new Set(all.keys());
  const near = p => nodes.reduce((a, b) => Math.hypot(a[0] - p[0], a[1] - p[1]) < Math.hypot(b[0] - p[0], b[1] - p[1]) ? a : b);
  const lost = nodes.some(n => linked(from, n)) ? null : near(from); // cutting through a park
  dist[0] = 0;
  while (open.size) {
    let i = -1; for (const k of open) if (i < 0 || dist[k] < dist[i]) i = k;
    open.delete(i); if (i === end || dist[i] === Infinity) break;
    for (const k of open) if (linked(all[i], all[k]) || (i === 0 && all[k] === lost)) {
      const d = dist[i] + Math.hypot(all[i][0] - all[k][0], all[i][1] - all[k][1]); if (d < dist[k]) { dist[k] = d; prev[k] = i; }
    }
  }
  const path = []; for (let i = end; i !== undefined; i = prev[i]) path.unshift(all[i]);
  return path;
}
const chevron = new THREE.BufferGeometry();
chevron.setAttribute('position', new THREE.Float32BufferAttribute([-1.3, 0, -.9, 0, 0, .5, 0, 0, 1.5, -1.3, 0, -.9, 0, 0, 1.5, -1.3, 0, .1, 1.3, 0, -.9, 0, 0, 1.5, 0, 0, .5, 1.3, 0, -.9, 1.3, 0, .1, 0, 0, 1.5], 3));
for (const m of Object.values(marks)) {
  m.trail = new THREE.InstancedMesh(chevron, new THREE.MeshBasicMaterial({ color: C(m.color).multiplyScalar(1.5), side: THREE.DoubleSide }), 200);
  m.trail.frustumCulled = false; m.trail.count = 0; scene.add(m.trail); m.path = [];
}
function drawTrail(m, slot) {
  m.trail.visible = m.on && !shot; if (!m.trail.visible) return;
  let n = 0, skip = 7 + T * 7 % 7;
  m.path = route([pos.x, pos.z], [m.x, m.z]);
  for (let i = 1; i < m.path.length; i++) {
    const [ax, az] = m.path[i - 1], [bx, bz] = m.path[i], len = Math.hypot(bx - ax, bz - az), a = Math.atan2(bx - ax, bz - az);
    _q.setFromAxisAngle(UP, a);
    for (; skip < len && n < 200; skip += 7) m.trail.setMatrixAt(n++, _m.compose(_p.set(lerp(ax, bx, skip / len) + Math.cos(a) * slot, .12, lerp(az, bz, skip / len) - Math.sin(a) * slot), _q, _s.setScalar(1)));
    skip -= len;
  }
  m.trail.count = n; m.trail.instanceMatrix.needsUpdate = true;
}

// One orb per order. Shape and colour both say which restaurant.
const SHOPS = [[ball(1.1), RED], [box(1.8, 1.8, 1.8), BLUE], [new THREE.OctahedronGeometry(1.4), YELLOW]];
const orbs = [];
function addOrb(ts, i, instant) {
  const [geo, color] = SHOPS[i % 3], m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: C(color).multiplyScalar(1.7) }));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial(additive({ map: glowTex, color, opacity: .5 }))); halo.scale.setScalar(7); m.add(halo);
  const o = { m, ts, i, x: roadX(ts), z: ((i * 7) % 5 - 2) * 4.5, age: instant ? 9 : 0, dead: false };
  m.position.set(o.x, 4, o.z); scene.add(m); orbs.push(o); return o;
}

/* ---------- state ---------- */
const pos = new THREE.Vector3(), vel = new THREE.Vector3(), keys = {};
let heading = 0, camH = 0, lean = 0, steer = 0, scrape = false, first = true, boost = 1, shake = 0, bumpAt = -9, T = 0;
let mission = 'tunnel', job = null, crashes = [], rushLeft = 0, practice = true, history = [], rewind = null, slowEnd = 0, power = 1, powerNow = 1; // Blackout
let mode = 'title', paused = false, story = START, pace = 0, engine = null, queue = [], wait = 0, wrong = 0, deliveredAt = null, flight = null, shot = null, after = [];
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();

const later = (s, f) => after.push({ at: T + s, f }); // game-time timers, so pausing works and a restart cancels them
const place = (x, z, h) => { pos.set(x, 0, z); vel.set(0, 0, 0); steer = 0; heading = camH = h; camPos.set(x - Math.sin(h) * 9, 5, z - Math.cos(h) * 9); camLook.set(x, 2, z); };
function goal(title, text) { $('goal').children[0].textContent = title; $('goal').children[1].textContent = text; }
let toastEnd = 0;
function toast(big, small = '', secs = 2.6) { $('toast').innerHTML = ''; $('toast').append(big, Object.assign(document.createElement('small'), { textContent: small })); toastEnd = T + secs; }

const WHO = { Riya: '#ff8a72', Manager: '#ffc02e', Bittu: '#ffc02e', Professor: '#6f9bff' };
let lines = [], lineEnd = 0;
function say(...l) { lines = l; nextLine(); }
function nextLine() {
  const l = lines.shift(); $('say').hidden = !l; if (!l) return;
  const [i, p] = $('say').children; i.textContent = l[0][0]; i.style.background = WHO[l[0]];
  p.innerHTML = ''; p.append(Object.assign(document.createElement('b'), { textContent: l[0] }), l[1]);
  lineEnd = T + 1.8 + l[1].length * .045;
}
const show = id => ['title', 'choose', 'result', 'pause'].forEach(s => $(s).hidden = s !== id); // the radio sits on the title and in the pause menu
const radioTo = on => on ? $('pause').children[0].append($('radio')) : $('title').insertBefore($('radio'), $('title').querySelector('.keys'));

/* ---------- mission ---------- */
// missions: in the order of the talk. hooks: one per riding mode, called every frame. cleaners: tidy up after a mission.
const missions = { heads: null, hour: null, tunnel: () => begin(), blackout: () => blackout(), swiper: null }, NAMES = { heads: 'Head Count', hour: 'Rush Hour', tunnel: 'Tunnel Run', blackout: 'Blackout', swiper: 'The Swiper' };
const hooks = {}, cleaners = [], nextMission = () => { const k = Object.keys(missions); return k[(k.indexOf(mission) + 1) % k.length]; };
function clearMission() {
  cleaners.forEach(f => f());
  after = []; lines = []; nextLine(); $('toast').textContent = '';
  orbs.splice(0).forEach(o => scene.remove(o.m)); if (flight) scene.remove(flight.o.m);
  engine = flight = shot = deliveredAt = null; pace = 0; wrong = 0; story = START;
  wall.visible = ghost.visible = false; hero.cargo.visible = false; $('time').hidden = true;
  mission = 'tunnel'; job = rewind = null; power = 1; slowEnd = 0; flag.visible = false; $('count').hidden = true; $('count').classList.remove('lost');
  halls.forEach(h => { h.glass.material.opacity = .035; h.setSign(`${clock(h.start)} to ${clock(h.start + 5)}`); });
}
function begin() {
  clearMission(); show(); $('hud').hidden = false; mode = 'call'; place(-80, 150, Math.PI); only('prof');
  goal('Meet Professor Watermark', 'Follow the lights on the road.');
  say(['Riya', 'Flink! I ordered a biryani at 7:00. The app says "picked up"... and then nothing.'],
    ['Manager', 'Her rider Bittu went into the tunnel. No signal. See the Professor on the boulevard, she runs the clock.']);
}
function choose() {
  mode = 'choose'; clearMission(); only(); vel.set(0, 0, 0); for (const k in keys) keys[k] = false;
  if (first) return demo(); // the first run has one thing to learn: where the order belongs
  show('choose'); document.querySelector('[data-wait="0"]').focus();
}
function demo() { // the Professor shows the rule before anyone has to use it
  mode = 'demo'; wait = 2; engine = eventTime(wait); wall.position.x = roadX(-2.5); wall.visible = ghost.visible = true;
  shot = { p: new THREE.Vector3(62, 31, 0), l: new THREE.Vector3(-90, 6, 0) };
  goal('How the count works', 'Press Enter to skip.');
  const caption = (at, big, small) => later(at, () => toast(big, small, 3.6));
  caption(.6, 'Orders land on the road', 'each at the minute it happened');
  caption(4.2, 'The blue wall follows', '2 minutes behind the newest order');
  later(10, () => { halls[0].setSign(`CLOSED: ${engine.windows[0].length} orders`); sound.fx('shut'); });
  caption(10, 'At 7:05 the green hall shuts', 'Riya\'s order was not inside, so it was not counted');
  EVENTS.filter(e => e[0] <= 7.05).forEach(([ts], i) => later(1 + i * .68, () => { engine.add(ts); addOrb(ts, i); sound.fx('drop'); }));
  later(14, () => { launch(2); toast('Back to 7:04', 'Get Riya\'s order in before the hall shuts', 3.5); });
}
function launch(w) {
  clearMission();
  show(); sound.fx('whoosh'); wait = w; engine = eventTime(w); mode = 'tunnel'; pace = 1; only('bittu');
  queue = EVENTS.map(([ts, at], i) => ({ ts, at, i }));
  while (queue[0].at <= START) { const e = queue.shift(); engine.add(e.ts); addOrb(e.ts, e.i, true); }
  wall.position.x = roadX(engine.watermark); wall.visible = ghost.visible = true; $('time').hidden = false;
  place(-160, -8, Math.PI); camH = Math.PI;
  toast('Tunnel run', `She will wait ${w} min for latecomers`);
  goal('Reach Bittu in the tunnel', 'Follow the yellow lights.');
  say(['Professor', w ? `I will stay ${w} minutes behind the newest order. Bring Riya's before I reach 7:05!` : 'No waiting? Then I close the moment I see an order from 7:05.']);
}
function pickUp() {
  mode = 'return'; hero.cargo.visible = true; sound.fx('pick'); only('a', 'b');
  toast('Got the order', 'Picked up at 7:01');
  goal('Deliver Riya\'s order', 'Picked up at 7:01. Green lights or pink lights?');
  say(['Bittu', 'Finally! I picked this up at 7:01, but my phone has had no signal since.'],
    ['Bittu', 'It will be past 7:05 when you get there. So which hall does it go in?']);
}
function wrongHall() {
  wrong++; sound.fx('wrong'); shake = .5; marks.b.on = marks.b.g.visible = false;
  toast('Wrong hall', 'That is when you arrived, not when it happened');
  say(['Professor', `You got here after 7:05, yes. But the pickup happened at 7:01. File it by when it happened.`]);
  goal('Take it to the 7:00 to 7:05 hall', 'Event time counts, not arrival time.');
}
function fly(from, late) { // Riya's order travels to its own minute
  const o = addOrb(RIYA, 0, true); orbs.pop(); o.m.scale.setScalar(1.5); o.z = 0;
  const l = label('Riya, 7:01', { h: 2.4 }); l.position.y = 3.4; o.m.add(l);
  flight = { o, from: from.clone().setY(3), t: 0, late };
}
function deliver() {
  mode = 'cine'; deliveredAt = story; pace = 0; only(); hero.cargo.visible = false; $('say').hidden = true; lines = [];
  sound.fx('win'); sound.fx('whoosh'); fly(pos, false); vel.multiplyScalar(.2);
  shot = { p: new THREE.Vector3(-105, 15, 11), l: flight.o.m.position };
  toast('Counted at 7:01', `It arrived at ${clock(story)}, but it happened at 7:01`, 3);
  goal('Riya\'s order is in', 'Now the hall waits for the wall to pass 7:05.');
  later(2.2, () => {
    engine.add(RIYA); orbs.push(flight.o); flight = null; pace = 8;
    shot = { p: new THREE.Vector3(62, 31, 0), l: new THREE.Vector3(-90, 6, 0) };
    if (wait > 2) say(['Riya', 'It is in? Great... so why is there still no answer?']);
  });
}
function windowCloses() {
  const inTime = deliveredAt !== null, n = engine.windows[0].length, at = story;
  mode = 'cine'; pace = 0; only(); sound.fx('shut'); shake = .8;
  halls[0].setSign(`CLOSED: ${n} orders`); shot = { p: new THREE.Vector3(48, 27, 0), l: new THREE.Vector3(-90, 9, 0) };
  $('say').hidden = true; lines = []; hero.cargo.visible = false;
  if (!inTime) {
    goal('The hall has closed', 'Riya\'s order was not in it.');
    toast('Too late', `The answer went out with ${n} orders`, 3);
    later(1.6, () => { fly(new THREE.Vector3(20, 3, 0), true); });
    later(3, () => { engine.add(RIYA); sound.fx('fail'); toast('Late event dropped', 'The window had already closed', 3); });
  } else { goal('The answer is out', `${n} of ${EVENTS.filter(e => e[0] < WINDOW).length + 1} orders counted.`); later(.5, () => sound.fx('win')); }
  later(inTime ? 3 : 6, () => result(inTime, n, at));
}
function result(ok, n, at) {
  mode = 'result'; first = false; const all = EVENTS.filter(e => e[0] < WINDOW).length + 1, stars = ok ? 1 + (wait <= 2) + (wrong === 0) : 0;
  card(stars, ok ? (wait > 2 ? 'Every order counted, but Riya had to wait' : 'Every order counted') : `${n} of ${all} orders counted`, ok
    ? `Riya's order reached you after ${clock(deliveredAt)} and still counted for 7:01. The answer came out at ${clock(at)}. ` + (wait > 2 ? 'A shorter wait would have been enough.' : wrong ? 'Go straight to the right hall for the third star.' : 'Long enough for the tunnel, short enough for Riya.')
    : (wait === 0 ? 'With no wait, the first order after 7:05 closed the hall. Anything out of order was dropped, including Riya\'s biryani.' : `The hall closed at ${clock(at)}, before you got back. Ride faster, or ask the Professor to wait longer.`),
    { 'Event time': 'When it happened: 7:01.', Watermark: 'Latest event seen, minus the wait. When it passes the end of a window, the window closes.' },
    `WATERMARK FOR ts AS ts - INTERVAL '${wait}' MINUTE`, 'Set the wait yourself');
}
function card(stars, title, text, terms, sql, again) {
  const [st, h, p, dl, code] = $('result').querySelector('.card').children;
  st.innerHTML = `<b>${'★'.repeat(stars)}</b>${'★'.repeat(3 - stars)}`; st.setAttribute('aria-label', `${stars} of 3 stars`);
  h.textContent = title; p.textContent = text; code.textContent = sql; $('again').textContent = again; $('other').textContent = `Next: ${NAMES[nextMission()]}`;
  dl.innerHTML = Object.entries(terms).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  show('result'); $('again').focus();
}

/* ---------- mission: Blackout (checkpoints) ---------- */
// Thirty orders along a loop of streets. Their order never changes, like a Kafka partition.
const TOTAL = 30, RUSH = 75;
const LOOP = [[-160, 200], [-160, 80], [0, 80], [0, -80], [160, -80], [160, 80], [80, 80], [80, 160], [-80, 160]];
const ORDERS = (() => {
  const legs = LOOP.slice(1).map((b, i) => [LOOP[i], b, Math.hypot(b[0] - LOOP[i][0], b[1] - LOOP[i][1])]), all = legs.reduce((s, l) => s + l[2], 0);
  return Array.from({ length: TOTAL }, (_, i) => { let d = lerp(34, all - 6, i / (TOTAL - 1)), k = 0; while (d > legs[k][2]) d -= legs[k++][2]; const [a, b, n] = legs[k]; return [lerp(a[0], b[0], d / n), lerp(a[1], b[1], d / n)]; });
})();
const flag = new THREE.Group(); // where the last save was taken
{
  const c = C(MINT).multiplyScalar(1.6), ring = new THREE.Mesh(new THREE.TorusGeometry(3, .18, 8, 40), new THREE.MeshBasicMaterial({ color: c })); ring.rotation.x = Math.PI / 2; ring.position.y = .3;
  const l = label('SAVE', { h: 2.2, color: '#7df5d6' }); l.position.y = 6;
  flag.add(ring, l); flag.visible = false; scene.add(flag);
}
function lay() { // show the next few orders on the road
  for (let k = orbs.length - 1; k >= 0; k--) if (orbs[k].i < job.offset) scene.remove(orbs.splice(k, 1)[0].m);
  for (let i = job.offset; i < Math.min(TOTAL, job.offset + 7); i++) if (!orbs.some(o => o.i === i)) { const o = addOrb(i, i); [o.x, o.z] = ORDERS[i]; }
  if (job.offset < TOTAL) { const [x, z] = ORDERS[job.offset]; marks.next.x = x; marks.next.z = z; marks.next.g.position.set(x, 0, z); }
}
function tally() {
  const out = $('count').querySelectorAll('output'), lost = mode === 'crash' && !rewind;
  $('cLast').textContent = 'Last save'; $('count').children[0].textContent = practice ? 'Practice run' : 'Rush ends in'; $('cLeft').textContent = practice ? '' : `${Math.ceil(rushLeft)} s`; $('cLeft').classList.toggle('soon', !practice && rushLeft <= 15);
  $('cAll').textContent = lost ? '?' : practice ? job.offset : `${job.offset} of ${TOTAL}`;
  job.counts.forEach((n, i) => out[i + 2].textContent = lost ? '?' : n);
  $('cSave').textContent = flag.visible ? `order ${job.savedAt()}` : 'none'; $('count').classList.toggle('lost', lost);
}
function blackout(again) {
  clearMission(); show(); $('hud').hidden = false; mission = 'blackout'; mode = 'rush'; job = countingJob(); only('next');
  if (again) practice = false;
  crashes = practice ? [8] : [7 + Math.floor(Math.random() * 9), 18 + Math.floor(Math.random() * 9)]; rushLeft = RUSH;
  place(...LOOP[0], Math.PI); history = [[pos.x, pos.z, heading]]; $('count').hidden = false; lay();
  goal('Count every order', practice ? 'Ride through the orders on the road.' : 'Press E to save. Each save slows you for a second.');
  if (practice) say(['Manager', 'Flink, count the orders as you pass them. You keep the totals in your head.']);
  else { toast('Dinner rush', 'The city will crash twice. You choose when to save.', 3.4); say(['Manager', `${TOTAL} orders in ${RUSH} seconds. If the power goes, you only keep what you saved.`]); }
}
function save() {
  if (mode !== 'rush' || T < slowEnd) return;
  job.save(); history = [[pos.x, pos.z, heading]]; slowEnd = T + 1.2; post.u.flash.value = calm ? .15 : .5; sound.fx('save');
  flag.position.set(pos.x, 0, pos.z); flag.visible = true; toast(`Saved at order ${job.offset}`, '', 1.1);
  if (practice) { goal('Keep counting', 'Your totals are saved up to here.'); say(['Manager', 'Got it. I wrote down your totals, and which order you were up to.']); }
}
function collect() {
  job.next(); sound.fx('drop'); hero.cargo.visible = true; lay();
  if (practice && job.offset === 4 && !job.saves) { goal('Press E to save', 'Do it now, while you ride.'); toast('Press E', 'to save your totals', 3); }
  if (crashes.length && job.seen >= crashes[0]) return crash();
  if (job.offset === TOTAL) finish(true);
}
function crash() {
  crashes.shift(); mode = 'crash'; only(); vel.set(0, 0, 0); for (const k in keys) keys[k] = false;
  const had = job.offset, kept = job.savedAt(), s = Math.sin(heading), c = Math.cos(heading), back = kept < had;
  power = 0; shake = 1.2; sound.fx('crash'); lines = []; $('say').hidden = true;
  shot = { p: new THREE.Vector3(pos.x - s * 38, 84, pos.z - c * 38), l: new THREE.Vector3(pos.x + s * 150, 25, pos.z + c * 150) }; // out across the city as it goes dark
  toast('Power cut', 'Your totals are gone', 2.2); goal('The server crashed', 'Everything in memory is lost.');
  later(2.4, () => {
    rewind = { t: 0, path: history }; shot.l = pos; job.crash(); lay(); sound.fx('whoosh');
    toast(kept ? `Back to order ${kept}` : 'No save to go back to', kept ? 'Totals and place, restored together' : 'Starting again from zero', 2.6);
  });
  later(4.6, () => {
    power = 1; rewind = shot = null; vel.set(0, 0, 0); mode = 'rush'; history = history.slice(0, 1); only('next'); sound.fx('win');
    if (practice) {
      mode = 'crash'; only(); rewind = { t: 9, path: history };
      goal('That was a checkpoint', 'Now for the real rush.');
      say(['Manager', kept ? `You were at ${had}, we went back to ${kept}. Orders ${kept + 1} to ${had} come again, so none are missed and none count twice.` : 'No save, so all of it comes again. Next time, press E.']);
      return later(6.5, () => blackout(true));
    }
    goal('Count every order', back ? `${had - kept === 1 ? `Order ${had} is` : `Orders ${kept + 1} to ${had} are`} back on the road.` : 'You had just saved. Nothing to repeat.');
  });
}
function finish(ok) {
  mode = 'cine'; only(); vel.multiplyScalar(.3); sound.fx(ok ? 'win' : 'fail'); lines = []; $('say').hidden = true;
  shot = { p: new THREE.Vector3(pos.x - Math.sin(heading) * 26, 20, pos.z - Math.cos(heading) * 26), l: pos };
  toast(ok ? 'All counted' : 'Rush over', ok ? `${job.counts.join(' + ')} = ${TOTAL}, each order once` : `${job.offset} of ${TOTAL} orders counted`, 3);
  const every = Math.max(1, Math.round((RUSH - rushLeft) / (job.saves + 1)));
  later(3, () => {
    mode = 'result';
    card(ok ? 1 + (job.replayed <= 8) + (job.saves > 0 && job.saves <= 8) : 0, ok ? `All ${TOTAL} orders counted, once each` : `${job.offset} of ${TOTAL} orders counted`,
      `Saves: ${job.saves}. Orders repeated after a crash: ${job.replayed}. ` + (job.replayed > 8 ? 'Save more often and a crash costs you less.' : job.saves > 8 ? 'Every save slows you down, so a few less would do.' : ok ? 'That is a good balance: little to repeat, little time spent saving.' : 'Ride faster between saves.'),
      { Checkpoint: 'A copy of the totals, plus the place in the stream they came from.', 'Exactly once': 'After a crash both go back together, so repeated orders are not counted twice.' },
      job.saves ? `SET 'execution.checkpointing.interval' = '${every}s';  -- Flink saves on a timer. Yours was about this.` : `SET 'execution.checkpointing.interval' = '10s';  -- You had no saves. Flink takes them on a timer.`,
      'Ride again');
  });
}
function roam() { clearMission(); show(); mode = 'free'; only('prof', 'manager', 'heads', 'hour', 'swiper'); place(-80, 130, Math.PI); goal('Free ride', 'Every pillar of light starts a mission.'); }
function pause(on) { if (['title', 'choose', 'result'].includes(mode)) return; paused = on; radioTo(on); show(on ? 'pause' : undefined); if (on) $('resume').focus(); }

/* ---------- input ---------- */
const MAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'drift', ShiftLeft: 'boost', ShiftRight: 'boost' };
hero.tail.forEach(t => t.x0 = t.position.x);
const riding = () => ['call', 'tunnel', 'return', 'free', 'rush', 'count', 'sort', 'swipe'].includes(mode) && !paused;
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (MAP[e.code] && riding()) { keys[MAP[e.code]] = true; e.preventDefault(); }
  if (e.repeat) return;
  if (e.code === 'Escape') pause(!paused);
  if (e.code === 'KeyM') { sound.start(); sound.mute(); drawRadio(); }
  if (e.code === 'KeyN') { sound.start(); sound.tune(); drawRadio(); toast(sound.names[sound.station()], 'on the radio', 1.4); }
  if (e.code === 'KeyE' && !paused) save();
  if (e.code === 'KeyC' && mode === 'rush' && !paused) { crashes.unshift(0); crash(); } // for the stage: crash on the room's countdown
  if (/^Digit[1-9]$/.test(e.code)) { const name = Object.keys(missions)[e.code[5] - 1]; if (name) go(name); }
  if (e.code === 'KeyR' && mode !== 'title' && !paused) restart();
  if (e.code === 'Enter') { if (mode === 'demo') launch(2); else if (riding()) nextLine(); }
});
addEventListener('keyup', e => { if (MAP[e.code]) keys[MAP[e.code]] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (riding()) pause(true); });
const go = name => { sound.start(); paused = false; missions[name](); };
const restart = () => { paused = false; mission === 'tunnel' ? choose() : missions[mission](); };
sound.names.forEach((n, i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { sound.start(); sound.tune(i); if (sound.muted()) sound.mute(); drawRadio(); }; $('radio').append(b); });
{ const b = document.createElement('button'); b.onclick = () => { sound.start(); sound.mute(); drawRadio(); }; $('radio').append(b); }
function drawRadio() { const b = [...$('radio').querySelectorAll('button')], off = b.pop(); b.forEach((x, i) => x.setAttribute('aria-pressed', !sound.muted() && i === sound.station())); off.textContent = 'Off'; off.setAttribute('aria-pressed', sound.muted()); }
drawRadio();
document.querySelectorAll('[data-mission]').forEach(b => b.onclick = () => go(b.dataset.mission));
$('other').onclick = () => go(nextMission());
$('menu').onclick = () => { paused = false; clearMission(); only(); mode = 'title'; radioTo(false); $('hud').hidden = true; show('title'); $('play').focus(); };
$('again').onclick = $('restart').onclick = restart;
$('roam').onclick = roam; $('resume').onclick = () => pause(false);
document.querySelectorAll('[data-wait]').forEach(b => b.onclick = () => launch(+b.dataset.wait));

/* ---------- riding ---------- */
function collide(p, r, bounce) {
  for (const [x0, x1, z0, z1] of solids) {
    if (p.x <= x0 - r || p.x >= x1 + r || p.z <= z0 - r || p.z >= z1 + r) continue;
    const d = [p.x - (x0 - r), x1 + r - p.x, p.z - (z0 - r), z1 + r - p.z], k = d.indexOf(Math.min(...d)), ax = k < 2 ? 'x' : 'z', s = k % 2 ? 1 : -1;
    p[ax] += s * d[k];
    if (bounce && vel[ax] * s < 0) { const hit = -vel[ax] * s; vel[ax] = 0; scrape = true; if (hit > 16) bump(hit / 60); } // slide along walls, no bounce
  }
  p.x = clamp(p.x, -249, 249); p.z = Math.min(p.z, 249);
}
function bump(k) { if (T - bumpAt < .3) return; bumpAt = T; shake = Math.max(shake, k); sound.fx('bump'); }
function ride(dt) {
  const on = riding(), gas = on ? (keys.up ? 1 : 0) - (keys.down ? .7 : 0) : 0, turn = on ? (keys.left ? 1 : 0) - (keys.right ? 1 : 0) : 0;
  const fx = Math.sin(heading), fz = Math.cos(heading);
  let f = vel.x * fx + vel.z * fz, side = vel.x * fz - vel.z * fx;
  const boosting = on && keys.boost && gas > 0 && boost > .02, drift = on && keys.drift && f > 9;
  boost = clamp(boost + dt * (boosting ? -.34 : drift && turn ? .4 : .09));
  steer += (turn - steer) * Math.min(1, dt * (turn ? 4.5 : 9)); // the bars take a moment to turn
  f += (gas * (boosting ? 54 : mode === 'count' ? 26 : 30) - f * ((boosting ? .98 : gas ? .86 : 1.1) + steer * steer * .3)) * dt; // corners slow you a little
  if (T < slowEnd) f -= f * 1.6 * dt; // taking a save costs a moment
  side *= Math.exp(-dt * (drift ? 1.6 : 6));
  heading += steer * dt * (drift ? 2.3 : 1.8 - .7 * clamp((f - 12) / 33)) * clamp(Math.abs(f) / 8) * (f < -.5 ? -1 : 1);
  if (!turn && f > 6) { // hands off: line up with the street
    const e = Math.round(heading / (Math.PI / 2)) * Math.PI / 2 - heading; if (Math.abs(e) < .5) heading += e * Math.min(1, dt * 2.2);
  }
  if (scrape && f > 3) heading += Math.atan2(vel.x * fz - vel.z * fx, vel.x * fx + vel.z * fz) * Math.min(1, dt * 7); // and turn along the wall
  scrape = false;
  vel.set(fx * f + fz * side, 0, fz * f - fx * side);
  pos.addScaledVector(vel, dt); collide(pos, 1.3, true);
  if (carMesh[0].visible) for (const c of cars) {
    const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz);
    if (d < 3.1 && d > 0) { pos.x += dx / d * (3.1 - d); pos.z += dz / d * (3.1 - d); if (T - bumpAt > .3) { vel.multiplyScalar(.7); vel.x += dx / d * 4; vel.z += dz / d * 4; } bump(.25); }
  }
  lean += (steer * clamp(f / 25) * (drift ? .5 : .36) - lean) * Math.min(1, dt * 7);
  hero.position.copy(pos); hero.rotation.set(0, heading + (drift ? steer * .3 : 0), -lean * .9);
  hero.wheels.forEach(w => w.rotation.z -= f * dt / .5);
  hero.head.rotation.y = steer * .4;
  hero.tail.forEach((t, i) => { t.position.x = t.x0 + Math.sin(T * 5 - i * .5) * .03 * i + lean * i * .13; });
  post.u.rush.value += ((boosting ? 1 : 0) - post.u.rush.value) * Math.min(1, dt * 6);
  return f;
}
// Road spray: soft puffs off the back wheel, lit red by the tail lamp.
const SPRAY = 90, puffs = Array.from({ length: SPRAY }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3() })), sprayGeo = new THREE.BufferGeometry();
sprayGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPRAY * 3), 3)); sprayGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SPRAY * 3), 3));
const spray = new THREE.Points(sprayGeo, new THREE.PointsMaterial(additive({ map: glowTex, vertexColors: true, size: 2.1 }))); spray.frustumCulled = false; scene.add(spray);
let nextPuff = 0;
function drawSpray(dt, f) {
  const p = sprayGeo.attributes.position, c = sprayGeo.attributes.color, sx = Math.sin(heading), sz = Math.cos(heading);
  if (f > 12 && Math.random() < f / 28) for (let n = 0; n < 2; n++) {
    const q = puffs[nextPuff++ % SPRAY]; q.life = 1; q.p.set(pos.x - sx * 1.6 + (Math.random() - .5) * .7, .3, pos.z - sz * 1.6 + (Math.random() - .5) * .7); q.v.set(vel.x * .55 + (Math.random() - .5) * 3, 1 + Math.random() * 2.2, vel.z * .55 + (Math.random() - .5) * 3);
  }
  puffs.forEach((q, i) => { q.life = Math.max(0, q.life - dt * 1.9); q.p.addScaledVector(q.v, dt); q.v.multiplyScalar(1 - dt * 2); p.setXYZ(i, q.p.x, q.p.y, q.p.z); const k = q.life * q.life * .055; c.setXYZ(i, k * 1.7, k * .8, k * .85); });
  p.needsUpdate = c.needsUpdate = true;
}
const tunnelNow = () => pos.z < -262 && Math.abs(pos.x) < TUNNEL_X;

function moveCamera(dt, f) {
  if (mode === 'title') { const a = T * .06 + 2.2; camera.position.set(Math.sin(a) * 215, 74, Math.cos(a) * 215); camera.lookAt(-10, 14, -20); return; }
  let p, l, k = 5;
  if (shot) { p = shot.p; l = shot.l; k = 2.6; }
  else {
    camH += Math.atan2(Math.sin(heading - camH), Math.cos(heading - camH)) * Math.min(1, dt * 3.2);
    const s = Math.sin(camH), c = Math.cos(camH), d = 7.6;
    p = _p.set(pos.x - s * d, 3.7, pos.z - c * d); collide(p, .8);
    l = new THREE.Vector3(pos.x + s * 8, 2.7, pos.z + c * 8); k = 11;
  }
  camPos.lerp(p, 1 - Math.exp(-dt * k)); camLook.lerp(l, 1 - Math.exp(-dt * k));
  camera.position.copy(camPos); camera.lookAt(camLook);
  if (!calm) { camera.position.x += (Math.random() - .5) * shake; camera.position.y += (Math.random() - .5) * shake; }
  shake *= Math.exp(-dt * 5);
  const fov = shot || calm ? 60 : 60 + clamp(f / 55) * 24;
  if (Math.abs(camera.fov - fov) > .05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 5); camera.updateProjectionMatrix(); }
}

/* ---------- map ---------- */
const mc = $('map').getContext('2d'), MS = 420 / 560, mx = x => (x + 280) * MS, mz = z => (z + 330) * MS;
const mapBase = (() => {
  const c = document.createElement('canvas'); c.width = 420; c.height = 460; const g = c.getContext('2d');
  g.fillStyle = '#4b5487'; g.fillRect(0, 0, 420, 460); g.fillStyle = '#171c3a';
  for (const [a, b, d, e] of solids) if (b - a > 10) g.fillRect(mx(a), mz(d), (b - a) * MS, (e - d) * MS);
  g.fillStyle = '#11142a'; g.fillRect(0, mz(252), 420, 60); g.fillRect(0, 0, mx(-252), 460); g.fillRect(mx(252), 0, 60, 460);
  return c;
})();
function drawMap() { // turns with you, straight ahead is up
  mc.setTransform(1, 0, 0, 1, 0, 0); mc.fillStyle = '#11142a'; mc.fillRect(0, 0, 440, 440);
  if (tunnelNow()) {
    mc.fillStyle = 'rgba(14,17,34,.8)'; mc.fillRect(0, 0, 440, 440);
    for (let i = 0; i < 90; i++) { mc.fillStyle = `rgba(200,210,255,${Math.random() * .3})`; mc.fillRect(Math.random() * 420, Math.random() * 440, 60, 3); }
    mc.fillStyle = '#fff'; mc.font = '600 40px "Plex Sans", sans-serif'; mc.textAlign = 'center'; mc.fillText('No signal', 220, 232); return;
  }
  const Z = 1.75; mc.translate(220, 270); mc.rotate(heading - Math.PI); mc.scale(Z, Z); mc.translate(-mx(pos.x), -mz(pos.z)); mc.drawImage(mapBase, 0, 0);
  if (mission === 'tunnel') for (const h of halls) { mc.fillStyle = h.start ? 'rgba(255,111,174,.45)' : 'rgba(79,232,192,.45)'; mc.fillRect(mx(roadX(h.start)), mz(-17), 200 * MS, 34 * MS); }
  if (wall.visible) { mc.fillStyle = '#6f9bff'; mc.fillRect(mx(wall.position.x) - 3, mz(-245), 6, 490 * MS); }
  if (job) {
    mc.strokeStyle = 'rgba(255,255,255,.35)'; mc.lineWidth = 4; mc.beginPath(); LOOP.forEach(([x, z]) => mc.lineTo(mx(x), mz(z))); mc.stroke();
    for (const o of orbs) { mc.fillStyle = '#' + C(SHOPS[o.i % 3][1]).getHexString(); mc.fillRect(mx(o.x) - 6, mz(o.z) - 6, 12, 12); }
    if (flag.visible) { mc.strokeStyle = '#4fe8c0'; mc.lineWidth = 6; mc.beginPath(); mc.arc(mx(flag.position.x), mz(flag.position.z), 14, 0, 7); mc.stroke(); }
  }
  for (const m of Object.values(marks)) if (m.on) {
    const o = m === marks.b ? 5 : 0; mc.strokeStyle = '#' + C(m.color).getHexString(); mc.lineWidth = 7; mc.beginPath(); m.path.forEach(([x, z]) => mc.lineTo(mx(x) + o, mz(z) + o)); mc.stroke();
  }
  const a = heading - Math.PI, ca = Math.cos(a), sa = Math.sin(a);
  mc.setTransform(1, 0, 0, 1, 0, 0);
  for (const m of Object.values(marks)) if (m.on) { // targets too far away wait on the rim
    const dx = (m.x - pos.x) * MS * Z, dz = (m.z - pos.z) * MS * Z; let x = dx * ca - dz * sa, y = 50 + dx * sa + dz * ca; const k = Math.min(1, 192 / Math.hypot(x, y)); x *= k; y *= k;
    mc.fillStyle = '#' + C(m.color).getHexString(); mc.strokeStyle = '#fff'; mc.lineWidth = 5; mc.beginPath(); mc.arc(220 + x, 220 + y, 15, 0, 7); mc.fill(); mc.stroke();
  }
  mc.setTransform(1, 0, 0, 1, 220, 270); mc.save(); mc.scale(1.5, 1.5); mc.fillStyle = '#fff'; mc.strokeStyle = '#0e1122'; mc.lineWidth = 4;
  mc.beginPath(); mc.moveTo(0, -17); mc.lineTo(12, 14); mc.lineTo(0, 8); mc.lineTo(-12, 14); mc.closePath(); mc.stroke(); mc.fill(); mc.restore();
}

/* ---------- one frame ---------- */
function tick(dt) {
  T += dt; moveCars(T); wall.material.uniforms.time.value = T;
  const due = after.filter(a => a.at <= T); after = after.filter(a => a.at > T); due.forEach(a => a.f());
  if (!$('say').hidden && T > lineEnd) nextLine();
  if (T > toastEnd) $('toast').textContent = '';
  if (rewind) { // back along the road to the last save
    rewind.t += dt; const [x, z, h] = rewind.path[Math.floor((1 - ease(rewind.t / 1.8)) * (rewind.path.length - 1))]; pos.set(x, 0, z); heading = camH = h; vel.set(0, 0, 0);
  }
  const f = mode === 'title' ? 0 : ride(dt);
  if (hooks[mode]) hooks[mode](dt);
  if (job) {
    if (mode === 'rush') {
      history.push([pos.x, pos.z, heading]);
      if (!practice && (rushLeft -= dt) <= 0) { rushLeft = 0; finish(false); } else if (Math.hypot(pos.x - marks.next.x, pos.z - marks.next.z) < 10) collect();
    }
    tally();
  }
  if (powerNow !== power) { // lights stutter on the way down and up
    powerNow += (power - powerNow) * Math.min(1, dt * 4); if (Math.abs(power - powerNow) < .01) powerNow = power;
    const k = calm || powerNow === power ? powerNow : powerNow * (Math.random() < .3 ? .4 : 1); grid.forEach(m => m.color.copy(m.full).multiplyScalar(.03 + .97 * k));
  }
  post.u.flash.value *= Math.exp(-dt * 7);
  drone.position.lerp(_p.set(pos.x - Math.cos(heading) * 4 + Math.sin(heading) * 9, 5.6 + Math.sin(T * 2) * .3, pos.z + Math.sin(heading) * 4 + Math.cos(heading) * 9), Math.min(1, dt * 4)); drone.rotation.y = heading; drone.rotors.forEach(r => r.rotation.y += dt * 40);
  drone.visible = mission !== 'tunnel'; professor.visible = mission === 'tunnel';

  // orders reach Flink; the watermark follows the newest one
  if (engine && pace) {
    story += dt / MINUTE * pace;
    while (queue.length && queue[0].at <= story && !engine.closed(0)) {
      const e = queue.shift(), ok = engine.add(e.ts), o = addOrb(e.ts, e.i); sound.fx('drop'); o.dead = !ok;
      if (engine.closed(0)) { later(.9, windowCloses); pace = 0; if (deliveredAt === null) { mode = 'cine'; only(); shot = { p: new THREE.Vector3(62, 31, 0), l: new THREE.Vector3(-90, 6, 0) }; } }
    }
  }
  if (engine) {
    wall.position.x += (roadX(Math.max(-2.5, engine.watermark)) - wall.position.x) * Math.min(1, dt * 2.4);
    ghost.position.set(wall.position.x, 0, Math.sin(T * .7) * 5); ghost.position.y = Math.abs(Math.sin(T * 2.2)) * .8;
    ghost.children.slice(-2).forEach((a, i) => a.rotation.x = Math.sin(T * 2.2 + i * Math.PI) * .5);
    const left = Math.max(0, Math.ceil((EVENTS.find(e => e[0] >= WINDOW + wait)[1] - story) * MINUTE));
    $('tLeft').textContent = `${left} s`; $('tLeft').classList.toggle('soon', left <= 15);
    $('tMax').textContent = clock(engine.max); $('tWait').textContent = `− ${wait} min`; $('tWm').textContent = engine.watermark < 0 ? 'before 7:00' : clock(engine.watermark);
    if (engine.closed(0)) halls[0].glass.material.opacity = lerp(halls[0].glass.material.opacity, .1, Math.min(1, dt * 3));
  }
  for (const o of orbs) {
    o.age += dt; const y = 4 + 60 * (1 - ease(o.age / .7));
    o.m.position.set(o.x, y + Math.sin(T * 2 + o.ts * 9) * .4, o.z); o.m.rotation.y = T + o.ts;
  }
  if (flight) {
    flight.t += dt; const k = ease(flight.t / 1.5), m = flight.o.m.position, to = roadX(flight.late ? .5 + WINDOW : RIYA);
    m.set(lerp(flight.from.x, flight.late ? 4 : to, k), lerp(flight.from.y, 4, k) + Math.sin(k * Math.PI) * 14, lerp(flight.from.z, 0, k));
    if (flight.late && k >= 1) { const j = flight.t - 1.5; m.x += j * 14; m.y = Math.max(1, 4 + j * 12 - j * j * 16); flight.o.m.children[0].material.opacity = 0; flight.o.m.material.color.setHex(0x565c80); }
  }

  if (riding()) {
    if (marks.swiper.on && marks.swiper.hit()) missions.swiper();
    else if (marks.heads.on && marks.heads.hit()) missions.heads();
    else if (marks.hour.on && marks.hour.hit()) missions.hour();
    else if (marks.manager.on && marks.manager.hit()) blackout();
    else if (marks.prof.on && marks.prof.hit()) choose();
    else if (marks.bittu.on && marks.bittu.hit()) pickUp();
    else if (marks.a.on && marks.a.hit()) deliver();
    else if (marks.b.on && marks.b.hit()) wrongHall();
  }
  const target = Object.values(marks).filter(m => m.on);
  Object.values(marks).forEach(m => target.length > 2 ? (m.trail.visible = false, m.path = []) : drawTrail(m, target.length < 2 ? 0 : m === marks.a ? 1.7 : -1.7)); // two halls, two trails side by side
  for (const m of target) { const d = camera.position.distanceTo(m.g.position), h = clamp(d * .04, 1.4, 14); m.l.scale.set(h * m.l.ratio, h, 1); m.l.position.y = 7 + d * .05; m.ring.scale.setScalar(1 + Math.sin(T * 4) * .04); }
  bittu.arms.forEach((a, i) => a.rotation.z = (i ? 1 : -1) * (2.5 + Math.sin(T * 7) * .3));
  flare.intensity = 260 + Math.sin(T * 9) * 90;
  post.u.grey.value += (((flight && !flight.late) || (rewind && shot) ? .75 : 0) - post.u.grey.value) * Math.min(1, dt * 7);

  post.u.speed.value += ((shot || calm || !riding() ? 0 : clamp((Math.abs(f) - 9) / 36)) - post.u.speed.value) * Math.min(1, dt * 6); post.u.seed.value = T % 7;
  drawSpray(dt, f);
  halls[0].g.visible = mission === 'tunnel'; halls[1].g.visible = mission === 'tunnel' && !shot; // the closing shot looks out through this hall
  moveCamera(dt, f);
  if (!$('hud').hidden) { $('speed').textContent = Math.round(Math.abs(f) * 2.2); $('dial').setAttribute('stroke-dasharray', `${clamp(Math.abs(f) / 56) * 75} 100`); $('dial').classList.toggle('hot', f > 38); $('boost').setAttribute('stroke-dasharray', `${boost * 75} 100`); drawMap(); }
  sound.frame(Math.abs(f), tunnelNow() && !shot, mode === 'crash' && power === 0 ? -1 : mode === 'title' || mode === 'swipe' || mode === 'return' || mode === 'count' || mode === 'sort' || (job && job.offset > 12) ? 2 : riding() ? 1 : 0, riding());
}
let last = performance.now();
renderer.setAnimationLoop(now => {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (!paused) tick(dt); else sound.frame(0, false, 1, false);
  post.render();
});
place(-80, 150, Math.PI); ([...document.querySelectorAll('[data-mission]')].find(b => b.dataset.mission === location.hash.slice(1)) || $('play')).focus(); // game/#blackout has that mission ready: press Enter
