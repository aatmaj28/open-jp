// Where the sun stands over Jamaica Plain at a given moment, and what season that moment belongs to.
import { instant } from './clock';
import { Body, Equator, Horizon, Observer } from 'astronomy-engine';
import * as THREE from 'three';
const at = new Observer(42.3095, -71.1152, 20);
export function bodyDir(wall: Date, b: Body = Body.Sun) { const date = instant(wall), e = Equator(b, date, at, true, true), h = Horizon(date, at, e.ra, e.dec, 'normal'), a = h.azimuth * Math.PI / 180, l = h.altitude * Math.PI / 180; return new THREE.Vector3(Math.cos(l) * Math.sin(a), Math.sin(l), -Math.cos(l) * Math.cos(a)); }
const ss = THREE.MathUtils.smoothstep;
/** Leaf, blossom, autumn and grass state for a day of the year in Boston. */
export function season(date: Date) {
  const d = (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 1)) / 864e5;
  return { leaf: ss(d, 108, 138) * (1 - ss(d, 292, 324)), autumn: ss(d, 268, 302), bloom: ss(d, 104, 118) * (1 - ss(d, 138, 150)), fall: ss(d, 270, 314) * (1 - .8 * ss(d, 338, 362)) + (d < 100 ? .2 * (1 - ss(d, 70, 100)) : 0), grass: .12 + .88 * ss(d, 85, 125) * (1 - ss(d, 310, 345)) };
}

/** How much of the ground snow covers in a usual Boston winter, from 0 to 1: from the middle of December until early March. A picture of the season, not a record of any day. */
export function cover(date: Date) { const d = (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 1)) / 864e5; return Math.max(ss(d, 342, 354), 1 - ss(d, 60, 74)); }

/** Minute of the day when the evening sun stands about seven degrees high. */
export function golden(day: Date) { const d = new Date(day); for (let m = 13 * 60; m < 21 * 60; m += 5) { d.setHours(0, m); if (bodyDir(d).y < .12) return m; } return 1140; }
