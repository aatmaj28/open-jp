// The camera of the opening film, worked out from the time alone. The film is drawn from this file (tools/film.mjs) and the live world takes over from it, so the two can never disagree about where the camera stands.
import * as THREE from 'three';
import { golden } from '../engine/sun';

/** Length of the film in seconds. */
export const FILM = 12;
/** The clock of the world, in seconds, at the last frame. It decides where the simulated sailboats are and how the water lies: at this moment all three sailboats lie along the way. */
export const LAST = 356;
/** When the film plays: June 20, in the last hour of sun. A leap year would number its days differently, and the day picks the clouds, so the year before stands in for it. */
export function evening(year: number) { const d = new Date(year % 4 ? year : year - 1, 5, 20); d.setHours(0, golden(d) + 10); return d; }
/** Width over height of the two films. */
export const WIDE = 16 / 9, TALL = 9 / 16;
const clamp = (v: number) => Math.min(1, Math.max(0, v)), mix = (a: number, b: number, k: number) => a + (b - a) * k, E = new THREE.Euler();
/** Starts from rest, is fastest after a third of the way and then takes its time to settle. */
const glide = (u: number) => u * u * (6 - 8 * u + 3 * u * u);
/** Starts and ends from rest. */
export const soft = (v: number) => { const u = clamp(v); return u * u * u * (10 + u * (6 * u - 15)); };
/** Metres east, north and above sea level. The water lies at 17.5. */
const FROM = [-775, 95], BEND = [-712, 160], TO = [-635, 278], LOW = 19.9, HIGH = 68.8;
/** Where the camera is and which way it looks at a second of the film: low over the water, up past the boats and over the treeline, and to rest on the view with the tower and the skyline. A tall picture is narrower, so it looks a little further left to hold both. Returns the angle of view, top to bottom, in degrees. */
export function pose(t: number, tall: boolean, at: THREE.Vector3, turn: THREE.Quaternion) {
  const s = glide(clamp(t / FILM)), up = soft((t - 1.4) / (FILM - 1.4)), q = 1 - s, b = (i: number) => q * q * FROM[i] + 2 * q * s * BEND[i] + s * s * TO[i], [h0, h1, p0, p1] = tall ? [57, 38.5, -2.5, -5.5] : [70, 47, -1.5, -5.6];
  at.set(b(0), mix(LOW, HIGH, up), -b(1)); turn.setFromEuler(E.set(mix(p0, p1, up) * Math.PI / 180, -mix(h0, h1, soft((t - .6) / (FILM - .6))) * Math.PI / 180, 0, 'YXZ')); return tall ? 56 : 45;
}
