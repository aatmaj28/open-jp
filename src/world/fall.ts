// Falling rain and snow. Drops fill a box (a smaller, denser one for flakes) that travels with the viewer and wrap round inside it, so a few thousand look endless.
import * as THREE from 'three';
import { U } from '../engine/shared';

const BOX = 36, NEAR = 20, MAX = 16000;
export class Fall {
  mesh: THREE.Mesh; rain = 0; snow = 0; share = 1; /** While the visitor sits inside a vehicle nothing falls in it. Given as the inverse of its place, and half its size. */ cab: { m: THREE.Matrix4; half: [number, number, number] } | null = null; private off = [new THREE.Vector3(), new THREE.Vector3()]; private g: THREE.InstancedBufferGeometry; private u; private last = 0;
  constructor() {
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); let s = 9176; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) >>> 8) / 16777216; g.setAttribute('aS', new THREE.InstancedBufferAttribute(Float32Array.from({ length: MAX * 4 }, rnd), 4)); g.instanceCount = 0;
    this.u = { ...U, uOffR: { value: this.off[0] }, uOffS: { value: this.off[1] }, uVel: { value: new THREE.Vector3(0, -8, 0) }, uPart: { value: 1 }, uPx: { value: .001 }, uCab: { value: new THREE.Matrix4() }, uHalf: { value: new THREE.Vector3(-1, 0, 0) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u,
      vertexShader: `attribute vec4 aS;uniform vec3 uOffR,uOffS,uVel,uHalf;uniform float uPart,uPx,uTime;uniform mat4 uCab;varying vec2 vQ;varying float vA,vR;
void main(){vR=step(aS.w,uPart);vec3 B=vec3(vR>.5?${BOX}.:${NEAR}.),q=mod(aS.xyz*B+(vR>.5?uOffR:uOffS)*(vR>.5?.85+.3*aS.w:.8+.4*aS.z)-cameraPosition,B)-B*.5;if(vR<.5)q.xz+=vec2(sin(uTime*.9+aS.x*40.),cos(uTime*.7+aS.y*40.))*.35;
 vec3 w=cameraPosition+q;float d=length(q);vec3 l=(uCab*vec4(w,1.)).xyz;if(uHalf.x>0.&&all(lessThan(abs(l),uHalf))||d<.7){gl_Position=vec4(2,2,2,1);return;}
 vec3 a,b;if(vR>.5){a=normalize(uVel);b=normalize(cross(a,q));float wd=max(.0035,uPx*d*.75);w+=b*position.x*wd-a*position.y*(.30+.25*aS.z);vA=.30*min(1.,.0055/wd+.25)*smoothstep(${BOX / 2}.,${BOX / 3}.,d);}
 else{b=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);a=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);float r=max(.014+.022*aS.z*aS.z,uPx*d*1.25);w+=b*position.x*r+a*(position.y*2.-1.)*r;vA=.92*smoothstep(${NEAR / 2}.,${NEAR * .3}.,d);}
 vQ=vec2(position.x,position.y*2.-1.);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: `varying vec2 vQ;varying float vA,vR;uniform sampler2D uSky;uniform float uNight;uniform vec3 uSunCol;void main(){float f=vR>.5?(1.-vQ.x*vQ.x)*(1.-vQ.y*vQ.y*.6):smoothstep(1.,.35,length(vQ));vec3 s=texture2D(uSky,vec2(.25,.56)).rgb*.5+texture2D(uSky,vec2(.75,.72)).rgb*.6+uSunCol*.05;gl_FragColor=vec4(vR>.5?s*1.05+uNight*.030:s*1.7+uNight*.06,f*vA);}` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1300; this.mesh.visible = false;
  }
  /** wind: metres a second, east and north. px: size of a pixel one metre away. */
  update(now: number, wind: [number, number], px: number) {
    const dt = this.last ? Math.min(.1, (now - this.last) / 1000) : 0; this.last = now; const all = Math.min(1, this.rain + this.snow); this.mesh.visible = all > .01; U.uRain.value = this.rain; if (!this.mesh.visible) return; const e = wind[0], n = wind[1];
    this.off[0].add(new THREE.Vector3(e * .7, -8.5, -n * .7).multiplyScalar(dt)); this.off[1].add(new THREE.Vector3(e * .55, -1.25, -n * .55).multiplyScalar(dt)); this.u.uVel.value.set(e * .7, -8.5, -n * .7); this.u.uPart.value = this.rain / (this.rain + this.snow); this.u.uPx.value = px; this.g.instanceCount = Math.round(MAX * this.share * (.12 + .88 * all) * (this.snow > this.rain ? 1 : .62)); if (this.cab) { this.u.uCab.value.copy(this.cab.m); this.u.uHalf.value.set(this.cab.half[0], 5, this.cab.half[1]); } else this.u.uHalf.value.x = -1;
    for (const o of this.off) for (const k of ['x', 'y', 'z'] as const) if (Math.abs(o[k]) > 1e5) o[k] = 0;
  }
}
