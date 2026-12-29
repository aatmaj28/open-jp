// Street name signs, one way signs, bus stop signs and station signs. The names, the directions, the bus stops and the station doors are recorded. Which corner of a crossing carries a sign is estimated (pipeline/signs.py).
import * as THREE from 'three';
import { surface, U } from '../engine/shared';
import type { Block } from './solid';

type V3 = [number, number, number];
type Post = [number, number, number, number, [number, number, number][], [number, number][]];
type Stop = [number, number, number, number, number, string, string[]];
type Station = [number, number, number, number, number, string, number[]];
interface Data { names: [string, string][]; posts: Post[]; stops: Stop[]; stations: Station[]; lanes: number[][] }
interface Cell { posts: Post[]; stops: Stop[]; stations: Station[]; lanes: number[][]; mesh: THREE.Mesh | null; solid: Block[] }
interface Glyph { u: number; v: number; w: number; h: number; a: number }

const CELL = 125, NEAR = 175, GREEN: V3 = [22, 126, 88], WHITE: V3 = [236, 238, 234], BLACK: V3 = [18, 19, 20], STEEL: V3 = [128, 133, 134], YELLOW: V3 = [250, 190, 24], ORANGE: V3 = [222, 124, 8], LINE: V3 = [0, 120, 58], PURPLE: V3 = [118, 34, 98];
const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefghijklmnopqrstuvwxyz.,\'-&/@()', W = 1024, H0 = 640, EM = 64;

/** All letters and the few pictures the signs need, in one small picture. */
function letters() {
  const c = document.createElement('canvas'); c.width = W; c.height = H0; const x = c.getContext('2d')!, G = new Map<string, Glyph>(); x.fillStyle = '#000'; x.fillRect(0, 0, W, H0); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; x.font = `700 ${EM}px Atkinson, Arial, sans-serif`; let px = 6, py = 6; const row = 84;
  // Letters on road signs are narrow and evenly heavy.
  for (const s of CHARS) { const a = x.measureText(s).width * .86, w = Math.ceil(a) + 8; if (px + w > W - 6) { px = 6; py += row; } x.save(); x.translate(px + 4, py + 60); x.scale(.86, 1); x.fillText(s, 0, 0); x.restore(); G.set(s, { u: px, v: py, w, h: row - 8, a }); px += w + 6; }
  py += row; const put = (k: string, X: number, w: number, h: number, draw: () => void) => { x.save(); x.beginPath(); x.rect(X, py, w, h); x.clip(); x.translate(X, py); draw(); x.restore(); G.set(k, { u: X, v: py, w, h, a: w }); };
  for (const [k, f] of [['>', 1], ['<', -1]] as const) put(k, f > 0 ? 6 : 372, 360, 120, () => { x.save(); if (f < 0) { x.translate(360, 0); x.scale(-1, 1); } x.beginPath(); for (const [a, b] of [[16, 34], [262, 34], [262, 10], [346, 60], [262, 110], [262, 86], [16, 86]]) x.lineTo(a, b); x.fill(); x.restore(); x.fillStyle = '#000'; x.font = '700 44px Atkinson, Arial, sans-serif'; x.textAlign = 'center'; x.fillText('ONE WAY', f > 0 ? 150 : 210, 76, 222); x.fillStyle = '#fff'; });
  put('#T', 740, 120, 120, () => { x.fillRect(0, 0, 120, 120); x.fillStyle = '#000'; x.beginPath(); x.arc(60, 60, 53, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(60, 60, 45, 0, 7); x.fill(); x.fillStyle = '#000'; x.fillRect(27, 32, 66, 16); x.fillRect(51, 32, 18, 60); x.fillStyle = '#fff'; });
  put('#B', 866, 120, 120, () => { x.beginPath(); x.roundRect(18, 14, 84, 82, 12); x.fill(); x.fillRect(24, 90, 16, 18); x.fillRect(80, 90, 16, 18); x.fillRect(8, 34, 8, 24); x.fillRect(104, 34, 8, 24); x.fillStyle = '#000'; x.fillRect(26, 32, 68, 32); x.fillRect(40, 20, 40, 7); x.beginPath(); x.arc(33, 80, 6, 0, 7); x.arc(87, 80, 6, 0, 7); x.fill(); x.fillStyle = '#fff'; });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return { t, G };
}

class Sheet {
  p: number[] = []; n: number[] = []; c: number[] = []; k: number[] = []; t: number[] = []; r: number[] = []; i: number[] = [];
  constructor(private G: Map<string, Glyph>) {}
  private v(p: V3, n: V3, c: V3, k: V3, u: number, v: number, r: [number, number, number, number]) { this.p.push(...p); this.n.push(...n); this.c.push(...c.map(q => q / 255)); this.k.push(...k.map(q => q / 255)); this.t.push(u, v); this.r.push(...r); }
  /** A flat piece: o is its middle, X runs along it, Y up. An edge line and round corners come from r. */
  face(o: V3, X: V3, w: number, h: number, z: number, c: V3, k: V3, edge = false, g?: Glyph, up = 0, side = 0) {
    const n: V3 = [-X[2], 0, X[0]], s = this.p.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const e = side + a * w / 2, q = up + b * h / 2; this.v([o[0] + X[0] * e + n[0] * z, o[1] + q, o[2] + X[2] * e + n[2] * z], n, c, k, g ? (g.u + (a > 0 ? g.w : 0)) / W : -1, g ? 1 - (g.v + (b < 0 ? g.h : 0)) / H0 : -1, edge ? [a * w / 2, b * h / 2, w / 2, h / 2] : [0, 0, 0, 0]); } this.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  /** Width of a line of text whose capitals are h tall. */
  wide(s: string, h: number) { let a = 0; for (const q of s) a += q === ' ' ? 15 : (this.G.get(q)?.a ?? 0) + 4; return a * h / 43; }
  text(s: string, o: V3, X: V3, h: number, z: number, c: V3, k: V3, side = 0, up = 0) { const m = h / 43; let e = side - this.wide(s, h) / 2; for (const q of s) { const g = this.G.get(q); if (g) { this.face(o, X, g.w * m, g.h * m, z, c, k, false, g, up + (60 - 21.5 - g.h / 2) * m, e + g.a * m / 2); e += (g.a + 4) * m; } else e += 15 * m; } }
  /** Letters lying on the road. X runs along the word, U toward its top. */
  flat(s: string, o: V3, X: V3, U0: V3, h: number, squeeze: number) { const m = h / 43; let e = -this.wide(s, h) / 2 * squeeze; for (const q of s) { const g = this.G.get(q); if (!g) continue; const w = g.w * m * squeeze, c = e + g.a * m * squeeze / 2, up = (60 - 21.5 - g.h / 2) * m, n = this.p.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const f = c + a * w / 2, k = up + b * g.h * m / 2; this.v([o[0] + X[0] * f + U0[0] * k, o[1], o[2] + X[2] * f + U0[2] * k], [0, 1, 0], WHITE, WHITE, (g.u + (a > 0 ? g.w : 0)) / W, 1 - (g.v + (b < 0 ? g.h : 0)) / H0, [0, 0, 0, -2]); } this.i.push(n, n + 1, n + 2, n, n + 2, n + 3); e += (g.a + 4) * m * squeeze; } }
  /** A thin plate seen from both sides, drawn by a function that is called once for each side. */
  plate(o: V3, X: V3, w: number, h: number, c: V3, k: V3, edge: boolean, put: (X: V3, z: number) => void) { for (const f of [1, -1]) { const Y: V3 = [X[0] * f, 0, X[2] * f]; this.face(o, Y, w, h, .004, c, k, edge); put(Y, .007); } }
  pipe(a: V3, h: number, r: number, c = STEEL, n = 7) { const s = this.p.length / 3; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2, x = Math.cos(t), z = Math.sin(t); for (const y of [0, h]) this.v([a[0] + x * r, a[1] + y, a[2] + z * r], [x, 0, z], c, c, -1, -1, [0, 0, 0, -1]); if (i) { const q = s + i * 2; this.i.push(q - 2, q - 1, q, q - 1, q + 1, q); } } }
  arm(a: V3, X: V3, l: number) { const Y: V3 = [-X[2], 0, X[0]]; for (const f of [1, -1]) this.face([a[0] + X[0] * l / 2, a[1], a[2] + X[2] * l / 2], [X[0] * f, 0, X[2] * f], l, .024, .012, STEEL, STEEL); void Y; }
  mesh(m: THREE.Material) { const g = new THREE.BufferGeometry(), f = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', this.p, 3); f('normal', this.n, 3); f('aC', this.c, 3); f('aI', this.k, 3); f('aT', this.t, 2); f('aR', this.r, 4); g.setIndex(this.i); const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; }
}

export class Signs {
  group = new THREE.Group(); private D: Data | null = null; private G!: Map<string, Glyph>; private mat!: THREE.Material; private cells = new Map<string, Cell>(); private busy = false;
  constructor(private base: string) {}
  private async load() {
    this.busy = true; const D: Data = await (await fetch(this.base + 'signs.json')).json(); await document.fonts.load('700 64px Atkinson').catch(() => {}); const { t, G } = letters(); this.G = G; const m = new THREE.MeshStandardMaterial(); m.userData.uniforms = { uGlyph: { value: t } };
    this.mat = surface(m, { key: 'signs', vpars: 'attribute vec3 aC,aI;attribute vec2 aT;attribute vec4 aR;varying vec3 vC,vI;varying vec2 vT;varying vec4 vR;', vmain: 'vC=aC;vI=aI;vT=aT;vR=aR;', pars: 'varying vec3 vC,vI;varying vec2 vT;varying vec4 vR;uniform sampler2D uGlyph;', surf: `sPorous=.2;sPlow=1.;sRough=.42;float g=vT.x<0.?0.:texture2D(uGlyph,vT).r;
 if(vR.w>0.){vec2 q=abs(vR.xy)-vR.zw+.028;float e=length(max(q,0.))+min(max(q.x,q.y),0.)-.028,a=fwidth(e)+1e-5;if(e>0.)discard;g=smoothstep(-.013-a,-.013+a,e)*(1.-smoothstep(-.004-a,-.004+a,e)*.6);}
 sAlb=pow(mix(vC,vI,g),vec3(2.2));if(vR.w<-1.5){if(g<.5||vn(vW.xz*7.)*.6+vn(vW.xz*31.)*.4<.34)discard;sRough=.7;sPlow=.6;sAlb*=.8;}else if(vR.w<0.){sMetal=.5;sRough=.5;}` });
    const at = (x: number, y: number) => { const k = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`; let c = this.cells.get(k); if (!c) this.cells.set(k, c = { posts: [], stops: [], stations: [], lanes: [], mesh: null, solid: [] }); return c; };
    for (const p of D.posts) at(p[0], p[1]).posts.push(p); for (const p of D.stops) at(p[0], p[1]).stops.push(p); for (const p of D.stations) at(p[0], p[1]).stations.push(p); for (const p of D.lanes) at(p[0], p[1]).lanes.push(p);
    for (const c of this.cells.values()) c.solid = [...c.posts.filter(p => !p[3]), ...c.stops, ...c.stations].map(p => ({ x: p[0], z: -p[1], c: 1, s: 0, l: .04, w: .04, h: 2.6 })); this.D = D;
  }
  private build(c: Cell) {
    const S = new Sheet(this.G), N = this.D!.names;
    for (const [x, y, z, kind, blades, ways] of c.posts) {
      const o: V3 = [x, z, -y], R = [.03, .07, .085, .06, .15][kind]; if (!kind) S.pipe([x, z - .1, -y], 3.42, .03);
      blades.forEach(([i, dx, dy], j) => {
        const [name, kindOf] = N[i], h = .13, a = S.wide(name, h), b = kindOf ? S.wide(kindOf, h * .56) + .07 : 0, w = Math.max(.6, a + b + .15), X: V3 = [dx, 0, -dy], up = kind ? (j ? 3.26 : 3.0) : j ? 3.21 : 2.96, off = kind ? R + .06 + w / 2 : 0, q: V3 = [o[0] + X[0] * off, o[1] + up, o[2] + X[2] * off], old = .93 + .12 * ((x * 7.3 + y * 3.1 + i) % 1 + 1) % .13, G: V3 = [GREEN[0] + 10 * (1 - old), GREEN[1] * old, GREEN[2] * old];
        if (kind) { S.arm([o[0] + X[0] * R * .8, q[1] + .115, o[2] + X[2] * R * .8], X, .34); S.arm([o[0] + X[0] * R * .8, q[1] - .07, o[2] + X[2] * R * .8], X, .08); }
        S.plate(q, X, w, .23, G, WHITE, true, (Y, e) => { S.text(name, q, Y, h, e, G, WHITE, -b / 2); if (kindOf) S.text(kindOf, q, Y, h * .56, e, G, WHITE, w / 2 - .075 - (b - .07) / 2, .028); });
      });
      ways.forEach(([dx, dy], j) => { const X: V3 = [dx, 0, -dy], q: V3 = [o[0] + (j ? 0 : X[2]) * (R + .02), o[1] + 2.45 - j * .34, o[2] - (j ? 0 : X[0]) * (R + .02)], g = [this.G.get('>')!, this.G.get('<')!]; [1, -1].forEach((f, k) => { const Y: V3 = [X[0] * f, 0, X[2] * f]; S.face(q, Y, .88, .3, .004, BLACK, WHITE, false); S.face(q, Y, .86, .287, .007, BLACK, WHITE, false, g[k]); }); });
    }
    for (const [x, y, z, dx, dy, name, routes] of c.stops) {
      S.pipe([x, z - .1, -y], 3.02, .028); const X: V3 = [-dy, 0, -dx], o: V3 = [x + X[0] * .3, z + 2.5, -y + X[2] * .3], [a, b] = name.includes(' @ ') ? name.split(' @ ') : name.includes(' opp ') ? [name.split(' opp ')[0], 'opp ' + name.split(' opp ')[1]] : [name, ''], fit = (s: string, h: number, w: number) => Math.min(h, h * w / S.wide(s, h));
      S.plate(o, X, .5, .78, WHITE, STEEL, true, (Y, e) => { S.face(o, Y, .47, .2, e, YELLOW, YELLOW, false, undefined, .27); S.face(o, Y, .15, .15, e + .002, YELLOW, BLACK, false, this.G.get('#B'), .27, -.14); S.text('Bus stop', o, Y, .046, e + .002, YELLOW, BLACK, .08, .27); S.text(a, o, Y, fit(a, .036, .42), e, WHITE, BLACK, 0, .12); if (b) S.text(b, o, Y, fit(b, .036, .42), e, WHITE, BLACK, 0, .055);
        const R = routes.slice(0, 8), n = Math.min(4, R.length || 1), w = .43 / Math.max(3, n); R.forEach((r, i) => { const u = (i % n - (Math.min(n, R.length - Math.floor(i / n) * n) - 1) / 2) * w, v = -.09 - Math.floor(i / n) * .15 - (R.length > n ? 0 : .06); S.face(o, Y, w - .014, .12, e, YELLOW, YELLOW, false, undefined, v, u); S.text(r, o, Y, fit(r, .06, w - .04), e + .002, YELLOW, BLACK, u, v); }); });
    }
    for (const [x, y, z, dx, dy, name, modes] of c.stations) {
      S.pipe([x, z - .1, -y], 3.7, .05, [70, 74, 76]); const X: V3 = [dx, 0, -dy], o: V3 = [x, z + 3.75, -y], T = this.G.get('#T')!, b: V3 = [x, z + 2.95, -y], L = modes.includes(1) ? ORANGE : modes.includes(0) ? LINE : PURPLE, h = .15, w = S.wide(name, h) + .3; for (const f of [1, -1]) { const Y: V3 = [X[0] * f, 0, X[2] * f]; S.face(o, Y, .8, .8, .056, WHITE, WHITE, true); S.face(o, Y, .74, .74, .06, BLACK, WHITE, false, T); S.face(b, Y, w, .34, .056, L, WHITE, true); S.text(name, b, Y, h, .06, L, WHITE); }
    }
    // Letters on a lane are stretched along it, so a driver can read them. The first word lies nearest.
    for (const [x, y, z, dx, dy] of c.lanes) ['BUS', 'ONLY'].forEach((s, j) => S.flat(s, [x + dx * j * 3.1, z, -(y + dy * j * 3.1)], [dy, 0, dx], [dx, 0, -dy], 2.3, .5));
    return S.p.length ? S.mesh(this.mat) : null;
  }
  /** Near the ground only: from above nobody could read them. */
  update(p: THREE.Vector3, up: number) {
    const on = up < 90 && U.uPaper.value < .3; this.group.visible = on; this.settled = !on; if (!on) return; if (!this.D) { if (!this.busy) this.load().catch(() => { this.settled = true; }); return; } const x = p.x, y = -p.z; let made = 0;
    for (const [k, c] of this.cells) { const [i, j] = k.split(',').map(Number), d = Math.hypot(Math.max(i * CELL - x, 0, x - (i + 1) * CELL), Math.max(j * CELL - y, 0, y - (j + 1) * CELL)); if (d < NEAR) { if (!c.mesh && made++ < 1) { c.mesh = this.build(c); if (c.mesh) this.group.add(c.mesh); } } else if (c.mesh && d > NEAR + 60) { this.group.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null; } }
    this.settled = !made;
  }
  /** Nothing left to make for where the viewer is. */ settled = true;
  /** Posts to walk into, close to a point. */
  *solids(x: number, y: number): Generator<Block> { if (!this.D) return; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const c = this.cells.get(`${Math.floor(x / CELL) + i},${Math.floor(y / CELL) + j}`); if (c) yield* c.solid; } }
}
