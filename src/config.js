// Everything the designer can change, plus the catalog of choices the UI shows.

export const SHAPES = ['classic', 'slim', 'wide'];
// Crystal tints: six glass colours made for the ice tree (blue, mint,
// periwinkle, violet, rose, champagne).
export const TREE_COLORS = ['#6fd8ff', '#58e0c4', '#8f9cff', '#b78cff', '#ff8fc7', '#ffd27a'];
export const LIGHT_MODES = ['rainbow', 'warm', 'cool', 'candy', 'gold', 'sparkle'];
export const ORNAMENT_PALETTES = ['candy', 'gold', 'jewel', 'frost', 'rose', 'mixed'];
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
    ornamentPalette: isOneOf(ORNAMENT_PALETTES, c.ornamentPalette, d.ornamentPalette),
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
    ornamentPalette: 'candy', topper: 'star', scene: 'midnight', particles: 'snow', music: 'off',
  },
  sakura: {
    shape: 'wide', treeColor: '#ff8fc7', height: 1.05, snow: 0,
    lightMode: 'candy', lightCount: 150, glow: 1, ornaments: 110,
    ornamentPalette: 'rose', topper: 'angel', scene: 'sunset', particles: 'stars', music: 'off',
  },
  neon: {
    shape: 'slim', treeColor: '#b78cff', height: 1.2, snow: 0,
    lightMode: 'rainbow', lightCount: 200, glow: 1, ornaments: 60,
    ornamentPalette: 'jewel', topper: 'ball', scene: 'aurora', particles: 'stars', music: 'off',
  },
  winter: {
    shape: 'classic', treeColor: '#58e0c4', height: 1.1, snow: 0.8,
    lightMode: 'cool', lightCount: 110, glow: 0.9, ornaments: 40,
    ornamentPalette: 'frost', topper: 'star', scene: 'midnight', particles: 'snow', music: 'off',
  },
  gold: {
    shape: 'classic', treeColor: '#ffd27a', height: 1, snow: 0.1,
    lightMode: 'gold', lightCount: 150, glow: 1, ornaments: 100,
    ornamentPalette: 'gold', topper: 'star', scene: 'sunset', particles: 'stars', music: 'off',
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
    ornamentPalette: pick(ORNAMENT_PALETTES),
    topper: pick(['star', 'star', 'angel', 'ball', 'none']),
    scene: pick(SCENES),
    particles: pick(PARTICLES),
    music: 'off',
  };
}
