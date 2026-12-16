import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  mulberry32, seedFromConfig, makeDotTexture,
  SHAPE_PROFILE, LIGHT_PALETTES, TREE_H, TAU,
} from './scene.js';
import { ORNAMENT_PALETTES, ORNAMENT_STYLES } from './config.js';

const LIGHT_COUNT_PER_POINT = 1;
// How each light mode is allowed to touch the tree. tint is the one hue the
// garland lends to the ice; wash is the fraction mixed into inner glow and
// spill lights; rim is the strength of the edge light. Kept low on purpose:
// the tree colour owns the body, the garland owns the highlights and the air
// around it. Rainbow and sparkle use a near-neutral wash instead of flickering
// the whole tree through every hue.
const LIGHT_MODE_STYLES = {
  rainbow: { tint: '#d9c8ff', wash: 0.1, rim: 0.24, spill: '#cdb8ff' },
  warm: { tint: '#ffb066', wash: 0.2, rim: 0.32, spill: '#ff9d4d' },
  cool: { tint: '#8fd0ff', wash: 0.18, rim: 0.3, spill: '#7fc8ff' },
  candy: { tint: '#ff8fc4', wash: 0.16, rim: 0.28, spill: '#ff6fb5' },
  gold: { tint: '#ffd257', wash: 0.2, rim: 0.32, spill: '#ffcf4a' },
  sparkle: { tint: '#f2f4ff', wash: 0.1, rim: 0.22, spill: '#e8ecff' },
};

let sharedDotTexture = null;
function dotTexture() {
  if (!sharedDotTexture) sharedDotTexture = makeDotTexture();
  return sharedDotTexture;
}

let sharedFlareTexture = null;
// A soft four-point lens flare for the star.
function flareTexture() {
  if (sharedFlareTexture) return sharedFlareTexture;
  const size = 256;
  const c = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const halo = ctx.createRadialGradient(c, c, 0, c, c, c);
  halo.addColorStop(0, 'rgba(255,255,255,0.95)');
  halo.addColorStop(0.12, 'rgba(255,244,210,0.65)');
  halo.addColorStop(0.4, 'rgba(255,210,130,0.16)');
  halo.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);
  const spike = (angle, len, width, alpha) => {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(angle);
    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.3, `rgba(255,240,200,${alpha * 0.55})`);
    g.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -width);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, width);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  spike(0, c, 5, 0.9);
  spike(Math.PI, c, 5, 0.9);
  spike(Math.PI / 2, c, 5, 0.9);
  spike(-Math.PI / 2, c, 5, 0.9);
  spike(Math.PI / 4, c * 0.55, 3, 0.5);
  spike(-Math.PI / 4, c * 0.55, 3, 0.5);
  spike((3 * Math.PI) / 4, c * 0.55, 3, 0.5);
  spike((-3 * Math.PI) / 4, c * 0.55, 3, 0.5);
  sharedFlareTexture = new THREE.CanvasTexture(canvas);
  sharedFlareTexture.colorSpace = THREE.SRGBColorSpace;
  return sharedFlareTexture;
}

// A solid faceted five-point star: the outline is joined to a front and a
// back apex, so it stays a star from every orbit angle. A flat extrusion
// turned edge-on and read as a yellow plank half the time.
function starGemGeometry(outer = 0.82, inner = 0.36, depth = 0.3, points = 5) {
  const ring = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * TAU + Math.PI / 2;
    const r = i % 2 === 0 ? outer : inner;
    ring.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
  }
  const positions = [];
  const face = (a, b, c) => {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    const mid = new THREE.Vector3().add(a).add(b).add(c);
    if (n.dot(mid) < 0) positions.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
    else positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };
  const front = new THREE.Vector3(0, 0, depth);
  const back = new THREE.Vector3(0, 0, -depth);
  for (let i = 0; i < ring.length; i++) {
    face(front, ring[i], ring[(i + 1) % ring.length]);
    face(back, ring[(i + 1) % ring.length], ring[i]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

const ORNAMENT_KINDS = ['bauble', 'bell', 'cane', 'flake', 'gift'];

// A physical lacquer whose instanceColor also drives a soft emissive glow.
// Standard metalness turned every ornament into a dark mirror, so palette
// colours barely registered; keeping the finish mostly dielectric and adding
// a little self-light makes a palette switch unmistakable. Each ornament gets
// a phase so the glow breathes instead of flashing in unison.
function ornamentMaterial(meta, { stripe = false, glow = meta.glow } = {}) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: meta.roughness,
    metalness: meta.metalness,
    clearcoat: 1,
    clearcoatRoughness: 0.07,
    envMapIntensity: 1.4,
    iridescence: 0.1,
    iridescenceIOR: 1.3,
    side: stripe ? THREE.FrontSide : THREE.FrontSide,
  });
  mat.userData.uTime = { value: 0 };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = mat.userData.uTime;
    shader.uniforms.uOrnamentGlow = { value: glow };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vOrnPhase;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #if defined( USE_INSTANCING )
          // Derive the pulse phase from the instance position so every
          // ornament breathes at its own pace without extra attributes.
          vOrnPhase = dot(instanceMatrix[3].xyz, vec3(1.7, 2.3, 1.1));
        #else
          vOrnPhase = 0.0;
        #endif`);
    let frag = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uOrnamentGlow;\nvarying float vOrnPhase;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
          float ornPulse = 0.82 + 0.18 * sin(uTime * 1.5 + vOrnPhase);
          totalEmissiveRadiance += vColor.rgb * uOrnamentGlow * ornPulse;
        #endif`);
    if (stripe) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vOrnUv;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOrnUv = uv;');
      frag = frag
        .replace('#include <common>', '#include <common>\nvarying vec2 vOrnUv;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float ornStripe = smoothstep(0.4, 0.6, 0.5 + 0.5 * sin((vOrnUv.x * 7.0 + vOrnUv.y * 1.0) * 6.2831853));
          diffuseColor.rgb = mix(vec3(0.94, 0.89, 0.8), diffuseColor.rgb * 1.15, ornStripe);`);
    }
    shader.fragmentShader = frag;
  };
  mat.customProgramCacheKey = () => (stripe ? 'ornament-stripe' : 'ornament-gloss');
  return mat;
}

function makeBaubleBody() {
  const geo = new THREE.SphereGeometry(1, 36, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const angle = Math.atan2(z, x);
    const flute = 1 + 0.035 * Math.cos(angle * 12) * (1 - y * y * 0.35);
    pos.setXYZ(i, x * flute, y * 1.04, z * flute);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeBaubleTrim() {
  return mergeGeometries([
    new THREE.CylinderGeometry(0.24, 0.32, 0.24, 14).translate(0, 1.1, 0),
    new THREE.TorusGeometry(0.16, 0.05, 8, 18).translate(0, 1.34, 0),
    new THREE.TorusGeometry(1.04, 0.03, 6, 48).rotateX(Math.PI / 2),
  ]);
}

function makeBellBody() {
  const profile = [
    [0.0, 1.02], [0.2, 0.98], [0.36, 0.88], [0.46, 0.68],
    [0.53, 0.4], [0.63, 0.08], [0.78, -0.32], [0.99, -0.7],
    [1.12, -0.86], [1.06, -0.93], [0.94, -0.8], [0.64, -0.44],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(profile, 36);
}

function makeBellTrim() {
  return mergeGeometries([
    new THREE.TorusGeometry(0.17, 0.05, 8, 18).translate(0, 1.18, 0),
    new THREE.SphereGeometry(0.22, 16, 12).translate(0, -0.86, 0),
    new THREE.TorusGeometry(1.09, 0.035, 6, 36).rotateX(Math.PI / 2).translate(0, -0.87, 0),
  ]);
}

function makeCaneBody() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -1.05, 0),
    new THREE.Vector3(0, -0.35, 0),
    new THREE.Vector3(0, 0.28, 0),
    new THREE.Vector3(0.04, 0.64, 0),
    new THREE.Vector3(0.25, 0.88, 0),
    new THREE.Vector3(0.55, 0.9, 0),
    new THREE.Vector3(0.76, 0.66, 0),
    new THREE.Vector3(0.79, 0.35, 0),
  ], false, 'catmullrom', 0.5);
  return mergeGeometries([
    new THREE.TubeGeometry(curve, 44, 0.16, 10, false),
    new THREE.SphereGeometry(0.16, 12, 8).translate(0, -1.05, 0),
    new THREE.SphereGeometry(0.16, 12, 8).translate(0.79, 0.35, 0),
  ]);
}

function makeFlakeBody() {
  const parts = [];
  const bar = (cx, cy, length, width, depth, angle) => {
    const g = new THREE.BoxGeometry(length, width, depth);
    g.rotateZ(angle);
    g.translate(cx, cy, 0);
    parts.push(g);
  };
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    bar(dx * 0.52, dy * 0.52, 0.96, 0.14, 0.14, a);
    for (const sign of [-1, 1]) {
      const ba = a + sign * 0.95;
      const bx = Math.cos(ba);
      const by = Math.sin(ba);
      const startR = 0.44;
      const bl = 0.46;
      bar(dx * startR + bx * bl * 0.45, dy * startR + by * bl * 0.45, bl, 0.105, 0.12, ba);
    }
  }
  const hub = new THREE.CylinderGeometry(0.22, 0.22, 0.2, 6).rotateX(Math.PI / 2);
  parts.push(hub);
  return mergeGeometries(parts);
}

function makeGiftBody() {
  return new RoundedBoxGeometry(0.86, 0.72, 0.86, 4, 0.09);
}

function makeGiftTrim() {
  return mergeGeometries([
    new THREE.BoxGeometry(0.18, 0.77, 0.9),
    new THREE.BoxGeometry(0.9, 0.77, 0.18),
    new THREE.TorusGeometry(0.16, 0.055, 8, 18).rotateZ(-0.35).translate(-0.15, 0.46, 0),
    new THREE.TorusGeometry(0.16, 0.055, 8, 18).rotateZ(0.35).translate(0.15, 0.46, 0),
    new THREE.SphereGeometry(0.085, 12, 8).translate(0, 0.4, 0),
  ]);
}

function makeOrnamentParts(kind) {
  switch (kind) {
    case 'bauble': return { body: makeBaubleBody(), trim: makeBaubleTrim() };
    case 'bell': return { body: makeBellBody(), trim: makeBellTrim() };
    case 'cane': return { body: makeCaneBody() };
    case 'flake': return { body: makeFlakeBody() };
    case 'gift': return { body: makeGiftBody(), trim: makeGiftTrim() };
    default: return { body: makeBaubleBody(), trim: makeBaubleTrim() };
  }
}

export class Tree {
  constructor(cfg) {
    this.cfg = cfg;
    this.seed = seedFromConfig(cfg);
    this.rand = mulberry32(this.seed);
    this.profile = SHAPE_PROFILE[cfg.shape] || SHAPE_PROFILE.classic;
    this.height = TREE_H * cfg.height;
    this.radius = 3.1 * this.profile.radius;
    this.treeTint = new THREE.Color(cfg.treeColor);
    this.modeStyle = LIGHT_MODE_STYLES[cfg.lightMode] || LIGHT_MODE_STYLES.warm;
    this.modeTint = new THREE.Color(this.modeStyle.tint);
    this.group = new THREE.Group();
    this.disposables = [];
    this.time = 0;
    this.build();
  }

  track(...objs) {
    for (const o of objs) if (o) this.disposables.push(o);
    return objs[0];
  }

  // Envelope radius of the tree at height fraction h (0 = base, 1 = tip).
  envelope(h) {
    const p = Math.max(0, Math.min(1, h));
    const y = p * this.height;
    let best = 0;
    for (const t of this.tiers) {
      if (y < t.y0) continue;
      const local = (y - t.y0) / t.tierH;
      if (local > 1) continue;
      best = Math.max(best, t.r * (1 - local) * 1.12);
    }
    // A little fallback so decorations never sit inside the trunk.
    return Math.max(best, this.radius * Math.pow(1 - p, 0.92) * 0.6);
  }

  build() {
    const { cfg, rand } = this;
    const H = this.height;
    const tiers = this.profile.tiers;

    // Trunk
    const trunkMat = this.track(new THREE.MeshStandardMaterial({ color: 0x4a2c17, roughness: 0.9 }));
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.8, 12), trunkMat);
    trunk.position.y = 0.4;
    this.group.add(trunk);

    const seg = (H * 0.8) / tiers;
    this.tiers = [];
    for (let i = 0; i < tiers; i++) {
      const k = i / (tiers - 1);
      const r = this.radius * (1 - k * 0.8) * (1 + (i === tiers - 1 ? -0.1 : 0));
      const tierH = seg * 2.35 * (1 - k * 0.25);
      const y0 = 0.55 + i * seg;
      this.tiers.push({ y0, r, tierH });
    }

    this.buildCrystal(H);

    // Tinsel spiral
    this.buildTinsel(H);

    // Lights
    this.buildLights(H);

    // Ornaments
    this.buildOrnaments(H);

    // Topper
    this.buildTopper(H);
  }

  // Crystal concept: frosted-glass tiers instead of pine foliage. Same
  // silhouette, but every layer is a translucent ice sheet lit from within.
  buildCrystal(H) {
    const { cfg, rand } = this;
    const tint = this.treeTint;
    const glass = tint.clone().lerp(new THREE.Color('#dff5ff'), 0.35);
    // Inner glow is mostly the tree's own colour with a bounded garland wash,
    // while the rim light leans toward the garland so the two read as separate
    // layers instead of fighting over the body.
    const wash = tint.clone().lerp(this.modeTint, this.modeStyle.wash);
    const rimColor = this.modeTint.clone().lerp(tint, 0.35);
    this.snowUniform = { value: cfg.snow };
    const mat = this.track(new THREE.MeshPhysicalMaterial({
      color: glass,
      roughness: 0.24,
      metalness: 0.06,
      specularIntensity: 0.7,
      transmission: 0.55,
      thickness: 2.4,
      ior: 1.45,
      clearcoat: 0.55,
      clearcoatRoughness: 0.2,
      envMapIntensity: 0.9,
      emissive: wash,
      emissiveIntensity: 0.2,
      iridescence: 0.3,
      iridescenceIOR: 1.3,
      attenuationColor: tint,
      attenuationDistance: 1.6,
      side: THREE.FrontSide,
      transparent: true,
      opacity: 0.88,
      flatShading: true,
      vertexColors: true,
    }));
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uSnow = this.snowUniform;
      shader.uniforms.uRimColor = { value: rimColor };
      shader.uniforms.uRimStrength = { value: this.modeStyle.rim };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          varying vec3 vCrystalWorldNormal;
          varying vec3 vCrystalWorldPos;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vCrystalWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vCrystalWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uSnow;
          uniform vec3 uRimColor;
          uniform float uRimStrength;
          varying vec3 vCrystalWorldNormal;
          varying vec3 vCrystalWorldPos;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          {
            // Snow settles on the upward-facing crystal planes and dusts the
            // rest lightly: the same slider as before, now on ice.
            float up = smoothstep(0.25, 0.95, vCrystalWorldNormal.y);
            float grain = sin(vCrystalWorldPos.x * 17.0 + vCrystalWorldPos.y * 9.0)
              * sin(vCrystalWorldPos.z * 13.0 - vCrystalWorldPos.y * 7.0);
            float snowMask = clamp(pow(uSnow, 0.6) * (up * 0.95 + grain * 0.25 + 0.05), 0.0, 0.9);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.97, 1.0), snowMask);
          }`)
        .replace('#include <tonemapping_fragment>', `{
          // Soft rim along every crystal edge: the read that says "ice". Added
          // before tone mapping so highlights roll off instead of clipping,
          // and tinted by the garland rather than always cold blue.
          vec3 vdir = normalize(vViewPosition);
          float rim = pow(1.0 - abs(dot(normal, vdir)), 2.6);
          gl_FragColor.rgb += uRimColor * rim * uRimStrength;
        }
        #include <tonemapping_fragment>`);
    };
    for (let i = 0; i < this.tiers.length; i++) {
      const t = this.tiers[i];
      const geo = this.track(this.makeSkirt(t.r, t.tierH, 32, 10, rand, i));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = t.y0;
      this.group.add(mesh);
    }
    this.crystalMode = true;
    this.crystalMat = mat;
    this.buildCrystalDust();
  }

  buildCrystalDust() {
    const { cfg, rand } = this;
    const count = 1400;
    const pos = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    const size = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    const modePalette = LIGHT_PALETTES[cfg.lightMode].map((c) => new THREE.Color(c));
    for (let i = 0; i < count; i++) {
      const h = 0.03 + rand() * 0.87;
      const a = rand() * TAU;
      const rr = this.envelope(h) * (0.96 + rand() * 0.12);
      pos[i * 3] = Math.cos(a) * rr;
      pos[i * 3 + 1] = h * this.height + (rand() - 0.5) * 0.12;
      pos[i * 3 + 2] = Math.sin(a) * rr;
      phase[i] = rand() * TAU;
      size[i] = 1.2 + rand() * 3.3;
      const c = modePalette[i % modePalette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const geo = this.track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    this.snowUniform = { value: cfg.snow };
    this.dustMat = this.track(new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uTex: { value: dotTexture() },
        uSnow: this.snowUniform,
      },
      vertexShader: `
        attribute float aPhase;
        attribute float aSize;
        attribute vec3 aColor;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          float tw = pow(0.5 + 0.5 * sin(uTime * 2.0 + aPhase), 3.0);
          vAlpha = 0.12 + 0.88 * tw;
          vColor = aColor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (14.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D uTex;
        uniform float uSnow;
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          float a = texture2D(uTex, gl_PointCoord).a;
          gl_FragColor = vec4(vColor, a * a * vAlpha * (0.55 + uSnow * 0.45));
          #include <colorspace_fragment>
        }`,
    }));
    this.group.add(new THREE.Points(geo, this.dustMat));
  }

  makeSkirt(radius, height, radialSegments, heightSegments, rand, tierIndex) {
    const geo = new THREE.ConeGeometry(radius, height, radialSegments, heightSegments, true);
    geo.translate(0, height / 2, 0);
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    const phase = rand() * TAU;
    const wave = 6 + Math.floor(rand() * 4);
    const shade = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const h = Math.min(Math.max(v.y / height, 0), 1); // 0 bottom .. 1 top
      const angle = Math.atan2(v.z, v.x);
      const edge = Math.pow(1 - h, 1.4);
      // Three octaves of fringe: long branch clumps, twig notches, needle
      // jitter. Weighted toward the hem so the tiers still stack cleanly.
      const fringe = 1
        + edge * 0.16 * Math.sin(angle * wave + phase)
        + edge * 0.09 * Math.sin(angle * (wave * 2.7) + phase * 1.7)
        + edge * 0.05 * Math.sin(angle * (wave * 6.1) + phase * 2.9);
      const droop = edge * (0.14 + 0.1 * Math.sin(angle * wave + phase));
      v.x *= fringe;
      v.z *= fringe;
      v.y -= droop * (tierIndex === 0 ? 0.6 : 1);
      pos.setXYZ(i, v.x, v.y, v.z);
      // Baked shading: shadow gathers under each tier, the crown catches the
      // moon, and the branch tips are the brightest points on the hem.
      const tip = Math.max(fringe - 1, 0) / 0.16;
      const s = 0.56 + Math.pow(h, 0.8) * 0.36 + tip * 0.1
        + 0.05 * Math.sin(angle * 13 + phase * 2)
        + 0.03 * Math.sin(angle * 31 - phase);
      shade[i * 3] = s * 0.97;
      shade[i * 3 + 1] = s;
      shade[i * 3 + 2] = s * 1.02;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
    geo.computeVertexNormals();
    return geo;
  }

  buildTinsel(H) {
    const mat = this.track(new THREE.MeshPhysicalMaterial({
      color: 0xffd76a, metalness: 0.95, roughness: 0.2,
      clearcoat: 0.8, clearcoatRoughness: 0.15,
      emissive: 0x8a5a00, emissiveIntensity: 0.45,
    }));
    const beadGeo = this.track(new THREE.SphereGeometry(0.04, 8, 8));
    const count = 200;
    const mesh = new THREE.InstancedMesh(beadGeo, mat, count);
    const m = new THREE.Matrix4();
    const turns = 9;
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const h = 0.04 + t * 0.86;
      const a = t * turns * TAU;
      const r = this.envelope(h) * 1.02;
      m.makeTranslation(Math.cos(a) * r, h * H, Math.sin(a) * r);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    this.group.add(mesh);
    this.tinsel = mesh;
  }

  buildLights(H) {
    const { cfg, rand } = this;
    const count = Math.round(cfg.lightCount);
    const palette = LIGHT_PALETTES[cfg.lightMode].map((c) => new THREE.Color(c));
    const geo = this.track(new THREE.BufferGeometry());
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const sizes = new Float32Array(count);
    const turns = 7 + rand() * 2;
    const phase0 = rand() * TAU;
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const u = count > 1 ? i / (count - 1) : 0;
      // Even density over the cone surface: the crown is narrow, so a plain
      // uniform height bunched the bulbs into a blown-out blob at the top.
      const h = 0.03 + 0.87 * (1 - Math.sqrt(1 - u));
      const a = u * turns * TAU + phase0;
      const r = this.envelope(h) * (1.02 + rand() * 0.05);
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = h * H + (rand() - 0.5) * 0.12;
      positions[i * 3 + 2] = Math.sin(a) * r;
      color.copy(palette[i % palette.length]);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
      phases[i] = rand() * TAU;
      speeds[i] = 1.5 + rand() * 2.5;
      // The crown is where front and back surfaces overlap on screen; smaller
      // bulbs keep the top from stacking into one bright mass.
      sizes[i] = (4.2 + rand() * 2.4) * (1 - h * 0.7);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    this.lightTex = dotTexture();
    this.lightMaterial = this.track(new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uTex: { value: this.lightTex },
        uGlow: { value: cfg.glow },
        uMode: { value: cfg.lightMode === 'sparkle' ? 1 : 0 },
      },
      vertexShader: `
        attribute vec3 color;
        attribute float aPhase;
        attribute float aSpeed;
        attribute float aSize;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = color;
          float tw = 0.55 + 0.45 * sin(uTime * aSpeed + aPhase);
          vAlpha = 0.1 + 0.2 * tw;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (1.0 + tw * 0.35) * (14.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D uTex;
        uniform float uGlow;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uTex, gl_PointCoord);
          // Square the falloff so overlapping bulbs keep their cores distinct
          // instead of stacking into one washed-out blob.
          float a = tex.a * tex.a;
          vec3 col = vColor * (0.8 + uGlow * 0.25);
          gl_FragColor = vec4(col, a * vAlpha);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    this.lights = new THREE.Points(geo, this.lightMaterial);
    this.group.add(this.lights);

    // A thin glowing wire threads the bulbs together like a real garland.
    const wirePoints = [];
    for (let i = 0; i < count; i += 2) {
      wirePoints.push(new THREE.Vector3(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]));
    }
    if (wirePoints.length > 3) {
      const curve = new THREE.CatmullRomCurve3(wirePoints);
      const wireGeo = this.track(new THREE.TubeGeometry(curve, Math.min(700, count * 2), 0.012, 3, false));
      const wireMat = this.track(new THREE.MeshBasicMaterial({
        color: this.modeTint.clone().lerp(new THREE.Color(0xfff1d6), 0.35),
        transparent: true, opacity: 0.12,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      this.garlandWire = new THREE.Mesh(wireGeo, wireMat);
      this.group.add(this.garlandWire);
    }

    // Two fixed, steady spill lights stand in for the garland's bounce onto
    // the snow and props. One hue per mode, blended a little toward the tree
    // colour, placed off the foliage surface so they cannot burn a hot spot.
    // They no longer orbit or cycle through every palette colour.
    this.spill = [];
    const spillColor = new THREE.Color(this.modeStyle.spill).lerp(this.treeTint, 0.25);
    const spillDefs = [
      { a: Math.PI / 2 - 0.45, h: 0.3, intensity: 1.5 },
      { a: Math.PI / 2 + 1.05, h: 0.58, intensity: 1.0 },
    ];
    for (const def of spillDefs) {
      const l = new THREE.PointLight(spillColor.clone(), def.intensity, 5.5, 2);
      const r = this.envelope(def.h) * 1.25 + 0.6;
      l.position.set(Math.cos(def.a) * r, def.h * H, Math.sin(def.a) * r);
      l.userData.baseIntensity = def.intensity;
      this.group.add(l);
      this.spill.push(l);
    }
    this.lightPalette = palette;
  }

  buildOrnaments(H) {
    const { cfg, rand } = this;
    const count = Math.round(cfg.ornaments * (this.crystalMode ? 0.38 : 1));
    if (count <= 0) return;
    const paletteMeta = ORNAMENT_PALETTES[cfg.ornamentPalette] || ORNAMENT_PALETTES.candy;
    const palette = paletteMeta.colors.map((c) => new THREE.Color(c));
    const style = ORNAMENT_STYLES.includes(cfg.ornamentStyle) ? cfg.ornamentStyle : 'mix';
    // Each shape reads differently at a distance, so the per-kind scale keeps
    // their visual mass similar: flatter pieces (gift, flake) need a touch more.
    const KIND_SCALE = { bauble: 0.9, bell: 0.95, cane: 1.08, flake: 1.02, gift: 1.28 };
    const up = new THREE.Vector3(0, 1, 0);
    const east = new THREE.Vector3(1, 0, 0);
    const placements = [];
    for (let i = 0; i < count; i++) {
      const kind = style === 'mix' ? ORNAMENT_KINDS[Math.floor(rand() * ORNAMENT_KINDS.length)] : style;
      const h = 0.055 + Math.pow(rand(), 0.8) * 0.79;
      const a = rand() * TAU;
      const size = (0.16 + rand() * 0.06) * (KIND_SCALE[kind] || 1);
      // The crystal shell writes depth, so keep the whole ornament just
      // outside it instead of letting the transparent tiers slice it in half.
      const r = this.envelope(h) * (1.02 + rand() * 0.06) + size * 0.85;
      const p = new THREE.Vector3(Math.cos(a) * r, h * H - size * 0.15, Math.sin(a) * r);
      const q = new THREE.Quaternion();
      if (kind === 'flake' || kind === 'cane') {
        // Flat pieces face away from the trunk so their silhouette reads from
        // most orbit angles instead of turning into a thin edge.
        q.setFromAxisAngle(up, Math.PI / 2 - a);
        if (kind === 'flake') {
          q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rand() * TAU));
        } else {
          q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (rand() - 0.5) * 0.5));
        }
      } else if (kind === 'gift') {
        q.setFromAxisAngle(up, a + (rand() - 0.5) * 1.2);
        q.multiply(new THREE.Quaternion().setFromAxisAngle(east, (rand() - 0.5) * 0.32));
      } else {
        // Baubles and bells hang upright with a small random tilt.
        q.setFromAxisAngle(up, rand() * TAU);
        q.multiply(new THREE.Quaternion().setFromAxisAngle(east, (rand() - 0.5) * 0.22));
      }
      const scale = new THREE.Vector3(size, size * (0.95 + rand() * 0.12), size);
      const tint = palette[i % palette.length].clone();
      tint.offsetHSL((rand() - 0.5) * 0.03, 0.02, (rand() - 0.5) * 0.07);
      placements.push({ kind, p, q, scale, tint });
    }

    const trimMat = this.track(new THREE.MeshStandardMaterial({
      color: 0xffd77a,
      metalness: 0.92,
      roughness: 0.22,
      emissive: 0x6a4300,
      emissiveIntensity: 0.38,
    }));
    const matrix = new THREE.Matrix4();
    const group = new THREE.Group();
    this.ornamentMaterials = [];
    for (const kind of ORNAMENT_KINDS) {
      const items = placements.filter((o) => o.kind === kind);
      if (!items.length) continue;
      const parts = makeOrnamentParts(kind);
      const bodyGeo = this.track(parts.body);
      const bodyMat = this.track(ornamentMaterial(paletteMeta, { stripe: kind === 'cane' }));
      this.ornamentMaterials.push(bodyMat);
      const body = new THREE.InstancedMesh(bodyGeo, bodyMat, items.length);
      const trimGeo = parts.trim ? this.track(parts.trim) : null;
      const trim = trimGeo ? new THREE.InstancedMesh(trimGeo, trimMat, items.length) : null;
      // Cane stripes already carry their own cream bands; a metal trim would
      // hide the hook, so only shapes with real caps/bows get trim geometry.
      items.forEach((item, i) => {
        matrix.compose(item.p, item.q, item.scale);
        body.setMatrixAt(i, matrix);
        body.setColorAt(i, item.tint);
        if (trim) trim.setMatrixAt(i, matrix);
      });
      body.instanceMatrix.needsUpdate = true;
      if (body.instanceColor) body.instanceColor.needsUpdate = true;
      group.add(body);
      if (trim) {
        trim.instanceMatrix.needsUpdate = true;
        group.add(trim);
      }
    }
    this.group.add(group);
    this.ornaments = group;
  }

  buildTopper(H) {
    const { cfg, rand } = this;
    const y = H + 0.15;
    const g = new THREE.Group();
    g.position.y = y;
    const kind = cfg.topper;

    if (kind === 'star') {
      const geo = this.track(starGemGeometry(0.55, 0.24, 0.22));
      const mat = this.track(new THREE.MeshPhysicalMaterial({
        color: 0xffefc2, metalness: 0.35, roughness: 0.2,
        clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.6,
        emissive: 0xffc96a, emissiveIntensity: 0.75, flatShading: true,
        transmission: 0.25, thickness: 1.2, ior: 1.4,
        iridescence: 0.55, iridescenceIOR: 1.3,
      }));
      const star = new THREE.Mesh(geo, mat);
      g.add(star);
      this.spinner = star;
      this.starTopper = star;
      // A little gold socket joins the star to the crystal tip instead of
      // leaving the bottom point to poke through it.
      const collarMat = this.track(new THREE.MeshStandardMaterial({
        color: 0xffd98a, metalness: 1, roughness: 0.22, emissive: 0x8a5a00, emissiveIntensity: 0.5,
      }));
      const collar = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.045, 0.13, 0.18, 12)), collarMat);
      collar.position.y = -0.33;
      g.add(collar);
      const collarRing = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.1, 0.03, 8, 20)), collarMat);
      collarRing.rotation.x = Math.PI / 2;
      collarRing.position.y = -0.24;
      g.add(collarRing);
      const flare = new THREE.Sprite(this.track(new THREE.SpriteMaterial({
        map: flareTexture(), color: 0xffe2a0, transparent: true, opacity: 0.3,
        depthWrite: false, blending: THREE.AdditiveBlending,
      })));
      flare.scale.setScalar(1.15);
      g.add(flare);
      this.starFlare = flare;
      // A small constellation of golden sparks around the star, so the crown
      // of the tree gets a little jewel-like twinkle up close.
      const dustCount = 24;
      const dustPos = new Float32Array(dustCount * 3);
      for (let i = 0; i < dustCount; i++) {
        const a = rand() * TAU;
        const r = 0.45 + rand() * 0.4;
        dustPos[i * 3] = Math.cos(a) * r;
        dustPos[i * 3 + 1] = Math.sin(a) * r * 0.85;
        dustPos[i * 3 + 2] = (rand() - 0.5) * 0.5;
      }
      const dustGeo = this.track(new THREE.BufferGeometry());
      dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
      this.starDust = new THREE.Points(dustGeo, this.track(new THREE.PointsMaterial({
        map: dotTexture(), color: 0xffe6a8, size: 0.11, transparent: true, opacity: 0.75,
        depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
      })));
      g.add(this.starDust);
    } else if (kind === 'angel') {
      const dressMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfff2f8, roughness: 0.5, emissive: 0x64204a, emissiveIntensity: 0.25 }));
      const dress = new THREE.Mesh(this.track(new THREE.ConeGeometry(0.42, 1.1, 20)), dressMat);
      dress.position.y = 0.5;
      g.add(dress);
      const head = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.2, 16, 16)), this.track(new THREE.MeshStandardMaterial({ color: 0xffe0c8, roughness: 0.6 })));
      head.position.y = 1.15;
      g.add(head);
      const wingMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffd9ec, roughness: 0.4, side: THREE.DoubleSide, emissive: 0x8a2c5e, emissiveIntensity: 0.3 }));
      const wingGeo = this.track(new THREE.ConeGeometry(0.28, 0.9, 12));
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(wingGeo, wingMat);
        wing.scale.set(1, 1, 0.22);
        wing.rotation.z = side * 0.9;
        wing.position.set(side * 0.45, 0.85, 0);
        g.add(wing);
      }
      const halo = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.2, 0.035, 8, 24)), this.track(new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffb300, emissiveIntensity: 2 })));
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 1.45;
      g.add(halo);
      this.spinner = g;
    } else if (kind === 'ball') {
      const ball = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.42, 24, 24)), this.track(new THREE.MeshStandardMaterial({ color: 0xd4143c, metalness: 0.8, roughness: 0.1, emissive: 0x4a0010, emissiveIntensity: 0.6 })));
      ball.position.y = 0.5;
      g.add(ball);
      const cap = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.12, 0.14, 0.16, 12)), this.track(new THREE.MeshStandardMaterial({ color: 0xffd75e, metalness: 1, roughness: 0.2 })));
      cap.position.y = 0.96;
      g.add(cap);
      this.spinner = ball;
    }

    // Seat the figurine toppers on the crystal tip rather than leaving them
    // hovering above it; the star spans its own base by design.
    if (kind === 'angel') g.position.y = H - 0.2;
    else if (kind === 'ball') g.position.y = H - 0.32;
    if (kind !== 'star' && kind !== 'none') g.scale.setScalar(0.8);

    if (kind !== 'none') {
      const glow = new THREE.Sprite(this.track(new THREE.SpriteMaterial({
        map: dotTexture(),
        color: kind === 'star' ? 0xffd98a : kind === 'angel' ? 0xffb8dd : 0xff9a7a,
        transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending,
      })));
      glow.scale.setScalar(kind === 'star' ? 0.95 : 1.35);
      glow.position.y = kind === 'star' ? 0 : 0.7;
      g.add(glow);
      this.topperGlow = glow;
    }

    this.group.add(g);
    this.topper = g;
    if (!this.spinner) this.spinner = g;
  }

  setSnow(value) {
    if (this.snowUniform) this.snowUniform.value = value;
  }

  setGlow(value) {
    if (this.lightMaterial) this.lightMaterial.uniforms.uGlow.value = value;
  }

  update(dt, time, camera) {
    this.time = time;
    if (this.ornamentMaterials) {
      for (const mat of this.ornamentMaterials) mat.userData.uTime.value = time;
    }
    if (this.lightMaterial) this.lightMaterial.uniforms.uTime.value = time;
    if (this.dustMat) this.dustMat.uniforms.uTime.value = time;
    if (this.garlandWire) this.garlandWire.material.opacity = 0.1 + Math.sin(time * 1.3) * 0.02;
    if (this.starTopper && camera) {
      // Face the viewer while still giving a gentle sparkle wiggle: a flat
      // star turned edge-on was the single most distracting shape in the scene.
      this.starTopper.quaternion.copy(camera.quaternion);
      this.starTopper.rotateZ(Math.sin(time * 0.8) * 0.07);
    } else if (this.spinner) {
      this.spinner.rotation.y += dt * 0.5;
    }
    if (this.starDust) this.starDust.rotation.z = time * 0.12;
    if (this.topperGlow) this.topperGlow.material.opacity = 0.18 + Math.sin(time * 2.2) * 0.04;
    if (this.starFlare) this.starFlare.material.opacity = 0.26 + Math.sin(time * 1.7) * 0.06;
    if (this.spill) {
      // A barely-there breath keeps the spill alive without tinting the tree
      // through a colour cycle.
      for (let i = 0; i < this.spill.length; i++) {
        const base = this.spill[i].userData.baseIntensity ?? 1;
        this.spill[i].intensity = base * (0.94 + Math.sin(time * 0.9 + i * 1.7) * 0.06);
      }
    }
  }

  dispose() {
    for (const d of this.disposables) d.dispose?.();
    this.disposables = [];
  }
}
