import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const TREE_H = 7;

const SHAPE_PROFILE = {
  // radius multiplier and tier count per silhouette
  classic: { radius: 1.0, tiers: 7, twist: 0.12 },
  slim: { radius: 0.72, tiers: 8, twist: 0.1 },
  wide: { radius: 1.28, tiers: 6, twist: 0.16 },
};

const LIGHT_PALETTES = {
  rainbow: [0xff3b5c, 0xffb020, 0xffe94a, 0x3dff8a, 0x35d0ff, 0x7a5cff, 0xff4fd8],
  warm: [0xffb45c, 0xffd27a, 0xff9d4a, 0xfff0b8],
  cool: [0x9fd8ff, 0xd8f4ff, 0x7ab8ff, 0xeaffff],
  candy: [0xff4f9a, 0xff8cc8, 0x7af2ff, 0xffe0f0],
  gold: [0xffd24a, 0xffe98a, 0xffb630, 0xfff4c2],
  sparkle: [0xffffff, 0xfff4c2, 0xd8f4ff, 0xffe0f0],
};

const SCENE_PALETTES = {
  midnight: { top: '#04081c', mid: '#0d1840', bottom: '#0a1c3a', horizon: '#1d2a52', fog: '#1a2744', ground: '#22304f', hill: '#1a2748', pine: '#4f8a68', moon: 0xffffff },
  aurora: { top: '#030a20', mid: '#0f3358', bottom: '#0b2440', horizon: '#123a4a', fog: '#0a1a28', ground: '#1c3344', hill: '#12293c', pine: '#3f7a60', moon: 0xbfe8ff },
  sunset: { top: '#1e1238', mid: '#642a58', bottom: '#341a38', horizon: '#4a2338', fog: '#241326', ground: '#3a2433', hill: '#3a1f38', pine: '#714468', moon: 0xffd0b0 },
  candy: { top: '#170b26', mid: '#43214f', bottom: '#241336', horizon: '#2e1638', fog: '#1b0d26', ground: '#33203f', hill: '#311738', pine: '#713368', moon: 0xffd6f2 },
};

// The ambient rig: skylight, moon key, back rim and a soft front fill. These
// follow the scene and never the garland, so the tree always reads as a
// sculpture standing in a place. The garland only adds a limited local wash
// on top (see tree.js LIGHT_MODE_STYLES).
const SCENE_LIGHTS = {
  midnight: {
    ambient: 0x8a94ac, ambientInt: 0.4,
    hemiSky: 0x9fb0d8, hemiGround: 0x1c3028, hemiInt: 0.5,
    key: 0xdfe8ff, keyInt: 1.9,
    rim: 0x9fb8ff, rimInt: 0.42,
    fill: 0xbcd0ff, fillInt: 0.35,
  },
  aurora: {
    ambient: 0x8297a8, ambientInt: 0.38,
    hemiSky: 0x9fd8e0, hemiGround: 0x1a3a38, hemiInt: 0.48,
    key: 0xcdeeff, keyInt: 1.85,
    rim: 0x8fffc8, rimInt: 0.46,
    fill: 0xa9d8e8, fillInt: 0.32,
  },
  sunset: {
    ambient: 0xa88c98, ambientInt: 0.36,
    hemiSky: 0xd8a8b8, hemiGround: 0x2c1c24, hemiInt: 0.45,
    key: 0xffd2b0, keyInt: 1.8,
    rim: 0xff9a5c, rimInt: 0.4,
    fill: 0xffb890, fillInt: 0.35,
  },
  candy: {
    ambient: 0xb098b8, ambientInt: 0.36,
    hemiSky: 0xe0b8f0, hemiGround: 0x2a1c30, hemiInt: 0.45,
    key: 0xffd6f2, keyInt: 1.75,
    rim: 0xff7fd8, rimInt: 0.38,
    fill: 0xffb0d8, fillInt: 0.32,
  },
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seedFromConfig(cfg) {
  // Only the silhouette and height drive the layout, so dragging a slider
  // for colors or counts never makes the tree jump around.
  return hashString(`${cfg.shape}|${Number(cfg.height).toFixed(3)}`);
}

function makeDotTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.38, 'rgba(255,255,255,0.22)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.04)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSnowTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Big, smooth radial falloff for things that cover a lot of screen space
// (the moon halo). The 64px snow dot bands when stretched that far.
function makeGlowTexture() {
  return canvasTexture(256, (ctx, size) => {
    const c = size / 2;
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.1, 'rgba(255,255,255,0.66)');
    g.addColorStop(0.26, 'rgba(255,255,255,0.3)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.1)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.03)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  });
}

// Seamless value-noise tile, multiplied over the ground so the snow keeps
// its grain up close instead of dissolving into one stretched texture.
function makeDetailTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rand = mulberry32(13);
  const octaves = [[8, 0.5], [16, 0.3], [32, 0.2]];
  const smooth = (t) => t * t * (3 - 2 * t);
  const grids = octaves.map(([period]) => {
    const g = new Float32Array(period * period);
    for (let i = 0; i < g.length; i++) g[i] = rand();
    return g;
  });
  const sample = (grid, period, x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = smooth(x - xi);
    const fy = smooth(y - yi);
    const x0 = xi % period;
    const y0 = yi % period;
    const x1 = (x0 + 1) % period;
    const y1 = (y0 + 1) % period;
    const a = grid[y0 * period + x0];
    const b = grid[y0 * period + x1];
    const c = grid[y1 * period + x0];
    const d = grid[y1 * period + x1];
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 0;
      for (let o = 0; o < octaves.length; o++) {
        const [period, amp] = octaves[o];
        v += sample(grids[o], period, (x / size) * period, (y / size) * period) * amp;
      }
      const g = Math.round(128 + (v - 0.5) * 170);
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = g;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// A hemisphere roughened into a ridge: seeded harmonics push the crown line
// up and down and swell the slopes, so the skyline reads as terrain instead
// of stacked domes. Baked colours add mottling and a moonlit crest.
function makeHillGeometry(seed = 77) {
  const geo = new THREE.SphereGeometry(1, 48, 20, 0, TAU, 0, Math.PI / 2);
  const pos = geo.attributes.position;
  const rand = mulberry32(seed);
  const waves = [];
  for (let i = 0; i < 5; i++) {
    // Integer frequencies keep the seam at theta 0/TAU closed.
    waves.push({ freq: 1 + Math.floor(rand() * 4), phase: rand() * TAU, amp: 0.55 / (i + 1.6) });
  }
  const ridge = (theta, offset) => {
    let v = 0;
    for (const w of waves) v += Math.sin(theta * w.freq + w.phase + offset) * w.amp;
    return v;
  };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = Math.max(pos.getY(i), 0);
    const z = pos.getZ(i);
    const theta = Math.atan2(z, x);
    // Fade the ridge displacement out at the pole: a full-strength lift on
    // the tiny top ring folded the mesh into thin needle spikes.
    const taper = Math.sin(Math.PI * Math.min(y, 1));
    const spread = 1 + ridge(theta, 0) * 0.4 * taper;
    const lift = 1 + ridge(theta, 1.9) * 0.55 * taper;
    pos.setXYZ(i, x * spread, y * lift, z * spread);
  }
  geo.computeVertexNormals();
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = Math.max(pos.getY(i), 0);
    const theta = Math.atan2(pos.getZ(i), pos.getX(i));
    // Soft mottling keeps each slope from reading as one flat wash of colour.
    const mottle = 0.92 + 0.08 * Math.sin(theta * 7 + seed) * Math.sin(y * 5 + seed * 0.7) + 0.05 * Math.sin(theta * 17 - y * 9);
    const crown = Math.pow(Math.max(y - 0.5, 0) / 0.5, 2);
    // Snowy ridges read light against the night sky, so the gradient runs
    // from a shadowed foot to a moonlit crest instead of a flat dark wash.
    const v = (0.3 + Math.pow(y, 1.25) * 0.5 + crown * 0.42) * mottle;
    colors[i * 3] = v * 0.9;
    colors[i * 3 + 1] = v * 0.97;
    colors[i * 3 + 2] = v * 1.12;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// A fir built from six overlapping, jittered cone tiers: the silhouette has
// ragged notches instead of one clean triangle, and the baked vertex colours
// carry the dark under-skirt, a moonlit flank and snow on the tips.
function makeFirGeometry(seed = 91) {
  const rand = mulberry32(seed);
  const tiers = 6;
  const parts = [];
  let y = 0;
  for (let t = 0; t < tiers; t++) {
    const f = 1 - t / tiers;
    const cone = new THREE.ConeGeometry(0.44 * f + 0.05, 0.16 + 0.24 * f, 9 + Math.floor(rand() * 3));
    cone.rotateY(rand() * TAU);
    cone.translate(0, y + (0.16 + 0.24 * f) / 2, 0);
    parts.push(cone);
    y += (0.16 + 0.24 * f) * 0.6;
  }
  const geo = mergeGeometries(parts);
  geo.computeBoundingBox();
  geo.scale(1, 1 / geo.boundingBox.max.y, 1);
  const pos = geo.attributes.position;
  const normal = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = Math.max(pos.getY(i), 0);
    const theta = Math.atan2(pos.getZ(i), pos.getX(i));
    const ny = normal.getY(i);
    const mottle = 0.85 + 0.075 * Math.sin(theta * 9 + y * 7 + seed) + 0.1 * Math.sin(theta * 21 - y * 13);
    const body = (0.26 + Math.pow(y, 1.1) * 0.6) * mottle;
    const snow = Math.pow(Math.max(y - 0.7, 0) / 0.3, 2) * 0.35 + Math.max(ny, 0) * 0.06;
    // Undersides fall into shadow, which is most of what sells the volume.
    const under = ny < -0.4 ? 0.55 : 1;
    colors[i * 3] = (body * 0.88 + snow * 0.45) * under;
    colors[i * 3 + 1] = (body + snow * 0.55) * under;
    colors[i * 3 + 2] = (body * 1.05 + snow * 0.7) * under;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// A soft radial falloff for fake contact shadows on the snow. Cheap, stable
// and always correct where a real shadow map would flicker.
function makeShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.8)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.34)');
  g.addColorStop(0.8, 'rgba(255,255,255,0.09)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

// Dithered near-camera dissolve: props that crowd the lens fade out instead
// of blocking the subject. A screen-space Bayer dither keeps depth writes
// intact, so nothing needs to be sorted as transparent.
function addNearFade(material, near = 0.8, far = 2.8) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFadeNear = { value: near };
    shader.uniforms.uFadeFar = { value: far };
    material.userData.fadeUniforms = shader.uniforms;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vCamDist;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCamDist = -mvPosition.z;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uFadeNear;
        uniform float uFadeFar;
        varying float vCamDist;
        float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
        float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        {
          float fade = smoothstep(uFadeNear, uFadeFar, vCamDist);
          if (fade < bayer4(gl_FragCoord.xy)) discard;
        }`);
  };
  return material;
}

// A soft vertical fade for the mist that gathers where the forest meets
// the clearing: dense at the ground, gone by the treetops.
function makeMistTexture() {
  const w = 8;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, h, 0, 0);
  g.addColorStop(0, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.32)');
  g.addColorStop(0.65, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// A mottled full moon: soft grey surface with darker maria and craters.
// The whole canvas is used because it wraps around a sphere.
function makeMoonTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(41);
  const base = ctx.createLinearGradient(0, 0, size, size);
  base.addColorStop(0, '#f6f2e8');
  base.addColorStop(0.55, '#e4e0d4');
  base.addColorStop(1, '#c6c2b6');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 7; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = size * (0.08 + rand() * 0.16);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(146,148,154,0.4)');
    g.addColorStop(1, 'rgba(146,148,154,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  for (let i = 0; i < 30; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = size * (0.012 + rand() * 0.04);
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
    g.addColorStop(0, 'rgba(120,120,126,0.5)');
    g.addColorStop(0.7, 'rgba(140,140,146,0.25)');
    g.addColorStop(1, 'rgba(255,255,255,0.08)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Softly lit clearing that fades into the night, so the tree stands on
// something instead of floating in the void.
function makeGroundTexture() {
  const size = 1024;
  const c = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.72)');
  g.addColorStop(0.62, 'rgba(255,255,255,0.3)');
  g.addColorStop(0.85, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Soft multi-scale mottling: packed snow is never one flat tone.
  const rand = mulberry32(9);
  for (let i = 0; i < 260; i++) {
    const a = rand() * TAU;
    const r = Math.sqrt(rand()) * (c - 30);
    const x = c + Math.cos(a) * r;
    const y = c + Math.sin(a) * r;
    const rad = 20 + rand() * 190;
    const tone = rand() < 0.5 ? 255 : 205;
    const bg = ctx.createRadialGradient(x, y, 0, x, y, rad);
    bg.addColorStop(0, `rgba(${tone},${tone},${tone},${0.02 + rand() * 0.045})`);
    bg.addColorStop(1, `rgba(${tone},${tone},${tone},0)`);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);
  }
  // Wind ripples: thin arcs that catch the light.
  ctx.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const a = rand() * TAU;
    const r = 40 + Math.sqrt(rand()) * (c - 60);
    ctx.beginPath();
    ctx.arc(c, c, r, a, a + 0.15 + rand() * 0.5);
    ctx.strokeStyle = `rgba(255,255,255,${0.012 + rand() * 0.03})`;
    ctx.lineWidth = 1 + rand() * 3;
    ctx.stroke();
  }
  // Fine grain so the floor reads as a surface, not a flat hole.
  for (let i = 0; i < 16000; i++) {
    const a = rand() * TAU;
    const r = Math.sqrt(rand()) * (c - 8);
    ctx.fillStyle = `rgba(255,255,255,${0.02 + rand() * 0.06})`;
    ctx.fillRect(c + Math.cos(a) * r, c + Math.sin(a) * r, 0.6 + rand() * 1.4, 0.6 + rand() * 1.4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function canvasTexture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRadialClothTexture() {
  return canvasTexture(512, (ctx, size) => {
    const cx = size / 2;
    const pleats = 28;
    for (let i = 0; i < pleats; i++) {
      ctx.beginPath();
      ctx.moveTo(cx, cx);
      ctx.arc(cx, cx, cx, (i / pleats) * TAU, ((i + 1) / pleats) * TAU);
      ctx.closePath();
      ctx.fillStyle = i % 2 ? '#8f2438' : '#4c101c';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(cx, cx, cx * 0.98, 0, TAU);
    ctx.arc(cx, cx, cx * 0.88, 0, TAU, true);
    ctx.fillStyle = '#e6c56a';
    ctx.fill();
    const g = ctx.createRadialGradient(cx, cx, cx * 0.05, cx, cx, cx);
    g.addColorStop(0, 'rgba(0,0,0,0.38)');
    g.addColorStop(0.45, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cx, cx, 0, TAU);
    ctx.fill();
  });
}

function makePathTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const across = ctx.createLinearGradient(0, 0, 128, 0);
  across.addColorStop(0, 'rgba(232,238,246,0)');
  across.addColorStop(0.5, 'rgba(232,238,246,1)');
  across.addColorStop(1, 'rgba(232,238,246,0)');
  ctx.fillStyle = across;
  ctx.fillRect(0, 0, 128, 512);
  ctx.globalCompositeOperation = 'destination-in';
  const along = ctx.createLinearGradient(0, 0, 0, 512);
  along.addColorStop(0, 'rgba(0,0,0,0)');
  along.addColorStop(0.12, 'rgba(0,0,0,1)');
  along.addColorStop(0.78, 'rgba(0,0,0,1)');
  along.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = along;
  ctx.fillRect(0, 0, 128, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStripeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f7f7f7';
  ctx.fillRect(0, 0, 64, 64);
  ctx.save();
  ctx.translate(32, 32);
  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = '#d0122d';
  for (let i = -6; i <= 6; i += 2) ctx.fillRect(-90, i * 8, 180, 8);
  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(3, 3);
  return tex;
}

function makePeppermintTexture() {
  return canvasTexture(512, (ctx, size) => {
    const cx = size / 2;
    const wedges = 16;
    for (let i = 0; i < wedges; i++) {
      ctx.beginPath();
      ctx.moveTo(cx, cx);
      ctx.arc(cx, cx, cx, (i / wedges) * TAU, ((i + 1) / wedges) * TAU);
      ctx.closePath();
      ctx.fillStyle = i % 2 ? '#f4f4f4' : '#e23b4a';
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'destination-in';
    ctx.beginPath();
    ctx.arc(cx, cx, cx * 0.98, 0, TAU);
    ctx.arc(cx, cx, cx * 0.58, 0, TAU, true);
    ctx.fill();
  });
}

export class Scene {
  constructor(canvas, onFrame) {
    this.canvas = canvas;
    this.onFrame = onFrame;
    this.timer = new THREE.Timer();
    this.timer.connect(document);
    this.time = 0;
    this.disposables = [];

    // Phones and tablets render fewer pixels and less MSAA; the crystal
    // transmission pass is already half-res, so this keeps phones smooth.
    this.coarsePointer = window.matchMedia('(pointer: coarse)').matches;
    this.pixelRatioCap = this.coarsePointer ? 1.5 : 2;
    this.insets = { top: 0, bottom: 0, left: 0, right: 0 };
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.pixelRatioCap));
    // The crystal tree's transmission pass is the one costly effect in the
    // scene: half-resolution keeps it at the same frame rate as before.
    this.renderer.transmissionResolutionScale = 0.5;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = false;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x1a2744, 18, 58);
    this.setupEnvironmentMaps();
    this.applyEnvironmentMap('midnight');

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
    this.camera.position.set(0, 4.8, 12.0);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, 3.95, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 6;
    // Stay inside the clearing: the near tree line starts at r≈14.5, and
    // letting the camera orbit past it put firs between the viewer and the tree.
    this.controls.maxDistance = 12.5;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.enablePan = false;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.6;
    this.controls.rotateSpeed = this.coarsePointer ? 0.85 : 1;
    this.controls.zoomSpeed = this.coarsePointer ? 0.8 : 1;

    this.setupEnvironment();
    this.setupLights();
    this.setupPost();
    this.treeGroup = new THREE.Group();
    this.scene.add(this.treeGroup);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement || canvas);
    this.resize();

    this.renderer.setAnimationLoop(() => this.frame());
  }

  // The reflection map is built from the current scene palette: its sky
  // gradient, one soft moon and a gentle horizon glow. It stays low dynamic
  // range on purpose: polished ornaments still get crisp highlights, while
  // the crystal no longer mirrors five saturated studio lights and glares.
  setupEnvironmentMaps() {
    this.envMaps = new Map();
  }

  makeEnvironmentMap(name) {
    const palette = SCENE_PALETTES[name] || SCENE_PALETTES.midnight;
    const W = 1024;
    const H = 512;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, palette.top);
    sky.addColorStop(0.42, palette.mid);
    sky.addColorStop(0.54, palette.horizon);
    sky.addColorStop(0.62, palette.bottom);
    sky.addColorStop(1, '#04060d');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    const blob = (x, y, r, color) => {
      for (const dx of [-W, 0, W]) {
        const g = ctx.createRadialGradient(x + dx, y, 0, x + dx, y, r);
        g.addColorStop(0, color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
    };
    const moon = new THREE.Color(palette.moon).getRGB({}, THREE.SRGBColorSpace);
    const moonRgb = (a) => `rgba(${Math.round(moon.r * 255)},${Math.round(moon.g * 255)},${Math.round(moon.b * 255)},${a})`;
    // A soft band where the sky meets the snow, tinted by the scene's horizon.
    const horizon = new THREE.Color(palette.horizon).getRGB({}, THREE.SRGBColorSpace);
    const horizonRgb = (a) => `rgba(${Math.round(horizon.r * 255)},${Math.round(horizon.g * 255)},${Math.round(horizon.b * 255)},${a})`;
    blob(512, 300, 420, horizonRgb(0.3));
    // Moon: a modest core with a wide corona. Lower peak than before so its
    // reflection sits under the bloom threshold on the crystal faces.
    blob(250, 110, 120, moonRgb(0.3));
    blob(250, 110, 34, moonRgb(0.85));
    const tex = new THREE.CanvasTexture(canvas);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const target = pmrem.fromEquirectangular(tex);
    tex.dispose();
    pmrem.dispose();
    return target.texture;
  }

  applyEnvironmentMap(name) {
    const key = SCENE_PALETTES[name] ? name : 'midnight';
    let map = this.envMaps.get(key);
    if (!map) {
      map = this.makeEnvironmentMap(key);
      this.envMaps.set(key, map);
    }
    this.envMap = map;
    this.scene.environment = map;
    this.scene.environmentIntensity = 0.85;
  }

  setupEnvironment() {
    // Sky dome
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color('#04081c') },
        mid: { value: new THREE.Color('#0d1840') },
        bottom: { value: new THREE.Color('#0a1c3a') },
        horizon: { value: new THREE.Color('#1d2a52') },
        time: { value: 0 },
        aurora: { value: 0 },
        horizonGain: { value: 0.65 },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 horizon;
        uniform float time; uniform float aurora; uniform float horizonGain;
        varying vec3 vPos;

        float hash3(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float noise3(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash3(i), hash3(i + vec3(1.0, 0.0, 0.0)), f.x),
                mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
            mix(mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x),
                mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
        }
        float fbm(vec3 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 3; i++) {
            v += noise3(p) * a;
            p *= 2.03;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          float h = normalize(vPos).y;
          vec3 col = mix(bottom, mid, smoothstep(-0.25, 0.15, h));
          col = mix(col, top, smoothstep(0.1, 0.8, h));
          // A soft band of light where the ground meets the sky, so the scene
          // reads as a clearing at night rather than empty space.
          float band = exp(-pow(h * 4.2, 2.0));
          col += horizon * band * horizonGain;
          // A faint tilted milky way, so the night sky has some grain to it.
          float mwBand = 1.0 - abs(dot(normalize(vPos), normalize(vec3(0.32, 0.5, 0.8))));
          float mwHaze = smoothstep(0.7, 0.98, mwBand);
          float mwGrain = 0.55 + 0.45 * sin(vPos.x * 0.31 + sin(vPos.z * 0.23) * 2.0) * sin(vPos.y * 0.27);
          col += vec3(0.05, 0.055, 0.085) * mwHaze * mwGrain * smoothstep(0.02, 0.3, h);
          // Drifting nebula built from fbm, tinted cool at the edges and warm
          // at the heart so the haze has some colour life to it.
          vec3 dir = normalize(vPos);
          float neb = fbm(dir * 2.6 + vec3(time * 0.01, 0.0, time * 0.008));
          float nebMask = smoothstep(0.5, 0.86, neb) * smoothstep(0.0, 0.45, h);
          vec3 nebCol = mix(vec3(0.025, 0.04, 0.085), vec3(0.085, 0.045, 0.105), smoothstep(0.55, 0.9, neb));
          col += nebCol * nebMask;
          // Two slow curtains. aurora is 0 except on the aurora scene.
          float c1 = sin(vPos.x * 0.09 + time * 0.18) * sin(vPos.z * 0.07 - time * 0.11);
          float c2 = sin(vPos.x * 0.16 - time * 0.13 + 1.7) * sin(vPos.z * 0.05 + time * 0.08);
          float mask = smoothstep(0.05, 0.28, h) * (1.0 - smoothstep(0.62, 0.92, h));
          float s1 = smoothstep(0.15, 0.85, c1 * 0.5 + 0.5);
          float s2 = smoothstep(0.25, 0.9, c2 * 0.5 + 0.5);
          float rays = 0.65 + 0.35 * sin(vPos.x * 0.5 + time * 0.35) * sin(vPos.z * 0.42 - time * 0.28);
          col += (vec3(0.15, 0.9, 0.55) * s1 + vec3(0.3, 0.55, 0.85) * s2) * mask * aurora * (0.5 + 0.65 * rays);
          // A little dithering hides the banding that gradients show on 8-bit screens.
          float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
          col += (dither - 0.5) * (1.0 / 255.0);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.skyShader = skyMat;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(120, 64, 48), skyMat);
    this.scene.add(this.sky);

    // Stars: each keeps its own phase and size, so the field twinkles
    // instead of pulsing all together.
    const starCount = 2600;
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(starCount * 3);
    const starPhase = new Float32Array(starCount);
    const starSize = new Float32Array(starCount);
    const starTint = new Float32Array(starCount);
    const starSeed = mulberry32(7);
    for (let i = 0; i < starCount; i++) {
      const r = 70 + starSeed() * 40;
      const theta = starSeed() * TAU;
      const phi = Math.acos(0.02 + starSeed() * 0.98);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi) * 0.9 + 8;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      starPhase[i] = starSeed() * TAU;
      starTint[i] = starSeed();
      starSize[i] = 0.35 + Math.pow(starSeed(), 4) * 1.5;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
    starGeo.setAttribute('aTint', new THREE.BufferAttribute(starTint, 1));
    this.starTexture = makeSnowTexture();
    this.starMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uTex: { value: this.starTexture },
        uColor: { value: new THREE.Color(0xdfe8ff) },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, this.pixelRatioCap) },
      },
      vertexShader: `
        attribute float aPhase; attribute float aSize; attribute float aTint;
        uniform float uTime; uniform float uPixelRatio;
        varying float vAlpha; varying float vTint;
        void main() {
          float speed = 0.5 + fract(aPhase * 0.37) * 1.1;
          float tw = 0.5 + 0.5 * sin(uTime * speed + aPhase);
          vTint = aTint;
          vAlpha = 0.28 + 0.72 * pow(tw, 2.0);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (170.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D uTex; uniform vec3 uColor;
        varying float vAlpha; varying float vTint;
        void main() {
          float a = texture2D(uTex, gl_PointCoord).a;
          vec3 col = mix(uColor, vec3(1.0, 0.84, 0.66), vTint * 0.6);
          gl_FragColor = vec4(col, a * vAlpha);
        }`,
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.scene.add(this.stars);

    // Moon with a soft halo. The sphere hides the middle of the halo, so the
    // glow sprite has to be much larger than the moon itself.
    this.moon = new THREE.Mesh(
      new THREE.SphereGeometry(3.4, 32, 32),
      new THREE.MeshBasicMaterial({ map: makeMoonTexture() }),
    );
    this.moon.position.set(-26, 30, -48);
    this.moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeGlowTexture(), color: 0x9fb8ff, transparent: true, opacity: 0.1,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.moonGlow.scale.setScalar(26);
    this.moon.add(this.moonGlow);
    this.scene.add(this.moon);

    // Ground: a softly lit clearing that fades into the night
    this.groundTexture = makeGroundTexture();
    this.groundDetail = makeDetailTexture();
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x22304f, map: this.groundTexture, roughness: 0.6, metalness: 0.15,
    });
    this.groundCenter = { value: new THREE.Color('#f3f6fb') };
    groundMat.onBeforeCompile = (shader) => {
      shader.uniforms.uCenter = this.groundCenter;
      shader.uniforms.uDetail = { value: this.groundDetail };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vYardPos;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvYardPos = position;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vYardPos;
          uniform vec3 uCenter;
          uniform sampler2D uDetail;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          {
            float along = -vYardPos.y;
            float side = abs(vYardPos.x);
            float halfWidth = mix(14.0, 32.0, smoothstep(-4.0, 10.0, along));
            float edge = max(
              smoothstep(halfWidth, halfWidth + 14.0, side),
              smoothstep(6.0, 16.0, -along)
            );
            float path = smoothstep(1.35, 0.2, side)
              * smoothstep(1.2, 2.3, along)
              * smoothstep(16.0, 8.0, along);
            vec3 floorCol = mix(uCenter * vec3(0.8, 0.86, 0.94), diffuseColor.rgb, 0.45);
            vec3 snow = mix(uCenter, floorCol, edge);
            diffuseColor.rgb = mix(snow, uCenter * vec3(0.76, 0.82, 0.9), path);
            // Two tiled octaves of grain keep the snow crisp under the camera.
            float grainA = texture2D(uDetail, vMapUv * 46.0).r;
            float grainB = texture2D(uDetail, vMapUv * 173.0).r;
            diffuseColor.rgb *= 0.86 + grainA * 0.2 + grainB * 0.1;
          }`);
    };
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(118, 64), groundMat);
    this.ground.rotation.x = -Math.PI / 2;
    this.scene.add(this.ground);

    // Forest wall on the sides and behind the tree. The opening faces the
    // camera (+Z, angle PI/2) so the default view looks into a clearing.
    this.backdrop = new THREE.Group();
    const gap = 1.35;
    const arcStart = Math.PI / 2 + gap / 2;
    const arcSpan = TAU - gap;

    // Three ridge variants instanced around the clearing. Unlit on purpose:
    // the baked gradient already reads as moonlit snow, and a distant ridge
    // should not swing with the local lights.
    this.hillMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const hillSeed = mulberry32(77);
    const hillMeshes = [77, 131, 209, 251].map((seed) => {
      const mesh = new THREE.InstancedMesh(makeHillGeometry(seed), this.hillMat, 26);
      mesh.count = 0;
      return mesh;
    });
    const hm = new THREE.Matrix4();
    const hq = new THREE.Quaternion();
    const hs = new THREE.Vector3();
    const hp = new THREE.Vector3();
    const hUp = new THREE.Vector3(0, 1, 0);
    const addHill = (a, r, w, h) => {
      hp.set(Math.cos(a) * r, -0.6, Math.sin(a) * r);
      hq.setFromAxisAngle(hUp, -a + (hillSeed() - 0.5) * 0.9);
      hs.set(w, h, w * 0.65);
      hm.compose(hp, hq, hs);
      const mesh = hillMeshes[Math.floor(hillSeed() * hillMeshes.length)];
      mesh.setMatrixAt(mesh.count++, hm);
    };
    for (let i = 0; i < 18; i++) {
      const a = arcStart + (i / 18) * arcSpan + (hillSeed() - 0.5) * 0.2;
      addHill(a, 24 + hillSeed() * 8, 12 + hillSeed() * 8, 6.5 + hillSeed() * 4.5);
    }
    for (let i = 0; i < 8; i++) {
      const a = arcStart + (i / 8) * arcSpan + (hillSeed() - 0.5) * 0.3;
      addHill(a, 34 + hillSeed() * 9, 15 + hillSeed() * 8, 7 + hillSeed() * 4.5);
    }
    for (const mesh of hillMeshes) {
      mesh.instanceMatrix.needsUpdate = true;
      this.backdrop.add(mesh);
    }

    this.pineMat = addNearFade(new THREE.MeshLambertMaterial({ color: 0x10261c, vertexColors: true }), 0.8, 3.2);
    const pineCount = 150;
    const pineSeed = mulberry32(91);
    const pineMeshes = [91, 137, 173, 211, 251].map((seed) => {
      const mesh = new THREE.InstancedMesh(makeFirGeometry(seed), this.pineMat, pineCount);
      mesh.count = 0;
      return mesh;
    });
    const pm = new THREE.Matrix4();
    const pq = new THREE.Quaternion();
    const tq = new THREE.Quaternion();
    const tAxis = new THREE.Vector3(1, 0, 0);
    const ps = new THREE.Vector3();
    const pp = new THREE.Vector3();
    const shade = new THREE.Color();
    const placePine = (a, r, h, tone) => {
      pp.set(Math.cos(a) * r, -0.15, Math.sin(a) * r);
      ps.set(h * 0.32, h, h * 0.32);
      pq.setFromAxisAngle(hUp, a + (pineSeed() - 0.5) * 0.5);
      // A whisper of lean keeps the tree line from standing at attention.
      pq.multiply(tq.setFromAxisAngle(tAxis, (pineSeed() - 0.5) * 0.08));
      pm.compose(pp, pq, ps);
      const mesh = pineMeshes[Math.floor(pineSeed() * pineMeshes.length)];
      const index = mesh.count++;
      mesh.setMatrixAt(index, pm);
      mesh.setColorAt(index, shade.setScalar(tone));
    };
    for (let i = 0; i < pineCount; i++) {
      const near = i % 5 !== 0;
      const a = arcStart + ((i + pineSeed()) / pineCount) * arcSpan;
      const fromFront = Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2)));
      const enclose = Math.min(fromFront / 1.2, 1);
      if (near) {
        placePine(a, 14.5 + pineSeed() * 5.5, 4.2 + pineSeed() * 3.4 + enclose * 2.2, 0.85 + pineSeed() * 0.3);
      } else {
        placePine(a, 21 + pineSeed() * 8, 3.0 + pineSeed() * 3.2 + enclose * 1.6, 1.05 + pineSeed() * 0.35);
      }
    }
    for (const mesh of pineMeshes) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.backdrop.add(mesh);
    }

    // Low mist settling along the tree line in two bands, so the forest
    // recedes in layers instead of ending in one hard silhouette.
    this.mistMat = new THREE.MeshBasicMaterial({
      map: makeMistTexture(),
      color: 0xaac4ec,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
    });
    const mistNear = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 7, 48, 1, true), this.mistMat);
    mistNear.position.y = 2.6;
    const mistFar = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 10, 48, 1, true), this.mistMat);
    mistFar.position.y = 3.4;
    this.backdrop.add(mistNear, mistFar);
    this.scene.add(this.backdrop);

    this.setupYard();
  }

  // Skirt, stacked gifts, path, lanterns and snowdrifts for every scene.
  // The bits that should differ (pines, candy, the room) start hidden.
  setupYard() {
    const yard = new THREE.Group();
    this.scene.add(yard);
    this.gifts = new THREE.Group();

    const skirt = new THREE.Mesh(
      new THREE.CircleGeometry(2.45, 48),
      new THREE.MeshStandardMaterial({ map: makeRadialClothTexture(), roughness: 0.86, metalness: 0.04 }),
    );
    skirt.rotation.x = -Math.PI / 2;
    skirt.position.y = 0.045;
    const hem = new THREE.Mesh(
      new THREE.TorusGeometry(2.38, 0.04, 8, 48),
      new THREE.MeshStandardMaterial({ color: 0xe6c56a, roughness: 0.35, metalness: 0.7 }),
    );
    hem.rotation.x = Math.PI / 2;
    hem.position.y = 0.07;
    yard.add(skirt, hem);

    // Contact shadows: a soft dark decal under each prop anchors it to the
    // snow without the cost of a shadow map.
    const shadowTex = makeShadowTexture();
    const shadowGeo = new THREE.CircleGeometry(1, 40);
    const addContactShadow = (x, z, w, d, opacity = 0.45, y = 0.018) => {
      const decal = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({
        map: shadowTex, color: 0x070b16, transparent: true, opacity, depthWrite: false,
      }));
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(x, y, z);
      decal.scale.set(w / 2, d / 2, 1);
      yard.add(decal);
      return decal;
    };
    addContactShadow(0, 0, 8.6, 8.6, 0.6);

    const ribbonMat = addNearFade(new THREE.MeshStandardMaterial({ color: 0xffe9a8, roughness: 0.32, metalness: 0.65 }), 0.6, 2.0);
    const giftColors = [0xc2185b, 0x1565c0, 0xf2a900, 0x2e7d32, 0x6a1b9a, 0xb71c1c];
    let colorIndex = 0;
    const addBow = (box, h) => {
      const bow = new THREE.Group();
      bow.position.y = h / 2 + 0.02;
      const loopGeo = new THREE.TorusGeometry(0.18, 0.045, 6, 12, Math.PI);
      const left = new THREE.Mesh(loopGeo, ribbonMat);
      left.rotation.set(Math.PI / 2, 0.35, 0.2);
      left.position.x = -0.12;
      const right = new THREE.Mesh(loopGeo, ribbonMat);
      right.rotation.set(Math.PI / 2, -0.35, -0.2);
      right.position.x = 0.12;
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), ribbonMat);
      const tailGeo = new THREE.BoxGeometry(0.07, 0.32, 0.02);
      const t1 = new THREE.Mesh(tailGeo, ribbonMat);
      t1.position.set(-0.08, -0.2, 0);
      t1.rotation.z = 0.35;
      const t2 = new THREE.Mesh(tailGeo, ribbonMat);
      t2.position.set(0.08, -0.2, 0);
      t2.rotation.z = -0.35;
      bow.add(left, right, knot, t1, t2);
      box.add(bow);
    };
    const stacks = [
      { x: -1.35, z: 3.15, rot: 0.25, boxes: [[0.88, 0.5, 0.68], [0.6, 0.38, 0.5]] },
      { x: 1.45, z: 3.25, rot: -0.3, boxes: [[0.96, 0.54, 0.72], [0.64, 0.4, 0.52]] },
      { x: 0.1, z: 3.9, rot: 0.05, boxes: [[0.72, 0.42, 0.56]] },
      { x: -2.4, z: -1.6, rot: 1.1, boxes: [[0.84, 0.5, 0.64], [0.52, 0.34, 0.44]] },
    ];
    for (const stackDef of stacks) {
      const stack = new THREE.Group();
      stack.position.set(stackDef.x, 0, stackDef.z);
      stack.rotation.y = stackDef.rot;
      let y = 0.04;
      stackDef.boxes.forEach((size, i) => {
        const [w, h, d] = size;
        const box = new THREE.Mesh(
          new RoundedBoxGeometry(w, h, d, 3, 0.07),
          addNearFade(new THREE.MeshStandardMaterial({
            color: giftColors[colorIndex++ % giftColors.length], roughness: 0.42, metalness: 0.12,
          }), 0.6, 2.0),
        );
        box.position.y = y + h / 2;
        box.add(
          new THREE.Mesh(new THREE.BoxGeometry(w * 0.18, h + 0.03, d + 0.03), ribbonMat),
          new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, h + 0.03, d * 0.18), ribbonMat),
        );
        if (i === stackDef.boxes.length - 1) addBow(box, h);
        stack.add(box);
        y += h - 0.02;
      });
      this.gifts.add(stack);
      addContactShadow(stackDef.x, stackDef.z, 2.2, 2.0, 0.5);
    }
    yard.add(this.gifts);

    const poolMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: {
        time: { value: 0 },
        c0: { value: new THREE.Color(0xffb45c) },
        c1: { value: new THREE.Color(0xff4f9a) },
        c2: { value: new THREE.Color(0xffe94a) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec2 vUv;
        uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; uniform float time;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float petal = 0.62 + 0.38 * sin(atan(p.y, p.x) * 5.0 + time * 0.7);
          float a = smoothstep(1.0, 0.05, r) * petal;
          vec3 col = mix(c0, c1, p.x * 0.5 + 0.5);
          col = mix(col, c2, smoothstep(0.15, 0.85, r));
          gl_FragColor = vec4(col * (0.85 + 0.15 * sin(time * 1.6)), a * 0.2);
          #include <colorspace_fragment>
        }`,
    });
    const pool = new THREE.Mesh(new THREE.CircleGeometry(3.5, 48), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.08;
    yard.add(pool);

    const path = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 7.6),
      new THREE.MeshBasicMaterial({
        map: makePathTexture(), transparent: true, depthWrite: false, color: 0xb7c4d6,
      }),
    );
    path.rotation.x = -Math.PI / 2;
    path.position.set(0, 0.03, 5.3);
    yard.add(path);

    const lanterns = new THREE.Group();
    const lanternMats = [];
    const lanternGlows = [];
    const metal = new THREE.MeshStandardMaterial({ color: 0x2a241c, roughness: 0.45, metalness: 0.7 });
    const addLantern = (x, z) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.35, 8), metal);
      pole.position.y = 0.68;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.08, 8), metal);
      cap.position.y = 1.4;
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xffe0b0, emissive: 0xff9a3c, emissiveIntensity: 2.1, roughness: 0.28,
      });
      lanternMats.push(glassMat);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.24), glassMat);
      glass.position.y = 1.18;
      const glowMat = new THREE.SpriteMaterial({
        map: this.starTexture, color: 0xffb15a, transparent: true, opacity: 0.4,
        depthWrite: false, blending: THREE.AdditiveBlending,
      });
      lanternGlows.push(glowMat);
      const glow = new THREE.Sprite(glowMat);
      glow.position.y = 1.18;
      glow.scale.setScalar(1.15);
      const light = new THREE.PointLight(0xffb15a, 4.5, 6.5, 2);
      light.position.y = 1.2;
      g.add(pole, cap, glass, glow, light);
      lanterns.add(g);
    };
    addLantern(-3.35, 4.7);
    addLantern(3.35, 4.7);
    addContactShadow(-3.35, 4.7, 1.0, 1.0, 0.38);
    addContactShadow(3.35, 4.7, 1.0, 1.0, 0.38);
    yard.add(lanterns);

    const mounds = new THREE.Group();
    const moundMat = new THREE.MeshStandardMaterial({ color: 0xe7eef6, roughness: 1, metalness: 0 });
    const moundGeo = new THREE.SphereGeometry(1, 20, 12);
    const moundSpots = [
      [6.2, -4.2, 0.8, false],
      [-6.4, 4.4, 0.72, false],
      [6.6, 4.6, 0.85, false],
      [-6.2, -4.8, 0.75, true],
      [4.4, -6.4, 0.68, true],
      [-4.0, 6.8, 0.78, true],
    ];
    const moundRand = mulberry32(19);
    for (const [x, z, s, extra] of moundSpots) {
      const drift = new THREE.Group();
      drift.position.set(x, 0, z);
      drift.userData.extra = extra;
      for (let i = 0; i < 3; i++) {
        const lump = new THREE.Mesh(moundGeo, moundMat);
        const w = s * (0.7 + moundRand() * 0.55);
        lump.scale.set(w, s * (0.28 + moundRand() * 0.18), w * (0.75 + moundRand() * 0.3));
        lump.position.set((moundRand() - 0.5) * s * 1.4, lump.scale.y * 0.35, (moundRand() - 0.5) * s * 1.1);
        drift.add(lump);
      }
      mounds.add(drift);
      addContactShadow(x, z, s * 2.4, s * 2.2, 0.26, 0.016);
    }
    yard.add(mounds);

    const sparkCount = 400;
    const sparkPos = new Float32Array(sparkCount * 3);
    const sparkPhase = new Float32Array(sparkCount);
    const sparkRand = mulberry32(5);
    for (let i = 0; i < sparkCount; i++) {
      const a = sparkRand() * TAU;
      const r = 2.4 + Math.sqrt(sparkRand()) * 11;
      sparkPos[i * 3] = Math.cos(a) * r;
      sparkPos[i * 3 + 1] = 0.1;
      sparkPos[i * 3 + 2] = Math.sin(a) * r;
      sparkPhase[i] = sparkRand() * TAU;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    sparkGeo.setAttribute('aPhase', new THREE.BufferAttribute(sparkPhase, 1));
    const sparkMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uTex: { value: this.starTexture },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, this.pixelRatioCap) },
      },
      vertexShader: `
        attribute float aPhase;
        uniform float uTime; uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          float tw = 0.25 + 0.75 * pow(max(sin(uTime * 1.4 + aPhase), 0.0), 4.0);
          vAlpha = tw;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = min(uPixelRatio * 80.0 / -mv.z, 6.0) * (0.4 + tw);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D uTex;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uTex, gl_PointCoord);
          gl_FragColor = vec4(vec3(0.9, 0.95, 1.0), tex.a * vAlpha * 0.85);
        }`,
    });
    const sparkles = new THREE.Points(sparkGeo, sparkMat);
    yard.add(sparkles);

    const pines = new THREE.Group();
    const pineGreen = addNearFade(new THREE.MeshStandardMaterial({ color: 0x143c28, roughness: 0.9 }), 0.8, 3.0);
    const bark = new THREE.MeshStandardMaterial({ color: 0x4a321c, roughness: 0.95 });
    const bulbColors = [0xffd27a, 0xff5a7a, 0x7fd0ff, 0xfff1c2];
    const addPine = (x, z, h, seed) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, h * 0.34, 6), bark);
      trunk.position.y = h * 0.16;
      g.add(trunk);
      for (let i = 0; i < 3; i++) {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(h * (0.28 - i * 0.06), h * (0.42 - i * 0.05), 7),
          pineGreen,
        );
        cone.position.y = h * (0.34 + i * 0.2);
        g.add(cone);
      }
      const rand = mulberry32(seed);
      for (let i = 0; i < 9; i++) {
        const bulb = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.starTexture, color: bulbColors[i % bulbColors.length],
          transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending,
        }));
        const a = rand() * TAU;
        const hr = 0.25 + rand() * 0.55;
        const rad = h * (0.16 * (1 - hr) + 0.04);
        bulb.position.set(Math.cos(a) * rad, h * (0.28 + hr * 0.62), Math.sin(a) * rad);
        bulb.scale.setScalar(0.18 + rand() * 0.08);
        g.add(bulb);
      }
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(h * 0.1, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 1 }),
      );
      cap.scale.y = 0.55;
      cap.position.y = h * 0.92;
      g.add(cap);
      const pineShadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({
        map: shadowTex, color: 0x070b16, transparent: true, opacity: 0.34, depthWrite: false,
      }));
      pineShadow.rotation.x = -Math.PI / 2;
      pineShadow.position.y = 0.02;
      pineShadow.scale.set(h * 0.28, h * 0.28, 1);
      g.add(pineShadow);
      pines.add(g);
    };
    addPine(-8.4, 4.2, 2.5, 31);
    addPine(8.6, 1.2, 2.9, 32);
    addPine(-4.6, -8.2, 2.3, 33);
    pines.visible = false;
    yard.add(pines);

    const candy = new THREE.Group();
    const caneMat = new THREE.MeshStandardMaterial({
      map: makeStripeTexture(), roughness: 0.38, metalness: 0.05,
      emissive: 0xff4455, emissiveIntensity: 0.12,
    });
    const addCane = (x, z, rot) => {
      const g = new THREE.Group();
      const height = 2.35;
      const radius = 0.36;
      const tube = 0.085;
      const hook = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 18, Math.PI), caneMat);
      hook.position.set(0, height - radius, 0);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(tube, tube, height - radius, 8), caneMat);
      shaft.position.set(radius, (height - radius) / 2, 0);
      g.add(hook, shaft);
      g.position.set(x, 0, z);
      g.rotation.y = rot;
      candy.add(g);
    };
    addCane(-3.6, 2.4, 0.6);
    addCane(3.8, 1.8, -0.4);
    addCane(2.2, -3.4, 2.2);
    const peppermint = new THREE.Mesh(
      new THREE.CircleGeometry(4.15, 48),
      new THREE.MeshStandardMaterial({
        map: makePeppermintTexture(), transparent: true, depthWrite: false,
        roughness: 0.45, emissive: 0xff8899, emissiveIntensity: 0.18,
      }),
    );
    peppermint.rotation.x = -Math.PI / 2;
    peppermint.position.y = 0.035;
    candy.add(peppermint);
    candy.visible = false;
    yard.add(candy);

    this.yard = {
      path, mounds, sparkles, sparkMat, pines, candy,
      pool, poolMat, lanternMats, lanternGlows,
    };
  }

  // Show the shared yard, then the one signature that belongs to this scene.
  setAtmosphere(name) {
    const yard = this.yard;
    if (!yard) return;

    const palette = SCENE_PALETTES[name] || SCENE_PALETTES.midnight;
    if (this.hillMat) this.hillMat.color.set(palette.hill).lerp(new THREE.Color(palette.moon), 0.3);
    if (this.pineMat) this.pineMat.color.set(palette.pine);
    if (this.moonGlow) this.moonGlow.material.color.set(palette.moon);

    // Ambient rig and reflection map follow the scene, never the garland.
    this.applyEnvironmentMap(name);
    const rig = SCENE_LIGHTS[name] || SCENE_LIGHTS.midnight;
    if (this.ambient) {
      this.ambient.color.set(rig.ambient);
      this.ambient.intensity = rig.ambientInt;
    }
    if (this.hemi) {
      this.hemi.color.set(rig.hemiSky);
      this.hemi.groundColor.set(rig.hemiGround);
      this.hemi.intensity = rig.hemiInt;
    }
    if (this.key) {
      this.key.color.set(rig.key);
      this.key.intensity = rig.keyInt;
    }
    if (this.rim) {
      this.rim.color.set(rig.rim);
      this.rim.intensity = rig.rimInt;
    }
    if (this.fill) {
      this.fill.color.set(rig.fill);
      this.fill.intensity = rig.fillInt;
    }

    for (const mound of yard.mounds.children) {
      mound.visible = name !== 'sunset' || !mound.userData.extra;
    }
    yard.pines.visible = name === 'midnight';
    yard.candy.visible = name === 'candy';

    this.skyShader.uniforms.aurora.value = name === 'aurora' ? 1 : 0;
    this.skyShader.uniforms.horizonGain.value = name === 'sunset' ? 1.25 : 0.65;
  }

  setupLights() {
    this.ambient = new THREE.AmbientLight(0x8a94ac, 0.45);
    this.scene.add(this.ambient);

    this.hemi = new THREE.HemisphereLight(0x9fb0d8, 0x24402c, 0.55);
    this.scene.add(this.hemi);

    // Moonlight is cool but not blue enough to kill the green of the firs.
    this.key = new THREE.DirectionalLight(0xf2f6ff, 2.0);
    this.key.position.set(-8, 14, 9);
    this.scene.add(this.key);

    // Back rim and a soft front fill. Both take the scene's mood; their
    // colours are set in setAtmosphere instead of being fixed in code.
    this.rim = new THREE.DirectionalLight(0x9fb8ff, 0.42);
    this.rim.position.set(9, 6, -10);
    this.scene.add(this.rim);

    this.fill = new THREE.DirectionalLight(0xbcd0ff, 0.35);
    this.fill.position.set(3, 4, 10);
    this.scene.add(this.fill);
  }

  setupPost() {
    // Render the scene into a multisampled target: the composer's own target
    // is not antialiased, which left every edge jagged even with antialias on.
    const size = new THREE.Vector2();
    this.renderer.getDrawingBufferSize(size);
    const target = new THREE.WebGLRenderTarget(Math.max(size.x, 1), Math.max(size.y, 1), {
      type: THREE.HalfFloatType,
      samples: this.coarsePointer ? 2 : 4,
    });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.3, 0.3, 0.92);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    // Final grade, applied after tone mapping: filmic contrast, split toning,
    // a soft vignette, animated grain and dithering.
    this.gradePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uVignette: { value: 0.34 },
        uGrain: { value: 0.032 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uTime;
        uniform float uVignette;
        uniform float uGrain;
        varying vec2 vUv;

        float hash(vec2 p) {
          p = fract(p * vec2(443.897, 441.423));
          p += dot(p, p.yx + 19.19);
          return fract((p.x + p.y) * p.x);
        }

        void main() {
          vec2 d = vUv - 0.5;
          float r2 = dot(d, d);

          // A hair of lateral chromatic aberration toward the corners.
          float ca = 0.0012 * r2;
          vec3 col;
          col.r = texture2D(tDiffuse, vUv + d * ca).r;
          col.g = texture2D(tDiffuse, vUv).g;
          col.b = texture2D(tDiffuse, vUv - d * ca).b;

          // Soft lens toward the frame edges: four extra taps, mixed in by
          // distance from centre. Cheap stand-in for depth of field.
          vec3 soft = (
            texture2D(tDiffuse, vUv + d * 0.004).rgb +
            texture2D(tDiffuse, vUv - d * 0.004).rgb +
            texture2D(tDiffuse, vUv + vec2(d.y, -d.x) * 0.004).rgb +
            texture2D(tDiffuse, vUv + vec2(-d.y, d.x) * 0.004).rgb
          ) * 0.25;
          col = mix(col, soft, smoothstep(0.08, 0.42, r2) * 0.45);

          col = clamp(col, 0.0, 1.0);
          // Gentle S-curve: a touch more contrast without crushing the darks.
          col = mix(col, col * col * (3.0 - 2.0 * col), 0.22);

          // Split toning: cool shadows, warm highlights.
          float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(col * vec3(0.92, 0.98, 1.08), col * vec3(1.06, 1.0, 0.94), smoothstep(0.1, 0.75, lum));
          col = mix(vec3(lum), col, 1.1);

          // Vignette
          float vig = smoothstep(0.95, 0.25, r2 * 2.2);
          col *= mix(1.0, vig, uVignette);

          // Film grain, strongest in the mids so the darks stay clean.
          float g = hash(vUv * 1024.0 + fract(uTime) * 37.0) - 0.5;
          col += g * uGrain * smoothstep(0.0, 0.2, lum) * smoothstep(1.0, 0.5, lum);

          // Dithering against banding on 8-bit panels.
          col += (hash(vUv * 2048.0) - 0.5) / 255.0;

          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.composer.addPass(this.gradePass);
  }

  // Overlay insets (open sheet, compact topbar) in CSS pixels; the camera
  // frames the tree inside the uncovered part of the canvas.
  setOverlayInsets(next) {
    const n = {
      top: Math.max(0, next.top || 0),
      bottom: Math.max(0, next.bottom || 0),
      left: Math.max(0, next.left || 0),
      right: Math.max(0, next.right || 0),
    };
    const c = this.insets;
    if (n.top === c.top && n.bottom === c.bottom && n.left === c.left && n.right === c.right) return;
    Object.assign(c, n);
    this.resize();
  }

  resize() {
    const parent = this.canvas.parentElement || document.body;
    const w = Math.max(parent.clientWidth || window.innerWidth, 1);
    const h = Math.max(parent.clientHeight || window.innerHeight, 1);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.pixelRatioCap));
    this.camera.aspect = w / h;
    const compact = window.matchMedia('(max-width: 720px), (orientation: landscape) and (max-height: 520px)').matches;
    if (compact) {
      const insets = this.insets;
      const freeW = Math.max(w - insets.left - insets.right, w * 0.3);
      const freeH = Math.max(h - insets.top - insets.bottom, h * 0.3);
      const dist = Math.max(6, this.camera.position.distanceTo(this.controls.target));
      // Widen the vertical FOV on narrow screens so the tree keeps its width,
      // and widen further when a sheet covers part of the screen.
      const tanW = (7.8 * w) / (2 * dist * this.camera.aspect * freeW);
      const tanH = (8.2 * h) / (2 * dist * freeH);
      const fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.max(tanW, tanH))), 42, 76);
      this.camera.fov = fov;
      const offX = (insets.right - insets.left) / 2;
      const offY = (insets.bottom - insets.top) / 2;
      if (Math.abs(offX) > 0.5 || Math.abs(offY) > 0.5) {
        this.camera.setViewOffset(w, h, offX, offY, w, h);
      } else {
        this.camera.clearViewOffset();
      }
    } else {
      this.camera.fov = 42;
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    if (this.starMat) this.starMat.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, this.pixelRatioCap);
    if (this.yard?.sparkMat) this.yard.sparkMat.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, this.pixelRatioCap);
  }

  frame() {
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.05);
    this.time += dt;
    this.controls.update(dt);
    this.skyShader.uniforms.time.value = this.time;
    this.starMat.uniforms.uTime.value = this.time;
    this.stars.rotation.y += dt * 0.004;
    if (this.tree) this.tree.update(dt, this.time, this.camera);
    if (this.yard) {
      const yard = this.yard;
      yard.poolMat.uniforms.time.value = this.time;
      yard.sparkMat.uniforms.uTime.value = this.time;
      const palette = this.tree?.lightPalette;
      if (palette?.length) {
        yard.poolMat.uniforms.c0.value.lerp(palette[0], 0.08);
        yard.poolMat.uniforms.c1.value.lerp(palette[1 % palette.length], 0.08);
        yard.poolMat.uniforms.c2.value.lerp(palette[2 % palette.length], 0.08);
      }
      const pulse = 0.75 + Math.sin(this.time * 2.1) * 0.25;
      for (const material of yard.lanternMats) material.emissiveIntensity = 1.7 + pulse * 0.8;
      for (const material of yard.lanternGlows) material.opacity = 0.28 + pulse * 0.16;
    }
    if (this.onFrame) this.onFrame(dt, this.time);
    this.gradePass.uniforms.uTime.value = this.time;
    this.composer.render(dt);
  }

  setBloom(value) {
    this.bloom.strength = value;
  }

  clearTree() {
    if (!this.tree) return;
    this.tree.dispose();
    this.treeGroup.remove(this.tree.group);
    for (const d of this.tree.disposables) d.dispose();
    this.tree = null;
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    for (const map of this.envMaps.values()) map.dispose();
    this.envMaps.clear();
    this.renderer.dispose();
  }
}

export { mulberry32, seedFromConfig, makeDotTexture, makeSnowTexture, SHAPE_PROFILE, LIGHT_PALETTES, SCENE_PALETTES, TREE_H, TAU };
