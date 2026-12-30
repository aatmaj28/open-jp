import * as THREE from 'three';
import { SunLight } from 'three/examples/jsm/lights/SunLight.js';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { LampGlow, LampMap, useFar, useNear } from './engine/lamps';
import { chip, guess, Pace } from './engine/pace';
import { Sky } from './engine/sky';
import { Mirror } from './engine/mirror';
import { Post } from './engine/post';
import { SHADE, shadowTaps, U } from './engine/shared';
import { bodyDir, cover, season } from './engine/sun';
import { Stars } from './engine/stars';
import type { Weather } from './live/feed';
import { Fall } from './world/fall';
import { setHours, windowsLit } from './world/buildings';
import { Far } from './world/far';
import { Heights } from './world/ground';
import { Boats } from './world/boats';
import { Life } from './world/life';
import { Road } from './world/road';
import { Signs } from './world/signs';
import { Impostors, NEAR } from './world/impostor';
import { Stream } from './world/stream';
import { setSeason } from './world/season';
import { mats, Trees } from './world/trees';
import { Grass } from './world/grass';
import { Rails } from './world/rails';
import { App, read } from './app';
import { EXP } from './world/lines';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => q.has(k) ? Number(q.get(k)) : d, note = document.getElementById('note')!, base = import.meta.env.BASE_URL + 'data/', still = q.has('shot'), face = !still || q.has('ui');
const canvas = document.getElementById('c') as HTMLCanvasElement, r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: still }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
const scene = new THREE.Scene(); scene.environmentIntensity = 1.4; const cam = new THREE.PerspectiveCamera(num('fov', 45), 1, .3, 14000), post = new Post(r), sky = new Sky(r), sun = new SunLight(0xffffff, 1); scene.add(sky.dome, sun); sun.castShadow = true; sun.shadow.camera.far = num('sfar', 330); sun.shadow.bias = -.0006; sun.shadow.normalBias = .035; sun.shadow.radius = 1.6; SHADE.first = (sun.shadow as any).getCamera(0);
const H = new Heights(), trees = new Trees(), far = new Far(r, base, new Impostors(r, (k, bake) => { const m = mats(k, trees.sheet); if (bake) for (const x of [m.wood, m.leaf]) { x.defines = { ...x.defines, BAKE: 0 }; x.alphaToCoverage = false; } return m; })), stream = new Stream(base, far, H, trees), grass = new Grass(H), rails = new Rails(), mirror = new Mirror(r), stars = new Stars(sky), fall = new Fall(), life = new Life(H), boats = new Boats(), road = new Road(H, stream, life, still), signs = new Signs(base); H.far = far.height; scene.add(stars.points, fall.mesh, far.group, stream.group, trees.group, grass.mesh, rails.group, life.group, boats.group, road.group, signs.group);
let weather: { cloud: number; haze: number; wet: number; snow: number; rain: number; flakes: number; sight: number; wind: [number, number]; ice: number } = { cloud: .25, haze: .3, wet: 0, snow: 0, rain: 0, flakes: 0, sight: 2e4, wind: [4.5, -1.9], ice: 0 };
const AREA: [number, number, number, number] = [-1800, -2780, 2050, 2780], lampsFar = new LampMap(r, 1024, 1536), lampsNear = new LampMap(r, 512, 512); let lampAt = new THREE.Vector3(1e9, 0, 0), lampKey = -1, glow: LampGlow | null = null;

/** A colored map is lit like a printed one, from the northwest at every hour, so its colors always read the same. */
const MAPSUN = new THREE.Vector3(-.52, .72, -.46).normalize();
let clock = new Date(); const MID = new THREE.Vector3(-640, 0, -230);      // the middle of Jamaica Pond
let glow0 = 1.4, moon0 = 0;      // strength of the sky's glow and of the moon at ground level
/** when: local clock time. Cloud, wet and snow run from 0 to 1. */
function setTime(when: Date, cloud = .25, haze = .3, wet = 0, snow = 0, sight = 2e4) {
  clock = when; const s = season(when); U.uLeaf.value = num('leaf', s.leaf); U.uAutumn.value = num('autumn', s.autumn); U.uBloomS.value = num('bloom', s.bloom); U.uGrass.value = num('grass', s.grass); U.uFall.value = num('fall', s.fall); const ov = (k: string) => q.has(k) ? Number(q.get(k)) : undefined; setSeason(when, { leaf: ov('leaf'), autumn: ov('autumn'), bloom: ov('bloom') }); U.uWet.value = wet; U.uSnow.value = snow;
  const flat = U.uPaper.value > .5; if (flat) { cloud = .12; haze = 0; sight = 2e4; U.uWet.value = U.uSnow.value = 0; } const d = flat ? MAPSUN : bodyDir(when); const g = new THREE.Color(.13, .13, .11).lerp(new THREE.Color(.75, .78, .84), snow); const gray = THREE.MathUtils.smoothstep(cloud, .66, 1); sky.update(d, gray, haze, g, scene, flat ? { cover: 0, high: 0, gray: 0, storm: 0, seed: 0 } : mood(when, d.y, cloud), stars.info.lit * THREE.MathUtils.smoothstep(stars.info.at.y, 0, .5)); U.uCloudM.value.w = flat ? 0 : .80 * THREE.MathUtils.smoothstep(d.y, .02, .16) * (1 - .7 * gray); U.uHaze.value.set(Math.max(THREE.MathUtils.lerp(.00002, .0005, Math.pow(haze, 2.3)), sight < 9000 ? 3.4 / Math.max(120, sight) : 0), .0032, 8, 1); stars.set(when);
  const n = U.uNight.value, el = d.y, moon = stars.info; sun.position.copy(d.y > .004 ? d : new THREE.Vector3(d.x, .01, d.z)); sun.color.copy(sky.sunColor); sun.intensity = num('sunk', 23); sun.visible = d.y > -.02;
  // After dusk the moon takes over and casts the shadows, from where it really stands and as strongly as its phase and the clouds allow. Under a closed sky there is no moonlight, and no shadow pass to pay for. The glow of the city's sky lights the rest, so a path without lamps can still be made out.
  /* Once the sun is down the sky alone lights the streets, and it still lights them well for half an hour. */ glow0 = THREE.MathUtils.lerp(num('env', THREE.MathUtils.lerp(THREE.MathUtils.lerp(1.12, 1.45, gray), 2.5, THREE.MathUtils.smoothstep(n, .06, .5))), 7.6 * (1 - .5 * wet), THREE.MathUtils.smoothstep(n, .6, 1)); const mk = flat || sun.visible ? 0 : THREE.MathUtils.smoothstep(n, .5, 1) * THREE.MathUtils.smoothstep(moon.at.y, .04, .25) * (.3 + .7 * moon.lit) * (1 - THREE.MathUtils.smoothstep(cloud, .5, .92)); if (mk > .02) { sun.position.copy(moon.at); sun.color.setRGB(.66, .78, 1); sun.intensity = moon0 = mk; sun.visible = true; } else moon0 = 0; U.uKey.value.copy(mk > .02 ? moon.at : d);
  post.exposure = num('ev', THREE.MathUtils.lerp(THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(el, 0, .5), 0, .5, 1.12, .60) * (1 + cloud * .25), 3.0, THREE.MathUtils.smoothstep(n, .35, 1))); if (flat) post.exposure = num('ev', .88); post.bloom = flat ? .01 : .035 + .10 * n; const h = when.getHours() + when.getMinutes() / 60; U.uClock.value = h; setHours((when.getDay() + 6) % 7, h); windowsLit.value = num('lit', lit(h));
  if (far.trees.season()) far.shadow.dirty = true; trees.dirty = true;
}

/** The sky for a moment. In live view the clouds follow the reported cover and rain. At other times the day of the year picks one, so each day has its own, with more high ice clouds toward sunrise and sunset. */
function mood(when: Date, el: number, cloud: number) {
  const day = Math.floor((Date.UTC(when.getFullYear(), when.getMonth(), when.getDate()) - Date.UTC(when.getFullYear(), 0, 0)) / 864e5), pick = (k: number) => { const v = Math.sin(day * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }, low = 1 - THREE.MathUtils.smoothstep(el, .12, .42), gray = THREE.MathUtils.smoothstep(cloud, .66, 1), wild = app?.live || q.has('cloud');
  return { cover: num('cover', Math.min(1, cloud < .5 ? cloud * 1.5 + (wild ? 0 : (pick(1) - .5) * .16) : .75 + (cloud - .5) * .6)), high: num('high', (1 - gray) * Math.min(1, .18 + .34 * pick(2) + .42 * low)), gray, storm: num('storm', Math.min(1, weather.rain * 1.1)), seed: num('seed', pick(3)) };
}

/** The share of rooms with a light on, by the hour: most in the evening, few after midnight, more again before work. An estimate of how people live. */
const LIT: [number, number][] = [[0, .22], [1, .11], [2.5, .05], [5, .06], [6.2, .26], [7.5, .34], [9, .14], [15.5, .14], [17, .42], [19, .60], [21, .62], [22.3, .50], [23.2, .34], [24, .22]]; function lit(h: number) { const i = Math.max(1, LIT.findIndex(p => p[0] >= h)), a = LIT[i - 1], b = LIT[i]; return a[1] + (b[1] - a[1]) * (h - a[0]) / (b[0] - a[0]); }

const ctl = new MapControls(cam, canvas); ctl.enableDamping = true; ctl.maxPolarAngle = 2.75; ctl.minDistance = 3; ctl.maxDistance = 4500;
/** Camera in local metres: x east, y north, height above ground, compass heading and pitch in degrees. */
function view(x: number, y: number, h: number, head: number, pitch: number) { const g = H.at(x, y) || 20, a = head * Math.PI / 180, p = pitch * Math.PI / 180; cam.position.set(x, g + h, -y); const d = new THREE.Vector3(Math.sin(a) * Math.cos(p), Math.sin(p), -Math.cos(a) * Math.cos(p)); ctl.target.copy(cam.position).addScaledVector(d, Math.max(8, h * 1.2)); cam.lookAt(ctl.target); }

/** Keeps the camera out of the ground, and lets the visitor look up at the sky: once the view tilts above level, the camera stays at its height and the point it turns about rises instead. */
let hold: number | null = null;
let grounded = false;
function stand() {
  const g = H.at(cam.position.x, -cam.position.z); if (!grounded && !Number.isFinite(g)) { hold = null; return; } const low = (Number.isFinite(g) ? g : 15) + 1.2; if (cam.position.y < ctl.target.y - .02) hold ??= Math.max(1.2, cam.position.y - low + 1.2); else hold = null;
  const dy = (hold === null ? Math.max(low, cam.position.y) : low - 1.2 + hold) - cam.position.y; cam.position.y += dy; ctl.target.y += dy;
}

/** On a phone an open card covers the lower half of the screen, so the picture moves up and what the visitor looks at stays in sight. */
let lift = 0;
function clear() {
  const c = innerWidth <= 560 ? document.getElementById('card') : null, want = c && c.offsetHeight && !c.hidden ? Math.min(c.offsetHeight, innerHeight * .6) / 2 - 22 : 0; if (Math.abs(want - lift) < .5 && lift === want) return;
  lift = Math.abs(want - lift) < 1 || matchMedia('(prefers-reduced-motion: reduce)').matches ? want : lift + (want - lift) * .16; if (lift) cam.setViewOffset(innerWidth, innerHeight, 0, lift, innerWidth, innerHeight); else cam.clearViewOffset();
}

/** Quality levels. scale: most pixels drawn per screen point. samples: edge smoothing. sm: close shadow map. lod: how far detailed trees reach. full: how far full tiles reach, in metres. */
const LEVELS = { low: { mirror: .35, taps: 1, scale: num('px', .78), samples: 2, sm: 1536, lod: num('lod', .5), full: 210, wide: 2048, ao: [3, 2, 3], blades: 8 }, medium: { mirror: .5, taps: 1, scale: 1, samples: 2, sm: 2048, lod: .7, full: 290, wide: 4096, ao: [2, 3, 3], blades: 15 }, high: { mirror: .5, taps: 4, scale: 1.75, samples: 4, sm: 3072, lod: .85, full: 350, wide: 4096, ao: [2, 2, 4], blades: 15 } } as const;
const CLOUDS = { low: 1536, medium: 2560, high: 4096 };      // width of the painted sky
type Level = keyof typeof LEVELS; const best = guess(q.get('chip') ?? chip(r.getContext() as WebGL2RenderingContext), matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900);
let app: App | null = null, reach = 85, level: Level = (q.get('q') as any) in LEVELS ? q.get('q') as Level : still ? 'high' : best.start, shadowKey = NaN, frames = 0, scale = 1, shrink = 1;
function quality(l: Level) {
  const L = LEVELS[level = l]; scale = num('dpr', Math.min(devicePixelRatio, L.scale)); post.samples = L.samples; U.uFine.value = l === 'low' ? num('fine', 0) : 1; sky.clouds.strips = num('strips', { low: 560, medium: 640, high: 900 }[l]); U.uMs.value = L.samples; post.aoScale = L.ao[0]; post.aoOn = L.ao[1] > 0; if (post.aoOn) post.aoQuality(L.ao[1], L.ao[2]); shadowTaps(L.taps); trees.scaleLod = L.lod; trees.dirty = true; grass.on = L.blades > 0; grass.R = L.blades; mirror.share = L.mirror; mirror.up = l === 'low' ? 70 : 220; fall.share = { low: .4, medium: .7, high: 1 }[l]; reach = { low: 55, medium: 85, high: 120 }[l]; if (app) { app.layer.vehicles.near = reach; app.walk.hero.coarse = { low: 1.5, medium: 1.15, high: 1 }[l]; if (app.mode === 'walk' || app.mode === 'bike') app.walk.dressed(); } life.R = { low: 110, medium: 150, high: 190 }[l]; life.most = { low: 60, medium: 130, high: 210 }[l]; road.most = { low: { cars: 14, bikes: 2, R: 170 }, medium: { cars: 30, bikes: 5, R: 230 }, high: { cars: 45, bikes: 7, R: 280 } }[l]; road.cars.reach = { low: 20, medium: 30, high: 42 }[l]; stream.radius = L.full; far.shadow.size(L.wide); U.uMeshR.value.set(NEAR / 9 * L.lod, L.full - 15); const e = Math.min(num('sfar', 330), L.full - 20); sun.shadow.camera.far = SHADE.far = e; U.uFarR.value.x = e * .8; U.uFarR.value.y = e * .97;
  const s = num('sm', L.sm); if (sun.shadow.mapSize.x !== s) { sun.shadow.mapSize.set(s, s); sun.shadow.map?.dispose(); (sun.shadow as any).map = null; } shadowKey = NaN; resize();
}
function resize() { const w = innerWidth, h = innerHeight, k = scale * shrink; r.setPixelRatio(1); r.setSize(Math.round(w * k), Math.round(h * k), false); post.size(Math.round(w * k), Math.round(h * k)); stars.size(k); sky.clouds.resize(CLOUDS[level]); cam.aspect = w / h; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); quality(level);

function lights() {
  if (U.uNight.value < .001) return; const p = cam.position; if (lampKey === stream.version && lampAt.distanceTo(p) < 130) return; lampKey = stream.version; lampAt.copy(p); const x = Math.round(p.x / 25) * 25, y = Math.round(-p.z / 25) * 25, b: [number, number, number, number] = [x - 384, y - 384, x + 384, y + 384], near = [...stream.tiles.values()].filter(t => t.state === 'ready'), has = new Set(near.map(t => t.key));
  lampsNear.draw([...near.flatMap(t => t.lamps), ...far.lamps.filter(l => !has.has(`${Math.floor(l.x / 250)},${Math.floor(l.y / 250)}`))], b); useNear(lampsNear, b);
}
let wet0 = false, before = 0, tick = 0, aside: THREE.Object3D[] = [];
function frame(t: number) {
  { const dt = before ? Math.min(.1, (t - before) / 1000) : 0; before = t; const wk = 2.4; sky.clouds.calm = trees.thick ? 2.5 : 1; sky.clouds.update(weather.wind[0] * wk * dt, -weather.wind[1] * wk * dt, dt, still && !q.has('perf')); fall.update(still ? 1000 + frames * 16 : t, weather.wind, 2 * Math.tan(cam.fov * Math.PI / 360) / post.hdr.height); }
  U.uTime.value = still ? 12.3 : t / 1000; const p = cam.position, g = H.at(p.x, -p.z), up = Math.max(0, p.y - (Number.isFinite(g) ? g : 20)); cam.near = app?.layer.mode ? app.layer.near : app && app.mode !== 'air' ? app.mode === 'drone' ? THREE.MathUtils.clamp(up * .012, .15, 1) : .12 : THREE.MathUtils.clamp(up * .02, .3, 12); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); U.uEye.value.copy(p);
  { const k = U.uNight.value * THREE.MathUtils.smoothstep(U.uNight.value, .4, .95) * THREE.MathUtils.smoothstep(up, 25, 220); scene.environmentIntensity = glow0 * (1 - .68 * k); if (moon0) sun.intensity = moon0 * (1 - .5 * k); }      // from the air the longer exposure below does the work, and lit windows should stand out
  stream.update(cam); trees.thin(U.uPeek.value.w > 0); trees.update(cam); grass.update(cam); rails.update(cam); { const s = still ? 5000 : t / 1000 + 5000; boats.update(p, +clock, () => clock, far.ponds.find(q => q.box.containsPoint(MID.setY(q.y))), s); life.guests = boats.guests; const dt = still ? .033 : s - tick; tick = s; /* Between bare trunks on snow, and in woods at night, the shade in corners cannot be seen, and those are the slowest views. */ post.thick = trees.thick; const k = trees.thick && (U.uSnow.value > .5 && U.uLeaf.value < .2 || U.uNight.value > .95) ? 0 : 1; post.aoK = still ? k : THREE.MathUtils.clamp(post.aoK + (k ? 1 : -1) * Math.min(.1, dt) * 1.4, 0, 1); road.update(cam, clock, up, THREE.MathUtils.clamp(dt, 0, .2), post.hdr.height); if (grounded || still) signs.update(p, up); life.update(cam, s, up); } lights(); glow?.update(post.hdr.height); if (!still) trees.warm(); far.shadow.update(U.uKey.value);
  for (const T of stream.tiles.values()) for (const d of T.detail) { const s = d.geometry.boundingSphere!, D = p.distanceTo(s.center) - s.radius; d.visible = D < 95 || T.state !== 'ready'; if (T.state === 'ready') d.castShadow = D < 32; }
  // Close shadows are redrawn only when the view, the sun or the tiles have changed, and then every other frame, or every third on Low and in thick woods. Moon shadows are too faint for a short delay to show, so they wait for every fifth. High above the ground nothing is close enough to need them.
  const k = cam.matrixWorld.elements.reduce((a, v, i) => a + v * (i + 1.37), 0) + U.uKey.value.x * 991 + U.uLeaf.value + stream.version * 13 + (app?.layer.vehicles.stir ?? 0) + life.stir + road.stir + (app && (app.walk.on && app.walk.hero.fade > 0 || app.mode === 'bike') ? app.walk.hero.stir : 0); sun.shadow.autoUpdate = false; if (k !== shadowKey && (frames++ % (moon0 ? 5 : 3) === 0 || (still && !q.has('perf')))) { sun.shadow.needsUpdate = true; shadowKey = k; } U.uPix.value = 2 * Math.tan(cam.fov * Math.PI / 360) / post.hdr.height; r.info.reset(); mirror.ponds = far.ponds; if (!wet0 && far.water) { wet0 = true; mirror.watch(far.water); if (app) app.solid.water = far.water; } const need = sun.shadow.needsUpdate; mirror.draw(scene, cam, post.hdr.width, post.hdr.height, on => { sun.shadow.needsUpdate = on ? false : need; far.solo(on); stream.group.visible = rails.group.visible = !on; trees.group.visible = !on && !far.flat; if (app) app.lines.group.visible = !on; if (app) { app.layer.vehicles.group.visible = !on; app.walk.hero.group.visible = !on && (app.walk.on && app.walk.view.back > 0 || app.mode === 'bike'); } life.group.visible = !on && life.count > 0; road.group.visible = !on && road.shown; if (on) aside = [stars.points, fall.mesh].filter(o => o.visible); for (const o of aside) o.visible = !on; if (on || far.flat) grass.mesh.visible = false; else grass.update(cam); }); const e = post.exposure, high = U.uNight.value * THREE.MathUtils.smoothstep(up, 25, 220); post.exposure = e * (1 + 1.1 * high); EXP.value = post.exposure; post.render(scene, cam); post.exposure = e;      // a longer exposure for night views from the air
}

/** One exact spot: metres east, north and up, compass direction and tilt in degrees. */
function place(at: number[]) { const a = at[3] * Math.PI / 180, p = at[4] * Math.PI / 180, d = new THREE.Vector3(Math.sin(a) * Math.cos(p), Math.sin(p), -Math.cos(a) * Math.cos(p)), g = H.at(at[0], at[1]), up = at[2] - (Number.isFinite(g) ? g : 15); cam.position.set(at[0], at[2], -at[1]); ctl.target.copy(cam.position).addScaledVector(d, d.y < -.05 ? Math.min(3000, Math.max(8, up / -d.y)) : Math.max(8, up * 1.2)); cam.lookAt(ctl.target); }
/** One large picture of the present view, with the shading that the low level leaves out. */
function shot(long: number) {
  const w = innerWidth, h = innerHeight, k = Math.min(long, (r.getContext() as WebGL2RenderingContext).getParameter(3379)) / Math.max(w, h), ao = post.aoOn, c = document.createElement('canvas'); post.samples = 4; U.uMs.value = 4; if (!ao) { post.aoOn = true; post.aoScale = 2; post.aoQuality(2, 3); } r.setSize(c.width = Math.round(w * k), c.height = Math.round(h * k), false); post.size(c.width, c.height); stars.size(k); trees.update(cam, true); shadowKey = NaN; frames = 0; frame(before); shadowKey = NaN; frames = 0; frame(before); c.getContext('2d')!.drawImage(canvas, 0, 0); post.aoOn = ao; quality(level); frame(before); return c;
}

const link = still ? null : read(location.search), fresh = !still && !link && !q.has('v') && !q.has('live'), V = (link ? [...link.at.slice(0, 2), 30, link.at[3], link.at[4]] : fresh ? [-600, 190, 66, 45, -6] : (q.get('v') ?? '-215,-650,1.7,335,4').split(',').map(Number)) as [number, number, number, number, number], day = new Date(link?.t ?? q.get('t') ?? ''), when = Number.isNaN(+day) ? new Date('2026-06-20T18:40') : day;
mirror.always = still && !q.has('perf'); await far.start(); let first: () => void; const shown = new Promise<void>(ok => first = ok); let n = 0; view(...V); const plain = { cloud: num('cloud', .25), haze: num('haze', .3), wet: num('wet', 0), snow: num('snow', 0), rain: num('rain', 0), flakes: num('flakes', 0), sight: num('sight', 2e4), wind: [4.5, -1.9] as [number, number], ice: num('snow', 0) > .5 ? num('snow', 0) * 2 - 1 : 0 }; weather = { ...plain };
// Outside live view snow lies through the winter, as a picture of the season. off: the visitor cleared it away. bare: a day on which live view showed bare ground.
let real = false, off = !!link?.hide.includes('snow'), bare = '';
const calm = (d: Date) => { if (still && !q.has('ui') || q.has('snow')) return { ...plain }; const snow = app?.live || off || bare === d.toDateString() ? 0 : cover(d); return { ...plain, snow, ice: d.getMonth() < 2 ? snow * .8 : 0 }; };
/** Ask whether snow lies on the ground, or put it there or take it away. null when it is not up to the visitor: outside winter, and in live view. */
function snow(on?: boolean) { const d = app?.when ?? when; if (on !== undefined) { off = !on; bare = ''; paint(d); } return app?.live || cover(d) < .05 ? null : weather.snow > .05; }
/** Weather somebody asked for while taking a picture. It is drawn, and it goes when the picture is taken. */
let wished: Partial<typeof weather> | null = null, last: Weather | null = null;
function wish(w: Partial<typeof weather> | null) { wished = w; const d = app?.when ?? when; if (!w && last) setSky(last); else paint(d); }
const paint = (d: Date) => { if (!real) weather = calm(d); if (wished) weather = { ...weather, ...wished }; setTime(d, weather.cloud, weather.haze, weather.wet, weather.snow, weather.sight); fall.rain = weather.rain; fall.snow = weather.flakes; U.uIce.value = weather.ice; const v = Math.hypot(...weather.wind); U.uWind.value.set(weather.wind[0], -weather.wind[1]).multiplyScalar(Math.max(.12, Math.min(2.2, v / 7.5)) / Math.max(.01, v)); U.uBlow.value = THREE.MathUtils.clamp(.35 + v * .13, .35, 1.9); }; paint(when);
/** Real weather as the picture shows it, or null for the plain sky of any other time. The ice on the ponds is an estimate from snow, frost and season: no source reports it. */
function setSky(w: Weather | null) { const d = app?.when ?? when, m = d.getMonth(); last = w; if (!w && real && weather.snow < .15) bare = d.toDateString(); real = !!w; if (w) weather = { cloud: w.cloud, haze: THREE.MathUtils.clamp(1 - w.sight / 16000, 0, 1) * .5 + .18, wet: w.wet, snow: THREE.MathUtils.smoothstep(w.depth, 0, .07), rain: w.rain, flakes: w.snow, sight: w.sight, wind: w.wind, ice: w.depth > .03 && (w.temp ?? 5) < 0 && (m === 0 || m === 1) ? .8 : 0 }; paint(d); }
const rest = far.load(V[0], V[1], () => { if (++n >= 2 && (n >= 8 || Number.isFinite(H.at(V[0], V[1])))) first(); note.textContent = `Loading ${n} of 24`; }, () => stream.tiles.size > 0 && stream.settled || cam.position.y > 400).then(() => Promise.all([far.outside(), rails.load(base), stars.load(base).catch(() => {}), life.load(base).catch(() => {}), road.load(base).catch(() => {})])).then(() => { lampsFar.draw(far.lamps, AREA); useFar(lampsFar, AREA); glow = new LampGlow(far.lamps); scene.add(glow.points); note.textContent = ''; grounded = true; });
await shown; if (link) place(link.at); else view(...V); const marks: Record<string, number> = { first: Math.round(performance.now()) }; rest.then(() => marks.all = Math.round(performance.now()));
/** Draw until every tile wanted from here is standing. Used for screenshots and measurements. */
async function settle() { await rest; for (let i = 0; i < 4000; i++) { frame(0); if (stream.settled && signs.settled) break; await new Promise(ok => setTimeout(ok, 4)); } trees.update(cam, true); grass.update(cam, true); frame(0); frame(0); }
app = face ? new App({ fall, sky: setSky, cam, ctl, canvas, r, post, scene, H, trees, far, stream, base, place, shot, arboretum: !!(far.area as any).arboretum, crowd: on => { life.on = boats.shown = on; }, beside: (x, y, h, m) => life.beside(x, y, h, m), road, level: () => level, view, paint, snow, wish }, when) : null; if (app) { app.solid.water = far.water; app.layer.vehicles.near = reach; app.walk.hero.coarse = { low: 1.5, medium: 1.15, high: 1 }[level]; const L = app.layer; life.keepOff = () => L.list; const W = app.walk, me = () => W.on ? { x: W.spot.x, y: -W.spot.z, vx: W.drive[0], vy: W.drive[1], r: .36 } : null; road.me = me; life.car = () => road.mine?.car ? road.mine.box : null; life.me = () => { const r = app!.play?.now; return me() ?? (r?.id === 'bike' ? app!.play!.bike.foot : null); }; road.real = () => L.list; road.behind = (a, b, c, d) => app!.homes.ready && app!.homes.crosses(a, b, c, d); app.solid.traffic = function* () { yield* road.solids(); yield* signs.solids(app!.walk.spot.x, -app!.walk.spot.z); }; app.solid.trains = function* () { if (!L.list.length) return; for (const d of L.vehicles.drawn) { if (d.v.kind !== 'orange' && d.v.kind !== 'rail') continue; const e = d.m.elements, l = Math.hypot(e[0], e[2]) || 1; yield { x: e[12], z: e[14], c: e[0] / l, s: e[2] / l, l: d.half[0], w: d.half[1], h: d.half[2] + 1 }; } }; app.solid.crowd = () => life.feet.map(f => ({ x: f.x, z: -f.y, r: f.r })); document.body.classList.add('ui'); if (link) void app.open(link); else if (fresh) app.arrive(); else if (q.has('live')) { app.setLive(true); if (q.get('live') === 'open') app.cards.panel(); } }
const jp: any = { glow: (v: number) => { glow0 = v; }, sky, snow, life, road, signs, boats, app, place, link, mirror, stars, fall, setSky, paint, get weather() { return weather; },  rails, quality, sun, view, setTime, trees, grass, cam, r, scene, post, H, U, frame, far, stream, settle, marks, THREE, get level() { return level; }, ready: true }; Object.assign(window, { jp });
if (still) { await settle(); view(...V); await settle(); jp.done = true; }
else { const pace = new Pace({ get: () => level, set: quality, shrink: k => { shrink = k; resize(); }, least: () => Math.min(1, 1 / Math.min(devicePixelRatio, LEVELS.high.scale)), ready: () => !!marks.all && stream.settled }, q.has('q'), best.top); jp.pace = pace; if (app) { app.pace = pace; const w = app.walk; const a = app; let asked = false; setInterval(() => { if (!marks.all) return; w.prepare(); if (!asked && !document.body.classList.contains('arrive')) { asked = true; void a.more().catch(() => {}); } }, 700); } r.setAnimationLoop(t => { clear(); if (app?.tick(t)) hold = null; else { ctl.update(); if (!app?.layer.mode) stand(); } pace.begin(t); frame(t); }); }
