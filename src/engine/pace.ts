// Picks the quality level: a first guess from the name of the graphics chip, then a check against the frames that really reach the screen.
// The graphics chip's own timer is not used: a chip with little to do slows itself down to save power, and its timer then reads
// a full frame's worth of work even when the picture is perfectly smooth.
export type Level = 'low' | 'medium' | 'high'; const ORDER: Level[] = ['low', 'medium', 'high'];
interface Knobs {
  get(): Level; /** built: only what needs no new shaders may change, because somebody is watching. */ set(l: Level, built?: boolean): void;
  /** Sharpness, as a share of the level's own. It costs nothing to change. */ shrink(k: number): void;
  /** Pixels per point of a level at its own sharpness. */ scale(l: Level): number; /** More pixels per point than this are never drawn unasked: the difference can hardly be seen. */ most(): number;
  ready(): boolean;
}

/** Where to start, and the highest level to try without being asked. A strong chip starts on High with few pixels and gets more as time allows. Browsers that hide the chip's name start low and work up. */
export function guess(name: string, phone: boolean): { start: Level; top: Level } {
  if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return { start: 'low', top: 'low' };
  if (phone) return { start: 'low', top: 'medium' };
  const m = /Apple M(\d+)( Pro| Max| Ultra)?/.exec(name);
  // The first Apple laptop chip runs Low smoothly in every view by estimate, but Medium in only some. Firefox calls every Apple chip "M1, or similar", so there the frames decide.
  if (m && !/similar/.test(name)) return Number(m[1]) === 1 && !m[2] ? { start: 'low', top: 'low' } : Number(m[1]) < 3 && !m[2] ? { start: 'low', top: 'medium' } : { start: 'high', top: 'high' };
  if (/NVIDIA|GeForce|Radeon (RX|Pro)|Quadro/i.test(name)) return { start: 'high', top: 'high' };
  return { start: 'low', top: 'high' };
}
export function chip(gl: WebGL2RenderingContext) { const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); }

const LATE = 22, FEWEST: Record<Level, number> = { low: .6, medium: .8, high: 1 };      // milliseconds; and how few pixels per point each level may come down to, as a share of its own or, on High, per point
/** Keeps the picture at 60 frames a second. It looks at every frame: a few late ones in half a second, and the picture gets fewer pixels at once, by as much as it takes. After a good while it tries a few more. Only when pixels do not help does it change the level. */
export class Pace {
  /** Milliseconds from frame to frame, over the last second. */ between = 16.7; /** While the camera is carried the picture may only become lighter. */ carried = false;
  private last = 0; private f: number[] = []; private long: number[] = []; /** Late frames of the last five seconds, by the time they came. */ private some: number[] = []; private at = 0; private k = 1; private deaf = 0; private good = 0;
  /** Milliseconds without a late frame before the next step up in sharpness, and before a higher level is tried. */ private wait = 1500; private climb = 6000;
  /** The sharpness before the last step up, and the time since. */ private was = 1; private since = 1e9; /** The time since the last step up to a higher level. */ private rose = 1e9;
  /** How late it was when the trouble began and at the last look; whether pixels were taken away then; how often that did not help, and the sharpness before. */ private first = 0; private m0 = 0; private cut = false; private idle = 0; private k0 = 1; private done = false; /** How often in a row pixels were at their fewest and it was still too slow. */ private hard = 0;
  constructor(private knobs: Knobs, public fixed = false, public top: Level = 'high') {}
  private get i() { return ORDER.indexOf(this.knobs.get()); }
  /** Fewest and most pixels at this level, as a share of its own. While the camera is carried the level has to stay, so High may go lower: a softer picture is hard to see in motion, a late one is not. */
  private get least() { const l = this.knobs.get(); return l === 'high' ? Math.min(1, (this.carried ? .75 : 1) / this.knobs.scale(l)) : FEWEST[l]; }
  private get most() { const l = this.knobs.get(), m = this.knobs.most() / this.knobs.scale(l); return this.i < ORDER.indexOf(this.top) && this.climb < 6e4 ? Math.min(1, m) : m; }
  private fresh() { this.f.length = this.some.length = 0; this.deaf = 5; this.good = 0; }      // the next few frames were begun before the change
  private size(k: number) { this.knobs.shrink(this.k = k); this.fresh(); }
  /** To another level, with as many pixels as before. */
  private level(l: Level) { const px = this.k * this.knobs.scale(this.knobs.get()); this.knobs.set(l, true); this.size(Math.max(this.least, Math.min(this.most, px / this.knobs.scale(l)))); }
  /** The sharpness found while nobody was watching. tried: a higher level has proved too much. */
  start(k: number, tried: boolean) { this.k = k; this.fresh(); this.first = this.idle = 0; this.cut = this.done = false; this.since = 1e9; if (tried) this.climb = 6e4; }
  /** The visitor has chosen a level, or handed the choice back. */
  choose(l: Level | null) { this.fixed = !!l; this.wait = 1500; this.climb = 6000; this.rose = this.since = 1e9; this.first = this.idle = 0; this.cut = this.done = false; if (l) this.knobs.set(l); this.size(l ? 1 : Math.min(this.k, this.most)); }
  begin(t: number) {
    const d = t - this.last; this.last = t; if (d <= 0 || d > 400 || document.hidden || !this.knobs.ready()) { this.fresh(); return; } this.frame(d);
  }
  frame(d: number) {
    this.long.push(d); if (this.long.length > 60) this.long.shift(); this.between = this.long.reduce((a, b) => a + b) / this.long.length; if (this.fixed || this.done) return;
    this.since += d; this.rose += d; this.at += d; if (this.deaf-- > 0) return; const F = this.f; F.push(d); if (F.length > 30) F.shift(); this.good = d > LATE ? 0 : this.good + d; if (this.good > 3000) { this.first = this.idle = this.hard = 0; this.cut = false; } const n = F.filter(x => x > LATE).length;
    const S = this.some; if (d > LATE) S.push(this.at); while (S.length && this.at - S[0] > 5000) S.shift();
    if (S.length >= 2 && this.since < 3000 && this.k > this.was) { this.wait = Math.min(6e4, this.wait * 2); this.since = 1e9; this.size(this.was); return; }      // the last step up was one too many
    if (n >= 4) { if (F.length > (this.cut ? 23 : 7)) this.over(F.reduce((a, b) => a + b) / F.length); return; }      // after a cut it looks longer, to see whether that helped
    // One late frame a second is no emergency, but the eye sees it.
    if (S.length >= 5) { this.wait = Math.min(6e4, Math.max(8000, this.wait * 1.5)); if (this.k > this.least + .01) this.size(Math.max(this.least, this.k * .94)); else if (this.i > 0 && !this.carried) this.down(); else this.fresh(); return; }
    if (this.carried) return; if (this.since < 1e8 && this.since > 6000) { this.since = 1e9; this.wait = Math.max(1500, this.wait * .7); }
    if (this.k < this.most - .01) { if (this.good > this.wait) { this.was = this.k; this.size(Math.min(this.most, this.k * 1.07)); this.since = 0; } }
    else if (this.i < ORDER.indexOf(this.top) && this.good > this.climb) { this.rose = 0; this.level(ORDER[this.i + 1]); }
  }
  private down() { this.hard = 0; this.climb = this.rose < 2e4 ? Math.min(6e5, Math.max(6e4, this.climb * 2)) : Math.max(6e4, this.climb); if (this.idle > 1) this.k = this.k0; this.idle = 0; this.level(ORDER[this.i - 1]); }
  /** Too late, too often. */
  private over(m: number) {
    // Fewer pixels help only if it is the graphics chip that is slow, and not the processor or a battery saver.
    this.first ||= m; if (this.cut) this.idle = m > this.m0 * .94 ? this.idle + 1 : 0; this.cut = false; this.m0 = m; const i = this.i, least = this.least;
    if (this.k > least + .01 && this.idle < 2) { if (!this.idle) this.k0 = this.k; this.cut = true; const s = this.k * this.knobs.scale(this.knobs.get()) > 1.2 ? .65 : .5; this.size(Math.max(least, this.k * Math.sqrt(Math.max(.4, Math.min(.88, (15.2 / m - 1 + s) / s))))); return; }      // s: the share of the time that goes with the number of pixels
    if (this.carried) { this.fresh(); return; }      // a change of level can be seen, so it waits for the end of the flight
    if (i > 0) { if (++this.hard > (this.idle > 1 ? 0 : 2)) this.down(); else this.fresh(); return; }      // a level is not given up for one bad second, as while something loads
    if (m > this.first * .92) { this.done = true; if (this.top !== 'low' && m > 30) this.level('medium'); this.size(Math.min(1, this.most)); return; }      // nothing helped at all, so something else sets the pace, such as a battery saver holding 30 frames a second
    if (this.idle > 1) { this.done = true; this.size(this.k0); return; } this.fresh();
  }
}
