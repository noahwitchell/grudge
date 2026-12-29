// The war table: scene, tiles, pieces, camera fit, picking, movement effects. Knows S only through sync().
import * as THREE from './vendor/three.module.js';
import { T, REG, LANES, LANEPTS, WRAP, BW, BH, laneOf } from './world.js';
export const TILE = ['#2f6fb8', '#a8322f', '#5f9a55', '#cf9a2c', '#7a4a9e'];
const PIECE = ['#8fc8ff', '#ff7d6e', '#b9f09a', '#ffd95e', '#d59bff'];
const TOP = .34, V3 = THREE.Vector3;
let R, scene, cam, dirty = true, W = 1, H = 1, mats = {}, world;
const tiles = [], trays = [], tw = [], col = i => new THREE.Color(TILE[i]);
let men, guns, forts, runners, puffs, shown = null, sel = -1, targets = [], reachable = [];
let st = [];

const noise = (() => { const h = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }; return (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; }; })();
const fbm = (x, y) => noise(x, y) * .5 + noise(x * 2.1, y * 2.1) * .27 + noise(x * 4.3, y * 4.3) * .15 + noise(x * 8.7, y * 8.7) * .08;
function canvasTex(w, h, draw, srgb) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const field = (w, h, f) => canvasTex(w, h, (g) => { const d = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = f(x / w, y / h) * 255, i = (y * w + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); });

// inset (positive) or outset each outline; amount depends on what is across the edge: 0 same region, 1 other region, 2 sea
const parts = t => t.x ? [t, ...t.x] : [t];
function outline(t, amt) {
  const p = t.p, n = p.length, a2 = p.reduce((a, v, i) => { const w = p[(i + 1) % n]; return a + v[0] * w[1] - w[0] * v[1]; }, 0), s = a2 > 0 ? 1 : -1;
  return p.map((v, i) => { const u = p[(i + n - 1) % n], w = p[(i + 1) % n], e = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l * s, (b[0] - a[0]) / l * s]; };
    const n1 = e(u, v), n2 = e(v, w), d1 = amt[+t.k[(i + n - 1) % n]], d2 = amt[+t.k[i]]; let nx = n1[0] + n2[0], ny = n1[1] + n2[1]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const c = Math.max(.6, nx * n1[0] + ny * n1[1]), d = (d1 + d2) / 2 / c; return new THREE.Vector2(v[0] + nx * d, -(v[1] + ny * d)); });
}
const slab = (pts, h, b) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: h - 2 * b, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2 }); g.translate(0, 0, b); g.rotateX(-Math.PI / 2); return g; };
function merge(list) { const pos = [], nor = []; list.forEach(g => { g = g.index ? g.toNonIndexed() : g; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); }); const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return o; }
const lathe = (pts, seg = 14) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };

function pieceGeos() {
  // a turned-wood soldier: base, coat, belt, head, tall shako, musket at the shoulder
  const man = merge([
    lathe([[0, 0], [.105, 0], [.115, .012], [.115, .035], [.1, .05], [.06, .056], [.058, .12], [.074, .15], [.07, .165], [.086, .24], [.07, .275], [.032, .29], [.03, .3]]),
    lathe([[0, .285], [.036, .295], [.053, .325], [.055, .345], [.05, .362]]), lathe([[.05, .36], [.078, .362], [.078, .37], [.054, .376], [.06, .46], [.055, .472], [0, .474]]),
    at(new THREE.SphereGeometry(.017, 8, 6), 0, .485, 0), at(new THREE.CylinderGeometry(.009, .011, .3, 6), .092, .27, .02, .06, 0, -.04), at(new THREE.BoxGeometry(.03, .09, .04), .088, .13, .012), at(new THREE.CapsuleGeometry(.022, .1, 3, 7), .078, .205, .012, 0, 0, .12), at(new THREE.CapsuleGeometry(.022, .1, 3, 7), -.082, .2, .0, 0, 0, -.14)]);
  const wheel = x => { const l = [at(new THREE.TorusGeometry(.095, .017, 7, 20), x, .112, 0, 0, Math.PI / 2), at(new THREE.CylinderGeometry(.026, .026, .05, 10), x, .112, 0, 0, 0, Math.PI / 2)];
    l[1] = new THREE.CylinderGeometry(.026, .026, .05, 10); l[1].rotateZ(Math.PI / 2); l[1].translate(x, .112, 0); for (let k = 0; k < 3; k++) { const s = new THREE.BoxGeometry(.014, .19, .018); s.rotateX(k * Math.PI / 3); s.translate(x, .112, 0); l.push(s); } return l; };
  const barrel = lathe([[0, -.13], [.022, -.125], [.03, -.105], [.052, -.09], [.056, -.03], [.05, .0], [.052, .012], [.043, .02], [.038, .19], [.05, .2], [.05, .222], [.03, .224], [.026, .15]], 14); barrel.rotateX(1.32); barrel.translate(0, .19, .02);
  const trail = new THREE.BoxGeometry(.05, .04, .27); trail.rotateX(-.33); trail.translate(0, .085, -.13); const axle = new THREE.BoxGeometry(.2, .035, .05); axle.translate(0, .125, 0);
  const gun = merge([...wheel(-.105), ...wheel(.105), barrel, trail, axle]);
  const parts = [lathe([[0, 0], [.17, 0], [.18, .015], [.18, .045], [.155, .07], [.128, .1], [.118, .36], [.122, .38], [.155, .41], [.158, .45], [.12, .45], [.118, .43], [0, .43]], 18)];
  for (let k = 0; k < 6; k++) { const m = new THREE.BoxGeometry(.062, .062, .036); m.translate(0, .478, .14); m.rotateY(k * Math.PI / 3); parts.push(m); }
  parts.push(at(new THREE.CylinderGeometry(.008, .008, .26, 6), 0, .56, 0)); const flag = new THREE.BoxGeometry(.13, .08, .008); flag.translate(.07, .645, 0); parts.push(flag);
  return [man, gun, merge(parts)];
}

export function init(canvas) {
  R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15;
  scene = new THREE.Scene(); scene.background = new THREE.Color('#0b0806'); cam = new THREE.PerspectiveCamera(26, 1, 1, 200);
  // soft surroundings for the brass and lacquer to reflect: a warm window and a dim cool wall
  const es = new THREE.Scene(), panel = (c, i, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); };
  es.background = new THREE.Color('#0d0b0c'); panel('#ffd9a8', 4, 4, 3, -6, 8, -4); panel('#6f8fc0', 1.6, 8, 4, 8, 4, 4); panel('#ffc890', 2, 3, 2, 3, 8, -7);
  const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(es, .03).texture; scene.environmentIntensity = .55;
  const key = new THREE.SpotLight('#ffdcae', 1650, 0, .62, .8, 2); key.position.set(-8, 17, -9); key.target.position.set(.6, 0, .8); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -.0006; key.shadow.normalBias = .02; key.shadow.camera.near = 8; key.shadow.camera.far = 34; scene.add(key, key.target);
  const rim = new THREE.DirectionalLight('#7fa6e0', .7); rim.position.set(8, 5, -6); scene.add(rim); scene.add(new THREE.HemisphereLight('#8fa3c8', '#3a2415', .5));

  const grain = field(512, 512, (u, v) => .52 + .48 * fbm(u * 34, v * 5 + fbm(u * 3, v * 3) * 3)), wear = field(512, 512, (u, v) => .5 + .5 * fbm(u * 9, v * 9)); [grain, wear].forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
  const woodCol = canvasTex(1024, 1024, (g, w, h) => { const d = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / w, v = y / h, r = .5 + .5 * Math.sin((u * 26 + fbm(u * 5, v * 1.2) * 9) * 2), k = .55 + .3 * r * noise(u * 90, v * 7) + .25 * fbm(u * 70, v * 4), i = (y * w + x) * 4; d.data[i] = 88 * k; d.data[i + 1] = 50 * k; d.data[i + 2] = 30 * k; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }, true); woodCol.wrapS = woodCol.wrapT = THREE.RepeatWrapping;
  const wood = new THREE.MeshStandardMaterial({ map: woodCol, roughnessMap: grain, roughness: .78, bumpMap: grain, bumpScale: .6 });
  const table = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), wood); woodCol.repeat.set(5, 5); grain.repeat.set(5, 5); table.rotation.x = -Math.PI / 2; table.position.y = -.35; table.receiveShadow = true; scene.add(table);
  mats = { wear };
  const [a, b, c] = pieceGeos(), pm2 = () => new THREE.MeshStandardMaterial({ roughness: .55, emissive: '#ffffff', emissiveIntensity: 0 }), inst = (g, n) => { const m = new THREE.InstancedMesh(g, pm2(), n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(m); return m; };
  men = inst(a, 160); guns = inst(b, 40); forts = inst(c, 160); runners = inst(a, 40);
  puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.03, 1), new THREE.MeshStandardMaterial({ color: '#e8dcc6', roughness: 1 }), 80); puffs.count = 0; puffs.frustumCulled = false; scene.add(puffs); build();
}

export function build() {
  const { wear } = mats; if (world) { scene.remove(world); world.traverse(o => { o.geometry?.dispose(); const m = o.material; if (m) { if (m.map) m.map.dispose(); m.dispose(); } }); }
  world = new THREE.Group(); scene.add(world); tiles.length = trays.length = 0; shown = null; sel = -1; targets = []; reachable = []; marches.length = dust.length = 0; st = T.map(() => ({ owner: -1, n: 0, drop: 0, shake: 0, hop: 0 }));
  // frame around the sea
  const fw = .3, fx = BW / 2 + .38, fz = BH / 2 + .42, outer = new THREE.Shape([[-fx - fw, -fz - fw], [fx + fw, -fz - fw], [fx + fw, fz + fw], [-fx - fw, fz + fw]].map(p => new THREE.Vector2(...p))); outer.holes.push(new THREE.Path([[-fx, -fz], [-fx, fz], [fx, fz], [fx, -fz]].map(p => new THREE.Vector2(...p))));
  const fg = new THREE.ExtrudeGeometry(outer, { depth: .5, bevelThickness: .05, bevelSize: .05, bevelOffset: -.05, bevelSegments: 3 }); fg.rotateX(-Math.PI / 2); const frame = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: '#4a2713', roughnessMap: wear, roughness: .6 })); frame.position.y = -.35; frame.castShadow = frame.receiveShadow = true; world.add(frame);
  // sea: an old chart, with depth lines following every coast
  const sw = 2 * fx, sh = 2 * fz, px = 110, sea = canvasTex(Math.round(sw * px), Math.round(sh * px), (g, w, h) => {
    g.fillStyle = '#123c4c'; g.fillRect(0, 0, w, h); g.setTransform(px, 0, 0, px, w / 2, h / 2); g.lineJoin = 'round'; const path = t => { g.beginPath(); t.p.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); };
    [[1.5, '#154554'], [1.0, '#1a5160'], [.6, '#22616d'], [.28, '#2f7680']].forEach(([d, c]) => { [[d * 2 + .045, '#0f3340'], [d * 2, c]].forEach(([lw, s]) => { g.strokeStyle = s; g.lineWidth = lw; T.forEach(t => parts(t).forEach(q => { path(q); g.stroke(); })); }); });
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = .1; for (let i = 0; i < 2600; i++) { const x = noise(i, 1.5) * w, y = noise(i * 1.3, 9.5) * h; g.fillStyle = i % 2 ? '#000' : '#9fd'; g.fillRect(x, y, 30 + noise(i, 4) * 60, 1.5); } }, true);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshPhysicalMaterial({ map: sea, roughnessMap: wear, roughness: .95, bumpMap: wear, bumpScale: 1.2, specularIntensity: .45 })); water.rotation.x = -Math.PI / 2; water.receiveShadow = true; world.add(water);

  const brass = () => new THREE.MeshStandardMaterial({ color: '#b98a44', metalness: .85, roughness: .5, roughnessMap: wear });
  REG.forEach((r, i) => { const m = brass(); trays[i] = { m, held: -1 }; r.t.forEach((t, k) => parts(T[t]).forEach(q => { const g = slab(outline(q, [0, .035, -.05]), .13 + k * .0007, .02), o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; world.add(o); }));
    const lab = canvasTex(512, 250, (g, w, h) => { g.fillStyle = '#c79a55'; g.fillRect(0, 0, w, h); g.strokeStyle = '#5a3a14'; g.lineWidth = 6; g.strokeRect(16, 16, w - 32, h - 32); g.fillStyle = '#2c1a08'; g.textAlign = 'center'; const ln = r.name.includes(' ') ? [r.name.slice(0, r.name.indexOf(' ')), r.name.slice(r.name.indexOf(' ') + 1)] : [r.name]; const two = ln.length > 1; let f = two ? 86 : 104; do { g.font = `700 ${f}px Georgia, serif`; f -= 2; } while (Math.max(...ln.map(t => g.measureText(t).width)) > (two ? 330 : 452)); g.textBaseline = 'middle'; ln.forEach((t, k) => g.fillText(t, two ? 192 : w / 2, two ? h / 2 + 4 + (k - .5) * 84 : 82)); g.font = '700 112px Georgia, serif'; g.fillText('+' + r.bonus, two ? 424 : w / 2, two ? h / 2 + 4 : 176); }, true);
    const bw = 1.72, bh = .84, pg = slab([[-bw / 2, -bh / 2], [bw / 2, -bh / 2], [bw / 2, bh / 2], [-bw / 2, bh / 2]].map(p => new THREE.Vector2(...p)), .09, .02), pl = new THREE.Mesh(pg, brass()); pl.position.set(r.plaque[0], 0, r.plaque[1]); pl.castShadow = pl.receiveShadow = true; const face = new THREE.Mesh(new THREE.PlaneGeometry(bw - .05, bh - .05), new THREE.MeshStandardMaterial({ map: lab, metalness: 0, roughness: .95, roughnessMap: wear, envMapIntensity: .4 })); face.rotation.x = -Math.PI / 2; face.position.y = .093; face.receiveShadow = true; pl.add(face); world.add(pl); });
  T.forEach((t, i) => { const g = slab(outline(t, [.018, .06, .012]), TOP - .1, .035), m = new THREE.MeshStandardMaterial({ color: '#888', roughness: .8, roughnessMap: wear, bumpMap: wear, bumpScale: 1.6 }), o = new THREE.Mesh(g, m); o.position.y = .1; o.castShadow = o.receiveShadow = true; o.userData.t = i; world.add(o); (t.x || []).forEach(q => { const e = new THREE.Mesh(slab(outline(q, [.018, .06, .012]), TOP - .1, .035), m); e.castShadow = e.receiveShadow = true; e.userData.t = i; o.add(e); }); tiles.push({ o, m, c: new THREE.Color('#888') }); });
  // sea lanes: brass studs across the water
  const inside = (x, y) => T.flatMap(parts).some(({ p }) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; });
  const studs = [], bridges = []; (LANEPTS ? LANEPTS.flatMap(l => typeof l[0][0] === 'number' ? [l] : l.map(q => [...q, 1])) : LANES.map(([a, b]) => [T[a].c, T[b].c])).forEach(([A, B, edge]) => { const L = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(1, Math.round(L / .17)); if (L < .55 && !edge) return bridges.push([A, B, L]); for (let k = 0; k <= n; k++) { const x = A[0] + (B[0] - A[0]) * k / n, y = A[1] + (B[1] - A[1]) * k / n; if (!inside(x, y)) studs.push([x, y]); } });
  // narrow straits get a little brass bridge instead
  bridges.forEach(([A, B, L]) => { const l = Math.max(.42, L + .3), g = slab([[-l / 2, -.065], [l / 2, -.065], [l / 2, .065], [-l / 2, .065]].map(p => new THREE.Vector2(...p)), .07, .018), o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#f0c67a', metalness: .6, roughness: .4, roughnessMap: wear, emissive: '#6b4715', emissiveIntensity: .6 })); o.position.set((A[0] + B[0]) / 2, TOP + .005, (A[1] + B[1]) / 2); o.rotation.y = -Math.atan2(B[1] - A[1], B[0] - A[0]); o.castShadow = true; world.add(o); });
  const sm = new THREE.InstancedMesh(new THREE.SphereGeometry(.052, 12, 8), new THREE.MeshStandardMaterial({ color: '#f0c67a', metalness: .6, roughness: .35, emissive: '#6b4715', emissiveIntensity: .7 }), studs.length); studs.forEach((s, i) => sm.setMatrixAt(i, new THREE.Matrix4().makeScale(1, .55, 1).setPosition(s[0], .02, s[1]))); sm.castShadow = true; world.add(sm);
  dirty = true;
}

// ---- camera: fit the framed board into the space between the top and bottom panels
export function resize(w, h, m) { // m = space taken by panels: l, t, r, b
  W = w; H = h; R.setPixelRatio(Math.min(2, devicePixelRatio || 1)); R.setSize(w, h, false); cam.aspect = w / h; cam.clearViewOffset();
  const dir = new V3(0, Math.cos(.34), Math.sin(.34)), X = BW / 2 + .36, Z = BH / 2 + .36, pts = [[-X, -Z], [X, -Z], [-X, Z], [X, Z]].map(p => new V3(p[0], .1, p[1])); let lo = 6, hi = 190, box;
  for (let k = 0; k < 32; k++) { const d = k === 31 ? hi : (lo + hi) / 2; cam.position.copy(dir).multiplyScalar(d); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); const q = pts.map(p => p.clone().project(cam)); box = { x: Math.max(...q.map(p => Math.abs(p.x))) * w, t: (1 - Math.max(...q.map(p => p.y))) * h / 2, b: (1 - Math.min(...q.map(p => p.y))) * h / 2 }; box.x <= w - m.l - m.r && box.b - box.t <= h - m.t - m.b ? hi = d : lo = d; }
  cam.setViewOffset(w, h, Math.round((m.r - m.l) / 2), Math.round((box.t + box.b) / 2 - (m.t + h - m.b) / 2), w, h); cam.updateProjectionMatrix(); dirty = true;
}
const tmp = new V3(); export function screen(t, dz = 0, y = TOP) { tmp.set(T[t].c[0], y + tiles[t].o.position.y - .1, T[t].c[1] + dz).project(cam); return [(tmp.x + 1) * W / 2, (1 - tmp.y) * H / 2]; }
const ray = new THREE.Raycaster(); export function pick(x, y) { ray.setFromCamera(new THREE.Vector2(x / W * 2 - 1, 1 - y / H * 2), cam); const h = ray.intersectObjects(tiles.map(t => t.o), true)[0]; if (h) return h.object.userData.t;
  let b = -1, bd = 26; T.forEach((_, i) => { const p = screen(i), d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; b = i; } }); return b; }

// ---- state to pieces
export function sync(S) { S.owner.forEach((o, i) => { const s = st[i]; if (s.owner !== o) { if (s.owner >= 0) s.hop = 1; else tiles[i].c.copy(col(o)); s.owner = o; } if (S.armies[i] > s.n && shown) s.drop = 1; s.n = S.armies[i]; }); shown = true;
  REG.forEach((r, i) => { const o = r.t.every(t => S.owner[t] === S.owner[r.t[0]]) ? S.owner[r.t[0]] : -1; const m = trays[i].m; if (o >= 0) { m.emissive.set(PIECE[o]); m.emissiveIntensity = .5; } else m.emissiveIntensity = 0; }); dirty = true; }
export function select(a, list, soft) { sel = a; targets = list || []; reachable = soft || []; dirty = true; }
const split = n => { const f = Math.min(5, n / 10 | 0), r = f === 5 ? 0 : n % 10; return [f, r / 5 | 0, r % 5]; };
const ROT = new THREE.Quaternion(), UP = new V3(0, 1, 0), M = new THREE.Matrix4(), P = new V3(), SC = new V3(), C = new THREE.Color();
function put(mesh, x, y, z, ry, s, owner, k) { const i = mesh.count++; ROT.setFromAxisAngle(UP, ry); M.compose(P.set(x, y, z), ROT, SC.set(s, s, s)); mesh.setMatrixAt(i, M); C.set(PIECE[owner]); if (k) C.multiplyScalar(k); mesh.setColorAt(i, C); }
function pieces(now) {
  men.count = guns.count = forts.count = 0;
  st.forEach((s, t) => { if (s.owner < 0) return; const [f, g, m] = split(s.n), list = [...Array(f).fill(forts), ...Array(g).fill(guns), ...Array(m).fill(men)], n = list.length, c = T[t].c, k0 = Math.min(1, Math.max(.74, T[t].rad / .5)), back = n <= 3 ? n : Math.ceil(n / 2), y0 = tiles[t].o.position.y + TOP - .1;
    list.forEach((mesh, i) => { const row = i < back ? 0 : 1, inRow = row ? n - back : back, k = row ? i - back : i, x = c[0] + (k - (inRow - 1) / 2) * (inRow > 3 ? .33 : .42) * k0 + (s.shake ? Math.sin(now * .06 + i * 2) * .035 * s.shake : 0), z = c[1] + (n <= 3 ? -.02 : row ? .1 : -.3) * k0, d = s.drop && i === n - 1 ? Math.abs(Math.cos((1 - s.drop) * 4.7)) * s.drop * .8 : 0;
      put(mesh, x, y0 + d, z, mesh === guns ? .5 : ((t * 7 + i * 3) % 5 - 2) * .09, (mesh === forts ? 1.3 : mesh === guns ? 1.45 : 1.5) * k0, s.owner, .92 + ((t + i * 5) % 4) * .05); }); });
  [men, guns, forts].forEach(m => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
}
// ---- effects
export const tween = (ms, f) => new Promise(done => tw.push({ t0: performance.now(), ms: Math.max(1, ms), f, done }));
const marches = [], dust = [];
// straight there, or off one edge of the world and back on the other
const route = (a, b) => { const l = laneOf(a, b), A = T[a].c, B = T[b].c; if (!WRAP.includes(l)) return [[A, B]]; const E = BW / 2 + .3, s = A[0] > 0 ? 1 : -1; return [[A, [s * E, A[1]]], [[-s * E, B[1]], B]]; };
export function march(a, b, n, owner, ms) { const m = { a: T[a].c, b: T[b].c, n: Math.max(1, Math.min(5, Math.ceil(n / 3))), owner, k: 0, path: route(a, b) }; marches.push(m); return tween(ms, k => { m.k = k; }).then(() => { const i = marches.indexOf(m); if (i >= 0) marches.splice(i, 1); dirty = true; }); }
export function clash(a, b, ms) { const A = st[a], B = st[b]; A.shake = B.shake = 1; return tween(ms, k => { A.shake = B.shake = 1 - k; }); } // holds the lands themselves: the map can change mid-shake
export function puff(t) { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28 + Math.random(), v = .4 + Math.random() * .5; dust.push({ x: T[t].c[0], z: T[t].c[1], vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: .5 + Math.random() * .7, k: 0 }); } while (dust.length > 80) dust.shift(); dirty = true; }
let last = 0; export let moving = false;
export function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; let live = tw.length > 0 || dust.length > 0 || targets.length > 0;
  for (let i = tw.length - 1; i >= 0; i--) { const w = tw[i], k = Math.min(1, (now - w.t0) / w.ms); w.f(Math.max(0, k)); if (k >= 1) { tw.splice(i, 1); w.done(); } }
  const pulse = .5 + .5 * Math.sin(now * .005);
  tiles.forEach((o, t) => { const s = st[t]; if (s.owner < 0) return; if (s.drop) { s.drop = Math.max(0, s.drop - dt * 3.4); live = true; } if (s.hop) { s.hop = Math.max(0, s.hop - dt * 3); live = true; }
    const want = .1 + (t === sel ? .16 : 0) + Math.sin(s.hop * Math.PI) * .22, y = o.o.position.y; if (Math.abs(want - y) > .001) { o.o.position.y = y + (want - y) * Math.min(1, dt * 16); live = true; }
    C.copy(col(s.owner)).multiplyScalar(.94 + (t * 13 % 7) * .02); if (!(Math.abs(o.c.r - C.r) + Math.abs(o.c.g - C.g) + Math.abs(o.c.b - C.b) < .004)) { o.c.lerp(C, Math.min(1, dt * 9)); live = true; } o.m.color.copy(o.c);
    const g = targets.includes(t) ? .06 + .3 * pulse : t === sel ? .2 : reachable.includes(t) ? .16 : 0; o.m.emissive.copy(col(s.owner)).lerp(C.set('#fff3d8'), .2); o.m.emissiveIntensity = g; });
  if (!live && !dirty) { moving = false; return false; }
  dirty = live ? dirty : false; moving = true; pieces(now);
  runners.count = 0; marches.forEach(m => { for (let i = 0; i < m.n; i++) { const k = Math.max(0, Math.min(1, m.k * 1.5 - i * .5 / m.n)), legs = m.path, leg = Math.min(legs.length - 1, k * legs.length | 0), [p, q] = legs[leg], f = k * legs.length - leg, dx = q[0] - p[0], dz = q[1] - p[1]; if (k > 0 && k < 1) put(runners, p[0] + dx * f, TOP + Math.abs(Math.sin(k * 12)) * .1 + Math.sin(k * Math.PI) * .12, p[1] + dz * f, Math.atan2(dx, dz), 1.4, m.owner); } }); runners.instanceMatrix.needsUpdate = true; if (runners.instanceColor) runners.instanceColor.needsUpdate = true;
  for (let i = dust.length - 1; i >= 0; i--) { const d = dust[i]; d.k += dt * 2; if (d.k >= 1) dust.splice(i, 1); } puffs.count = dust.length; dust.forEach((d, i) => { const s = Math.sin(Math.min(1, d.k * 1.1) * Math.PI) * .9; puffs.setMatrixAt(i, M.makeScale(s, s, s).setPosition(d.x + d.vx * d.k, TOP + .1 + d.vy * d.k - d.k * d.k * .6, d.z + d.vz * d.k)); }); puffs.instanceMatrix.needsUpdate = true;
  R.render(scene, cam); return true;
}
export const info = () => R.info.render;
