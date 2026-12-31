// The speaker button. Nothing plays until the visitor has touched the page, and the choice is kept for the next visit. The sounds themselves are fetched then, not before.
import { h } from './dom';
import type { Ear, Sound } from '../play/sound';

const get = (k: string) => { try { return localStorage.getItem('jp.' + k) !== '0'; } catch { return true; } }, put = (k: string, on: boolean) => { try { localStorage.setItem('jp.' + k, on ? '1' : '0'); } catch { /* it holds until the page is closed */ } };
const icon = (on: boolean) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z" fill="currentColor" stroke-width="1.400"/>${on ? '<path d="M15.300 9.200a4 4 0 0 1 0 5.600M17.900 6.700a7.600 7.600 0 0 1 0 10.600"/>' : '<path d="M15.500 9.500l5 5M20.500 9.500l-5 5"/>'}</svg>`;
export class Speaker {
  on = get('sound'); fx = get('effects'); music = get('music'); sound: Sound | null = null; readonly button = h('button', { type: 'button', class: 'mute', onclick: () => { this.turn(!this.on); document.getElementById('c')?.focus({ preventScroll: true }); } }); private ctx: AudioContext | null = null; private asked = false; private last = 0; private hidden = false;
  constructor(private ear: () => Ear) {
    this.draw(); const wake = () => { if (!this.on) return; this.begin(); if (this.ctx?.state === 'running' && this.sound) for (const e of ['pointerup', 'keydown', 'touchend']) window.removeEventListener(e, wake, true); }; for (const e of ['pointerup', 'keydown', 'touchend']) window.addEventListener(e, wake, true);
    document.addEventListener('visibilitychange', () => { this.hidden = document.hidden; if (!this.sound || !this.on) return; this.sound.mute(document.hidden); });
  }
  private draw() { this.button.innerHTML = icon(this.on); this.button.setAttribute('aria-pressed', String(!this.on)); this.button.setAttribute('aria-label', this.on ? 'Turn the sound off' : 'Turn the sound on'); this.button.title = this.on ? 'Sound is on' : 'Sound is off'; }
  /** Opening the sound device can hold up the page for a tenth of a second, so it happens ahead of time, where nobody can see it. It stays silent. */
  ready() { if (this.on && !this.ctx && 'AudioContext' in window) this.ctx = new AudioContext({ latencyHint: 'interactive' }); }
  /** Browsers allow sound only from inside a touch or a key press, so it starts right there. */
  private begin() { if (!('AudioContext' in window)) return; if (!this.asked) { this.asked = true; this.ctx ??= new AudioContext({ latencyHint: 'interactive' }); const c = this.ctx; void import('../play/sound').then(m => { this.sound = new m.Sound(c, this.fx, this.music); this.sound.sounds(this.fx); if (!this.music) this.sound.music(false); if (!this.on || this.hidden) this.sound.mute(true); }).catch(() => { this.asked = false; }); } if (this.ctx!.state !== 'running' && !this.hidden) void this.ctx!.resume(); }
  turn(on: boolean) { this.on = on; put('sound', on); this.draw(); if (on) this.begin(); this.sound?.mute(!on); }
  effects(on: boolean) { this.fx = on; put('effects', on); this.sound?.sounds(on); if (on && !this.on) this.turn(true); }
  tunes(on: boolean) { this.music = on; put('music', on); this.sound?.music(on); if (on && !this.on) this.turn(true); }
  play(what: string, how: number) { if (this.on) this.sound?.play(what, how); }
  tick(now: number) { const dt = this.last ? Math.min(.1, (now - this.last) / 1000) : 0; this.last = now; if (this.on && this.sound) this.sound.tick(this.ear(), dt); }
}
