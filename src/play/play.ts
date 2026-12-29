// Everything the visitor can ride. This part of the page is fetched the first time somebody asks for it.
import * as THREE from 'three';
import { Bike } from './bike';
import { Drive } from './drive';
import { Drone } from './drone';
import { Gear, K } from './gear';
import type { Kit, Name, Noise, Rig } from './rig';

export class Play {
  bike: Bike; drive: Drive; drone: Drone; now: Rig | null = null; changed: (() => void)[] = [];
  constructor(kit: Kit, noise: Noise, compile: (o: THREE.Object3D) => void) {
    this.bike = new Bike(kit); this.drive = new Drive(kit); this.drone = new Drone(kit); for (const r of this.all) { r.noise = noise; r.changed.push(() => { for (const f of this.changed) f(); }); } compile(new Gear().use('808080', K.soft).box([0, 0, 0], [.1, .1, .1]).mesh());
  }
  get all(): Rig[] { return [this.bike, this.drive, this.drone]; }
  get(n: Name): Rig { return this[n]; }
  /** Begin at a spot, facing a compass heading in radians. False when there is no room or no street. */
  begin(n: Name, x: number, z: number, h: number) { this.end(); const r = this.get(n); if (!r.start(x, z, h)) return false; this.now = r; for (const f of this.changed) f(); return true; }
  /** Take off from a point in the air. */
  air(x: number, y: number, z: number, h: number, tilt: number) { this.end(); this.now = this.drone; this.drone.air(x, y, z, h, tilt); for (const f of this.changed) f(); }
  end() { const r = this.now; if (!r) return; this.now = null; r.stop(); }
}
