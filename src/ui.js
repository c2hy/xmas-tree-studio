import {
  SHAPES, TREE_COLORS, LIGHT_MODES, ORNAMENT_STYLES, ORNAMENT_PALETTE_NAMES, TOPPERS, SCENES, PARTICLES, MUSIC, PRESETS,
} from './config.js';
import { t, getLang, setLang, onLangChange, applyStaticTranslations } from './i18n.js';

const ORNAMENT_PALETTE_COLORS = {
  candy: ['#e23b3b', '#ffffff', '#f2c94c'],
  gold: ['#ffc23d', '#b8860b', '#8b5a2b'],
  jewel: ['#7a2cff', '#00b3a4', '#c2185b', '#1e88e5'],
  frost: ['#bfe3ff', '#ffffff', '#9fc6e8'],
  rose: ['#ff7fb5', '#ffc2d9', '#d94f8a'],
  mixed: ['#e23b3b', '#ffc23d', '#35b2ff', '#ff7fb5', '#7a5cff'],
};

function el(id) {
  return document.getElementById(id);
}

function makeChipRow(container, values, current, onPick, labelFn = (v) => v) {
  container.innerHTML = '';
  for (const value of values) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (value === current ? ' active' : '');
    b.textContent = labelFn(value);
    b.dataset.value = value;
    b.addEventListener('click', () => onPick(value));
    container.appendChild(b);
  }
}

function setActiveChip(container, value) {
  for (const chip of container.querySelectorAll('.chip')) {
    chip.classList.toggle('active', chip.dataset.value === String(value));
  }
}

export function createUI(cfg, { onChange, onPreset, onRandom, onReset, onShare, onPanelToggle, onViewer }) {
  const shapeChips = el('shape-chips');
  const lightChips = el('lightmode-chips');
  const sceneChips = el('scene-chips');
  const particleChips = el('particle-chips');
  const musicChips = el('music-chips');
  const topperChips = el('topper-chips');
  const treeColors = el('tree-colors');
  const ornamentStyles = el('ornament-style-chips');
  const ornamentPalettes = el('ornament-palettes');
  const height = el('slider-height');
  const snow = el('slider-snow');
  const count = el('slider-count');
  const glow = el('slider-glow');
  const ornaments = el('slider-ornaments');
  const outHeight = el('out-height');
  const outSnow = el('out-snow');
  const outCount = el('out-count');
  const outGlow = el('out-glow');
  const outOrnaments = el('out-ornaments');
  const musicUrl = el('music-url');
  const musicNote = el('music-source-note');

  const update = (patch) => {
    Object.assign(cfg, patch);
    sync();
    onChange(patch);
  };

  const chipLabel = (group, value) => t(`${group}.${value}`);

  function renderChips() {
    makeChipRow(shapeChips, SHAPES, cfg.shape, (v) => update({ shape: v }), (v) => chipLabel('shape', v));
    makeChipRow(lightChips, LIGHT_MODES, cfg.lightMode, (v) => update({ lightMode: v }), (v) => chipLabel('lightMode', v));
    makeChipRow(sceneChips, SCENES, cfg.scene, (v) => update({ scene: v }), (v) => chipLabel('scene', v));
    makeChipRow(particleChips, PARTICLES, cfg.particles, (v) => update({ particles: v }), (v) => chipLabel('particles', v));
    makeChipRow(musicChips, MUSIC, cfg.music, (v) => update({ music: v }), (v) => chipLabel('music', v));
    makeChipRow(ornamentStyles, ORNAMENT_STYLES, cfg.ornamentStyle, (v) => update({ ornamentStyle: v }), (v) => chipLabel('ornamentStyle', v));
    makeChipRow(topperChips, TOPPERS, cfg.topper, (v) => update({ topper: v }), (v) => chipLabel('topper', v));
  }

  function renderSwatches() {
    treeColors.innerHTML = '';
    for (const color of TREE_COLORS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.style.background = color;
      b.dataset.color = color;
      b.title = color;
      b.addEventListener('click', () => update({ treeColor: color }));
      treeColors.appendChild(b);
    }

    ornamentPalettes.innerHTML = '';
    for (const name of ORNAMENT_PALETTE_NAMES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      const stops = ORNAMENT_PALETTE_COLORS[name] || ['#fff'];
      b.style.background = stops.length > 1
        ? `conic-gradient(${stops.concat(stops[0]).map((c, i) => `${c} ${(i / stops.length) * 100}%`).join(', ')})`
        : stops[0];
      b.dataset.palette = name;
      b.title = name;
      b.addEventListener('click', () => update({ ornamentPalette: name }));
      ornamentPalettes.appendChild(b);
    }
  }

  function sync() {
    setActiveChip(shapeChips, cfg.shape);
    setActiveChip(lightChips, cfg.lightMode);
    setActiveChip(sceneChips, cfg.scene);
    setActiveChip(particleChips, cfg.particles);
    setActiveChip(musicChips, cfg.music);
    setActiveChip(ornamentStyles, cfg.ornamentStyle);
    setActiveChip(topperChips, cfg.topper);
    for (const s of treeColors.querySelectorAll('.swatch')) {
      s.classList.toggle('active', s.dataset.color.toLowerCase() === cfg.treeColor.toLowerCase());
    }
    for (const s of ornamentPalettes.querySelectorAll('.swatch')) {
      s.classList.toggle('active', s.dataset.palette === cfg.ornamentPalette);
    }
    height.value = cfg.height;
    snow.value = cfg.snow;
    count.value = cfg.lightCount;
    glow.value = cfg.glow;
    ornaments.value = cfg.ornaments;
    outHeight.textContent = cfg.height.toFixed(2) + '×';
    outSnow.textContent = Math.round(cfg.snow * 100) + '%';
    outCount.textContent = Math.round(cfg.lightCount);
    outGlow.textContent = Math.round(cfg.glow * 100) + '%';
    outOrnaments.textContent = Math.round(cfg.ornaments);
    musicUrl.value = cfg.musicUrl || '';
    musicNote.textContent = cfg.musicUrl
      ? t(cfg.music === 'on' ? 'music.customOn' : 'music.customOff')
      : t('music.builtin');
    musicNote.title = cfg.musicUrl || '';
    for (const p of document.querySelectorAll('.preset')) {
      const preset = PRESETS[p.dataset.preset];
      p.classList.toggle('active', preset && Object.keys(preset).every((k) => String(preset[k]) === String(cfg[k])));
    }
  }

  const applyMusicUrl = () => {
    const raw = musicUrl.value.trim();
    if (raw) {
      try {
        const url = new URL(raw);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('scheme');
      } catch {
        toast(t('toast.invalidMusic'));
        return;
      }
    }
    // Picking a link while music is off also turns it on: this happens in a
    // click, so the browser allows playback right away.
    if (raw && cfg.music !== 'on') update({ music: 'on', musicUrl: raw });
    else update({ musicUrl: raw });
  };
  musicUrl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyMusicUrl();
    }
  });
  el('btn-music-url').addEventListener('click', applyMusicUrl);
  el('btn-music-clear').addEventListener('click', () => {
    musicUrl.value = '';
    update({ musicUrl: '' });
  });

  height.addEventListener('input', () => update({ height: Number(height.value) }));
  snow.addEventListener('input', () => update({ snow: Number(snow.value) }));
  count.addEventListener('input', () => update({ lightCount: Number(count.value) }));
  glow.addEventListener('input', () => update({ glow: Number(glow.value) }));
  ornaments.addEventListener('input', () => update({ ornaments: Number(ornaments.value) }));

  for (const p of document.querySelectorAll('.preset')) {
    p.addEventListener('click', () => onPreset(p.dataset.preset));
  }
  el('btn-random').addEventListener('click', onRandom);
  el('btn-reset').addEventListener('click', onReset);
  el('btn-share').addEventListener('click', onShare);
  el('btn-panel-toggle').addEventListener('click', onPanelToggle);
  el('btn-mobile-panel').addEventListener('click', onPanelToggle);
  el('btn-viewer').addEventListener('click', () => onViewer(true));
  el('btn-viewer-exit').addEventListener('click', () => onViewer(false));
  el('btn-lang').addEventListener('click', () => setLang(getLang() === 'en' ? 'zh' : 'en'));

  function relabel() {
    applyStaticTranslations();
    renderChips();
    sync();
  }
  onLangChange(relabel);

  applyStaticTranslations();
  renderChips();
  renderSwatches();
  sync();
  return { sync, relabel };
}

export function toast(message, ms = 2600) {
  const node = el('toast');
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove('show'), ms);
}

export function hideLoader() {
  const loader = el('loader');
  loader.classList.add('hide');
  setTimeout(() => loader.remove(), 700);
}
