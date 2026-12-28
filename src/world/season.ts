// The state of every kind of tree on a given day: how much leaf it carries, how far it has turned, and how far it is in flower.
import * as THREE from 'three';
import { KINDS } from './treegen';

const ss = THREE.MathUtils.smoothstep;
/** One set of shader values for each kind, shared by the full trees and the pictures of distant ones. */
export const PHASE = KINDS.map(() => ({ leaf: { value: 1 }, autumn: { value: 0 }, bloom: { value: 0 } }));
/** The same leaf and autumn values packed for the distant trees, which draw all kinds in one go. */
export const uPhase = { value: Array.from({ length: 32 }, () => new THREE.Vector2(1, 0)) };
export function setSeason(date: Date, over: { leaf?: number; autumn?: number; bloom?: number } = {}) {
  const d = (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 1)) / 864e5;
  KINDS.forEach((K, k) => { const [on, au, off] = K.sh ?? [0, 0, 0], P = PHASE[k], b = K.bl;
    P.leaf.value = over.leaf ?? ss(d, 108 + on, 138 + on) * (1 - ss(d, 292 + off, 324 + off)); P.autumn.value = over.autumn ?? ss(d, 268 + au, 302 + au);
    P.bloom.value = K.bloom ? over.bloom ?? (b ? ss(d, b[0], b[1]) * (1 - ss(d, b[2], b[3])) : 0) : 0; uPhase.value[k].set(K.ever ? 1 : P.leaf.value, K.ever ? 0 : P.autumn.value); });
}
/** Changes when any kind has moved on enough to need new pictures. */
export const seasonKey = () => PHASE.map(p => [p.leaf, p.autumn, p.bloom].map(u => Math.round(u.value * 25)).join()).join(';');
/** Leaves or flowers on the branches, from 0 to 1. */
export const covered = (k: number) => Math.max(PHASE[k].leaf.value, PHASE[k].bloom.value * (KINDS[k].fs ?? 1));
