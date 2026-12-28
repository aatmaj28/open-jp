import * as THREE from 'three';
import { SunLight } from 'three/examples/jsm/lights/SunLight.js';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { LampGlow, LampMap, useFar, useNear } from './engine/lamps';
import { chip, guess, Pace } from './engine/pace';
import { Sky } from './engine/sky';
import { Mirror } from './engine/mirror';
import { Post } from './engine/post';
import { SHADE, shadowTaps, U } from './engine/shared';
import { bodyDir, season } from './engine/sun';
import { windowsLit } from './world/buildings';
import { Far } from './world/far';
import { Heights } from './world/ground';
import { Impostors, NEAR } from './world/impostor';
import { Stream } from './world/stream';
import { setSeason } from './world/season';
import { mats, Trees } from './world/trees';
import { Grass } from './world/grass';
import { Rails } from './world/rails';
import { App } from './app';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => q.has(k) ? Number(q.get(k)) : d, note = document.getElementById('note')!, base = import.meta.env.BASE_URL + 'data/', still = q.has('shot'), face = !still || q.has('ui');
const canvas = document.getElementById('c') as HTMLCanvasElement, r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: still }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
const scene = new THREE.Scene(); scene.environmentIntensity = 1.4; const cam = new THREE.PerspectiveCamera(num('fov', 45), 1, .3, 14000), post = new Post(r), sky = new Sky(r), sun = new SunLight(0xffffff, 1); scene.add(sky.dome, sun); sun.castShadow = true; sun.shadow.camera.far = num('sfar', 330); sun.shadow.bias = -.0006; sun.shadow.normalBias = .035; sun.shadow.radius = 1.6; SHADE.first = (sun.shadow as any).getCamera(0);
const H = new Heights(), trees = new Trees(), far = new Far(r, base, new Impostors(r, (k, bake) => { const m = mats(k, trees.sheet); if (bake) for (const x of [m.wood, m.leaf]) { x.defines = { ...x.defines, BAKE: 0 }; x.alphaToCoverage = false; } return m; })), stream = new Stream(base, far, H, trees), grass = new Grass(H), rails = new Rails(), mirror = new Mirror(r); H.far = far.height; scene.add(far.group, stream.group, trees.group, grass.mesh, rails.group);
const AREA: [number, number, number, number] = [-1800, -2780, 2050, 2780], lampsFar = new LampMap(r, 1024, 1536), lampsNear = new LampMap(r, 512, 512); let lampAt = new THREE.Vector3(1e9, 0, 0), lampKey = -1, glow: LampGlow | null = null;

/** when: local clock time. Cloud, wet and snow run from 0 to 1. */
function setTime(when: Date, cloud = .25, haze = .3, wet = 0, snow = 0) {
  const s = season(when); U.uLeaf.value = num('leaf', s.leaf); U.uAutumn.value = num('autumn', s.autumn); U.uBloomS.value = num('bloom', s.bloom); U.uGrass.value = num('grass', s.grass); const ov = (k: string) => q.has(k) ? Number(q.get(k)) : undefined; setSeason(when, { leaf: ov('leaf'), autumn: ov('autumn'), bloom: ov('bloom') }); U.uWet.value = wet; U.uSnow.value = snow;
  const d = bodyDir(when); const g = new THREE.Color(.13, .13, .11).lerp(new THREE.Color(.75, .78, .84), snow); sky.update(d, cloud, haze, g, scene); U.uHaze.value.set(THREE.MathUtils.lerp(.00004, .0005, haze * haze), .0032, 8, 1);
  sun.position.copy(d.y > .004 ? d : new THREE.Vector3(d.x, .01, d.z)); sun.color.copy(sky.sunColor); sun.intensity = 19; sun.visible = d.y > -.02;
  const n = U.uNight.value, el = d.y; post.exposure = num('ev', THREE.MathUtils.lerp(THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(el, 0, .5), 0, .5, 1.12, .60) * (1 + cloud * .25), 2.6, THREE.MathUtils.smoothstep(n, .35, 1))); post.bloom = .035 + .10 * n; const h = when.getHours() + when.getMinutes() / 60; U.uClock.value = h; windowsLit.value = num('lit', h > 16 && h < 23 ? .5 : h >= 23 || h < 5.5 ? .1 : .3);
  if (far.trees.season()) far.shadow.dirty = true; trees.dirty = true;
}

const ctl = new MapControls(cam, canvas); ctl.enableDamping = true; ctl.maxPolarAngle = 1.54; ctl.minDistance = 3; ctl.maxDistance = 4500;
/** Camera in local metres: x east, y north, height above ground, compass heading and pitch in degrees. */
function view(x: number, y: number, h: number, head: number, pitch: number) { const g = H.at(x, y) || 20, a = head * Math.PI / 180, p = pitch * Math.PI / 180; cam.position.set(x, g + h, -y); const d = new THREE.Vector3(Math.sin(a) * Math.cos(p), Math.sin(p), -Math.cos(a) * Math.cos(p)); ctl.target.copy(cam.position).addScaledVector(d, Math.max(8, h * 1.2)); cam.lookAt(ctl.target); }

/** Quality levels. scale: most pixels drawn per screen point. samples: edge smoothing. sm: close shadow map. lod: how far detailed trees reach. full: how far full tiles reach, in metres. */
const LEVELS = { low: { mirror: .35, taps: 1, scale: .8, samples: 2, sm: 1536, lod: .45, full: 210, wide: 2048, ao: [2, 0, 0], blades: false }, medium: { mirror: .5, taps: 1, scale: 1, samples: 2, sm: 2048, lod: .7, full: 290, wide: 4096, ao: [2, 3, 3], blades: true }, high: { mirror: .5, taps: 4, scale: 1.75, samples: 4, sm: 3072, lod: .85, full: 350, wide: 4096, ao: [2, 3, 4], blades: true } } as const;
type Level = keyof typeof LEVELS; const best = guess(q.get('chip') ?? chip(r.getContext() as WebGL2RenderingContext), matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900);
let level: Level = (q.get('q') as any) in LEVELS ? q.get('q') as Level : still ? 'high' : best.start, shadowKey = NaN, frames = 0, scale = 1, shrink = 1;
function quality(l: Level) {
  const L = LEVELS[level = l]; scale = num('dpr', Math.min(devicePixelRatio, L.scale)); post.samples = L.samples; U.uMs.value = L.samples; post.aoScale = L.ao[0]; post.aoOn = L.ao[1] > 0; if (post.aoOn) post.aoQuality(L.ao[1], L.ao[2]); shadowTaps(L.taps); trees.scaleLod = L.lod; trees.dirty = true; grass.on = L.blades; mirror.share = L.mirror; mirror.up = l === 'low' ? 70 : 220; stream.radius = L.full; far.shadow.size(L.wide); U.uMeshR.value.set(NEAR / 9 * L.lod, L.full - 15); const e = Math.min(num('sfar', 330), L.full - 20); sun.shadow.camera.far = SHADE.far = e; U.uFarR.value.x = e * .8; U.uFarR.value.y = e * .97;
  const s = num('sm', L.sm); if (sun.shadow.mapSize.x !== s) { sun.shadow.mapSize.set(s, s); sun.shadow.map?.dispose(); (sun.shadow as any).map = null; } shadowKey = NaN; resize();
}
function resize() { const w = innerWidth, h = innerHeight, k = scale * shrink; r.setPixelRatio(1); r.setSize(Math.round(w * k), Math.round(h * k), false); post.size(Math.round(w * k), Math.round(h * k)); cam.aspect = w / h; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); quality(level);

function lights() {
  if (U.uNight.value < .001) return; const p = cam.position; if (lampKey === stream.version && lampAt.distanceTo(p) < 130) return; lampKey = stream.version; lampAt.copy(p); const x = Math.round(p.x / 25) * 25, y = Math.round(-p.z / 25) * 25, b: [number, number, number, number] = [x - 384, y - 384, x + 384, y + 384], near = [...stream.tiles.values()].filter(t => t.state === 'ready'), has = new Set(near.map(t => t.key));
  lampsNear.draw([...near.flatMap(t => t.lamps), ...far.lamps.filter(l => !has.has(`${Math.floor(l.x / 250)},${Math.floor(l.y / 250)}`))], b); useNear(lampsNear, b);
}
let wet0 = false;
function frame(t: number) {
  U.uTime.value = still ? 12.3 : t / 1000; const p = cam.position, g = H.at(p.x, -p.z), up = Math.max(0, p.y - (Number.isFinite(g) ? g : 20)); cam.near = THREE.MathUtils.clamp(up * .02, .3, 12); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); U.uEye.value.copy(p);
  stream.update(cam); trees.update(cam); grass.update(cam); rails.update(cam); lights(); glow?.update(post.hdr.height); if (!still) trees.warm(); far.shadow.update(U.uSun.value);
  for (const T of stream.tiles.values()) for (const d of T.detail) { const s = d.geometry.boundingSphere!, D = p.distanceTo(s.center) - s.radius; d.visible = D < 95 || T.state !== 'ready'; if (T.state === 'ready') d.castShadow = D < 32; }
  // Close shadows are redrawn only when the view, the sun or the tiles have changed, and then every other frame. High above the ground nothing is close enough to need them.
  const k = cam.matrixWorld.elements.reduce((a, v, i) => a + v * (i + 1.37), 0) + U.uSun.value.x * 991 + U.uLeaf.value + stream.version * 13; sun.shadow.autoUpdate = false; if (k !== shadowKey && (frames++ % 2 === 0 || (still && !q.has('perf')))) { sun.shadow.needsUpdate = true; shadowKey = k; } r.info.reset(); mirror.ponds = far.ponds; if (!wet0 && far.water) { wet0 = true; mirror.watch(far.water); } const need = sun.shadow.needsUpdate; mirror.draw(scene, cam, post.hdr.width, post.hdr.height, on => { sun.shadow.needsUpdate = on ? false : need; far.solo(on); stream.group.visible = trees.group.visible = rails.group.visible = !on; if (on) grass.mesh.visible = false; else grass.update(cam); }); const e = post.exposure; post.exposure = e * (1 + 1.1 * U.uNight.value * THREE.MathUtils.smoothstep(up, 25, 220)); post.render(scene, cam); post.exposure = e;      // a longer exposure for night views from the air
}

const V = (q.get('v') ?? '-215,-650,1.7,335,4').split(',').map(Number) as [number, number, number, number, number], when = new Date(q.get('t') ?? '2026-06-20T18:40');
mirror.always = still && !q.has('perf'); await far.start(); let first: () => void; const shown = new Promise<void>(ok => first = ok); let n = 0; view(...V); const weather = { cloud: num('cloud', .25), haze: num('haze', .3), wet: num('wet', 0), snow: num('snow', 0) }, paint = (d: Date) => setTime(d, weather.cloud, weather.haze, weather.wet, weather.snow); paint(when);
const rest = far.load(V[0], V[1], () => { if (++n === 2) first(); note.textContent = `Loading ${n} of 24`; }, () => stream.tiles.size > 0 && stream.settled || cam.position.y > 400).then(() => Promise.all([far.outside(), rails.load(base)])).then(() => { lampsFar.draw(far.lamps, AREA); useFar(lampsFar, AREA); glow = new LampGlow(far.lamps); scene.add(glow.points); note.textContent = ''; });
await shown; view(...V); const marks: Record<string, number> = { first: Math.round(performance.now()) }; rest.then(() => marks.all = Math.round(performance.now()));
/** Draw until every tile wanted from here is standing. Used for screenshots and measurements. */
async function settle() { await rest; for (let i = 0; i < 4000; i++) { frame(0); if (stream.settled) break; await new Promise(ok => setTimeout(ok, 4)); } trees.update(cam, true); grass.update(cam, true); frame(0); frame(0); }
const app = face ? new App({ cam, ctl, canvas, r, post, scene, H, trees, far, stream, base, arboretum: !!(far.area as any).arboretum, level: () => level, view, paint }, when) : null; if (app) document.body.classList.add('ui');
const jp: any = { app, mirror,  rails, quality, sun, view, setTime, trees, grass, cam, r, scene, post, H, U, frame, far, stream, settle, marks, THREE, get level() { return level; }, ready: true }; Object.assign(window, { jp });
if (still) { await settle(); view(...V); await settle(); jp.done = true; }
else { const pace = new Pace({ get: () => level, set: quality, shrink: k => { shrink = k; resize(); }, least: () => Math.min(1, 1 / Math.min(devicePixelRatio, LEVELS.high.scale)), ready: () => !!marks.all && stream.settled }, q.has('q'), best.top); jp.pace = pace; if (app) app.pace = pace; r.setAnimationLoop(t => { if (!app?.tick(t)) ctl.update(); pace.begin(t); frame(t); }); }
