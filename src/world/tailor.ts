// Shapes the character off the main thread, so that the first step and a change of clothes do not stop the picture.
import { LOOKS, shape, type Season } from './body';
onmessage = (e: MessageEvent<{ key: string; id: string; season: Season; coarse: number }>) => { const { key, id, season, coarse } = e.data, s = shape(LOOKS.find(l => l.id === id) ?? LOOKS[0], season, coarse); (postMessage as (m: unknown, t: Transferable[]) => void)({ key, s }, Object.values(s).map(a => a.buffer)); };
