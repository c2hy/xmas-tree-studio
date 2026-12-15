import * as THREE from 'three';
import { makeSnowTexture, mulberry32, TAU } from './scene.js';

// Falling snow or drifting fireflies, recycled around the camera.
export class Particles {
  constructor(scene, kind = 'snow') {
    this.scene = scene;
    this.kind = kind;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.disposables = [];
    this.setKind(kind);
  }

  setKind(kind) {
    this.kind = kind;
    for (const d of this.disposables) d.dispose?.();
    this.disposables = [];
    this.group.clear();
    this.points = null;
    if (kind === 'none') return;

    // Kept deliberately restrained: these are atmosphere, never the subject.
    // A few large flakes sit toward the camera; the rest stay small and far.
    // Fireflies hover low around the clearing instead of falling from the sky.
    const isSnow = kind === 'snow';
    const count = isSnow ? 1100 : 90;
    const rand = mulberry32(isSnow ? 11 : 23);
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    const phases = new Float32Array(count);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const large = isSnow && rand() < 0.1;
      const spread = large ? 18 : isSnow ? 38 : 26;
      positions[i * 3] = (rand() - 0.5) * spread;
      positions[i * 3 + 1] = isSnow ? rand() * 22 : rand() * 10;
      positions[i * 3 + 2] = large ? rand() * 14 : (rand() - 0.5) * spread;
      speeds[i] = isSnow ? (large ? 0.55 : 0.3) + rand() * (large ? 0.5 : 0.9) : 0.05 + rand() * 0.1;
      phases[i] = rand() * TAU;
      sizes[i] = isSnow ? (large ? 0.2 + rand() * 0.25 : 0.03 + rand() * 0.06) : 0.14 + rand() * 0.2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    const tex = makeSnowTexture();
    const opacity = isSnow ? 0.68 : 0.95;
    const mat = new THREE.ShaderMaterial({
      defines: isSnow ? {} : { FIREFLY: 1 },
      uniforms: { uTime: { value: 0 }, uTex: { value: tex }, uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }, uOpacity: { value: opacity } },
      vertexShader: `
        attribute float aSpeed; attribute float aPhase; attribute float aSize;
        uniform float uTime; uniform float uPixelRatio;
        varying float vAlpha; varying float vPhase;
        void main() {
          vec3 p = position;
          vPhase = aPhase;
        #ifdef FIREFLY
          // Fireflies drift lazily inside a low layer over the clearing and
          // wrap around it, so they hover instead of raining down.
          p.y = mod(p.y - uTime * aSpeed, 10.0);
          p.x += sin(uTime * 0.5 + aPhase) * 0.9;
          p.z += cos(uTime * 0.4 + aPhase) * 0.9;
          vAlpha = smoothstep(0.0, 0.8, p.y) * smoothstep(10.0, 7.5, p.y);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = -mv.z;
          vAlpha *= smoothstep(1.2, 3.5, dist);
          gl_PointSize = min(aSize * uPixelRatio * 380.0 / dist, 30.0);
          gl_Position = projectionMatrix * mv;
        #else
          p.y = mod(p.y - uTime * aSpeed, 22.0);
          p.x += sin(uTime * 0.5 + aPhase) * 0.8;
          p.z += cos(uTime * 0.4 + aPhase) * 0.8;
          vAlpha = smoothstep(0.0, 1.2, p.y) * smoothstep(22.0, 16.0, p.y);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = -mv.z;
          // Only drop flakes that would fill the lens. Near ones stay large.
          vAlpha *= smoothstep(0.8, 2.2, dist);
          gl_PointSize = min(aSize * uPixelRatio * 220.0 / dist, 36.0);
          gl_Position = projectionMatrix * mv;
        #endif
        }`,
      fragmentShader: `
        uniform sampler2D uTex;
        uniform float uOpacity;
        uniform float uTime;
        varying float vAlpha; varying float vPhase;
        void main() {
          vec4 tex = texture2D(uTex, gl_PointCoord);
        #ifdef FIREFLY
          // Each one pulses on its own phase, warm gold to a green-white.
          float tw = 0.55 + 0.45 * sin(uTime * 2.4 + vPhase * 3.0);
          vec3 col = mix(vec3(1.0, 0.82, 0.32), vec3(0.86, 1.0, 0.45), fract(vPhase * 0.37));
          gl_FragColor = vec4(col, tex.a * vAlpha * uOpacity * tw);
        #else
          gl_FragColor = vec4(tex.rgb, tex.a * vAlpha * uOpacity);
        #endif
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.group.add(this.points);
    this.disposables.push(geo, mat, tex);
  }

  update(dt, time) {
    if (this.points) this.points.material.uniforms.uTime.value = time;
  }

  dispose() {
    for (const d of this.disposables) d.dispose?.();
    this.scene.remove(this.group);
  }
}
