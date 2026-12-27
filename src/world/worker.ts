import { buildTile } from './buildgen';
self.onmessage = async (e: MessageEvent) => {
  const { url, k } = e.data; const t = await (await fetch(url)).json(), o = buildTile(t); const tr: Transferable[] = []; for (const q of [o.shell, o.detail, o.glass]) for (const a of Object.values(q)) tr.push((a as any).buffer); (self as any).postMessage({ k, o }, tr);
};
