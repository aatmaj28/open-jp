/** Reads the small binary container written by pipeline/pack.py. */
const T: Record<string, any> = { f4: Float32Array, u4: Uint32Array, u2: Uint16Array, u1: Uint8Array, i1: Int8Array, i2: Int16Array };
export interface Pack { meta: any; [k: string]: any }

/** Files are stored compressed and unpacked here, so it makes no difference how the web host sends them. */
export async function gunzip(url: string) {
  const r = await fetch(url); if (!r.ok || !r.body) throw Error(`${url}: ${r.status}`); const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, 2);
  if (h[0] !== 0x1f || h[1] !== 0x8b) return b;       // the host already unpacked it
  return await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export function parsePack(b: ArrayBuffer, at = 0): Pack {
  const n = new Uint32Array(b, at, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, at + 4, n))), o: Pack = { meta: h.meta };
  for (const [k, [t, off, len]] of Object.entries<any>(h.arrays)) {
    if (t !== 's2') { o[k] = new T[t](b, at + 4 + n + off, len); continue; }      // two-byte numbers kept as all low bytes, then all high bytes, which packs smaller
    const v = new Uint8Array(b, at + 4 + n + off, len), m = len / 2, u = new Uint16Array(m); for (let i = 0; i < m; i++) u[i] = v[i] | v[i + m] << 8; o[k] = u;
  }
  return o;
}
export const readPack = async (url: string) => parsePack(await gunzip(url));
/** Undo the difference coding used for the light versions. */
export function sum<A extends Uint8Array | Uint16Array | Uint32Array>(a: A): A { for (let i = 1; i < a.length; i++) a[i] += a[i - 1]; return a; }
