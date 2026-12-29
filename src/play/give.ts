// Handing a picture over: the phone's own share sheet where there is one, or a plain download.
import { h } from '../ui/dom';
export const sheet = (c: HTMLCanvasElement, q = .94) => new Promise<Blob>((ok, no) => c.toBlob(b => b ? ok(b) : no(Error('empty')), 'image/jpeg', q));
export const canShare = () => { try { return !!navigator.canShare?.({ files: [new File([new Uint8Array(1)], 'a.jpg', { type: 'image/jpeg' })] }); } catch { return false; } };
export function download(b: Blob, name: string) { const a = h('a', { href: URL.createObjectURL(b), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
/** Share it if asked to and possible, or save it. A visitor who closes the share sheet has changed their mind. */
export async function hand(b: Blob, name: string, share = matchMedia('(pointer: coarse)').matches) { if (share) { const f = new File([b], name, { type: b.type }); if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } } } download(b, name); }
/** The same from a button, which waits meanwhile. */
export async function give(b: HTMLButtonElement, make: () => Promise<Blob>, name: string, say: (t: string) => void, share?: boolean) { const t = b.textContent; b.disabled = true; b.textContent = 'One moment'; await new Promise(o => setTimeout(o, 60)); try { await hand(await make(), name, share); } catch { say('The picture could not be saved.'); } b.disabled = false; b.textContent = t; }
