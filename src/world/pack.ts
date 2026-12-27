/** Reads the small binary container written by pipeline/pack.py. */
const T: Record<string, any> = { f4: Float32Array, u4: Uint32Array, u2: Uint16Array, u1: Uint8Array, i1: Int8Array, i2: Int16Array };
export interface Pack { meta: any; [k: string]: any }
export async function readPack(url: string): Promise<Pack> {
  const r = await fetch(url); if (!r.ok) throw Error(`${url}: ${r.status}`); const b = await r.arrayBuffer(); const n = new Uint32Array(b, 0, 1)[0];
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); const o: Pack = { meta: h.meta };
  for (const [k, [t, off, len]] of Object.entries<any>(h.arrays)) o[k] = new T[t](b, 4 + n + off, len); return o;
}
