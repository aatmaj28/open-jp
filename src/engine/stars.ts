// The real stars, planets and moon over Jamaica Plain. Stars: Yale Bright Star Catalogue. Places and phases: astronomy-engine.
import { Body, Equator, Illumination, Observer, RotateVector, RotationAxis, Rotation_EQJ_HOR, MakeTime, Vector } from 'astronomy-engine';
import * as THREE from 'three';
import { instant } from './clock';
import { FASTV, U } from './shared';
import type { Sky } from './sky';
import { bodyDir } from './sun';

const HERE = new Observer(42.3095, -71.1152, 20), PLANETS = [Body.Mercury, Body.Venus, Body.Mars, Body.Jupiter, Body.Saturn], TINT = [.6, .35, 1.4, .5, .8];
export class Stars {
  readonly points: THREE.Points; private p!: THREE.BufferAttribute; private m!: THREE.BufferAttribute; private mat: THREE.ShaderMaterial; private when: Date | null = null; info = { lit: 0, at: new THREE.Vector3(0, -1, 0) };
  constructor(private sky: Sky) {
    const dome = (sky.dome.material as THREE.ShaderMaterial).uniforms;
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, turn: { value: new THREE.Matrix3() }, px: { value: 1 }, cloud: dome.cloud, drift: dome.drift },
      vertexShader: `attribute vec2 aM;uniform mat3 turn;uniform float px,uNight,cloud,uTime;uniform vec2 drift;uniform vec4 uHaze;varying vec3 vC;${FASTV}
float cf(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.52;}return s;}
void main(){vec3 v=turn*position;float dark=smoothstep(.72,1.,uNight);gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*v,1.);gl_Position.z=gl_Position.w*.9999995;
 float m=aM.x+.28/max(v.y,.03)-.28,f=pow(10.,-.3*m);if(v.y<.004||dark<=0.||m>5.4){gl_Position=vec4(2,2,2,1);gl_PointSize=0.;return;}
 float bv=aM.y;vec3 c=mix(vec3(.72,.82,1.),vec3(1.,.97,.92),smoothstep(-.1,.6,bv));c=mix(c,vec3(1.,.74,.50),smoothstep(.7,1.7,bv));
 float cl=0.;if(cloud>.01&&v.y>.015){vec2 p=v.xz/(v.y+.12);float n=cf(p*1.15-drift),few=1.-smoothstep(.45,.85,cloud),cov=mix(.74,.32,cloud)+few*(.13-.30*smoothstep(.35,.8,vn(p*.36-drift*.31+5.)));cl=smoothstep(cov,cov+mix(.3,.17,few),n)*smoothstep(.015,.2,v.y)*.96;}
 float tw=1.+.28*sin(uTime*(5.+3.*fract(position.x*91.))+position.y*400.)*smoothstep(.6,.05,v.y);float s=clamp(1.5+1.7*pow(f,.42),1.5,4.6)*px;gl_PointSize=s;vC=c*min(f*1.5,1.6)*tw*dark*(1.-cl)*(1.-smoothstep(.75,.93,cloud))*exp(-uHaze.x*uHaze.w/uHaze.y/max(v.y,.03))*(px*px*9./(s*s)+.12);}`,
      fragmentShader: 'varying vec3 vC;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC*exp(-r*r*3.2)*step(r,1.),1.);}' });
    this.points = new THREE.Points(new THREE.BufferGeometry(), this.mat); this.points.frustumCulled = false; this.points.renderOrder = 1001; this.points.visible = false;
  }
  async load(base: string) { const d = new DataView(await (await fetch(base + 'stars.bin')).arrayBuffer()), k = PLANETS.length, n = d.byteLength / 8, p = new Float32Array((n + k) * 3), m = new Float32Array((n + k) * 2); for (let i = 0; i < n; i++) { for (let e = 0; e < 3; e++) p[(i + k) * 3 + e] = d.getInt16(i * 8 + e * 2, true) / 32767; m[(i + k) * 2] = d.getUint8(i * 8 + 6) / 30 - 2; m[(i + k) * 2 + 1] = d.getUint8(i * 8 + 7) / 100 - .5; } const g = this.points.geometry; g.setAttribute('position', this.p = new THREE.BufferAttribute(p, 3)); g.setAttribute('aM', this.m = new THREE.BufferAttribute(m, 2)); if (this.when) this.set(this.when); }
  size(px: number) { this.mat.uniforms.px.value = Math.max(.75, px); }
  /** Turn the sky to a moment on Boston's clock. */
  set(wall: Date) {
    this.when = wall; const date = instant(wall), time = MakeTime(date), R = Rotation_EQJ_HOR(time, HERE), T = (x: number, y: number, z: number) => { const v = RotateVector(R, new Vector(x, y, z, time)); return new THREE.Vector3(-v.y, v.z, -v.x); }, a = T(1, 0, 0), b = T(0, 1, 0), c = T(0, 0, 1); (this.mat.uniforms.turn.value as THREE.Matrix3).set(a.x, b.x, c.x, a.y, b.y, c.y, a.z, b.z, c.z);
    const at = bodyDir(wall, Body.Moon), n = RotationAxis(Body.Moon, date).north, lit = Illumination(Body.Moon, date).phase_fraction; this.info = { lit, at }; this.sky.moon(at, bodyDir(wall), T(n.x, n.y, n.z), lit); this.points.visible = !!this.p && U.uNight.value > .7; if (!this.points.visible) return;
    PLANETS.forEach((q, i) => { const e = Equator(q, date, HERE, false, true), r = e.ra * Math.PI / 12, d = e.dec * Math.PI / 180; this.p.setXYZ(i, Math.cos(d) * Math.cos(r), Math.cos(d) * Math.sin(r), Math.sin(d)); this.m.setXY(i, Illumination(q, date).mag, TINT[i]); }); this.p.needsUpdate = this.m.needsUpdate = true;
  }
}
