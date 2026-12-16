// Everything the designer can change, plus the catalog of choices the UI shows.

export const SHAPES = ['classic', 'slim', 'wide'];
// Crystal tints: six glass colours made for the ice tree (blue, mint,
// periwinkle, violet, rose, champagne).
export const TREE_COLORS = ['#6fd8ff', '#58e0c4', '#8f9cff', '#b78cff', '#ff8fc7', '#ffd27a'];
export const LIGHT_MODES = ['rainbow', 'warm', 'cool', 'candy', 'gold', 'sparkle'];
export const ORNAMENT_STYLES = ['mix', 'bauble', 'bell', 'cane', 'flake', 'gift'];
// Each palette carries its own finish as well as its colours: jewel and candy
// are glossy lacquer, gold is metal, frost is glassy ice. The body material
// uses these values so switching a palette changes more than a faint tint.
export const ORNAMENT_PALETTES = {
  candy: {
    colors: ['#ff3554', '#fff4e4', '#19c9a8', '#ffc33d'],
    metalness: 0.08, roughness: 0.13, glow: 0.4,
  },
  gold: {
    colors: ['#ffcc45', '#fff0b8', '#e39a12', '#fff8e3'],
    metalness: 0.7, roughness: 0.2, glow: 0.55,
  },
  jewel: {
    colors: ['#9a5cff', '#00d8c2', '#ff2f96', '#2b9cff'],
    metalness: 0.12, roughness: 0.1, glow: 0.5,
  },
  frost: {
    colors: ['#73ddff', '#e2f8ff', '#8aa6ff', '#ffffff'],
    metalness: 0.04, roughness: 0.16, glow: 0.45,
  },
  rose: {
    colors: ['#ff438f', '#ff96c5', '#ffe0ee', '#d81e68'],
    metalness: 0.1, roughness: 0.14, glow: 0.42,
  },
  mixed: {
    colors: ['#ff3d5a', '#ffc233', '#31cfff', '#ff4fd8', '#8f6bff', '#37e28f'],
    metalness: 0.12, roughness: 0.12, glow: 0.45,
  },
};
export const ORNAMENT_PALETTE_NAMES = Object.keys(ORNAMENT_PALETTES);
export const TOPPERS = ['star', 'none', 'angel', 'ball'];
export const SCENES = ['midnight', 'aurora', 'sunset', 'candy'];
export const PARTICLES = ['snow', 'stars', 'none'];
export const MUSIC = ['on', 'off'];

export const DEFAULT_CONFIG = {
  shape: 'classic',
  treeColor: TREE_COLORS[0],
  height: 1,
  snow: 0.15,
  lightMode: 'rainbow',
  lightCount: 120,
  glow: 1,
  ornaments: 70,
  ornamentStyle: 'mix',
  ornamentPalette: 'candy',
  topper: 'star',
  scene: 'midnight',
  particles: 'snow',
  music: 'off',
  musicUrl: '',
};

const isOneOf = (list, value, fallback) => (list.includes(value) ? value : fallback);
const isColor = (value, fallback) => (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback);
const isAudioUrl = (value, fallback) => {
  if (typeof value !== 'string' || !value) return fallback;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? value.slice(0, 2000) : fallback;
  } catch {
    return fallback;
  }
};
const clamp = (min, max, value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

// Accepts anything and always answers with a complete, valid config.
// Unknown keys are dropped, out-of-range values are clamped, bad types fall back.
export function normalizeConfig(raw) {
  const c = raw && typeof raw === 'object' ? raw : {};
  const d = DEFAULT_CONFIG;
  return {
    shape: isOneOf(SHAPES, c.shape, d.shape),
    treeColor: isColor(c.treeColor, d.treeColor),
    height: clamp(0.6, 1.5, c.height, d.height),
    snow: clamp(0, 1, c.snow, d.snow),
    lightMode: isOneOf(LIGHT_MODES, c.lightMode, d.lightMode),
    lightCount: clamp(40, 360, c.lightCount, d.lightCount),
    glow: clamp(0, 1, c.glow, d.glow),
    ornaments: clamp(0, 140, c.ornaments, d.ornaments),
    ornamentStyle: isOneOf(ORNAMENT_STYLES, c.ornamentStyle, d.ornamentStyle),
    ornamentPalette: isOneOf(ORNAMENT_PALETTE_NAMES, c.ornamentPalette, d.ornamentPalette),
    topper: isOneOf(TOPPERS, c.topper, d.topper),
    scene: isOneOf(SCENES, c.scene, d.scene),
    particles: isOneOf(PARTICLES, c.particles, d.particles),
    music: isOneOf(MUSIC, c.music, d.music),
    musicUrl: isAudioUrl(c.musicUrl, d.musicUrl),
  };
}

export const PRESETS = {
  classic: {
    shape: 'classic', treeColor: '#6fd8ff', height: 1, snow: 0.15,
    lightMode: 'warm', lightCount: 130, glow: 1, ornaments: 90,
    ornamentStyle: 'mix', ornamentPalette: 'candy', topper: 'star', scene: 'midnight', particles: 'snow', music: 'off',
  },
  sakura: {
    shape: 'wide', treeColor: '#ff8fc7', height: 1.05, snow: 0,
    lightMode: 'candy', lightCount: 150, glow: 1, ornaments: 110,
    ornamentStyle: 'flake', ornamentPalette: 'rose', topper: 'angel', scene: 'sunset', particles: 'stars', music: 'off',
  },
  neon: {
    shape: 'slim', treeColor: '#b78cff', height: 1.2, snow: 0,
    lightMode: 'rainbow', lightCount: 200, glow: 1, ornaments: 60,
    ornamentStyle: 'bauble', ornamentPalette: 'jewel', topper: 'ball', scene: 'aurora', particles: 'stars', music: 'off',
  },
  winter: {
    shape: 'classic', treeColor: '#58e0c4', height: 1.1, snow: 0.8,
    lightMode: 'cool', lightCount: 110, glow: 0.9, ornaments: 40,
    ornamentStyle: 'bell', ornamentPalette: 'frost', topper: 'star', scene: 'midnight', particles: 'snow', music: 'off',
  },
  gold: {
    shape: 'classic', treeColor: '#ffd27a', height: 1, snow: 0.1,
    lightMode: 'gold', lightCount: 150, glow: 1, ornaments: 100,
    ornamentStyle: 'gift', ornamentPalette: 'gold', topper: 'star', scene: 'sunset', particles: 'stars', music: 'off',
  },
};

export function randomConfig() {
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const rand = (min, max, step = 1) => Math.round((min + Math.random() * (max - min)) / step) * step;
  return {
    shape: pick(SHAPES),
    treeColor: pick(TREE_COLORS),
    height: rand(0.85, 1.3, 0.01),
    snow: Math.random() < 0.4 ? rand(0.3, 0.9, 0.01) : rand(0, 0.2, 0.01),
    lightMode: pick(LIGHT_MODES),
    lightCount: rand(120, 320, 10),
    glow: 1,
    ornaments: rand(40, 140, 2),
    ornamentStyle: pick(ORNAMENT_STYLES),
    ornamentPalette: pick(ORNAMENT_PALETTE_NAMES),
    topper: pick(['star', 'star', 'angel', 'ball', 'none']),
    scene: pick(SCENES),
    particles: pick(PARTICLES),
    music: 'off',
  };
}
