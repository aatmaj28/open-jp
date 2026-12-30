// Picks the quality level: a first guess from the name of the graphics chip, then a check against the frames that really reach the screen.
// The graphics chip's own timer is not used: a chip with little to do slows itself down to save power, and its timer then reads
// a full frame's worth of work even when the picture is perfectly smooth.
export type Level = 'low' | 'medium' | 'high'; const ORDER: Level[] = ['low', 'medium', 'high'];
interface Knobs { get(): Level; set(l: Level): void; /** Fewer pixels, down to this share of the level's own. */ shrink(k: number): void; /** How far High may shrink before it is no sharper than Medium. */ least(): number; ready(): boolean }

/** Where to start, and the highest level to try without being asked. Browsers that hide the chip's name start low and work up. */
export function guess(name: string, phone: boolean): { start: Level; top: Level } {
  if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return { start: 'low', top: 'low' };
  if (phone) return { start: 'low', top: 'medium' };
  const m = /Apple M(\d+)( Pro| Max| Ultra)?/.exec(name);
  // The first Apple laptop chip runs Low smoothly in every view by estimate, but Medium in only some. Firefox calls every Apple chip "M1, or similar", so there the frames decide.
  if (m && !/similar/.test(name)) return Number(m[1]) === 1 && !m[2] ? { start: 'low', top: 'low' } : Number(m[1]) < 3 && !m[2] ? { start: 'low', top: 'medium' } : { start: 'medium', top: 'high' };
  if (/NVIDIA|GeForce|Radeon (RX|Pro)|Quadro/i.test(name)) return { start: 'medium', top: 'high' };
  return { start: 'low', top: 'high' };
}
export function chip(gl: WebGL2RenderingContext) { const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); }

export class Pace {
  between = 16.7; private last = 0; private t0 = 0; private n = 0; private bad = 0; private good = 0; private k = 1; private rest = 0; private before = 0; private most = 1; private grew = false;      // most: sharpness that was tried and proved too much
  private state: 'open' | 'trying' | 'lowered' | 'done' = 'open';
  constructor(private knobs: Knobs, public fixed = false, public top: Level = 'high') {}
  /** While the camera is carried, nothing is rebuilt in the middle of the picture. A machine that falls behind gets fewer pixels at the next cut, or at once if it is far behind. */ carried = false; private owed = 0; private late = 0;
  /** The level and sharpness found while nobody was watching. tried: a higher level has proved too much. */
  start(k: number, tried: boolean) { this.k = k; this.bad = this.good = 0; this.rest = 2; this.state = tried ? 'lowered' : 'open'; if (tried) this.most = Math.max(k, this.knobs.least()); }
  /** No sharper than this from the next cut on. */
  cap(k: number) { if (!this.fixed && this.knobs.get() === 'high' && this.k > k) this.owed = this.owed ? Math.min(this.owed, k) : k; }
  /** Back to this sharpness at the next quiet moment. */
  owe(k: number) { this.owed = k; }
  /** Take up what was put off. Called while the picture is dark. */
  settle() { this.late = 0; if (!this.owed) return; this.knobs.shrink(this.k = this.owed); this.owed = 0; }
  private flight(ms: number) { this.late = ms > 19 ? this.late + 1 : 0; const least = this.knobs.get() === 'high' ? this.knobs.least() * .8 : .55; if (this.late < 2 || this.k <= least + .01) return; this.owed = Math.max(least, this.k * Math.max(.7, Math.min(.88, 16 / ms))); if (this.late > (ms > 26 ? 2 : 5)) this.settle(); }
  /** The visitor has chosen a level, or handed the choice back. */
  choose(l: Level | null) { this.fixed = !!l; this.bad = this.good = this.before = 0; this.state = 'open'; this.most = 1; this.grew = false; this.rest = 2; if (this.k !== 1) this.knobs.shrink(this.k = 1); if (l) this.knobs.set(l); }
  begin(t: number) {
    const d = t - this.last; this.last = t; if (d <= 0 || d > 400 || document.hidden || !this.knobs.ready()) { this.t0 = t; this.n = 0; return; } this.n++;
    if (t - this.t0 < 1000) return; this.between = (t - this.t0) / this.n; this.t0 = t; this.n = 0; if (this.fixed) return; if (this.carried) this.flight(this.between); else { this.settle(); this.judge(this.between); }
  }
  /** Once a second. It acts only on several late or smooth seconds in a row, so the picture does not flicker between levels. */
  judge(ms: number) {
    if (this.rest-- > 0) return;      // the first second after a change is spent building shaders
    const i = ORDER.indexOf(this.knobs.get()), late = ms > 18.5, least = i === 2 ? this.knobs.least() : .6; this.bad = late ? this.bad + 1 : 0; this.good = late ? 0 : this.good + 1; const go = (l: Level) => { this.bad = this.good = 0; this.rest = 1; if (this.k !== 1) this.knobs.shrink(this.k = 1); this.knobs.set(l); }, size = (k: number) => { this.bad = this.good = 0; this.rest = 1; this.knobs.shrink(this.k = k); };
    if (this.state === 'done') return;
    if (this.bad >= 2 && i === 2 && this.k > least + .01) { const back = this.grew; if (back) this.most = this.k * .85; this.grew = false; size(Math.max(least, this.k * (back ? .85 : .8))); return; }      // High first gives up some sharpness, which hardly shows on a fine screen
    if (this.state === 'trying' && this.bad >= 2) { this.state = 'lowered'; go(ORDER[i - 1]); return; }      // the higher level was too much: go back and stay there
    if (this.bad >= 3) {
      if (!this.before) this.before = ms; this.state = 'lowered';
      if (i > 0) go(ORDER[i - 1]); else if (this.k > .6) { if (this.grew) this.most = this.k * .85; this.grew = false; size(Math.max(.6, this.k * .85)); }
      else { this.state = 'done'; if (ms > this.before * .92) go(this.top === 'low' ? 'low' : 'medium'); }      // nothing helped, so something else sets the pace, such as a battery saver holding 30 frames a second
    } else if (this.good >= 6 && this.state === 'open' && i < ORDER.indexOf(this.top)) { this.state = 'trying'; go(ORDER[i + 1]); }
    else if (this.good >= 6 && this.state === 'trying' && i < ORDER.indexOf(this.top)) go(ORDER[i + 1]);
    else if (this.good >= 20 && this.k < this.most - .01) { size(Math.min(1, this.k / .85)); this.grew = true; }
  }
}
