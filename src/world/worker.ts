// Fetches one full-detail tile and does all the heavy work off the main thread: unpacking, buildings, street furniture and ground.
import { buildTile } from './buildgen';
import { demAt, groundArrays } from './groundgen';
import { gunzip, parsePack } from './pack';
import { arborwayGate, monument, streetTile } from './street';

/** Split a big mesh into square cells that share one vertex buffer, so cells out of view cost nothing. */
function cells(o: any, size: number) {
  const by = new Map<string, number[]>(), P = o.p as Float32Array, I = o.i as Uint32Array; for (let t = 0; t < I.length; t += 3) { const v = I[t] * 3, k = `${Math.floor(P[v] / size)},${Math.floor(P[v + 2] / size)}`; let l = by.get(k); if (!l) by.set(k, l = []); l.push(I[t], I[t + 1], I[t + 2]); }
  o.cells = [...by.values()].map(l => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const i of l) for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; } return { i: new Uint32Array(l), b }; }); delete o.i; return o;
}
const T8 = new TextDecoder();
self.onmessage = async (e: MessageEvent) => {
  const { url, key } = e.data; try {
    const b = await gunzip(url), n = new Uint32Array(b, 0, 4), at = [16]; for (let k = 0; k < 4; k++) at.push(at[k] + n[k]); const js = (k: number) => JSON.parse(T8.decode(new Uint8Array(b, at[k], n[k])));
    const g = groundArrays(parsePack(b, at[0])), B = buildTile(js(1)), p = js(2), s = js(3), H = { at: (x: number, y: number) => demAt(g.patch, x, y) }, st = streetTile(p, s, H);
    const o: any = { ...g, shell: cells(B.shell, 90), glass: cells(B.glass, 90), detail: cells(B.detail, 45), street: cells(st.shell, 90), streetD: cells(st.detail, 45), signs: B.signs, info: B.info, lamps: [...st.lamps, ...B.lights.map(l => ({ x: l[0], y: l[1], z: l[2], g: l[3], c: [1, .66, .36] as [number, number, number], r: 5.5, i: .5 }))], docks: st.docks, cars: s.cars, signals: s.signals, trees: p.trees, species: p.species, shrubs: p.shrubs, stops: p.stops };
    if (key === '-2,-3') o.monument = cells(monument(H), 90); if (key === '-3,-4') o.monument = cells(arborwayGate(H), 90);
    const tr: Transferable[] = []; const dig = (v: any) => { if (ArrayBuffer.isView(v)) tr.push(v.buffer as ArrayBuffer); else if (v && typeof v === 'object' && !Array.isArray(v)) Object.values(v).forEach(dig); else if (Array.isArray(v) && v[0]?.i?.buffer) v.forEach(dig); }; for (const k of ['land', 'curb', 'paint', 'patch', 'shell', 'glass', 'detail', 'street', 'streetD', 'monument']) dig(o[k]);
    (self as any).postMessage({ key, o }, [...new Set(tr)]);
  } catch (x) { (self as any).postMessage({ key, error: String(x) }); }
};
