// How often to ask the MBTA. Without a key it answers 20 questions a minute for each internet address, and everyone on one wifi shares that address.
// A page cannot see how many questions the others ask. It only notices when it is refused. So every page slows down when that happens and speeds up again bit by bit, and together they settle on a fair share.
// Nothing here touches the browser, so tools/share.mjs can run this same code for many people at once.

/** Not an error: the question has to wait its turn, for this many milliseconds. */
export class Busy extends Error { wait: number; constructor(wait: number) { super('waiting'); this.wait = wait; } }

export class Pace {
  /** Questions about vehicles in a minute. Six when there is room, one when many people share. */
  rate = 6; /** The network's questions were used up lately, by this page or by others. */ crowd = false; /** How often the MBTA has refused so far. */ refused = 0;
  private asked: number[] = []; private until = 0; private slowed = -1; private eased = -1; private dry = 0; private calm = 0; private now: () => number; private random: () => number;
  constructor(now: () => number = () => Date.now(), random: () => number = Math.random) { this.now = now; this.random = random; }
  /** Time between two questions about vehicles, in milliseconds. */
  get every() { return Math.round(60000 / this.rate); }
  /** How many questions this page asked in the last minute. */
  get count() { const t = this.now(); while (this.asked.length && this.asked[0] <= t - 60000) this.asked.shift(); return this.asked.length; }
  /** How long a question must wait. 0 means it may go now. Less urgent questions keep some places free for the vehicles. */
  wait(keep = 0) { const t = this.now(), n = this.count; if (t < this.until) return this.until - t; return n < 18 - keep ? 0 : this.asked[Math.max(0, n - 18 + keep)] + 60000 - t; }
  ask() { this.asked.push(this.now()); }
  /** Time between two questions about service alerts. They change slowly, so they are the first to give way. */
  get alerts() { return this.crowd ? 900000 : 180000; }
  /** The MBTA said no. Its count starts again with each whole minute, so wait for the next one, and not all at the same second. Whoever has been refused for longest goes first. Not at the very first second, because this clock may run a little ahead of theirs. */
  no() { const t = this.now(), m = Math.floor(t / 60000); this.refused++; this.crowd = true; if (m !== this.slowed) { this.slowed = this.eased = m; this.dry++; this.calm = 0; this.rate = Math.max(1, this.rate * .6); } this.until = (m + 1) * 60000 + 400 + this.random() * (this.dry < 2 ? 30000 / this.rate : Math.min(20000, 1500 * this.dry)); }
  /** The MBTA answered. After each minute without a refusal, ask a little more often, and faster the longer it stays quiet. */
  yes() { this.dry = 0; const m = Math.floor(this.now() / 60000); if (m > this.eased) { this.eased = m; this.calm++; this.rate = Math.min(6, this.rate + .2 * this.calm); } if (this.calm > 3 || this.rate > 5) this.crowd = false; }
}
