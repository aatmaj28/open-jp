// Picks the quality level from the frames that really reach the screen. The graphics chip's own timer is not used: a chip with little to do
// slows itself down to save power, and its timer then reads a full frame's worth of work even when the picture is perfectly smooth.
type Level = 'low' | 'medium' | 'high'; const ORDER: Level[] = ['low', 'medium', 'high'];
interface Knobs { get(): Level; set(l: Level): void; shrink(k: number): void; ready(): boolean }

export class Pace {
  between = 16.7; private last = 0; private t0 = 0; private n = 0; private bad = 0; private good = 0; private k = 1; private rest = 0; private before = 0; private state: 'open' | 'trying' | 'lowered' | 'done' = 'open';
  constructor(private knobs: Knobs, public fixed = false) {}
  begin(t: number) {
    const d = t - this.last; this.last = t; if (d <= 0 || d > 400 || document.hidden || !this.knobs.ready()) { this.t0 = t; this.n = 0; return; } this.n++;
    if (t - this.t0 < 1000) return; this.between = (t - this.t0) / this.n; this.t0 = t; this.n = 0; if (!this.fixed) this.judge(this.between);
  }
  /** Once a second. It acts only on several late or smooth seconds in a row, so the picture does not flicker between levels. */
  private judge(ms: number) {
    if (this.rest-- > 0) return;      // the first second after a change is spent building shaders
    const i = ORDER.indexOf(this.knobs.get()), late = ms > 18.5; this.bad = late ? this.bad + 1 : 0; this.good = late ? 0 : this.good + 1; const go = (l: Level) => { this.bad = this.good = 0; this.rest = 1; this.knobs.set(l); };
    if (this.state === 'done') return;
    if (this.state === 'trying' && this.bad >= 2) { this.state = 'lowered'; go(ORDER[i - 1]); return; }      // High was too much: go back and stay there
    if (this.bad >= 3) {
      if (!this.before) this.before = ms; this.state = 'lowered';
      if (i > 0) go(ORDER[i - 1]); else if (this.k > .6) { this.bad = 0; this.rest = 1; this.knobs.shrink(this.k = Math.max(.6, this.k * .85)); }
      else { this.state = 'done'; if (ms > this.before * .92) { this.knobs.shrink(this.k = 1); go('medium'); } }      // nothing helped, so something else sets the pace, such as a battery saver holding 30 frames a second
    } else if (this.good >= 6 && this.state === 'open' && i < 2) { this.state = 'trying'; go(ORDER[i + 1]); }
    else if (this.good >= 20 && this.k < 1) { this.good = 0; this.rest = 1; this.knobs.shrink(this.k = Math.min(1, this.k / .85)); }
  }
}
