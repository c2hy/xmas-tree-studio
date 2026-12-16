import './ui/base.css';
import './ui/layout.css';
import './ui/panel.css';
import './ui/overlays.css';
import { Scene, SCENE_PALETTES } from './scene.js';
import { Tree } from './tree.js';
import { Particles } from './particles.js';
import { Music } from './audio.js';
import { DEFAULT_CONFIG, PRESETS, normalizeConfig, randomConfig } from './config.js';
import { buildShareUrl, readConfigFromLocation } from './share.js';
import { createUI, toast, hideLoader } from './ui.js';
import { t } from './i18n.js';
import { initYipa, checkPurchase } from './yipa.js';

// Read and redeem Yipa's one-time handoff code before the address bar can be
// copied into a share link.
initYipa();

const canvas = document.getElementById('scene');
const app = new Scene(canvas);
const panelEl = document.getElementById('panel');
const compactQuery = window.matchMedia('(max-width: 720px), (orientation: landscape) and (max-height: 520px)');
const landscapeQuery = window.matchMedia('(orientation: landscape) and (max-height: 520px)');

// The designer panel is a bottom sheet on phones (closed at first so the tree
// gets the whole screen) and a side panel on larger screens.
if (compactQuery.matches) {
  panelEl.classList.add('collapsed');
  panelEl.inert = true;
  document.getElementById('btn-panel-toggle').setAttribute('aria-expanded', 'false');
} else {
  document.body.classList.add('panel-open');
  document.getElementById('btn-panel-toggle').setAttribute('aria-expanded', 'true');
}

function isPanelOpen() {
  return !panelEl.classList.contains('collapsed');
}

function setPanelOpen(open) {
  panelEl.classList.toggle('collapsed', !open);
  panelEl.inert = !open;
  document.body.classList.toggle('panel-open', open);
  document.getElementById('btn-panel-toggle').setAttribute('aria-expanded', String(open));
  updateFraming();
}

// Tell the scene how much of the screen overlays cover, so the tree is framed
// in the free area instead of hiding behind the open sheet.
function updateFraming() {
  const inViewer = document.body.classList.contains('viewer');
  if (!compactQuery.matches || inViewer) {
    app.setOverlayInsets({ top: 0, bottom: 0, left: 0, right: 0 });
    return;
  }
  const topbarBottom = Math.max(0, document.getElementById('topbar').getBoundingClientRect().bottom);
  if (landscapeQuery.matches) {
    // Landscape phones are short: keep the tree clear of the topbar and, when
    // the panel is closed, the preset strip across the top.
    const strip = document.getElementById('preset-strip');
    const top = (isPanelOpen() ? topbarBottom : Math.max(topbarBottom, strip.getBoundingClientRect().bottom)) + 4;
    const right = isPanelOpen() ? panelEl.offsetWidth + 10 : 0;
    app.setOverlayInsets({ top, bottom: 4, left: 0, right });
    return;
  }
  if (!isPanelOpen()) {
    app.setOverlayInsets({ top: 0, bottom: 0, left: 0, right: 0 });
    return;
  }
  app.setOverlayInsets({
    top: topbarBottom + 6,
    bottom: panelEl.offsetHeight + 4,
    left: 0,
    right: 0,
  });
}

window.addEventListener('resize', updateFraming);
window.addEventListener('orientationchange', () => setTimeout(updateFraming, 120));
compactQuery.addEventListener('change', (e) => setPanelOpen(!e.matches));

// Swipe the grab handle down to dismiss the mobile sheet.
{
  const grab = panelEl.querySelector('.panel-grab');
  let startY = null;
  let delta = 0;
  let dragging = false;
  grab?.addEventListener('pointerdown', (e) => {
    if (!compactQuery.matches || landscapeQuery.matches || !isPanelOpen()) return;
    startY = e.clientY;
    delta = 0;
    dragging = true;
    grab.setPointerCapture?.(e.pointerId);
    panelEl.style.transition = 'none';
  });
  grab?.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    delta = Math.max(0, e.clientY - startY);
    panelEl.style.transform = `translateY(${delta}px)`;
    panelEl.style.opacity = String(Math.max(0.35, 1 - delta / 320));
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    panelEl.style.transition = '';
    panelEl.style.transform = '';
    panelEl.style.opacity = '';
    if (delta > Math.min(96, panelEl.offsetHeight * 0.24)) setPanelOpen(false);
  };
  grab?.addEventListener('pointerup', endDrag);
  grab?.addEventListener('pointercancel', endDrag);
}

const music = new Music();
music.onError = () => toast(t('toast.musicError'));
let particles = null;
let tree = null;
let wantsMusic = false;

// Start from a shared link when there is one, otherwise the default tree.
let config = normalizeConfig(DEFAULT_CONFIG);

async function init() {
  const shared = await readConfigFromLocation();
  if (shared) {
    config = normalizeConfig(shared);
    if (shared.music === 'on' || shared.music === 'off') config.music = shared.music;
  } else {
    config = normalizeConfig({ ...DEFAULT_CONFIG, music: 'off' });
  }

  particles = new Particles(app.scene, config.particles);
  app.onFrame = (dt, time) => particles.update(dt, time);
  rebuildTree();
  applyTheme();
  applyMusic();

  ui = createUI(config, {
    onChange: (patch) => handleChange(patch),
    onPreset: (name) => {
      const preset = PRESETS[name];
      if (!preset) return;
      Object.assign(config, preset);
      ui.sync();
      rebuildTree();
      applyTheme();
      applyMusic();
      scheduleHashUpdate();
      toast(t('toast.preset', { name: t(`preset.${name}`) }));
    },
    onRandom: () => {
      Object.assign(config, normalizeConfig({ ...randomConfig(), music: config.music, musicUrl: config.musicUrl }));
      ui.sync();
      rebuildTree();
      applyTheme();
      scheduleHashUpdate();
      toast(t('toast.random'));
    },
    onReset: () => {
      Object.assign(config, normalizeConfig(DEFAULT_CONFIG));
      ui.sync();
      rebuildTree();
      applyTheme();
      applyMusic();
      scheduleHashUpdate();
      toast(t('toast.reset'));
    },
    onShare: share,
    onViewer: setViewer,
    onPanelToggle: () => setPanelOpen(!isPanelOpen()),
  });

  updateFraming();
  hideLoader();
}

let ui = null;

function handleChange(patch) {
  const structural = ['shape', 'treeColor', 'height', 'lightMode', 'lightCount', 'ornaments', 'ornamentStyle', 'ornamentPalette', 'topper'];
  const needsRebuild = Object.keys(patch).some((k) => structural.includes(k));
  if (patch.scene !== undefined) applyTheme();
  if (patch.particles !== undefined) particles.setKind(patch.particles);
  if (patch.music === 'on') wantsMusic = true;
  if (patch.music !== undefined || patch.musicUrl !== undefined) applyMusic();
  if (needsRebuild) rebuildTree();
  if (patch.snow !== undefined) tree?.setSnow(patch.snow);
  if (patch.glow !== undefined) {
    tree?.setGlow(patch.glow);
    app.setBloom(0.06 + patch.glow * 0.14);
  }
  scheduleHashUpdate();
}

// Keep the address bar in step with the tree, so copying it always shares
// the current configuration.
let hashTimer = null;
function scheduleHashUpdate() {
  clearTimeout(hashTimer);
  hashTimer = setTimeout(async () => {
    try {
      history.replaceState(null, '', await buildShareUrl(config));
    } catch {
      /* sharing is a nicety; never break the designer over it */
    }
  }, 400);
}

function rebuildTree() {
  app.clearTree();
  tree = new Tree(config);
  app.treeGroup.add(tree.group);
  app.tree = tree;
  tree.setGlow(config.glow);
  app.setBloom(0.06 + config.glow * 0.14);
}

function applyTheme() {
  const p = SCENE_PALETTES[config.scene] || SCENE_PALETTES.midnight;
  const u = app.skyShader.uniforms;
  u.top.value.set(p.top);
  u.mid.value.set(p.mid);
  u.bottom.value.set(p.bottom);
  u.horizon.value.set(p.horizon || p.mid);
  app.scene.fog.color.set(p.fog);
  app.ground.material.color.set(p.ground);
  app.starMat.uniforms.uColor.value.set(p.moon);
  app.moon.material.color.set(config.scene === 'sunset' ? 0xffb27a : 0xffffff);
  app.setAtmosphere(config.scene);
}

function applyMusic() {
  const previousUrl = music.url;
  music.setUrl(config.musicUrl || '');
  if (music.url && music.url !== previousUrl && location.protocol === 'https:' && music.url.startsWith('http:')) {
    toast(t('toast.mixedContent'));
  }
  if (config.music === 'on') {
    music.start().then((ok) => {
      if (!ok) {
        armMusicGesture();
        if (wantsMusic) toast(t('toast.musicTap'));
      }
      wantsMusic = false;
    });
  } else {
    music.stop();
  }
}

// Browsers block autoplay until the visitor interacts with the page, so a
// shared link with music on waits quietly for the first click or key press.
function armMusicGesture() {
  if (armMusicGesture.armed) return;
  armMusicGesture.armed = true;
  const retry = async () => {
    window.removeEventListener('pointerdown', retry);
    window.removeEventListener('keydown', retry);
    armMusicGesture.armed = false;
    if (config.music !== 'on') return;
    const ok = await music.start();
    if (!ok) armMusicGesture();
  };
  window.addEventListener('pointerdown', retry, { once: true });
  window.addEventListener('keydown', retry, { once: true });
}

// Viewing mode: strip the interface away so the tree has the stage to itself.
// Fullscreen is best-effort (it needs a user gesture and may be refused in
// embeds); the mode itself works without it.
let viewer = false;
let viewerIdle = null;

function setViewer(on) {
  viewer = on;
  document.body.classList.toggle('viewer', on);
  updateFraming();
  app.controls.autoRotateSpeed = on ? 1.1 : 0.6;
  clearTimeout(viewerIdle);
  document.body.classList.remove('awake');
  if (on) {
    pokeViewer();
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  } else if (document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => {});
  }
}

// The exit pill fades away while the visitor just looks at the tree.
function pokeViewer() {
  if (!viewer) return;
  document.body.classList.add('awake');
  clearTimeout(viewerIdle);
  viewerIdle = setTimeout(() => document.body.classList.remove('awake'), 2600);
}

window.addEventListener('pointermove', pokeViewer);
window.addEventListener('pointerdown', pokeViewer);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && viewer) setViewer(false);
});
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && viewer) setViewer(false);
});

let sharing = false;

async function share() {
  if (sharing) return;
  sharing = true;
  const button = document.getElementById('btn-share');
  if (button) {
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
  }
  try {
    const purchase = await checkPurchase();
    if (purchase === 'unauthenticated') {
      toast(t('toast.shareNeedsYipa'), 4600);
      return;
    }
    if (purchase === 'not_purchased') {
      toast(t('toast.shareNeedsPurchase'), 4600);
      return;
    }
    if (purchase !== 'owned') {
      toast(t('toast.shareCheckFailed'), 4200);
      return;
    }
    const url = await buildShareUrl(config);
    history.replaceState(null, '', url);
    try {
      await navigator.clipboard.writeText(url);
      toast(t('toast.linkCopied'), 3200);
    } catch {
      toast(t('toast.linkInBar'), 3600);
    }
  } catch {
    toast(t('toast.shareFailed'));
  } finally {
    sharing = false;
    if (button) {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }
}

// Re-decode the link when the hash changes (e.g. pasted into the same tab).
window.addEventListener('hashchange', async () => {
  const shared = await readConfigFromLocation();
  if (!shared) return;
  Object.assign(config, normalizeConfig(shared));
  ui?.sync();
  rebuildTree();
  applyTheme();
  applyMusic();
});

init().catch((err) => {
  console.error(err);
  toast(t('toast.appError'));
  hideLoader();
});

// Handy for poking at the live scene from the dev-server console.
if (import.meta.env.DEV) {
  window.__xmas = { app, get config() { return config; }, get tree() { return tree; } };
}
