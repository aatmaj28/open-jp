// One wide shadow map for the whole area. It is redrawn only when the sun moves, so distant shadows cost almost nothing.
import * as THREE from 'three';
import { U } from './shared';

export class FarShadow {
  private rt: THREE.WebGLRenderTarget; scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(); private last = new THREE.Vector3(); dirty = true; on = true;
  constructor(private r: THREE.WebGLRenderer, private box: THREE.Box3, size = 4096) { this.rt = this.make(size); this.scene.matrixWorldAutoUpdate = true; }
  private make(n: number) { const t = new THREE.WebGLRenderTarget(n, n, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), d = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; t.depthTexture = d; return t; }
  size(n: number) { if (n === this.rt.width) return; this.rt.dispose(); this.rt.depthTexture!.dispose(); this.rt = this.make(n); this.dirty = true; }
  update(sun: THREE.Vector3) {
    if (!this.on || sun.y < .012) { U.uFarR.value.w = 0; return; } if (!this.dirty && sun.dot(this.last) > .999995) return; this.dirty = false; this.last.copy(sun);
    // Fit the light's view tightly around the area, with north roughly up so the map's grain follows the streets.
    const c = this.box.getCenter(new THREE.Vector3()), m = this.cam; m.position.copy(c).addScaledVector(sun, 6000); m.up.set(0, 0, -1); m.lookAt(c); m.updateMatrixWorld(); const inv = m.matrixWorld.clone().invert(), b = new THREE.Box3(), v = new THREE.Vector3();
    for (let i = 0; i < 8; i++) b.expandByPoint(v.set(i & 1 ? this.box.max.x : this.box.min.x, i & 2 ? this.box.max.y : this.box.min.y, i & 4 ? this.box.max.z : this.box.min.z).applyMatrix4(inv)); m.left = b.min.x; m.right = b.max.x; m.bottom = b.min.y; m.top = b.max.y; m.near = -b.max.z - 50; m.far = -b.min.z + 50; m.updateProjectionMatrix();
    const prev = this.r.getRenderTarget(), ac = this.r.autoClear, sh = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false; this.r.autoClear = true; this.r.setRenderTarget(this.rt); this.r.render(this.scene, m); this.r.setRenderTarget(prev); this.r.autoClear = ac; this.r.shadowMap.autoUpdate = sh;
    U.uFarM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(inv); U.uFarS.value = this.rt.depthTexture; U.uFarR.value.w = 1;
  }
}
