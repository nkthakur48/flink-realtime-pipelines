// The city: everything that does not depend on the mission.
const C = h => new THREE.Color(h);
const rng = (s => () => ((s = Math.imul(s ^ (s >>> 15), 1 | s) + 0x6d2b79f5 | 0), ((s ^ (s >>> 14)) >>> 0) / 4294967296))(7);
const rand = (a, b) => a + rng() * (b - a);
const pick = a => a[Math.floor(rng() * a.length)];
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = x => (x = clamp(x), x * x * (3 - 2 * x));

const RED = 0xff4a2e, BLUE = 0x3f7bff, YELLOW = 0xffc02e, MINT = 0x4fe8c0, PINK = 0xff6fae;
const PITCH = 80, EDGE = 240, ROAD = 9, BLVD = 18, TUNNEL_Z = -280, TUNNEL_X = 130;
const roadX = t => -200 + 40 * t; // the boulevard is a timeline: 7:00 at x=-200, 7:10 at x=200
const solids = [];                // [x0, x1, z0, z1]

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x1a1f45, 0.0034);
scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x4a2a30, 1.6));
const moonlight = new THREE.DirectionalLight(0xffd9b0, 1.8);
moonlight.position.set(-60, 80, 90);
scene.add(moonlight);

// Many boxes, one draw call.
class Batch {
  constructor() { this.p = []; this.u = []; this.c = []; this.i = []; }
  face(a, b, c, d, col, shade, w, h, uo = 0, vo = 0) {
    const n = this.p.length / 3;
    this.p.push(...a, ...b, ...c, ...d);
    this.u.push(uo, vo, uo + w, vo, uo + w, vo + h, uo, vo + h);
    for (let k = 0; k < 4; k++) this.c.push(col.r * shade, col.g * shade, col.b * shade);
    this.i.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  box(x0, x1, y0, y1, z0, z1, color, uv = 0) {
    const c = color.isColor ? color : C(color), W = (x1 - x0) * uv, D = (z1 - z0) * uv, H = (y1 - y0) * uv;
    const u = uv ? Math.floor(rng() * 16) / 16 : 0, v = uv ? Math.floor(rng() * 16) / 16 : 0;
    this.face([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], c, 1, W, H, u, v);
    this.face([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], c, 1, W, H, u, v);
    this.face([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], c, .7, D, H, u, v);
    this.face([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], c, .7, D, H, u, v);
    this.face([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], c, uv ? .5 : .85, 0, 0, 0, 0);
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    return g;
  }
  mesh(opts = {}) { return new THREE.Mesh(this.geo(), new THREE.MeshBasicMaterial({ vertexColors: true, ...opts })); }
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const glowTex = canvasTex(128, 128, (g, w) => {
  const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
});
const additive = o => ({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...o });

function label(text, { color = '#fff', bg = 'rgba(14,17,34,.88)', h = 4, through = false } = {}) {
  const font = '600 72px "Plex Sans", system-ui, sans-serif';
  const m = document.createElement('canvas').getContext('2d'); m.font = font;
  const w = Math.ceil(m.measureText(text).width) + 56;
  const t = canvasTex(w, 112, g => {
    g.fillStyle = bg; g.fillRect(0, 0, w, 112);
    g.font = font; g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 28, 60);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: !through, depthWrite: false, fog: false }));
  s.scale.set(h * w / 112, h, 1);
  s.renderOrder = 10;
  return s;
}

/* ---------- sky ---------- */
scene.add(new THREE.Mesh(new THREE.SphereGeometry(900, 32, 24), new THREE.MeshBasicMaterial({
  side: THREE.BackSide, fog: false, depthWrite: false,
  map: canvasTex(4, 512, (g, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h);
    [[0, '#060818'], [.3, '#101638'], [.42, '#2c2a5c'], [.47, '#7a3c5c'], [.495, '#e07a4a'], [.5, '#ffb066'], [.52, '#2a2040'], [1, '#080a18']]
      .forEach(([k, c]) => s.addColorStop(k, c));
    g.fillStyle = s; g.fillRect(0, 0, w, h);
  }),
})));
{
  const p = [];
  for (let i = 0; i < 700; i++) { const a = rand(0, 6.283), e = rand(.2, 1.5); p.push(850 * Math.cos(a) * Math.cos(e), 850 * Math.sin(e), 850 * Math.sin(a) * Math.cos(e)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: .7 })));
  const moon = new THREE.Mesh(new THREE.CircleGeometry(46, 48), new THREE.MeshBasicMaterial({ color: C(0xffe2b8).multiplyScalar(1.25), fog: false }));
  moon.position.set(-330, 250, -700); moon.lookAt(0, 0, 0); scene.add(moon);
}

/* ---------- city, built once and mirrored under a glossy road ---------- */
const city = new THREE.Group(), grid = []; // grid: every material that goes dark in a power cut
{
  const windows = canvasTex(512, 512, g => {
    g.fillStyle = '#141a38'; g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const lit = rng();
      g.fillStyle = lit < .3 ? pick(['#ffd08a', '#ffb45e', '#fff0cf', '#9fc4ff']) : lit < .5 ? '#3a3f68' : '#1b2246';
      g.fillRect(x * 32 + 6, y * 32 + 7, 20, 17);
    }
  });
  windows.wrapS = windows.wrapT = THREE.RepeatWrapping;
  const towers = new Batch(), trim = new Batch(), flat = new Batch();
  const tint = [0xffffff, 0xffd9c9, 0xc9d4ff, 0xe6c9ff, 0xc9fff0], neon = [RED, BLUE, YELLOW, MINT, PINK];
  const tower = (x0, x1, z0, z1, h) => {
    towers.box(x0, x1, 0, h, z0, z1, pick(tint), 1 / 48);
    if (h > 26 && rng() < .6) { const i = rand(3, 6), k = h + rand(6, 16); towers.box(x0 + i, x1 - i, h, k, z0 + i, z1 - i, pick(tint), 1 / 48); h = k; x0 += i; x1 -= i; z0 += i; z1 -= i; }
    if (rng() < .55) {
      const c = C(pick(neon)).multiplyScalar(1.7), t = .35;
      trim.box(x0 - t, x1 + t, h - .5, h, z1, z1 + t, c).box(x0 - t, x1 + t, h - .5, h, z0 - t, z0, c)
        .box(x1, x1 + t, h - .5, h, z0, z1, c).box(x0 - t, x0, h - .5, h, z0, z1, c);
    }
    if (rng() < .3) { const x = (x0 + x1) / 2, z = (z0 + z1) / 2; trim.box(x - .15, x + .15, h, h + 11, z - .15, z + .15, 0x555a80).box(x - .4, x + .4, h + 11, h + 11.8, z - .4, z + .4, C(RED).multiplyScalar(3)); }
  };
  const parks = ['1,1', '4,1', '2,4', '4,4'];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    const x0 = -EDGE + i * PITCH + ROAD, x1 = x0 + PITCH - 2 * ROAD;
    const z0 = -EDGE + j * PITCH + (j === 3 ? BLVD : ROAD), z1 = -EDGE + (j + 1) * PITCH - (j === 2 ? BLVD : ROAD);
    flat.box(x0, x1, 0, .18, z0, z1, 0x2b3158);
    if (parks.includes(i + ',' + j)) {
      flat.box(x0 + 3, x1 - 3, .18, .3, z0 + 3, z1 - 3, 0x1d4a48);
      for (let k = 0; k < 9; k++) {
        const x = rand(x0 + 8, x1 - 8), z = rand(z0 + 8, z1 - 8), h = rand(3, 5);
        flat.box(x - .3, x + .3, 0, h, z - .3, z + .3, 0x4a3040);
        flat.box(x - 2.4, x + 2.4, h, h + 3, z - 2.4, z + 2.4, 0x2c7a62).box(x - 1.5, x + 1.5, h + 3, h + 5, z - 1.5, z + 1.5, 0x3c9474);
        solids.push([x - .5, x + .5, z - .5, z + .5]);
      }
      continue;
    }
    const m = 3, cx = lerp(x0, x1, rand(.38, .62)), cz = lerp(z0, z1, rand(.38, .62));
    solids.push([x0 + m, x1 - m, z0 + m, z1 - m]);
    const tall = 1.25 - Math.hypot(i - 2.5, j - 2.5) / 5;
    for (const [a, b] of [[x0 + m, cx], [cx, x1 - m]]) for (const [c, d] of [[z0 + m, cz], [cz, z1 - m]]) tower(a, b, c, d, rand(13, 44) * tall);
  }
  // the skyline that fences the city in
  for (let k = -300; k < 300; k += 30) {
    tower(252, 280, k, k + 28, rand(16, 50)); tower(-280, -252, k, k + 28, rand(16, 50)); tower(k, k + 28, 252, 280, rand(16, 50));
  }
  for (let k = 0; k < 90; k++) { const a = rand(-.5, 3.64), r = rand(330, 560), x = r * Math.cos(a), z = r * Math.sin(a), s = rand(12, 24); if (z > -240) tower(x - s, x + s, z - s, z + s, rand(35, 120)); }

  // lane markings
  const dash = 0x8a90b8, blv = 0x4a5080;
  for (let r = -EDGE; r <= EDGE; r += PITCH) for (let k = -EDGE + 14; k < EDGE - 10; k += 8) {
    if (((k + EDGE) % PITCH + PITCH) % PITCH < 12 || ((k + EDGE) % PITCH) > 66) continue;
    flat.box(r - .16, r + .16, .02, .04, k, k + 3.6, dash);
    if (r) flat.box(k, k + 3.6, .02, .04, r - .16, r + .16, dash);
  }
  // cat's eyes along every kerb: small lights streaming past are what makes speed readable
  const eye = C(0xffe2b0).multiplyScalar(2.2);
  for (let r = -EDGE; r <= EDGE; r += PITCH) for (let k = -EDGE + 14; k < EDGE - 10; k += 6) for (const s of [-1, 1]) {
    if ((k + EDGE) % PITCH < 11 || (k + EDGE) % PITCH > 69) continue;
    const x = r + s * 8.7, z = r + s * (r ? 8.7 : 17.6);
    flat.box(x - .09, x + .09, .02, .14, k, k + .3, eye).box(k, k + .3, .02, .14, z - .09, z + .09, eye);
  }
  for (let t = 0; t <= 10; t++) flat.box(roadX(t) - .3, roadX(t) + .3, .02, .05, -BLVD, BLVD, t % 5 ? blv : 0xffffff);
  for (let x = -TUNNEL_X - 20; x < TUNNEL_X + 20; x += 8) flat.box(x, x + 3.6, .02, .04, TUNNEL_Z - .16, TUNNEL_Z + .16, dash);

  // street lamps and their pools of light
  const lampAt = [], pools = new Batch(), amber = C(0xffa347);
  const lamp = (x, z) => {
    trim.box(x - .12, x + .12, 0, 7, z - .12, z + .12, 0x3a3f60).box(x - .5, x + .5, 6.9, 7.2, z - .5, z + .5, amber.clone().multiplyScalar(2.5));
    lampAt.push(x, 7, z);
    pools.face([x - 11, .06, z + 11], [x + 11, .06, z + 11], [x + 11, .06, z - 11], [x - 11, .06, z - 11], amber, .32, 1, 1);
  };
  for (let r = -EDGE; r <= EDGE; r += PITCH) for (let k = -EDGE + 20; k < EDGE; k += 40) {
    if (!(k > -30 && k < 30)) lamp(r + (k % 80 ? 9.6 : -9.6), k);
    lamp(k, r === 0 ? (k % 80 ? 18.6 : -18.6) : r + 9.6);
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lampAt, 3));
  const lamps = new THREE.Points(lg, new THREE.PointsMaterial(additive({ map: glowTex, color: amber, size: 9, opacity: .55 }))), puddles = pools.mesh(additive({ map: glowTex }));
  scene.add(lamps, puddles);

  // shop signs
  const names = [['BIRYANI HOUSE', '#ff6a4a'], ['PIZZA PALACE', '#7aa2ff'], ['BURGER BARN', '#ffcf55'], ['DOSA CORNER', '#5ff0c8'], ['NOODLE BAR', '#ff8abf'], ['CHAI 24H', '#ffcf55'], ['KAFKA EXPRESS', '#ffffff'], ['MOMO POINT', '#5ff0c8'], ['PAAN SHOP', '#ff8abf']];
  const mats = names.map(([n, c]) => new THREE.MeshBasicMaterial({ color: C(0xffffff).multiplyScalar(1.5), map: canvasTex(768, 160, (g, w, h) => {
    g.fillStyle = '#0d1024'; g.fillRect(0, 0, w, h); g.strokeStyle = c; g.lineWidth = 9; g.strokeRect(12, 12, w - 24, h - 24);
    g.fillStyle = c; g.font = '600 84px "Plex Sans", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, w / 2, h / 2 + 5, w - 70);
  }) }));
  const plane = new THREE.PlaneGeometry(17, 3.5);
  let n = 0;
  for (const [x0, x1, z0, z1] of solids.filter(s => s[1] - s[0] > 10)) {
    [[lerp(x0, x1, .5), z1 + .25, 0], [lerp(x0, x1, .5), z0 - .25, Math.PI], [x1 + .25, lerp(z0, z1, .5), Math.PI / 2], [x0 - .25, lerp(z0, z1, .5), -Math.PI / 2]].forEach(([x, z, r]) => {
      const s = new THREE.Mesh(plane, mats[n++ % mats.length]); s.position.set(x, 6.4, z); s.rotation.y = r; city.add(s);
    });
  }
  const blocks = towers.mesh({ map: windows }), edges = trim.mesh(); city.add(blocks, edges);
  grid.push(blocks.material, edges.material, lamps.material, puddles.material, ...mats);
  grid.forEach(m => m.full = m.color.clone());
  scene.add(flat.mesh());
}

/* ---------- the hill and the tunnel ---------- */
{
  const height = (x, z) => {
    const d = clamp((-z - 250) / 120);
    return 17 + d * 65 + (5 + d * 26) * (Math.sin(x * .031 + z * .02) + Math.sin(x * .013 - z * .043 + 2)) * .6 + 3 * Math.sin(x * .21 + z * .17);
  };
  const mat = new THREE.MeshLambertMaterial({ color: 0x4a4f86, flatShading: true, side: THREE.DoubleSide });
  const rock = (x0, x1, z0, z1, y0) => {
    const nx = Math.ceil((x1 - x0) / 13), nz = Math.ceil((z1 - z0) / 13), g = new THREE.PlaneGeometry(1, 1, nx, nz), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = lerp(x0, x1, p.getX(i) + .5), z = lerp(z0, z1, p.getY(i) + .5); p.setXYZ(i, x, height(x, z), z); }
    g.computeVertexNormals(); city.add(new THREE.Mesh(g, mat));
    const pos = [], edge = (ax, az, bx, bz, n) => {
      for (let i = 0; i < n; i++) {
        const xa = lerp(ax, bx, i / n), za = lerp(az, bz, i / n), xb = lerp(ax, bx, (i + 1) / n), zb = lerp(az, bz, (i + 1) / n), ha = height(xa, za), hb = height(xb, zb);
        pos.push(xa, y0, za, xb, y0, zb, xb, hb, zb, xa, y0, za, xb, hb, zb, xa, ha, za);
      }
    };
    edge(x0, z0, x1, z0, nx); edge(x0, z1, x1, z1, nx); edge(x0, z0, x0, z1, nz); edge(x1, z0, x1, z1, nz);
    const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); s.computeVertexNormals();
    city.add(new THREE.Mesh(s, mat));
  };
  const T = TUNNEL_X;
  rock(-T, T, -290, -250, 11); rock(-520, 520, -470, -290, 0); rock(-520, -170, -290, -250, 0); rock(170, 520, -290, -250, 0);
  solids.push([-T, T, -270, -250], [-600, 600, -480, -290], [-600, -170, -290, -250], [170, 600, -290, -250]);
  const inside = new Batch();
  inside.box(-T, T, 0, 11, -270, -250, 0x2a2c4a);           // south wall
  inside.box(-T, T, 0, 11, -291, -289.8, 0x2a2c4a);         // north wall
  inside.box(-T, T, 10.6, 11, -290, -270, 0x1c1e36);
  inside.face([-T, 10.6, -290], [T, 10.6, -290], [T, 10.6, -270], [-T, 10.6, -270], C(0x1c1e36), 1, 0, 0); // ceiling
  for (let x = -T + 6; x < T; x += 13) {
    const c = C(Math.abs(x) < 30 ? RED : 0xffa347).multiplyScalar(1.6);
    inside.box(x, x + 5, 10.3, 10.55, -280.4, -279.6, c).box(x, x + 5, 1.4, 1.7, -289.8, -289.6, c).box(x, x + 5, 1.4, 1.7, -270.2, -270, c);
  }
  for (const s of [-1, 1]) { // portals
    const x0 = s * T - .8, x1 = s * T + .8, c = C(YELLOW).multiplyScalar(1.6);
    inside.box(x0, x1, 0, 11, -291, -290, c).box(x0, x1, 0, 11, -270, -269, c).box(x0, x1, 11, 12, -291, -269, c);
    const l = label('TUNNEL · NO SIGNAL', { h: 3.4, color: '#ffcf55' }); l.position.set(s * (T + 2), 15, TUNNEL_Z); scene.add(l);
  }
  city.add(inside.mesh({ side: THREE.DoubleSide }));
}
scene.add(city);
const mirror = city.clone(); mirror.scale.y = -1; scene.add(mirror);
// Wet asphalt: a tiling noise decides where the road is grainy and where a puddle shows the city upside down.
const noise = (() => {
  const N = 512, out = new Float32Array(N * N);
  for (const [cells, amp] of [[6, .5], [13, .28], [29, .14], [120, .12]]) {
    const g = Float32Array.from({ length: cells * cells }, rng), at = (x, y) => g[(y % cells) * cells + x % cells];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N * cells, v = y / N * cells, i = Math.floor(u), j = Math.floor(v), a = ease(u - i), b = ease(v - j);
      out[y * N + x] += amp * lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b);
    }
  }
  return out;
})();
const roadTex = f => { const t = canvasTex(512, 512, g => { const d = g.createImageData(512, 512); noise.forEach((n, i) => { const v = f(n) * 255; d.data.set([v, v, v, 255], i * 4); }); g.putImageData(d, 0, 0); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(26, 26); return t; };
const grain = roadTex(n => .62 + (rng() - .5) * .3 + n * .3), wet = roadTex(n => .62 + .36 * ease((n - .4) / .14)); wet.colorSpace = THREE.NoColorSpace;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), new THREE.MeshBasicMaterial({ color: 0x252b4a, map: grain, alphaMap: wet, transparent: true }));
ground.rotation.x = -Math.PI / 2; ground.renderOrder = -5; scene.add(ground);

/* ---------- traffic: everyone moves at one speed on an 80 m beat, so cars never meet at a crossing ---------- */
const CAR_V = 11, cars = [];
const carMesh = [
  new Batch().box(-1.1, 1.1, .35, 1.2, -2.3, 2.3, 0xffffff).box(-.95, .95, 1.2, 1.95, -1.4, .9, 0x20264a),
  new Batch().box(-.85, .85, .35, 1.1, -1.4, 1.3, 0x2fa36a).box(-.9, .9, 1.9, 2.2, -1.4, .9, 0xffc02e).box(-.8, .8, 1.1, 1.9, -1.35, -.7, 0xffc02e),
].map((b, k) => {
  const f = k ? 1.3 : 2.3, r = k ? -1.4 : -2.3, w = k ? .6 : .8;
  b.box(-w - .2, -w + .2, .65, .95, f, f + .08, C(0xfff2cc).multiplyScalar(4)).box(w - .2, w + .2, .65, .95, f, f + .08, C(0xfff2cc).multiplyScalar(4));
  b.box(-w - .2, -w + .2, .65, .9, r - .08, r, C(0xff2010).multiplyScalar(4)).box(w - .2, w + .2, .65, .9, r - .08, r, C(0xff2010).multiplyScalar(4));
  const m = new THREE.InstancedMesh(b.geo(), new THREE.MeshBasicMaterial({ vertexColors: true }), 90);
  m.count = 0; m.frustumCulled = false; scene.add(m); return m;
});
for (let r = -EDGE; r <= EDGE; r += PITCH) for (const dir of [1, -1]) for (const alongX of [true, false]) {
  if (alongX && r === 0) continue; // the boulevard belongs to the orders
  for (let k = 0; k < 3; k++) {
    const type = rng() < .4 ? 1 : 0, id = carMesh[type].count++;
    carMesh[type].setColorAt(id, type ? C(0xffffff) : C(pick([0xdfe4ff, 0xb03a3a, 0x3a5ab0, 0x9a9fb8, 0xd8a23a])));
    cars.push({ r, dir, alongX, phase: k * 160 + (r / 80 & 1) * 80 + (alongX ? 0 : 40), type, id, x: 0, z: 0 });
  }
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function moveCars(t) {
  for (const c of cars) {
    const d = (c.phase + CAR_V * t) % 480, along = (d - 240) * c.dir, k = clamp(Math.min(d, 480 - d) / 10);
    if (c.alongX) { c.x = along; c.z = c.r - c.dir * 4.6; } else { c.z = along; c.x = c.r + c.dir * 4.6; }
    _q.setFromAxisAngle(UP, c.alongX ? c.dir * Math.PI / 2 : c.dir > 0 ? 0 : Math.PI);
    carMesh[c.type].setMatrixAt(c.id, _m.compose(_p.set(c.x, 0, c.z), _q, _s.setScalar(k || .001)));
  }
  carMesh.forEach(m => m.instanceMatrix.needsUpdate = true);
}

/* ---------- characters ---------- */
const lambert = {};
function part(parent, geo, color, x, y, z, glow) {
  const key = color + (glow ? 'g' : '');
  const m = new THREE.Mesh(geo, lambert[key] ||= glow ? new THREE.MeshBasicMaterial({ color: C(color).multiplyScalar(2.4) }) : new THREE.MeshLambertMaterial({ color }));
  m.position.set(x, y, z); parent.add(m); return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), ball = r => new THREE.SphereGeometry(r, 18, 14), cyl = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 16);

function person({ top, bottom, helmet, glasses }) {
  const g = new THREE.Group();
  part(g, cyl(.42, bottom === top ? .75 : .4, 1.1), bottom, 0, .55, 0);
  part(g, cyl(.32, .45, .95), top, 0, 1.5, 0);
  part(g, ball(.34), 0xc98a5e, 0, 2.3, 0);
  part(g, ball(.36), helmet || 0x1a1420, 0, 2.42, -.08);
  if (!helmet) part(g, ball(.2), 0x1a1420, 0, 2.75, -.25);
  if (glasses) for (const s of [-1, 1]) part(g, new THREE.TorusGeometry(.11, .025, 8, 16), 0xffffff, s * .14, 2.32, .34, true);
  g.arms = [-1, 1].map(s => { const a = new THREE.Group(); a.position.set(s * .42, 1.85, 0); part(a, cyl(.1, .1, .9), top, 0, -.4, 0); part(a, ball(.13), 0xc98a5e, 0, -.88, 0); a.rotation.z = s * .25; g.add(a); return a; });
  return g;
}

function scooter(body) {
  const g = new THREE.Group();
  g.wheels = [-1, 1].map(s => { const w = part(g, new THREE.TorusGeometry(.36, .14, 10, 20), 0x15172a, 0, .5, s * 1.05); w.rotation.y = Math.PI / 2; return w; });
  part(g, box(.62, .16, 1.3), body, 0, .55, .1);
  part(g, box(.7, .62, 1.05), body, 0, .86, -.72);
  part(g, box(.62, .16, 1), 0x2a1c2c, 0, 1.24, -.62);
  const shield = part(g, box(.66, 1.05, .14), body, 0, 1.05, .82); shield.rotation.x = -.22;
  part(g, cyl(.05, .05, 1.2), 0xc8cce0, 0, 1.2, .95).rotation.x = -.22;
  part(g, cyl(.05, .05, 1.1), 0xc8cce0, 0, 1.75, .78).rotation.z = Math.PI / 2;
  part(g, ball(.16), 0xfff2cc, 0, 1.5, 1.02, true);
  part(g, box(.46, .1, .05), 0xff2010, 0, .95, -1.27, true);
  return g;
}

// Flink: a squirrel-bot. We mostly see him from behind, so the tail does the acting.
const hero = scooter(0xe8462c);
hero.body = new THREE.Group(); hero.add(hero.body);
{
  const b = hero.body, fur = 0xf08a3c, dark = 0xc45f22;
  part(b, ball(.46), fur, 0, 1.75, -.45).scale.set(1, 1.15, .9);
  part(b, ball(.36), 0xffe6c8, 0, 1.7, -.2).scale.set(.85, 1.1, .7);
  hero.head = new THREE.Group(); hero.head.position.set(0, 2.55, -.3); b.add(hero.head);
  part(hero.head, ball(.44), fur, 0, 0, 0); part(hero.head, ball(.2), 0xffe6c8, 0, -.1, .34);
  for (const s of [-1, 1]) {
    part(hero.head, new THREE.ConeGeometry(.19, .62, 10), dark, s * .28, .5, -.04).rotation.z = -s * .25;
    part(hero.head, ball(.09), 0x7df5ff, s * .17, .08, .38, true);
    const arm = part(b, cyl(.09, .09, 1.05), fur, s * .42, 1.88, .15); arm.rotation.x = 1.35; arm.rotation.z = -s * .1;
  }
  hero.tail = [];
  [[.12, 1.3, -1.1, .2], [.36, 1.42, -1.45, .28], [.66, 1.68, -1.65, .34], [.86, 2.06, -1.66, .38], [.9, 2.46, -1.52, .35], [.78, 2.76, -1.3, .26], [.6, 2.86, -1.1, .16]]
    .forEach(([x, y, z, r], i) => hero.tail.push(part(b, ball(r), i > 4 ? 0xffd9a8 : i % 2 ? fur : dark, x, y, z)));
  hero.cargo = part(hero, box(.5, .42, .5), RED, 0, .86, .35, true); hero.cargo.visible = false;
}
hero.scale.setScalar(1.25);
hero.shadow = new THREE.Mesh(new THREE.PlaneGeometry(4, 6), new THREE.MeshBasicMaterial({ map: glowTex, color: 0x000000, transparent: true, opacity: .75, depthWrite: false }));
hero.shadow.rotation.x = -Math.PI / 2; hero.shadow.position.y = .07; hero.add(hero.shadow);
hero.beam = new THREE.SpotLight(0xffe9c0, 900, 60, .5, .6, 1.6); hero.beam.position.set(0, 2, 1); hero.beam.target.position.set(0, 0, 18); hero.add(hero.beam, hero.beam.target);
scene.add(hero);

const bittu = person({ top: 0xffc02e, bottom: 0x2c3a78, helmet: RED });
bittu.position.set(0, 0, TUNNEL_Z + 6.4); bittu.rotation.y = Math.PI; bittu.scale.setScalar(1.25);
const deadScooter = scooter(0x5a6090); deadScooter.position.set(4, .2, TUNNEL_Z + 6.8); deadScooter.rotation.set(0, 1.2, .5);
const flare = new THREE.PointLight(0xff6a40, 260, 50, 1.6); flare.position.set(0, 7, TUNNEL_Z);
scene.add(bittu, deadScooter, flare);

const professor = person({ top: 0x3f6fe8, bottom: 0x3f6fe8, glasses: true });
professor.position.set(-150, .1, 13); professor.rotation.y = Math.PI * .8; professor.scale.setScalar(1.4);
part(professor.arms[0], box(.6, .8, .08), 0xffffff, 0, -.95, .15);
scene.add(professor);

// The Manager: a drone that hovers near you and takes the saves.
const drone = new THREE.Group();
part(drone, ball(.5), 0xe9ecff, 0, 0, 0).scale.set(1.2, .7, 1.2); part(drone, ball(.2), YELLOW, 0, -.12, -.5, true);
drone.rotors = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => { part(drone, cyl(.05, .05, .9), 0x6a719c, x * .55, .1, z * .55).rotation.set(z * 1.57, 0, x * .8); return part(drone, box(.95, .03, .12), 0xcfd6ff, x * .8, .28, z * .8); });
scene.add(drone);
