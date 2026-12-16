// Tiny i18n layer. Language is remembered in localStorage; the tree config
// itself is language-independent, so shared links stay the same.

const STORAGE_KEY = 'xmas-lang';

const dict = {
  en: {
    'brand.title': 'Christmas Tree Studio',
    'brand.subtitle': 'Design it · Light it · Share it',
    'lang.switch': 'Switch language',
    'lang.button': '中文',
    'share.title': 'Copy a link that carries your whole tree',
    'share.button': 'Share my tree',
    'panel.toggle': 'Toggle the designer panel',
    'panel.open': 'Customize',
    'viewer.enter': 'Enter viewing mode',
    'viewer.exit': 'Exit viewing mode (Esc)',
    'viewer.exitHint': 'Esc · Exit viewing',
    'viewer.exitHintTouch': 'Exit viewing',
    'panel.tree': 'Tree',
    'panel.shape': 'Shape',
    'panel.treeColor': 'Tree color',
    'panel.height': 'Height',
    'panel.snow': 'Snow',
    'panel.lights': 'Lights',
    'panel.lightMode': 'Color mode',
    'panel.lightCount': 'Light count',
    'panel.glow': 'Glow',
    'panel.ornaments': 'Ornaments',
    'panel.ornamentCount': 'Ornaments',
    'panel.ornamentStyle': 'Ornament style',
    'panel.ornamentPalette': 'Ornament palette',
    'panel.topper': 'Topper',
    'panel.atmosphere': 'Atmosphere',
    'panel.scene': 'Scene',
    'panel.falling': 'Falling',
    'panel.music': 'Music',
    'panel.random': 'Surprise me',
    'panel.reset': 'Reset',
    'music.placeholder': 'Paste an audio link (mp3, m4a, ogg…)',
    'music.use': 'Use link',
    'music.clear': 'Back to the built-in carol',
    'music.builtin': 'Built-in carol',
    'music.customOn': 'Custom audio link · on',
    'music.customOff': 'Custom audio link · off',
    'hint': 'Drag to orbit · Scroll to zoom',
    'hint.touch': 'Drag to orbit · Pinch to zoom',
    'loader': 'Growing your tree…',
    'shape.classic': 'Classic',
    'shape.slim': 'Slim',
    'shape.wide': 'Full',
    'lightMode.rainbow': 'Rainbow',
    'lightMode.warm': 'Warm',
    'lightMode.cool': 'Ice',
    'lightMode.candy': 'Candy',
    'lightMode.gold': 'Gold',
    'lightMode.sparkle': 'Twinkle',
    'scene.midnight': 'Midnight',
    'scene.aurora': 'Aurora',
    'scene.sunset': 'Sunset',
    'scene.candy': 'Candyland',
    'particles.snow': 'Snow',
    'particles.stars': 'Fireflies',
    'particles.none': 'None',
    'music.on': 'On',
    'music.off': 'Off',
    'ornamentStyle.mix': 'Mixed',
    'ornamentStyle.bauble': 'Bauble',
    'ornamentStyle.bell': 'Bell',
    'ornamentStyle.cane': 'Candy Cane',
    'ornamentStyle.flake': 'Snowflake',
    'ornamentStyle.gift': 'Gift',
    'topper.star': 'Star',
    'topper.none': 'None',
    'topper.angel': 'Angel',
    'topper.ball': 'Bauble',
    'preset.classic': 'Classic',
    'preset.sakura': 'Sakura Dream',
    'preset.neon': 'Neon Rave',
    'preset.winter': 'Silent Night',
    'preset.gold': 'Golden Hour',
    'toast.preset': 'Loaded the “{name}” look',
    'toast.random': 'A brand-new tree appeared',
    'toast.reset': 'Back to the classic tree',
    'toast.musicError': 'Cannot play that audio link (blocked, missing, or unsupported format)',
    'toast.musicTap': 'Tap anywhere to allow music playback',
    'toast.mixedContent': 'That link is http:// and may be blocked on an https page',
    'toast.linkCopied': 'Link copied! Your whole tree travels with it',
    'toast.linkInBar': 'Link is in the address bar — copy it to share',
    'toast.shareFailed': 'Could not build the share link',
    'toast.shareNeedsPurchase': 'Buy this work in Yipa before sharing your tree',
    'toast.shareNeedsYipa': 'Open this work from Yipa to verify your purchase before sharing',
    'toast.shareCheckFailed': 'Could not confirm your purchase right now. Try again',
    'toast.appError': 'Something went wrong while growing the tree',
    'toast.invalidMusic': 'Please paste an http(s) audio link',
  },
  zh: {
    'brand.title': '圣诞树工作室',
    'brand.subtitle': '设计 · 点亮 · 分享',
    'lang.switch': '切换语言',
    'lang.button': 'EN',
    'share.title': '复制一个包含整棵树配置的链接',
    'share.button': '分享我的树',
    'panel.toggle': '展开或收起设计面板',
    'panel.open': '自定义造型',
    'viewer.enter': '进入观赏模式',
    'viewer.exit': '退出观赏模式',
    'viewer.exitHint': 'Esc · 退出观赏',
    'viewer.exitHintTouch': '退出观赏',
    'panel.tree': '圣诞树',
    'panel.shape': '树形',
    'panel.treeColor': '树体颜色',
    'panel.height': '高度',
    'panel.snow': '积雪',
    'panel.lights': '彩灯',
    'panel.lightMode': '灯光配色',
    'panel.lightCount': '灯的数量',
    'panel.glow': '辉光',
    'panel.ornaments': '挂饰',
    'panel.ornamentCount': '挂饰数量',
    'panel.ornamentStyle': '挂饰造型',
    'panel.ornamentPalette': '挂饰配色',
    'panel.topper': '树顶',
    'panel.atmosphere': '氛围',
    'panel.scene': '场景',
    'panel.falling': '飘落物',
    'panel.music': '音乐',
    'panel.random': '随机一棵',
    'panel.reset': '重置',
    'music.placeholder': '粘贴音频链接（mp3、m4a、ogg…）',
    'music.use': '使用链接',
    'music.clear': '回到内置圣诞小曲',
    'music.builtin': '内置圣诞小曲',
    'music.customOn': '自定义音频链接 · 开',
    'music.customOff': '自定义音频链接 · 关',
    'hint': '拖动旋转 · 滚轮缩放',
    'hint.touch': '单指拖动旋转 · 双指缩放',
    'loader': '正在种树…',
    'shape.classic': '经典',
    'shape.slim': '纤细',
    'shape.wide': '丰满',
    'lightMode.rainbow': '彩虹',
    'lightMode.warm': '暖黄',
    'lightMode.cool': '冰蓝',
    'lightMode.candy': '糖果',
    'lightMode.gold': '金色',
    'lightMode.sparkle': '闪烁',
    'scene.midnight': '午夜',
    'scene.aurora': '极光',
    'scene.sunset': '黄昏',
    'scene.candy': '糖果乐园',
    'particles.snow': '飘雪',
    'particles.stars': '萤火',
    'particles.none': '无',
    'music.on': '开',
    'music.off': '关',
    'ornamentStyle.mix': '混合',
    'ornamentStyle.bauble': '彩球',
    'ornamentStyle.bell': '铃铛',
    'ornamentStyle.cane': '拐杖糖',
    'ornamentStyle.flake': '雪花',
    'ornamentStyle.gift': '礼盒',
    'topper.star': '星星',
    'topper.none': '无',
    'topper.angel': '天使',
    'topper.ball': '彩球',
    'preset.classic': '经典',
    'preset.sakura': '樱花梦',
    'preset.neon': '霓虹派对',
    'preset.winter': '平安夜',
    'preset.gold': '金色时刻',
    'toast.preset': '已加载「{name}」造型',
    'toast.random': '长出了一棵全新的树',
    'toast.reset': '回到经典圣诞树',
    'toast.musicError': '无法播放该音频链接（被拦截、文件不存在或格式不支持）',
    'toast.musicTap': '点击页面任意处即可播放音乐',
    'toast.mixedContent': '该链接是 http://，在 https 页面可能被浏览器拦截',
    'toast.linkCopied': '链接已复制！整棵树都会跟着它走',
    'toast.linkInBar': '链接已在地址栏，复制即可分享',
    'toast.shareFailed': '无法生成分享链接',
    'toast.shareNeedsPurchase': '需要在 Yipa 购买本作品后才能分享你的树',
    'toast.shareNeedsYipa': '请从 Yipa 打开本作品，验证购买后再分享',
    'toast.shareCheckFailed': '暂时无法确认购买状态，请稍后再试',
    'toast.appError': '种树时出了点问题',
    'toast.invalidMusic': '请粘贴 http(s) 开头的音频链接',
  },
};

function detect() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    /* storage may be unavailable */
  }
  return typeof navigator !== 'undefined' && /^zh/i.test(navigator.language || '') ? 'zh' : 'en';
}

let lang = detect();
const listeners = new Set();

export const getLang = () => lang;

export function setLang(next) {
  if (next !== 'en' && next !== 'zh') return;
  if (next === lang) return;
  lang = next;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* ignore */
  }
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  for (const fn of listeners) fn(lang);
}

export function onLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function t(key, vars) {
  const text = dict[lang][key] ?? dict.en[key] ?? key;
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name) => (vars[name] !== undefined ? vars[name] : match));
}

// Fill every element tag that asks for a translation.
export function applyStaticTranslations(root = document) {
  for (const node of root.querySelectorAll('[data-i18n]')) {
    node.textContent = t(node.dataset.i18n);
  }
  for (const node of root.querySelectorAll('[data-i18n-ph]')) {
    node.placeholder = t(node.dataset.i18nPh);
  }
  for (const node of root.querySelectorAll('[data-i18n-title]')) {
    node.title = t(node.dataset.i18nTitle);
  }
  for (const node of root.querySelectorAll('[data-i18n-aria]')) {
    node.setAttribute('aria-label', t(node.dataset.i18nAria));
  }
  document.title = t('brand.title');
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
}
