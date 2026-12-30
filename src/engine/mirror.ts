// The reflection in still water. The light version of the world is drawn a second time from below the surface, at reduced size,
// and the water looks that picture up along each ripple's own mirror direction. One pond at a time: the one the viewer is at.
import * as THREE from 'three';
import { U } from './shared';

export interface Pond { y: number; box: THREE.Box3; at: THREE.Vector3; r: number }
/** Texture, world-to-picture matrix, and x: surface height, y: strength, z: on. */
export const MIRROR = { uMir: { value: null as THREE.Texture | null }, uMirM: { value: new THREE.Matrix4() }, uMirK: { value: new THREE.Vector4(0, 0, 0, 1) } };

export class Mirror {
  ponds: Pond[] = []; share = .5; /** Above this height the reflection is left out. */ up = 220; drew = false; private rt: THREE.WebGLRenderTarget | null = null; private cam = new THREE.PerspectiveCamera(); private fr = new THREE.Frustum(); private m = new THREE.Matrix4(); private pl = new THREE.Plane(); private q = new THREE.Vector4(); private c4 = new THREE.Vector4();
  /** Draw even when nothing shows that water is in sight, for still pictures. */ always = false; /** Drawn a few times while the page loads, so that nothing has to be prepared when water first comes into sight. */ private warm = 3; private seen = false; private fade = 0; private asked: WebGLQuery | null = null; private asking = false;
  constructor(private r: THREE.WebGLRenderer) { MIRROR.uMir.value = U.uSky.value; }
  /** Asks the graphics chip each frame whether any of this water can be seen, so that a pond behind houses costs nothing. */
  watch(water: THREE.Mesh) {
    const gl = this.r.getContext() as WebGL2RenderingContext, probe = new THREE.Mesh(water.geometry, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); probe.renderOrder = 999; water.add(probe);
    probe.onBeforeRender = () => { if (this.asked) return; this.asked = gl.createQuery(); if (this.asked) { gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, this.asked); this.asking = true; } };
    probe.onAfterRender = () => { if (this.asking) { gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE); this.asking = false; } };
  }
  private look() { if (!this.asked) return; const gl = this.r.getContext() as WebGL2RenderingContext; if (!gl.getQueryParameter(this.asked, gl.QUERY_RESULT_AVAILABLE)) return; this.seen = !!gl.getQueryParameter(this.asked, gl.QUERY_RESULT); gl.deleteQuery(this.asked); this.asked = null; }
  /** Draw the mirrored view if a pond is close enough to show one. stage(true) must leave only what belongs in the reflection. */
  draw(scene: THREE.Scene, cam: THREE.PerspectiveCamera, w: number, h: number, stage: (on: boolean) => void) {
    MIRROR.uMirK.value.y = 0; this.drew = false; this.look(); this.fade = this.always ? 1 : this.seen ? Math.min(1, this.fade + .07) : 0; const warm = this.warm > 0 && this.ponds.length > 0; if (!this.fade && !warm) return; if (!this.share || U.uSnow.value > .9) return; this.fr.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const p = cam.position; let best: Pond | null = null, b = 1e9;
    for (const q of this.ponds) { const d = q.box.distanceToPoint(p); if (p.y > q.y + .05 && d < b && d < 900 && this.fr.intersectsBox(q.box)) { b = d; best = q; } } if (!best && warm) best = this.ponds[0]; if (!best) return; const up = p.y - best.y, k = this.fade * (1 - THREE.MathUtils.smoothstep(up, this.up * .6, this.up)) * (1 - THREE.MathUtils.smoothstep(b, 600, 900)); if (warm) this.warm--; else if (k <= 0) return;
    const W = Math.max(64, Math.round(w * this.share)), H = Math.max(64, Math.round(h * this.share)); /* It is made anew only when the picture has become much sharper or softer. */ const now = this.rt ? this.rt.width / W : 0; if (!this.rt || now < .8 || now > 1.3 || Math.abs(this.rt.width / this.rt.height / (W / H) - 1) > .01) { this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); MIRROR.uMir.value = this.rt.texture; }
    // The viewer's double below the surface, looking up at the same scene.
    const v = this.cam, f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), u = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); v.position.set(p.x, 2 * best.y - p.y, p.z); v.up.set(u.x, -u.y, u.z); v.lookAt(v.position.x + f.x, v.position.y - f.y, v.position.z + f.z); v.near = cam.near; v.far = 1300; v.fov = cam.fov; v.aspect = cam.aspect; v.updateProjectionMatrix(); v.updateMatrixWorld();      // what stands further off than this hardly shows in the water
    MIRROR.uMirM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse); MIRROR.uMirK.value.set(best.y, Math.max(0, k), 1 / this.rt.width, 1 / this.rt.height);
    // Cut away everything below the surface by tilting the near plane onto it.
    this.pl.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, best.y + .02, 0)).applyMatrix4(v.matrixWorldInverse); const c = this.c4.set(this.pl.normal.x, this.pl.normal.y, this.pl.normal.z, this.pl.constant), P = v.projectionMatrix.elements, q = this.q.set((Math.sign(c.x) + P[8]) / P[0], (Math.sign(c.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); c.multiplyScalar(2 / c.dot(q)); P[2] = c.x; P[6] = c.y; P[10] = c.z + 1; P[14] = c.w; v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
    const r = this.r, s = U.uMs.value, R = U.uMeshR.value.clone(), t = r.getRenderTarget(); U.uMs.value = 0; U.uMeshR.value.set(0, 0); stage(true); r.autoClear = true; r.setRenderTarget(this.rt); r.render(scene, v); r.setRenderTarget(t); stage(false); U.uMs.value = s; U.uMeshR.value.copy(R); this.drew = true;
  }
}
