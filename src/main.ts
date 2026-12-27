import * as THREE from 'three';
import { SunLight } from 'three/examples/jsm/lights/SunLight.js';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { Sky } from './engine/sky';
import { Post } from './engine/post';
import { shadowTaps, U } from './engine/shared';
import { bodyDir, season } from './engine/sun';
import { readPack } from './world/pack';
import { groundMeshes, Heights } from './world/ground';
import { cells, glassFrom, glassMat, meshFrom, shellMat, signMesh, windowsLit } from './world/buildings';
import { lampMap, monument, parked, streetTile, type Lamp } from './world/props';
import { Trees } from './world/trees';
import { Grass } from './world/grass';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => q.has(k) ? Number(q.get(k)) : d, note = document.getElementById('note')!;
const TILES = [[-1, -3], [-2, -3], [-1, -4], [-2, -4], [0, -3], [0, -4], [-1, -2], [-2, -2], [0, -2]], base = import.meta.env.BASE_URL + 'data/tiles/';
const canvas = document.getElementById('c') as HTMLCanvasElement, r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: q.has('shot') }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
const scene = new THREE.Scene(); scene.environmentIntensity = 1.4; const cam = new THREE.PerspectiveCamera(num('fov', 45), 1, .3, 4200), post = new Post(r), sky = new Sky(r), sun = new SunLight(0xffffff, 1); scene.add(sky.dome, sun); sun.castShadow = true; sun.shadow.mapSize.set(num('sm', 3072), num('sm', 3072)); sun.shadow.camera.far = num('sfar', 330); sun.shadow.bias = -.0006; sun.shadow.normalBias = .035; sun.shadow.radius = 1.6;
const H = new Heights(), trees = new Trees(), grass = new Grass(H), detail: THREE.Object3D[] = [];

/** when: local clock time as "2026-10-18T17:20". Cloud, wet and snow run from 0 to 1. */
function setTime(when: Date, cloud = .25, haze = .3, wet = 0, snow = 0) {
  const s = season(when); U.uLeaf.value = num('leaf', s.leaf); U.uAutumn.value = num('autumn', s.autumn); U.uBloomS.value = num('bloom', s.bloom); U.uGrass.value = num('grass', s.grass); U.uWet.value = wet; U.uSnow.value = snow;
  const d = bodyDir(when); const g = new THREE.Color(.13, .13, .11).lerp(new THREE.Color(.75, .78, .84), snow); sky.update(d, cloud, haze, g, scene); U.uHaze.value.set(THREE.MathUtils.lerp(.00005, .00055, haze * haze), .008, 8, 1);
  sun.position.copy(d.y > .004 ? d : new THREE.Vector3(d.x, .01, d.z)); sun.color.copy(sky.sunColor); sun.intensity = 19; sun.visible = d.y > -.02;
  const n = U.uNight.value, el = d.y; post.exposure = num('ev', THREE.MathUtils.lerp(THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(el, 0, .5), 0, .5, 1.1, .54) * (1 + cloud * .25), 2.6, THREE.MathUtils.smoothstep(n, .35, 1))); post.bloom = .035 + .10 * n; const h = when.getHours() + when.getMinutes() / 60; U.uClock.value = h; windowsLit.value = num('lit', h > 16 && h < 23 ? .5 : h >= 23 || h < 5.5 ? .1 : .3);
}

async function load() {
  const w = [0, 1, 2].map(() => new Worker(new URL('./world/worker.ts', import.meta.url), { type: 'module' })), lamps: Lamp[] = [], cars: number[][] = []; const t0 = performance.now(); let n = 0;
  const abs = (f: string) => new URL(base + f, location.href).href; const built = (k: number) => new Promise<any>(ok => { const W = w[k % 3], f = (e: MessageEvent) => { if (e.data.k === k) { W.removeEventListener('message', f); ok(e.data.o); } }; W.addEventListener('message', f); W.postMessage({ url: abs(`b_${TILES[k][0]}_${TILES[k][1]}.json`), k }); });
  await Promise.all(TILES.map(async ([i, j], k) => {
    const [g, b, p, s] = await Promise.all([readPack(abs(`g_${i}_${j}.bin`)), built(k), fetch(abs(`p_${i}_${j}.json`)).then(x => x.json()), fetch(abs(`s_${i}_${j}.json`)).then(x => x.json())]); H.add(g); scene.add(...groundMeshes(g));
    const st = streetTile(p, s, H), si = signMesh(b.signs); if (si) scene.add(si);
    scene.add(...cells(b.shell, shellMat, meshFrom, 90), ...cells(b.glass, glassMat, glassFrom, 90), ...cells(st.shell, shellMat, meshFrom, 90)); for (const m of [...cells(b.detail, shellMat, meshFrom, 45), ...cells(st.detail, shellMat, meshFrom, 45)]) { scene.add(m); detail.push(m); } lamps.push(...st.lamps); cars.push(...s.cars); trees.add(p.trees, p.species); trees.addShrubs(p.shrubs);
    // Shop windows spill light onto the sidewalk in their own colour and strength.
    for (const g2 of b.signs) { const [i2, c2] = ([[0, [1, 1, 1]], [.55, [1, .62, .32]], [.7, [1, .82, .58]], [1.5, [.88, .96, 1]], [.9, [1, .92, .8]], [.35, [.93, .96, 1]], [.4, [1, .4, .2]]] as [number, [number, number, number]][])[g2.use ?? 0]; for (const o of g2.w > 5 ? [-.28, .28] : [0]) lamps.push({ x: g2.p[0] + g2.n[0] * 1.3 + g2.d[0] * o * g2.w, y: g2.p[1] + g2.n[1] * 1.3 + g2.d[1] * o * g2.w, z: g2.p[2] - .4, g: g2.p[2] - 3, c: c2, r: 8, i: i2 }); } note.textContent = `Loading ${++n} of ${TILES.length}`;
  }));
  for (const x of w) x.terminate(); const mo = meshFrom(monument(H), shellMat); if (mo) scene.add(mo); scene.add(parked(cars)); trees.build(); scene.add(trees.group, grass.mesh); lampMap(lamps, [-500, -1000, 250, -250], H); console.log('built in', Math.round(performance.now() - t0), 'ms');
}

const ctl = new MapControls(cam, canvas); ctl.enableDamping = true; ctl.maxPolarAngle = 1.54; ctl.minDistance = 3; ctl.maxDistance = 900;
/** Camera in local metres: x east, y north, height above ground, compass heading and pitch in degrees. */
function view(x: number, y: number, h: number, head: number, pitch: number) { const g = H.at(x, y) || 20, a = head * Math.PI / 180, p = pitch * Math.PI / 180; cam.position.set(x, g + h, -y); const d = new THREE.Vector3(Math.sin(a) * Math.cos(p), Math.sin(p), -Math.cos(a) * Math.cos(p)); ctl.target.copy(cam.position).addScaledVector(d, Math.max(8, h * 1.2)); cam.lookAt(ctl.target); }
/** Quality levels. scale: most pixels drawn per screen point. samples: edge smoothing. sm: shadow map size. lod: how far detailed trees reach. */
const LEVELS = { low: { taps: 1, scale: .8, samples: 0, sm: 1536, lod: .55, ao: [2, 0, 0], blades: false }, medium: { taps: 1, scale: 1, samples: 2, sm: 2048, lod: .75, ao: [2, 3, 3], blades: true }, high: { taps: 4, scale: 1.75, samples: 4, sm: 3072, lod: 1, ao: [1.5, 4, 4], blades: true } } as const;
let level: keyof typeof LEVELS = (q.get('q') as any) in LEVELS ? q.get('q') as any : 'high'; let shadowKey = NaN, frames = 0, scale = 1;
function quality(l: keyof typeof LEVELS) { const L = LEVELS[level = l]; scale = num('dpr', Math.min(devicePixelRatio, L.scale)); post.samples = L.samples; post.aoScale = L.ao[0]; post.aoOn = L.ao[1] > 0; if (post.aoOn) post.aoQuality(L.ao[1], L.ao[2]); shadowTaps(L.taps); trees.scaleLod = L.lod; grass.on = L.blades; const s = num('sm', L.sm); if (sun.shadow.mapSize.x !== s) { sun.shadow.mapSize.set(s, s); sun.shadow.map?.dispose(); (sun.shadow as any).map = null; } shadowKey = NaN; resize(); } function resize() { const w = innerWidth, h = innerHeight; r.setPixelRatio(1); r.setSize(Math.round(w * scale), Math.round(h * scale), false); post.size(Math.round(w * scale), Math.round(h * scale)); cam.aspect = w / h; cam.updateProjectionMatrix(); } addEventListener('resize', resize); quality(level);
function frame(t: number) { U.uTime.value = q.has('shot') ? 12.3 : t / 1000; cam.updateMatrixWorld(); trees.update(cam); grass.update(cam); for (const d of detail) { const s = (d as THREE.Mesh).geometry.boundingSphere!, D = cam.position.distanceTo(s.center) - s.radius; d.visible = D < 95; d.castShadow = D < 32; } // Shadows are redrawn only when the view or the sun has moved, and then every other frame.
  const k = cam.matrixWorld.elements.reduce((a, v, i) => a + v * (i + 1.37), 0) + U.uSun.value.x * 991 + U.uLeaf.value; sun.shadow.autoUpdate = false; if (k !== shadowKey && (frames++ % 2 === 0 || (q.has('shot') && !q.has('perf')))) { sun.shadow.needsUpdate = true; shadowKey = k; } r.info.reset(); post.render(scene, cam); }

await load(); const V = (q.get('v') ?? '-215,-650,1.7,335,4').split(',').map(Number) as [number, number, number, number, number]; view(...V); setTime(new Date(q.get('t') ?? '2026-06-20T18:40'), num('cloud', .25), num('haze', .3), num('wet', 0), num('snow', 0)); trees.update(cam, true); note.textContent = '';
Object.assign(window, { jp: { quality, sun, view, setTime, trees, grass, cam, r, scene, post, H, U, frame, THREE, ready: true } });
if (q.has('shot')) { frame(0); frame(0); (window as any).jp.done = true; } else r.setAnimationLoop(t => { ctl.update(); frame(t); });
