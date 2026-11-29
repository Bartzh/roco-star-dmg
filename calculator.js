// ============================================================
// DATA: 18 element types
// ============================================================
const ELEMENTS = {
  '普通': { name: '普通', emoji: '⚪', color: '#3f89b4' },
  '草':   { name: '草',   emoji: '🌿', color: '#4ebc73' },
  '火':   { name: '火',   emoji: '🔥', color: '#db5525' },
  '水':   { name: '水',   emoji: '🌊', color: '#6aa9fe' },
  '光':   { name: '光',   emoji: '✨', color: '#50c0ff' },
  '地':   { name: '地',   emoji: '⛰️', color: '#9a7e3f' },
  '冰':   { name: '冰',   emoji: '❄️', color: '#5faddd' },
  '龙':   { name: '龙',   emoji: '🐉', color: '#ed4962' },
  '电':   { name: '电',   emoji: '⚡', color: '#e7c506' },
  '毒':   { name: '毒',   emoji: '☠️', color: '#ba62e0' },
  '虫':   { name: '虫',   emoji: '🐛', color: '#9ece21' },
  '武':   { name: '武',   emoji: '🥊', color: '#ff9636' },
  '翼':   { name: '翼',   emoji: '🦅', color: '#3ec7ca' },
  '萌':   { name: '萌',   emoji: '🌸', color: '#fc7cac' },
  '幽':   { name: '幽',   emoji: '👻', color: '#9446ec' },
  '恶':   { name: '恶',   emoji: '😈', color: '#cf467a' },
  '机械': { name: '机械', emoji: '⚙️', color: '#40cba9' },
  '幻':   { name: '幻',   emoji: '🔮', color: '#9fa7f8' }
};
const FALLBACK_EL = { name: '无', name_en: 'None', emoji: '❔', color: '#666666' };

// i18n 入口（i18n.js 在 calculator.js 之前以 defer 加载）
const I18N = window.I18N || {
  locale: 'zh-CN',
  t: (key) => key,
  isEn: () => false,
  switchLocale: () => {},
  applyI18n: () => {}
};
const t = I18N.t;
const isEn = I18N.isEn;

// 自定义技能槽 sentinel index：表示"自定义技能槽"被选中。
// renderSkills 把自定义槽渲染为 data-idx="custom" 的最后一项；
// selectSpirit / applyQuestion 在 skillIdx 中用 -2 标记此槽。
const CUSTOM_SKILL_IDX = -2;

// elOf 的预计算查找表：把 rawName 直接映射到元素对象。
// 预填：每个 ELEMENTS key 的 "X" 和 "X系" 两种写法 + 3 个会回落到 FALLBACK_EL 的特殊输入。
// 存的是对象引用，augmentElementsWithTypes 后续追加的 iconUrl 也能透出。
const ELEMENT_BY_RAW = new Map();
(function buildElementAliasMap() {
  for (const key of Object.keys(ELEMENTS)) {
    ELEMENT_BY_RAW.set(key, ELEMENTS[key]);
    ELEMENT_BY_RAW.set(key + '系', ELEMENTS[key]);
  }
  ELEMENT_BY_RAW.set('无系别', FALLBACK_EL);
  ELEMENT_BY_RAW.set('空', FALLBACK_EL);
  ELEMENT_BY_RAW.set('', FALLBACK_EL);
})();

// Strip trailing 系 (e.g. "草系" -> "草")
function stripXi(name) {
  if (!name) return '';
  return name.endsWith('系') ? name.slice(0, -1) : name;
}
function elOf(rawName) {
  if (rawName == null) return FALLBACK_EL;
  return ELEMENT_BY_RAW.get(rawName) || FALLBACK_EL;
}

// ---- 显示层 helper：数据键 / 中文名保持原样，只切换展示文案 ----
function displayName(item) {
  if (!item) return '';
  return isEn() ? (item.name_en || item.name || '') : (item.name || item.name_en || '');
}
function displayDesc(item) {
  if (!item) return '';
  return isEn() ? (item.desc_en || item.desc || '') : (item.desc || item.desc_en || '');
}
function displayEl(el) {
  if (!el) return displayEl(FALLBACK_EL);
  return isEn() ? (el.name_en || el.name) : (el.name || el.name_en);
}
function elLabel(rawName) {
  return displayEl(elOf(rawName));
}
function displayDamageClass(value) {
  if (value === '物攻') return t('badge.atk');
  if (value === '魔攻') return t('badge.matk');
  if (value === '自适应') return t('badge.auto');
  return value || '?';
}

// ============================================================
// DATA: Load from inline <script type="application/json"> if present,
// else fetch from the same directory (requires a local server).
// ============================================================
let SPRITES = {};
let SKILLS = {};
let TYPES = {};
let OTHERS = {};

// 预计算的 sprite 列表。filterSpirits 在每次按键/筛选时遍历。
// 一次性 Object.entries 即可避免每次按键都重新分配临时数组。
let SPRITES_ENTRIES = [];

async function loadData() {
  const inlineSprites = document.getElementById('sprites-data');
  if (inlineSprites) {
    // Built version: data was injected by build.py
    SPRITES = JSON.parse(inlineSprites.textContent);
    SKILLS  = JSON.parse(document.getElementById('skills-data').textContent);
    TYPES   = JSON.parse(document.getElementById('types-data').textContent);
    OTHERS  = JSON.parse(document.getElementById('others-data').textContent);
  } else {
    // Source version: fetch from the same directory
    const f = (p) => fetch(p).then(r => {
      if (!r.ok) throw new Error(p + ' -> HTTP ' + r.status);
      return r.json();
    });
    [SPRITES, SKILLS, TYPES, OTHERS] = await Promise.all([
      f('datas/final/sprites.json'),
      f('datas/final/skills.json'),
      f('datas/final/types.json'),
      f('datas/final/others.json')
    ]);
  }
  augmentElementsWithTypes();
  // 此时 SPRITES 已是最终值，预计算 entries 供 filterSpirits 复用。
  SPRITES_ENTRIES = Object.entries(SPRITES);
}

// Merge iconUrl from TYPES into ELEMENTS (so elOf(...).iconUrl works for skill-card overlays)
function augmentElementsWithTypes() {
  for (const key of Object.keys(TYPES || {})) {
    if (!ELEMENTS[key] || !TYPES[key]) continue;
    if (TYPES[key].iconUrl) ELEMENTS[key].iconUrl = TYPES[key].iconUrl;
    if (TYPES[key].name_en) ELEMENTS[key].name_en = TYPES[key].name_en;
  }
}

// Build skill arrays (ATTACK / DEFENSE category index)
const ATTACK_SKILLS = {};
const DEFENSE_SKILLS = {};
// 英文技能名 → 中文技能 id，供自定义技能槽输入使用。
const SKILL_ID_BY_NAME_EN = {};
function normalizeSkillInputName(name) {
  return (name || '').trim().replace(/\s+/g, ' ').toLowerCase();
}
function buildSkillIndices() {
  ATTACK_SKILLS && Object.keys(ATTACK_SKILLS).forEach(k => delete ATTACK_SKILLS[k]);
  DEFENSE_SKILLS && Object.keys(DEFENSE_SKILLS).forEach(k => delete DEFENSE_SKILLS[k]);
  Object.keys(SKILL_ID_BY_NAME_EN).forEach(k => delete SKILL_ID_BY_NAME_EN[k]);
  for (const [id, s] of Object.entries(SKILLS)) {
    if (s.category === '攻击') ATTACK_SKILLS[id] = s;
    else if (s.category === '防御') DEFENSE_SKILLS[id] = s;
    if (s.name_en) SKILL_ID_BY_NAME_EN[normalizeSkillInputName(s.name_en)] = id;
  }
}

// ============================================================
// STATE
// ============================================================
// Stat keys in display order
const STAT_KEYS = ['hp', 'atk', 'matk', 'def', 'mdef', 'spd'];
const MAX_IV = 3;
const IV_BONUS = 60;

// 等级：所有精灵默认按满级 60 级计算。会改变等级的是几个"升级类"特性：
//   - 恶龙的奢望：初始等级 +39（60 → 99），回合结束时 -10；
//   - 圣龙的心愿：己方每使用 1 次能耗为 3 的技能，入场前等级 +2；
//   - 圣龙的守护：战斗中每提升 1 级，物攻 +5%。
// 它们的等级都通过数值型手动 mod 输入保存
// （state.skillModInputs[side][技能名]）。等级无法用百分比 mod 表达，
// 必须透传给 getFinalStat 参与属性计算。
const DEFAULT_LEVEL = 60;
const LEVEL_MOD_KEY = '恶龙的奢望';
const LEVEL_MOD_DEFAULT = 99; // 恶龙的奢望：初始 60 + 39
const LEVEL_MIN = 1;
const LEVEL_MAX = 99;
// 所有会改变自身等级的 mod key（getLevel 只识别这些特性）。
const LEVEL_MOD_KEYS = new Set([LEVEL_MOD_KEY, '圣龙的心愿', '圣龙的守护']);

// Defaults: attacker = +SPD/-HP nature, IVs in [ATK, MATK, SPD]
//           defender = +HP/-ATK nature, IVs in [HP, DEF, MDEF]
const DEFAULT_NATURE = {
  attacker: { up: 'spd', down: 'hp' },
  defender: { up: 'hp',  down: 'atk' }
};
const DEFAULT_IVS = {
  attacker: ['atk', 'matk', 'spd'],
  defender: ['hp',  'def',  'mdef']
};

// ============================================================
// 按精灵 × side 维度的全部可调配置自动记忆（localStorage）。无 UI：
// 每次修改任一字段（性格 / 个体 / buff / 技能）后写入一条
// localStorage 记录；下次选中同一只精灵同一侧时整体回放。
// 同一只精灵在攻击方 / 防御方各存一份独立配置，互不干扰。
//
// 存储键格式 `spirit-config:v1:<id>:<side>`：每条 entry 一个 key，
// 读写都是 O(1)，不需要 parse 整个 store。
//
// 整条 entry 用 JSON 存：
//   {
//     nature:  { up: statKey|null, down: statKey|null },
//     ivs:     [statKey, ...],
//     buff:    { atk, matk, spd, power, combo }    // attacker
//            | { def, mdef, spd }                  // defender
//     skillId: string                              // 攻击 / 防御技能 id
//     skillModInputs: { skillKey: value, ... }     // 手动技能输入（如色散 toggle）
//   }
// JSON 表达清晰、**自然兼容旧版"只存 nature+ivs"的格式**：
// 解析时缺 buff / skillId 字段会自动用该侧默认值（buff 全 0、
// skillId=""）兜底。任何字段非法 → 整条视为无效，调用方走硬重置。
// ============================================================
const SPIRIT_CONFIG_KEY_PREFIX = 'roco-star-dmg:spirit-config:v1:';
const VALID_SIDES = new Set(['attacker', 'defender']);
const VALID_STAT_KEYS = new Set(['hp', 'atk', 'matk', 'def', 'mdef', 'spd']);

// power / combo 算作攻击方的"buff"（用户口径：和 atk/matk/spd 一起存）。
// 防御方只有物防 / 魔防 / 速度。返回新对象避免共享引用。
function _defaultBuff(side) {
  if (side === 'attacker') {
    return { atk: 0, matk: 0, spd: 0, power: 0, combo: 0 };
  }
  return { def: 0, mdef: 0, spd: 0 };
}

function _spiritConfigKey(id, side) {
  return SPIRIT_CONFIG_KEY_PREFIX + id + ':' + side;
}

// 序列化：entry = { nature, ivs, buff, skillId }
function _serializeSpiritConfig(entry) {
  // side 决定 buff 字段集合。entry.buff 缺字段时由 _defaultBuff 补全。
  // 这里拿不到 side —— 调用方 _saveSpiritConfig(id, side, entry) 已知 side，
  // 但 _serializeSpiritConfig 是纯函数；约定 entry.buff 已经按 side 构造好。
  return JSON.stringify({
    nature:  entry.nature || { up: null, down: null },
    ivs:     Array.isArray(entry.ivs) ? entry.ivs : [],
    buff:    entry.buff || {},
    skillId: typeof entry.skillId === 'string' ? entry.skillId : '',
    skillModInputs: (entry.skillModInputs && typeof entry.skillModInputs === 'object'
                     && !Array.isArray(entry.skillModInputs)) ? entry.skillModInputs : {},
  });
}

// 反序列化：任意字段非法 → 整条 null。
// 向后兼容：旧数据只有 {nature, ivs} —— 缺 buff → 用 _defaultBuff(side)
// 补全；缺 skillId → ''。加载时会把旧存档"自然升档"为新格式。
function _parseSpiritConfig(raw, side) {
  let entry;
  try {
    entry = JSON.parse(raw);
  } catch (_) {
    return null;
  }
  if (!entry || typeof entry !== 'object') return null;

  // nature
  const natureRaw = entry.nature;
  if (!natureRaw || typeof natureRaw !== 'object') return null;
  const up   = VALID_STAT_KEYS.has(natureRaw.up)   ? natureRaw.up   : null;
  const down = VALID_STAT_KEYS.has(natureRaw.down) ? natureRaw.down : null;
  if (up && up === down) return null;

  // ivs
  const ivsRaw = Array.isArray(entry.ivs) ? entry.ivs : null;
  if (!ivsRaw) return null;
  const ivs = [];
  for (const k of ivsRaw) {
    if (VALID_STAT_KEYS.has(k) && ivs.length < MAX_IV && !ivs.includes(k)) {
      ivs.push(k);
    }
  }

  // buff —— 旧数据无此字段 → 用该侧默认全 0 补全
  const buff = _defaultBuff(side);
  if (entry.buff && typeof entry.buff === 'object') {
    for (const k of Object.keys(buff)) {
      const v = entry.buff[k];
      if (typeof v === 'number' && Number.isFinite(v)) {
        buff[k] = v;
      }
    }
  }

  // skillId —— 旧数据无此字段 → 空串
  const skillId = typeof entry.skillId === 'string' ? entry.skillId : '';

  // skillModInputs —— 旧数据无此字段 → 空对象
  const skillModInputs = (entry.skillModInputs && typeof entry.skillModInputs === 'object'
                          && !Array.isArray(entry.skillModInputs))
    ? entry.skillModInputs
    : {};

  return {
    nature: { up, down },
    ivs,
    buff,
    skillId,
    skillModInputs,
  };
}

// 返回完整 entry（含 nature/ivs/buff/skillId/skillModInputs）；无存档或数据不合法时返回 null。
function loadSpiritConfig(id, side) {
  if (!id || !VALID_SIDES.has(side)) return null;
  let raw;
  try {
    raw = localStorage.getItem(_spiritConfigKey(id, side));
  } catch (_) {
    return null;
  }
  if (!raw) return null;
  return _parseSpiritConfig(raw, side);
}

// 本地存档发生变化时的通知钩子：网页版没有监听者（no-op）；
// Toy 构建由 toy-sync.js 注册，用于把变更延迟同步到 B站 云存档。
function _notifyLocalChange() {
  if (typeof window.__rocoLocalChanged === 'function') {
    window.__rocoLocalChanged();
  }
}

function _saveSpiritConfig(id, side, entry) {
  if (!id || !VALID_SIDES.has(side)) return;
  try {
    localStorage.setItem(_spiritConfigKey(id, side), _serializeSpiritConfig(entry));
    _notifyLocalChange();
  } catch (_) { /* 配额超限 / 存储被禁用 —— 静默忽略 */ }
}

// 把 state 当前 side 的全部可调配置打包写入 localStorage。
// 未选精灵时为 no-op。所有改 chip / 改技能 / 改性格 / 改个体
// 的入口都走这里，确保一条 entry 永远包含"该侧全部状态"。
// 自动记忆开关关闭时为 no-op（见 isMemoryEnabled）。
function saveSpiritConfig(side) {
  if (!isMemoryEnabled()) return;
  const id = state[side] && state[side].id;
  if (!id) return;
  if (side === 'attacker') {
    _saveSpiritConfig(id, 'attacker', {
      nature:  { up: state.attackerNature.up, down: state.attackerNature.down },
      ivs:     state.attackerIVs.slice(),
      buff:    {
        atk:   state.attackerBuff.atk,
        matk:  state.attackerBuff.matk,
        spd:   state.attackerSpeed,
        power: state.attackerPowerBoost,
        combo: state.attackerCombo,
      },
      skillId: state.attackSkill ? state.attackSkill.id : '',
      skillModInputs: { ...state.skillModInputs.attacker },
    });
  } else {
    _saveSpiritConfig(id, 'defender', {
      nature:  { up: state.defenderNature.up, down: state.defenderNature.down },
      ivs:     state.defenderIVs.slice(),
      buff:    {
        def:   state.defenderBuff.def,
        mdef:  state.defenderBuff.mdef,
        spd:   state.defenderSpeed,
      },
      skillId: state.defenseSkill ? state.defenseSkill.id : '',
      skillModInputs: { ...state.skillModInputs.defender },
    });
  }
}

// ============================================================
// "常见"精灵列表的持久化收藏（localStorage）。
// 用户可在精灵面板 label 右侧通过星标按钮为当前精灵添加 / 取消收藏，
// 收藏列表即"常见"列表——同时影响 picker 的"常见"筛选与挑战模式的
// "常见"精灵池。进入精灵选择器后，星标按钮过渡为"重置"按钮，可将
// 列表重置为 datas/final/others.json 中预定义的默认列表。
//
// 存储键 `roco-star-dmg:favorites:v1:<side>`：每侧一条 JSON 数组，
// 元素为精灵 id（即 SPRITES 的 key）。无存档或数据不合法时回退到
// OTHERS.common_attackers / common_defenders 默认列表。
// ============================================================
const FAVORITES_KEY_PREFIX = 'roco-star-dmg:favorites:v1:';
// 缓存：null = 尚未加载；string[] = 已加载（可能为空数组）
let _favoritesCache = { attacker: null, defender: null };

function _defaultCommonList(side) {
  return (side === 'attacker' ? OTHERS.common_attackers : OTHERS.common_defenders) || [];
}

// 懒加载：首次访问时从 localStorage 读取，损坏 / 无存档时回退默认列表。
// 过滤掉已不存在的精灵 id，避免数据更新后残留幽灵条目。
function _loadFavorites(side) {
  if (_favoritesCache[side] !== null) return _favoritesCache[side];
  let list = null;
  try {
    const raw = localStorage.getItem(FAVORITES_KEY_PREFIX + side);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        list = arr.filter(id => SPRITES[id]);
      }
    }
  } catch (_) { /* 数据损坏 → 走默认 */ }
  _favoritesCache[side] = list || _defaultCommonList(side).slice();
  return _favoritesCache[side];
}

function _saveFavorites(side) {
  try {
    localStorage.setItem(FAVORITES_KEY_PREFIX + side, JSON.stringify(_favoritesCache[side]));
    _notifyLocalChange();
  } catch (_) { /* 配额超限 / 存储被禁用 —— 静默忽略 */ }
}

// 返回当前"常见"精灵 id 列表（读写统一入口）。filterSpirits 与
// buildSpiritRng 都走这里，保证筛选与挑战池用同一份数据。
function getCommonSpirits(side) {
  return _loadFavorites(side);
}

function isFavorite(side, id) {
  if (!id) return false;
  return _loadFavorites(side).indexOf(id) >= 0;
}

// 切换当前选中精灵的收藏状态，刷新星标按钮外观。
function toggleFavorite(side) {
  const spirit = state[side];
  if (!spirit) return;
  const list = _loadFavorites(side);
  const idx = list.indexOf(spirit.id);
  if (idx >= 0) list.splice(idx, 1);
  else list.push(spirit.id);
  _saveFavorites(side);
  _refreshFavoriteBtn(side);
}

// 重置该侧"常见"列表为 others.json 中的预定义列表，刷新 picker grid。
// 先弹确认窗，用户确认后才执行重置。
function resetFavorites(side) {
  const sideText = t(side === 'attacker' ? 'side.attacker' : 'side.defender');
  showConfirmDialog(
    t('confirm.resetFavorites.title'),
    t('confirm.resetFavorites.body', { side: sideText }),
    () => {
      _favoritesCache[side] = _defaultCommonList(side).slice();
      _saveFavorites(side);
      refreshPickerGrid(side);
      // 视觉反馈：重置按钮短暂脉动
      const btn = document.querySelector(`.label-action.reset-btn[data-side="${side}"]`);
      if (btn) {
        btn.classList.remove('pulse');
        void btn.offsetWidth;   // 强制 reflow 以重启动画
        btn.classList.add('pulse');
        setTimeout(() => btn.classList.remove('pulse'), 500);
      }
    }
  );
}

// ============================================================
// 用户设置（localStorage）：自动记忆开关。
// 键 `roco-star-dmg:settings:v1`，存一个 JSON 对象。
// 缺省（无存档或解析失败）时各开关回到默认值，保证首次访问行为不变。
// ============================================================
const SETTINGS_KEY = 'roco-star-dmg:settings:v1';
const _DEFAULT_SETTINGS = { memoryEnabled: true };
let _settingsCache = null;

function _loadSettings() {
  if (_settingsCache !== null) return _settingsCache;
  let s = null;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const obj = JSON.parse(raw);
      if (obj && typeof obj === 'object') s = obj;
    }
  } catch (_) { /* 损坏 → 走默认 */ }
  _settingsCache = Object.assign({}, _DEFAULT_SETTINGS, s || {});
  return _settingsCache;
}

function _saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(_settingsCache));
    _notifyLocalChange();
  } catch (_) { /* 静默 */ }
}

function isMemoryEnabled() {
  return _loadSettings().memoryEnabled === true;
}

function setMemoryEnabled(enabled) {
  _loadSettings().memoryEnabled = !!enabled;
  _saveSettings();
}

// ============================================================
// 数据管理：导出 / 导入 / 删除（记忆 & 收藏）。
// ------------------------------------------------------------
// 导出：收集所有 `roco-star-dmg:` 前缀的 localStorage 数据，
//   打包为结构化 JSON 文件下载。JSON 含 version / exportedAt 元信息，
//   favorites 与 spiritConfigs 分组，便于版本兼容与人工阅读。
// 导入：上传 JSON 文件 → 校验 → 覆盖写入 localStorage → 刷新页面。
//   导入为"替换"语义：先清除现有记忆与收藏，再写入文件内容。
// 删除记忆：清除所有 spirit-config 键。
// 删除收藏：清除 favorites 键（与 resetFavorites 等价，但双侧同时清除）。
// ============================================================

// 收集 localStorage 中各类 roco-star-dmg: 键，分类返回。
function _collectStorageKeys() {
  const spiritConfigs = [];
  const favorites = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (key.startsWith(SPIRIT_CONFIG_KEY_PREFIX)) spiritConfigs.push(key);
      else if (key.startsWith(FAVORITES_KEY_PREFIX)) favorites.push(key);
    }
  } catch (_) { /* localStorage 被禁用 */ }
  return { spiritConfigs, favorites };
}

// 清除所有记忆配置键。
function _clearAllSpiritConfigs() {
  for (const key of _collectStorageKeys().spiritConfigs) {
    try { localStorage.removeItem(key); } catch (_) {}
  }
  _notifyLocalChange();
}

// 清除两侧收藏键并重置缓存（回退默认列表）。
function _clearAllFavorites() {
  for (const side of VALID_SIDES) {
    try { localStorage.removeItem(FAVORITES_KEY_PREFIX + side); } catch (_) {}
    _favoritesCache[side] = null;   // 强制下次读取时回退默认
  }
  _notifyLocalChange();
}

// 导出全部数据为结构化 JSON 并触发下载。
function exportData() {
  const data = {
    version: 1,
    exportedAt: new Date().toISOString(),
    favorites: {
      attacker: _loadFavorites('attacker').slice(),
      defender: _loadFavorites('defender').slice(),
    },
    spiritConfigs: {},
  };
  // 收集所有记忆配置（每条已存为 JSON 字符串，parse 后纳入）
  for (const key of _collectStorageKeys().spiritConfigs) {
    const suffix = key.slice(SPIRIT_CONFIG_KEY_PREFIX.length);
    try {
      data.spiritConfigs[suffix] = JSON.parse(localStorage.getItem(key));
    } catch (_) { /* 跳过损坏数据 */ }
  }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `roco-star-dmg-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// 删除全部记忆配置（带二次确认）。
function clearAllMemory() {
  showConfirmDialog(
    t('confirm.clearMemory.title'),
    t('confirm.clearMemory.body'),
    () => {
      _clearAllSpiritConfigs();
    }
  );
}

// 删除全部收藏（带二次确认；等价于双侧重置收藏）。
function clearAllFavorites() {
  showConfirmDialog(
    t('confirm.clearFav.title'),
    t('confirm.clearFav.body'),
    () => {
      _clearAllFavorites();
      refreshPickerGrid('attacker');
      refreshPickerGrid('defender');
      _refreshFavoriteBtn('attacker');
      _refreshFavoriteBtn('defender');
    }
  );
}

// 导入 JSON 文件：校验 → 确认 → 覆盖写入 → 刷新页面。
function importData(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    let data;
    try {
      data = JSON.parse(e.target.result);
    } catch (_) {
      showConfirmDialog(t('import.error.title'), `<div style="line-height:1.7">${t('import.error.json')}</div>`, null);
      return;
    }
    if (!data || typeof data !== 'object' || data.version !== 1) {
      showConfirmDialog(t('import.error.title'), `<div style="line-height:1.7">${t('import.error.format')}</div>`, null);
      return;
    }
    const hasFavorites = data.favorites && typeof data.favorites === 'object';
    const hasConfigs = data.spiritConfigs && typeof data.spiritConfigs === 'object';
    if (!hasFavorites && !hasConfigs) {
      showConfirmDialog(t('import.error.title'), `<div style="line-height:1.7">${t('import.error.empty')}</div>`, null);
      return;
    }
    const favCount = hasFavorites
      ? (Array.isArray(data.favorites.attacker) ? data.favorites.attacker.length : 0)
        + (Array.isArray(data.favorites.defender) ? data.favorites.defender.length : 0)
      : 0;
    const cfgCount = hasConfigs ? Object.keys(data.spiritConfigs).length : 0;
    showConfirmDialog(
      t('import.confirm.title'),
      `<div style="line-height:1.7">${t('import.confirm.body', { fav: favCount, cfg: cfgCount })}</div>
       <div style="color:var(--text-secondary);margin-top:8px;font-size:0.88em">${t('import.confirm.note')}</div>`,
      () => _applyImportedData(data, hasFavorites, hasConfigs)
    );
  };
  reader.onerror = () => {
    showConfirmDialog(t('import.error.title'), `<div style="line-height:1.7">${t('import.error.read')}</div>`, null);
  };
  reader.readAsText(file);
}

// 将校验通过的导入数据写入 localStorage，然后刷新页面。
function _applyImportedData(data, importFav, importCfg) {
  if (importFav) {
    _clearAllFavorites();
    for (const side of VALID_SIDES) {
      const arr = data.favorites[side];
      if (Array.isArray(arr)) {
        _favoritesCache[side] = arr.filter(id => SPRITES[id]);
        _saveFavorites(side);
      }
    }
  }
  if (importCfg) {
    _clearAllSpiritConfigs();
    for (const [suffix, entry] of Object.entries(data.spiritConfigs)) {
      // suffix 格式 "<id>:<side>"，用 lastIndexOf 切分 side（精灵名不含冒号）
      const lastColon = suffix.lastIndexOf(':');
      if (lastColon < 0) continue;
      const id = suffix.slice(0, lastColon);
      const side = suffix.slice(lastColon + 1);
      if (!VALID_SIDES.has(side) || !SPRITES[id]) continue;
      try {
        localStorage.setItem(SPIRIT_CONFIG_KEY_PREFIX + suffix, JSON.stringify(entry));
      } catch (_) {}
    }
  }
  // 导入属于本地变更：通知 Toy 云存档在刷新后把新数据推上去
  _notifyLocalChange();
  // 刷新页面以应用所有变更（避免复杂的 UI 状态同步）
  location.reload();
}

// 通用确认弹窗：复用 #confirm-modal（结构与 #info-modal 一致，footer 有取消/确认）。
//   title      : 弹窗标题
//   bodyHTML   : modal-body 的 innerHTML
//   onConfirm  : 点击"确认"按钮的回调
// 点击取消 / ESC / 遮罩 = 不执行 onConfirm，仅关闭。
function showConfirmDialog(title, bodyHTML, onConfirm) {
  const overlay = document.getElementById('confirm-modal');
  if (!overlay) return;
  const titleEl = document.getElementById('confirm-modal-title');
  const bodyEl  = document.getElementById('confirm-modal-body');
  const closeBtn   = overlay.querySelector('.modal-close');
  const cancelBtn  = overlay.querySelector('.modal-cancel');
  const confirmBtn = overlay.querySelector('.modal-danger');
  if (!titleEl || !bodyEl || !closeBtn || !cancelBtn || !confirmBtn) return;

  titleEl.textContent = title;
  bodyEl.innerHTML    = bodyHTML;

  const lastFocus = document.activeElement;
  const open = () => {
    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    setTimeout(() => confirmBtn.focus(), 0);
  };
  const close = () => {
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    // 清理一次性事件监听
    closeBtn.removeEventListener('click', onClose);
    cancelBtn.removeEventListener('click', onClose);
    confirmBtn.removeEventListener('click', onConfirmClick);
    overlay.removeEventListener('click', onOverlayClick);
    document.removeEventListener('keydown', onKeydown);
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  };
  const onClose = () => close();
  const onConfirmClick = () => { close(); if (onConfirm) onConfirm(); };
  const onOverlayClick = (e) => { if (e.target === overlay) close(); };
  const onKeydown = (e) => {
    if (overlay.classList.contains('is-open') && e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  };

  closeBtn.addEventListener('click', onClose);
  cancelBtn.addEventListener('click', onClose);
  confirmBtn.addEventListener('click', onConfirmClick);
  overlay.addEventListener('click', onOverlayClick);
  document.addEventListener('keydown', onKeydown);
  open();
}

// ---- 星标 / 重置按钮的图标与外观 ----
// 复用筛选 chip 的星星图标。
const _FAV_ICON_FILLED = '<svg class="action-icon" xmlns="http://www.w3.org/2000/svg" width="64" height="64" fill="currentColor" viewBox="0 0 256 256" aria-hidden="true" focusable="false"><path d="M234.29,114.85l-45,38.83L203,211.75a16.4,16.4,0,0,1-24.5,17.82L128,198.49,77.47,229.57A16.4,16.4,0,0,1,53,211.75l13.76-58.07-45-38.83A16.46,16.46,0,0,1,31.08,86l59-4.76,22.76-55.08a16.36,16.36,0,0,1,30.27,0l22.75,55.08,59,4.76a16.46,16.46,0,0,1,9.37,28.86Z"></path></svg>';
const _FAV_ICON_OUTLINE = '<svg class="action-icon" xmlns="http://www.w3.org/2000/svg" width="64" height="64" fill="currentColor" viewBox="0 0 256 256" aria-hidden="true" focusable="false"><path d="M239.18,97.26A16.38,16.38,0,0,0,224.92,86l-59-4.76L143.14,26.15a16.36,16.36,0,0,0-30.27,0L90.11,81.23,31.08,86a16.46,16.46,0,0,0-9.37,28.86l45,38.83L53,211.75a16.38,16.38,0,0,0,24.5,17.82L128,198.49l50.53,31.08A16.4,16.4,0,0,0,203,211.75l-13.76-58.07,45-38.83A16.43,16.43,0,0,0,239.18,97.26Zm-15.34,5.47-48.7,42a8,8,0,0,0-2.56,7.91l14.88,62.8a.37.37,0,0,1-.17.48c-.18.14-.23.11-.38,0l-54.72-33.65a8,8,0,0,0-8.38,0L69.09,215.94c-.15.09-.19.12-.38,0a.37.37,0,0,1-.17-.48l14.88-62.8a8,8,0,0,0-2.56-7.91l-48.7-42c-.12-.1-.23-.19-.13-.5s.18-.27.33-.29l63.92-5.16A8,8,0,0,0,103,91.86l24.62-59.61c.08-.17.11-.25.35-.25s.27.08.35.25L153,91.86a8,8,0,0,0,6.75,4.92l63.92,5.16c.15,0,.24,0,.33.29S224,102.63,223.84,102.73Z"></path></svg>'

// 根据当前精灵的收藏状态刷新星标按钮（图标 + is-fav 类 + title）。
function _refreshFavoriteBtn(side) {
  const btn = document.querySelector(`.label-action.fav-btn[data-side="${side}"]`);
  if (!btn) return;
  const spirit = state[side];
  const fav = spirit ? isFavorite(side, spirit.id) : false;
  btn.classList.toggle('is-fav', fav);
  btn.innerHTML = fav ? _FAV_ICON_FILLED : _FAV_ICON_OUTLINE;
  btn.title = t(fav ? 'favorite.remove.title' : 'favorite.add.title');
  btn.setAttribute('aria-label', t(fav ? 'favorite.remove.aria' : 'favorite.add.aria'));
  btn.setAttribute('aria-pressed', fav ? 'true' : 'false');
}

// 每侧 label action 的目标态（'fav' | 'reset'）+ 动画代际 token。
// 状态在动画启动时同步更新（不等 onfinish），避免快速连点时 early-return 误判。
// 代际 token 用于让被中断的旧 onfinish 回调失效（双保险）。
const _labelActionState = { attacker: 'fav', defender: 'fav' };
const _labelActionGen   = { attacker: 0, defender: 0 };

// 瞬时（无动画）同步 label 右侧动作按钮的可见性。
//   picker 模式（选择中或未选精灵）→ 显示重置按钮
//   card 模式（已选精灵）             → 显示收藏按钮
// 用于初始化、退出挑战等"非过渡"场景。
function _syncLabelActionNoAnim(side) {
  const favBtn = document.querySelector(`.label-action.fav-btn[data-side="${side}"]`);
  const resetBtn = document.querySelector(`.label-action.reset-btn[data-side="${side}"]`);
  if (!favBtn || !resetBtn) return;
  const spirit = state[side];
  const showReset = state.spiritPicking[side] || !spirit;
  _cancelAnimations(favBtn);
  _cancelAnimations(resetBtn);
  favBtn.hidden = showReset;
  resetBtn.hidden = !showReset;
  favBtn.style.opacity = '';
  favBtn.style.transform = '';
  resetBtn.style.opacity = '';
  resetBtn.style.transform = '';
  if (!showReset) _refreshFavoriteBtn(side);
  // 同步状态变量 + 失效所有 pending onfinish
  _labelActionState[side] = showReset ? 'reset' : 'fav';
  _labelActionGen[side]++;
}

// 动画过渡：收藏按钮 ↔ 重置按钮（220ms 淡出 → 切换 → 220ms 淡入）。
//   toReset = true  : fav → reset（进入选择器）
//   toReset = false : reset → fav（退出选择器 / 选中精灵）
// 与 _swapLabelVisibility 同风格（Web Animations API + EASING_STANDARD）。
// 快速连点处理：用 _labelActionState 同步跟踪目标态 + _labelActionGen 代际 token
// 让被中断的旧 onfinish 失效。中断时若目标按钮已可见则直接 snap（无过渡）。
function _swapLabelAction(side, toReset) {
  const favBtn = document.querySelector(`.label-action.fav-btn[data-side="${side}"]`);
  const resetBtn = document.querySelector(`.label-action.reset-btn[data-side="${side}"]`);
  if (!favBtn || !resetBtn) return;

  const targetState = toReset ? 'reset' : 'fav';
  // 已在目标态 → 仅刷新 fav 图标后 no-op
  if (_labelActionState[side] === targetState) {
    if (!toReset) _refreshFavoriteBtn(side);
    return;
  }
  // 同步更新状态 + 递增代际（旧 onfinish 检查代际后会 no-op）
  _labelActionState[side] = targetState;
  const gen = ++_labelActionGen[side];

  // 取消残留动画 + 清理 inline style（cancel 后元素回到 CSS 基态：opacity:1 或 display:none）
  _cancelAnimations(favBtn);
  _cancelAnimations(resetBtn);
  favBtn.style.opacity = '';
  favBtn.style.transform = '';
  resetBtn.style.opacity = '';
  resetBtn.style.transform = '';
  if (!toReset) _refreshFavoriteBtn(side);

  // cancel 后 hidden 属性反映真实可见性
  const targetBtn = toReset ? resetBtn : favBtn;
  const otherBtn  = toReset ? favBtn   : resetBtn;

  if (!targetBtn.hidden) {
    // 目标按钮已可见（中断场景：之前在淡出另一个按钮，取消动画后目标仍在）
    // 直接隐藏另一个即可，无需过渡
    otherBtn.hidden = true;
    return;
  }

  // 目标按钮不可见 → 从当前可见按钮过渡到目标按钮
  const fromBtn = !favBtn.hidden ? favBtn : (!resetBtn.hidden ? resetBtn : favBtn);
  fromBtn.hidden = false;
  targetBtn.hidden = true;
  const a = fromBtn.animate(
    [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(-3px)' }],
    { duration: CHALLENGE_LABEL_TRANSITION_MS, easing: EASING_STANDARD }
  );
  a.onfinish = () => {
    if (gen !== _labelActionGen[side]) return;  // 被新动画中断，丢弃
    fromBtn.hidden = true;
    fromBtn.style.opacity = '';
    fromBtn.style.transform = '';
    targetBtn.hidden = false;
    targetBtn.animate(
      [{ opacity: 0, transform: 'translateY(3px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: CHALLENGE_LABEL_TRANSITION_MS, easing: EASING_STANDARD }
    );
  };
}

let state = {
  attacker: null,        // {id, ...SPRITES[id]}
  defender: null,
  attackSkill: null,     // full skill object (SKILLS[id])
  attackSkillIdx: -1,
  defenseSkill: null,    // full skill object (SKILLS[id]) or null = "无"
  defenseSkillIdx: 0,    // 0 = "无"
  // 自定义技能槽状态：每侧独立的输入文本 + 已解析的技能对象（或 null）。
  //   customSkillInput[side]   : 用户在自定义槽输入框里的原文（不 trim）
  //   customSkillResolved[side]: 输入匹配到 SKILLS 中的技能时为该技能对象，否则 null。
  //                              匹配条件：name（trim 后）=== SKILLS[id].name 且 category 符合该侧。
  // 当 Resolved 非空时，点击自定义槽或自动选中都会让 skillIdx = CUSTOM_SKILL_IDX。
  customSkillInput:    { attacker: '', defender: '' },
  customSkillResolved: { attacker: null, defender: null },
  // 自定义槽"之前选中的技能"快照（{ idx, skill } 或 null）。
  //   保存时机：selectCustomSkill 从普通技能切到自定义槽时（prevIdx !== CUSTOM_SKILL_IDX）
  //   使用时机：onCustomSkillInput 未命中分支——若用户清空输入或输入了不存在的
  //   技能名，自动回退到 customSkillPrevSkill 而不是列表第一项，方便用户在
  //   反复输入试错时不会丢失之前的选中。
  //   清空时机：切换精灵（selectSpirit）/ 应用题目（applyQuestion）——精灵换了，
  //   保存的 idx 不再适用。
  customSkillPrevSkill: { attacker: null, defender: null },
  starLayer: 0,
  // 精灵面板是否处于“选择中”状态（true 时渲染内嵌选择器而非卡片）
  spiritPicking: { attacker: false, defender: false },
  // 精灵选择器内筛选/搜索状态。退出选择器后保留，下次打开时恢复。
  //   text    : 搜索框原文（实时、原文大小写）
  //   common  : 是否启用"常见"过滤
  //   elements: 当前选中的系别 key 集合（最多 2 个；OR 关系）
  spiritPickerFilter: {
    attacker: { text: '', common: false, elements: new Set() },
    defender: { text: '', common: false, elements: new Set() },
  },
  // 精灵选择器 grid 滚动位置，退出时保存、下次进入时恢复
  _pickerScrollTop: { attacker: 0, defender: 0 },
  // Per-side nature { up: statKey|null, down: statKey|null } and IVs (array of statKeys)
  attackerNature: { up: null, down: null },
  defenderNature: { up: null, down: null },
  attackerIVs: [],
  defenderIVs: [],
  // Per-side adjustable buff (in %): attacker buffs attack stats; defender buffs defense stats
  // Range [-990, +990], step 10; default 0 (no modification)
  attackerBuff: { atk: 0, matk: 0 },
  defenderBuff: { def: 0, mdef: 0 },
  // Attacker's 威力 chip: flat addition to skill power (in absolute
  // damage points, not %). Range [-990, +990], step 10; default 0.
  // Always shown in the attacker panel regardless of pet selection.
  attackerPowerBoost: 0,
  // Attacker's 连击数 chip: flat addition to skill combo count.
  // Range [-99, +99], step 1; default 0. Always shown in the
  // attacker panel regardless of pet selection.
  attackerCombo: 0,
  // Per-side 速度 (speed) chip: flat addition to the pet's speed stat.
  // Range [-990, +990], step 10; default 0. Always shown on BOTH
  // attacker and defender panels.
  attackerSpeed: 0,
  defenderSpeed: 0,
  // Per-side 手动技能输入：skillKey → 输入值（布尔 / 数字等）。
  // 用于无法自动计算触发条件的技能适配（如色散：对混血精灵 +50%，
  // 计算器无法判断防御方是否混血）。用户点击 mod-icon 切换；
  // 亮 = 触发，灰 = 不触发。是否使用此值由 SKILL_MODS 函数的
  // .manual 标记决定（见 SKILL_MODS_MANUAL）。
  skillModInputs: { attacker: {}, defender: {} },
  // 挑战模式状态（UI 控件 + 用户偏好 + 答题运行时）
  //   active      : 是否处于挑战设置阶段（chip 可见）
  //   preset/count/pool/useMemoryStats/useMemorySkill：用户偏好，退出答题时保留
  //   running     : 是否处于答题阶段（精灵面板锁定）
  //   phase       : 'idle' | 'picking'（已出题未提交）| 'answered'（已提交）
  //   current     : 当前题号（0-based）
  //   total       : 总题数（备份 = count，便于无依赖显示）
  //   questions   : 全部题目快照（生成时确定下来），每元素含双方精灵/性格/IVs/buffs/speed/skillId/defHP
  //   scores      : 每题 {layer, optimal, isKill, score}，提交时 push
  //   totalScore  : 累计分
  //   transitionGen  : 启动任何"挑战相关过渡动画"时 +1；onfinish 回调里检查 token
  //                    是否还匹配，不匹配说明已被新动画接管、本次回调 no-op。
  //                    修复快速连点 toggle / submit 时多组 onfinish 互相反扑。
  //   answerShown    : 答题结果区（.challenge-answer-result）是否"应在显示中"。
  //                    替代原来"body.classList.contains('challenge-answered')"判断——
  //                    后者在 _showAnswerResult 的 fadeOut 还没结束时为 false，
  //                    导致 _hideAnswerResult 早返回 → exitChallenge 提前清 body class
  //                    → 220ms 后 _showAnswerResult 反向加回 → 答案信息残留。
  //   answerAnimating: _showAnswerResult / _hideAnswerResult 正在播 220ms 过渡动画。
  //                    submit/toggle 按钮 click handler 在此期间忽略点击，
  //                    防止快速连点串起"submit → nextQuestion → 下一题 submit"链。
  //   toggleAnimating: enterChallengeMode / exitChallengeMode 正在播 440ms 过渡动画。
  //                    toggle 按钮 click handler 在此期间忽略点击（2026-07-18 加），
  //                    防止连点触发"enter + exit 完整 880ms 动画、视觉上闪两次"。
  //                    末尾 onfinish 内释放（gen 守卫，与 transitionGen 配套）。
  challenge: {
    active: false,
    preset: 'easy',
    count: 5,
    pool: { attacker: 'common', defender: 'common' },
    useMemoryStats: { attacker: false, defender: false },
    useMemorySkill: { attacker: false, defender: false },
    running: false,
    phase: 'idle',
    current: 0,
    total: 0,
    questions: [],
    scores: [],
    totalScore: 0,
    transitionGen: 0,
    answerShown: false,
    answerAnimating: false,
    toggleAnimating: false,
  },
};

function getNature(side)  { return side === 'attacker' ? state.attackerNature : state.defenderNature; }
function getIVs(side)     { return side === 'attacker' ? state.attackerIVs    : state.defenderIVs; }

// 从手动 mod 输入中解析等级：只有持有升级类特性（恶龙的奢望 /
// 圣龙的心愿 / 圣龙的守护）的精灵才会有该输入，其余精灵一律按默认 60 级。
// 未手动调整时回退到该特性的默认值（恶龙的奢望 99，圣龙系列 60）。
function getLevelForAbility(inputs, ability) {
  const key = ability && (ability.modKey || ability.id);
  if (!LEVEL_MOD_KEYS.has(key)) return DEFAULT_LEVEL;
  const v = Number(inputs && inputs[key]);
  if (Number.isFinite(v) && v > 0) {
    return Math.max(LEVEL_MIN, Math.min(LEVEL_MAX, Math.round(v)));
  }
  return key === LEVEL_MOD_KEY ? LEVEL_MOD_DEFAULT : DEFAULT_LEVEL;
}
function getLevel(side) {
  const spirit = side === 'attacker' ? state.attacker : state.defender;
  if (!spirit) return DEFAULT_LEVEL;
  return getLevelForAbility(state.skillModInputs[side], getSpiritAbility(spirit));
}
function setNature(side, n) {
  if (side === 'attacker') state.attackerNature = n;
  else                     state.defenderNature = n;
}
function setIVs(side, ivs) {
  if (side === 'attacker') state.attackerIVs = ivs;
  else                     state.defenderIVs = ivs;
}
function getBuff(side, stat) {
  const obj = side === 'attacker' ? state.attackerBuff : state.defenderBuff;
  return obj[stat] || 0;
}
function setBuff(side, stat, val) {
  // 接受任意整数（不再强制 10 的倍数）：普通滚轮/拖拽仍以 10 为步长，
  // shift+滚轮以 1 为步长精细调整。仅做范围 clamp + 取整。
  const clamped = Math.max(-990, Math.min(990, Math.round(val)));
  if (side === 'attacker') state.attackerBuff[stat] = clamped;
  else                     state.defenderBuff[stat] = clamped;
}
function formatBuff(val) {
  if (val > 0) return '+' + val + '%';
  if (val < 0) return val + '%';   // already has minus sign
  return '+0%';
}

// ============================================================
// 固定攻击技能：愿力冲击（每个系别一种，共18种）
// 类似防御方的"无"和"聚能"，始终附加在攻击技能列表末尾。
// 特殊机制：伤害类型由精灵当前最终物攻/魔攻（含 buff）中
// 较高者决定（物攻 ≥ 魔攻 → 物攻；否则魔攻）。在 SKILL_MODS
// 中以 modKey='__yuanli__' 注册共用效果：应对状态 +150% 威力。
// ============================================================
const YUANLI_SKILLS = Object.keys(ELEMENTS).map(el => ({
  id: '__yuanli_' + el + '__',
  name: '愿力冲击',
  name_en: 'Wishpower Blast',
  category: '攻击',
  element: el + '系',
  damage_class: '自适应',
  power: 80,
  modKey: '__yuanli__',
  desc: '造成伤害，伤害类型取决于精灵双攻更高的一项，应对状态：本次威力+150%。',
  desc_en: "Deals damage. The damage type is determined by the spirit's higher Attack or Magic Attack. Counter: this skill's Power +150%.",
  icon_url: `./images/愿力冲击_${el}.webp`
}));

// Build defense skill list for a given defender (defense category only, plus "无" pseudo)
function getDefenseSkillOptions(defender) {
  const opts = [
    { id: '__none__', name: '无', name_en: 'None', reduction: 1, _pseudo: true },
    { id: '__state__', name: '聚能', name_en: 'Rest', category: '状态', desc: '用于使攻击方能够应对状态。', desc_en: "Used to let the attacker trigger Counter effects.", icon_url: './images/聚能.webp' }
  ];
  if (!defender) return opts;
  for (const sid of (defender.skills || [])) {
    const s = SKILLS[sid];
    if (s && s.category === '防御') opts.push(s);
  }
  return opts;
}
function getAttackSkillOptions(attacker) {
  if (!attacker) return YUANLI_SKILLS.slice();
  const out = [];
  for (const sid of (attacker.skills || [])) {
    const s = SKILLS[sid];
    if (s && s.category === '攻击') out.push(s);
  }
  // Append fixed 愿力冲击 skills (one per element) at the end.
  out.push(...YUANLI_SKILLS);
  return out;
}

// 自定义技能槽的名称查找：在 SKILLS 里按 name 精确匹配（trim 后），
// 且 category 必须符合该侧（attacker → '攻击'，defender → '防御'）。
// 攻击 / 防御两类技能 id === name（已通过数据校验），所以 SKILLS[trimmed]
// 直接命中即为查找结果，O(1)。未命中返回 null。
function findSkillByName(name, category) {
  const trimmed = (name || '').trim();
  if (!trimmed) return null;
  // 中文名优先（数据 id === 中文名），其次按官方英文名反查。
  const id = SKILLS[trimmed]
    ? trimmed
    : SKILL_ID_BY_NAME_EN[normalizeSkillInputName(trimmed)];
  const s = id ? SKILLS[id] : null;
  if (s && s.category === category) {
    return { id, ...s };
  }
  return null;
}

// ============================================================
// STAT MODIFIERS: nature (×1.2 / ×0.9) and IVs (+60 each, max 3)
// Final stat formula (rounded), level defaults to 60:
//   HP:    round(round((level / 50 + 0.5) * (base + ivBonus / 2) + level + 10) * natureMult + 100)
//   other: round(round((level / 100 + 0.5) * (base + ivBonus / 2) + 10) * natureMult + 50)
// ============================================================
function getNatureMultiplier(nature, statKey) {
  if (!nature) return 1;
  if (nature.up   === statKey) return 1.2;
  if (nature.down === statKey) return 0.9;
  return 1;
}
function getIVBonus(statKey, ivs) {
  if (!ivs || !ivs.includes(statKey)) return 0;
  return IV_BONUS;
}
function getFinalStat(spirit, statKey, nature, ivs, level = DEFAULT_LEVEL) {
  if (!spirit) return 0;
  const base = spirit[statKey] || 0;
  const iv = getIVBonus(statKey, ivs);
  const mult = getNatureMultiplier(nature, statKey);
  const lv = level == null ? DEFAULT_LEVEL : level;
  const effective = base + iv / 2;
  // 已知游戏取整特例：60 级、种族值 105、无个体、中性性格时实际为 175（而非 176）。
  // 属于 .5 边界在游戏内浮点运算下向下取整的情况。
  if (statKey !== 'hp' && lv === DEFAULT_LEVEL && base === 105 && iv === 0 && mult === 1) {
    return 175;
  }
  if (statKey === 'hp') {
    return Math.round(Math.round((lv / 50 + 0.5) * effective + lv + 10) * mult + 100);
  }
  return Math.round(Math.round((lv / 100 + 0.5) * effective + 10) * mult + 50);
}

// ============================================================
// 面板「属性配置」显示值：在性格 / 个体之外继续叠加
//   - buff chip（攻 / 防 / 速）
//   - 速度 chip（固定加值）
//   - 特性 / 技能的动态属性修正（atkPctAdd / matkAdd / defPctAdd / 速度修正）
// 与伤害计算同源，保证面板显示的就是本次计算实际使用的数值。
// HP 不参与 buff（伤害公式中的 defHP 亦为未 buff 值）。
// ============================================================
function getDisplayDynamicMods() {
  // 双方或攻击技能未就绪时返回 null：此时只显示性格 / 个体 / chip 结果。
  if (!state.attacker || !state.defender || !state.attackSkill) return null;
  return computeSkillDynamicModifiers(
    state.attacker, state.attackSkill, state.attackerNature, state.attackerIVs,
    state.defender, state.defenseSkill, state.defenderNature, state.defenderIVs,
    state.starLayer, getLevel('attacker'), getLevel('defender')
  );
}
function getDisplayStatValue(side, statKey, dyn) {
  const spirit = side === 'attacker' ? state.attacker : state.defender;
  if (!spirit) return 0;
  const base = getFinalStat(spirit, statKey, getNature(side), getIVs(side), getLevel(side));
  if (statKey === 'hp') return base;
  const mods = dyn || {};
  if (statKey === 'spd') {
    // 动态修正后的有效速度（与先手判定同源）；双方未就绪时退回 基线 + 速度 chip。
    const effective = side === 'attacker' ? mods.attackerEffectiveSpeed : mods.defenderEffectiveSpeed;
    return effective != null ? effective : base + getSpeed(side);
  }
  // 动态修正按持有者一侧取：攻 buff 作用于该侧的物攻/魔攻，防 buff 作用于
  // 该侧的物防/魔防（如虫群鼓舞对持有者同时提供攻 / 防 / 速）。
  // physAtkPctAdd 只加物攻（如圣龙的守护：每提升 1 级物攻 +5%）。
  const atkPct = side === 'attacker' ? (mods.attackerAtkPctAdd || 0) : (mods.defenderAtkPctAdd || 0);
  const physAtkPct = side === 'attacker'
    ? (mods.attackerPhysAtkPctAdd || 0)
    : (mods.defenderPhysAtkPctAdd || 0);
  const defPct = side === 'attacker' ? (mods.attackerDefPctAdd || 0) : (mods.defenderDefPctAdd || 0);
  let pct = 0;
  if (statKey === 'atk')       pct = getBuff(side, 'atk')  + atkPct + physAtkPct;
  else if (statKey === 'matk') pct = getBuff(side, 'matk') + atkPct + (side === 'attacker' ? (mods.matkAdd || 0) : 0);
  else if (statKey === 'def')  pct = getBuff(side, 'def')  + defPct;
  else                         pct = getBuff(side, 'mdef') + defPct;
  if (!pct) return base;
  return Math.max(0, Math.round(base * (1 + pct / 100)));
}
// 只刷新数值文本、不重建 DOM —— 供 buff / 速度 chip 拖动中高频调用，
// 避免重建 chip 节点打断拖拽手势。
function refreshStatDisplays() {
  const dyn = getDisplayDynamicMods();
  for (const side of ['attacker', 'defender']) {
    const grid = document.getElementById(`${side}-stats-grid`);
    if (!grid) continue;
    grid.querySelectorAll('.stat-cell[data-stat]').forEach(cell => {
      const valueEl = cell.querySelector('.stat-value');
      if (!valueEl) return;
      valueEl.textContent = String(getDisplayStatValue(side, cell.dataset.stat, dyn));
    });
  }
}

// ============================================================
// STAB (Same-Type Attack Bonus): ×1.25 if the skill's element
// matches any of the attacker's types. Applied BEFORE type
// effectiveness. Star damage does NOT receive STAB.
// `elementOverride` (optional) replaces skill.element — used by
// dynamic modifiers (e.g. 展翅) to change the effective element
// without mutating the underlying skill data.
// ============================================================
function getStabMultiplier(attacker, skill, elementOverride) {
  const element = elementOverride || (skill && skill.element);
  if (!attacker || !element) return 1;
  const skillEl = stripXi(element);
  if (!skillEl || !ELEMENTS[skillEl]) return 1;
  const attackerTypes = (attacker.types || []).map(t => stripXi(t));
  if (attackerTypes.includes(skillEl)) return 1.25;
  return 1;
}

// ============================================================
// EFFECTIVENESS: 攻击方属性 vs 防御方属性
// 双重克制：3倍，双重抵抗：0.25倍
// ============================================================
function effectiveness(skillElementRaw, defenderTypesRaw) {
  if (!skillElementRaw || skillElementRaw === '无系别' || skillElementRaw === '空') return 1;
  const atkName = stripXi(skillElementRaw);
  if (!TYPES[atkName]) return 1;
  let weak = 0, resist = 0;
  for (const dt of (defenderTypesRaw || [])) {
    const def = TYPES[stripXi(dt)];
    if (!def) continue;
    // 防御方的弱点列表中包含攻击方属性 ⇒ 攻击方克制防御方
    if (def.defendWeak && def.defendWeak.includes(atkName)) weak++;
    // 防御方的强防列表中包含攻击方属性 ⇒ 防御方抵抗攻击方
    if (def.defendStrong && def.defendStrong.includes(atkName)) resist++;
  }
  const diff = weak - resist;
  if (diff === 0) return 1;
  else if (diff === 1) return 2;
  else if (diff === -1) return 0.5;
  else if (diff === 2) return 3;
  else if (diff === -2) return 0.25;
  return (1 + weak) / (1 + resist);
}

// ============================================================
// STAR BACKGROUND, PARTICLES, SEAL
// ============================================================
// STAR BACKGROUND — multi-layer parallax
// 概念：Stellar Stratigraphy — 星空按深度分三层（远/中/近），
//   每层有独立的密度、大小、闪烁节奏与色彩温度。
//   鼠标位置作为"视点"驱动每层以不同比例的偏移（视差）。
//   颜色与圆盘 seal-glow 严格同步，呼应"星陨"主题。
// 种子化随机：固定种子保证每次刷新星空布局可复现。
// ============================================================
let starLayers = [];
let starCanvas, starCtx;
let mouseParallax = { x: 0, y: 0 };
let starTargetParallax = { x: 0, y: 0 };
let starLastTime = 0;                 // 上一帧时间戳，用于 delta time 相位累积

const STAR_SEED = 0x5A7C0E;          // 固定种子：星空布局每次刷新都一致
const PARALLAX_EASE = 0.06;          // 鼠标→视差平滑系数（越小越柔）

// mulberry32：可种子化的伪随机生成器，确定性优于 Math.random。
function mulberry32(seed) {
  return function() {
    let t = (seed += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function initStarCanvas() {
  starCanvas = document.getElementById('star-canvas');
  starCtx = starCanvas.getContext('2d');

  // 仅在有精细指针（鼠标）的设备上追踪移动 —— 触屏设备保持居中避免抖动。
  if (window.matchMedia('(pointer: fine)').matches) {
    window.addEventListener('mousemove', onStarMouseMove, { passive: true });
  }
  window.addEventListener('resize', resizeStarCanvas);
  resizeStarCanvas();
  requestAnimationFrame(drawStarCanvas);
}

function onStarMouseMove(e) {
  // 归一化到 [-1, 1]：屏幕中心 = 0；左/上边缘 = -1；右/下边缘 = +1。
  starTargetParallax.x = (e.clientX / window.innerWidth)  * 2 - 1;
  starTargetParallax.y = (e.clientY / window.innerHeight) * 2 - 1;
}

function resizeStarCanvas() {
  starCanvas.width  = window.innerWidth;
  starCanvas.height = window.innerHeight;
  buildStarLayers();
}

function buildStarLayers() {
  const w = starCanvas.width;
  const h = starCanvas.height;
  const area = w * h;
  starLayers = [];

  // 三层配置：近层视差响应最强烈、远层几乎不动。
  // 色彩温度随深度变化：远 = 冷蓝紫，近 = 偏白蓝 —— 呼应"近大远小"的视觉直觉。
  const layerConfigs = [
    {
      name: 'far',                                       // 远景：密而小
      count: Math.floor(area / 5500),
      radiusMin: 0.3, radiusMax: 0.8,
      alphaBase: 0.25, alphaVar: 0.4,
      parallax: 6,                                       // 边缘最大偏移（像素）
      twinkleSpeedMin: 0.4, twinkleSpeedMax: 1.0,
      colorHueRange: [205, 245],                         // 冷蓝紫
      glowThreshold: 0,                                  // 全部为无光晕的小点
    },
    {
      name: 'mid',                                       // 中景
      count: Math.floor(area / 12000),
      radiusMin: 0.6, radiusMax: 1.4,
      alphaBase: 0.4, alphaVar: 0.5,
      parallax: 14,
      twinkleSpeedMin: 0.8, twinkleSpeedMax: 1.6,
      colorHueRange: [200, 235],
      glowThreshold: 1.1,                                // 较亮的星有淡淡光晕
    },
    {
      name: 'near',                                      // 近景：稀而亮
      count: Math.floor(area / 30000),
      radiusMin: 1.0, radiusMax: 2.2,
      alphaBase: 0.5, alphaVar: 0.5,
      parallax: 26,
      twinkleSpeedMin: 1.2, twinkleSpeedMax: 2.2,
      colorHueRange: [195, 220],
      glowThreshold: 1.2,
    },
  ];

  layerConfigs.forEach((cfg, layerIdx) => {
    // 每层独立种子 → 布局确定但各层之间分布不同。
    const rng = mulberry32(STAR_SEED + layerIdx * 1009);
    const stars = [];
    for (let i = 0; i < cfg.count; i++) {
      const phase = rng() * Math.PI * 2;
      stars.push({
        x: rng() * w,
        y: rng() * h,
        r: cfg.radiusMin + rng() * (cfg.radiusMax - cfg.radiusMin),
        alpha: cfg.alphaBase + rng() * cfg.alphaVar,
        twinkleSpeed: cfg.twinkleSpeedMin + rng() * (cfg.twinkleSpeedMax - cfg.twinkleSpeedMin),
        twinklePhase: phase,
        phase: phase,                    // 累积相位，每帧按 delta time 推进
        twinkleJitter: 0.7 + rng() * 0.6, // 每颗星对 twinkleBoost 的响应系数不同（0.7~1.3）
        layerPhase: rng() * Math.PI * 2,  // 层数亮度调制的独立相位偏移，打破整齐闪烁
        hue: cfg.colorHueRange[0] + rng() * (cfg.colorHueRange[1] - cfg.colorHueRange[0]),
      });
    }
    starLayers.push({ ...cfg, stars });
  });
}

function drawStarCanvas() {
  const ctx = starCtx;
  const w = starCanvas.width;
  const h = starCanvas.height;
  const now = performance.now();
  const time = now * 0.001;
  // 帧间 delta time（秒），首帧或长时间暂停后 clamp 到合理范围防止跳帧
  const rawDt = starLastTime ? (now - starLastTime) * 0.001 : 0;
  const dt = Math.min(rawDt, 0.1); // 上限 100ms，防止切 tab 回来后相位跳变
  starLastTime = now;

  // 视差平滑跟随 —— 指数缓动，给出柔软的"凝望"感。
  mouseParallax.x += (starTargetParallax.x - mouseParallax.x) * PARALLAX_EASE;
  mouseParallax.y += (starTargetParallax.y - mouseParallax.y) * PARALLAX_EASE;

  // 全局星陨强度（0..1），驱动背景星亮度 / 闪烁节奏。
  const layerT = (typeof state !== 'undefined' && state.starLayer != null)
    ? state.starLayer / 99 : 0;
  // 整体提亮 1.0 → 1.5（高层数时整片星空微微"燃烧"）
  const globalGain = 1 + layerT * 0.5;
  // 共振脉冲：高层数时整片星空以约 0.25Hz 做轻微呼吸（+0..0.18 振幅）
  const pulse = layerT > 0.2
    ? (0.09 * (1 + Math.sin(time * 1.6)) * layerT)
    : 0;

  ctx.clearRect(0, 0, w, h);

  // 远 → 近顺序绘制（深景在下）。
  for (let i = 0; i < starLayers.length; i++) {
    const layer = starLayers[i];
    const offsetX = -mouseParallax.x * layer.parallax;
    const offsetY = -mouseParallax.y * layer.parallax;
    // 闪烁节奏在高层数时略微加快，每颗星独立响应系数打破整齐划一的抖动
    const twinkleBoost = 1 + layerT * 0.6;

    for (let j = 0; j < layer.stars.length; j++) {
      const s = layer.stars[j];
      if (dt > 0) {
        // 基础相位累积：每帧按 delta time 推进，保证闪烁平滑
        s.phase += dt * s.twinkleSpeed * twinkleBoost * s.twinkleJitter;
      }
      // 闪烁 = sin(累积相位)，只依赖相位自身，不依赖绝对时间
      const tw = 0.55 + 0.45 * Math.sin(s.phase);
      // 层数亮度调制：每颗星以 layerT 为输入、独立 phase 做正弦调制。
      // layerT 0→1 对应 6 个完整周期，每颗星 offset 不同，
      // 层数变化时有的星变亮、有的变暗、有的几乎不变 → 流动感而非整齐闪烁
      const layerMod = 1 + 2 * Math.sin(layerT * Math.PI * 12 + s.layerPhase);
      const a  = Math.min(1, s.alpha * tw * globalGain * layerMod + pulse);

      // 视差把星推出视区时做环形卷绕，避免边缘出现空缺。
      let px = s.x + offsetX;
      let py = s.y + offsetY;
      const wrapX = w + 80, wrapY = h + 80;
      px = ((px % wrapX) + wrapX) % wrapX - 40;
      py = ((py % wrapY) + wrapY) % wrapY - 40;

      // 大星加一层柔光（径向光晕），强化"近大远小"的层次。
      if (s.r > layer.glowThreshold) {
        ctx.beginPath();
        ctx.arc(px, py, s.r * 2.5, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${s.hue}, 70%, 90%, ${a * 0.18})`;
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(px, py, s.r, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${s.hue}, 60%, 88%, ${a})`;
      ctx.fill();
    }
  }

  requestAnimationFrame(drawStarCanvas);
}

// ============================================================
// STAR METEORITE DISC (replaces the old "floating dots" particle system)
//
// 算法哲学：Stellar Resonance（星陨共振）
//   圆盘 = 微型星核的取景窗。state.starLayer (0..99) 充当"共振强度"参数：
//     · 在低层数（0..30）时，3 圈轨道粒子缓慢流转，像平静的星系；
//     · 在中段（30..70）时，环境火花增多，冲击波涟漪频繁出现；
//     · 在高层数（70..99）时，色彩由冷蓝转向金红，射出强列的"星陨冲击"。
//   与 updateSealGlow() 共享同一条 RGB 渐变曲线（冷蓝紫 → 金黄 → 乳白），
//   让圆盘粒子和星空与圆盘中心主色严格同步，不再出现"蓝→绿→白"漂移。
// ============================================================
const DISC = {
  cx: 140, cy: 140,
  orbitals: [],       // 8..32 颗粒，3 圈嵌套轨道
  sparks: [],         // 偶发的环境火花（中心外缘起，向中心漂）
  jets: [],           // 高层数时从中心径向射出的高速粒子
  shockwaves: [],     // 触发时扩散的环
  tick: 0,
};
// 与 updateSealGlow() 完全同构的 RGB 三元组（每帧由 updateStarTheme 刷新）
//   t=0.0 → rgb(100,140,255)  冷蓝紫
//   t=0.5 → rgb(255,215,  0)  金黄
//   t=1.0 → rgb(255,255,200)  乳白
let sealR = 100, sealG = 140, sealB = 255;
let discIntensity = 0;
// 轨道粒子的"数量桶"哨兵：仅在 count = 8 + floor(t*24) 跨桶时重建，避免
// 拖拽期间每像素用新 Math.random() 重洗已有粒子的 angle/radius/size/speed/twinkle。
// 初始值 -1 保证 initParticles 的首次调用一定会重建。
let orbitalBucket = -1;

// 计算与 seal-glow-color 严格同步的色温。setStarLayer 每次层数变化都会调用。
function updateStarTheme() {
  const layer = (typeof state !== 'undefined' && state.starLayer != null)
    ? state.starLayer : 0;
  const t = layer / 99;
  discIntensity = t;
  if (t < 0.5) {
    const p = t / 0.5;
    sealR = Math.round(100 + 155 * p);
    sealG = Math.round(140 + 75 * p);
    sealB = Math.round(255 - 255 * p);
  } else {
    const p = (t - 0.5) / 0.5;
    sealR = 255;
    sealG = Math.round(215 + 40 * p);
    sealB = Math.round(0 + 200 * p);
  }
}

// 按当前星陨层数重建轨道粒子。层数变化时由 setStarLayer 调用。
// 仅在 count 桶变化时真正执行：拖拽中同一桶内 layer 连续变化会保持粒子实例
// 稳定（不再每像素重洗），消除闪烁；只在跨桶（约每 4 层）时生成新一组。
function rebuildOrbitals() {
  const bucket = Math.floor(discIntensity * 24);
  if (bucket === orbitalBucket) return;
  orbitalBucket = bucket;
  DISC.orbitals = [];
  const t = discIntensity;
  const count = 8 + Math.floor(t * 24);     // 8..32
  for (let i = 0; i < count; i++) {
    const ring = i % 3;                      // 三圈：66 / 82 / 98
    const baseR = 66 + ring * 16;
    const rJitter = (Math.random() - 0.5) * 8;
    const radius = baseR + rJitter;
    const size = ring === 0 ? 1.4 + Math.random() * 1.2
                           : 0.8 + Math.random() * 1.0;
    const speed = 0.0035 + ring * 0.0018 + Math.random() * 0.0015;
    const dir = (i % 2 === 0) ? 1 : -1;       // 交替方向，避免整齐
    DISC.orbitals.push({
      angle: Math.random() * Math.PI * 2,
      radius,
      size,
      speed: speed * dir,
      twinklePhase: Math.random() * Math.PI * 2,
      ring,
    });
  }
}

// 触发一次冲击波（setStarLayer 在跳跃变化时调用）
function emitShockwave() {
  DISC.shockwaves.push({
    radius: 22,
    maxRadius: 130 + discIntensity * 20,
    life: 1,
    decay: 0.014 + Math.random() * 0.006,
    r: sealR, g: sealG, b: sealB,        // 跟随 seal-glow 主色
  });
  // 限制同屏冲击波数量，避免连续操作刷屏
  if (DISC.shockwaves.length > 4) DISC.shockwaves.shift();
}

// 从中心径向射出一颗高速粒子（仅在高层数时）
function spawnJet() {
  const angle = Math.random() * Math.PI * 2;
  const speed = 1.4 + Math.random() * 1.6;
  DISC.jets.push({
    x: DISC.cx, y: DISC.cy,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    life: 1,
    decay: 0.012 + Math.random() * 0.01,
    size: 1.2 + Math.random() * 1.4,
  });
  if (DISC.jets.length > 14) DISC.jets.shift();
}

function initParticles() {
  particleCanvas = document.getElementById('particle-canvas');
  particleCtx = particleCanvas.getContext('2d');
  updateStarTheme();
  rebuildOrbitals();
  animateParticles();
}

function animateParticles() {
  const ctx = particleCtx;
  ctx.clearRect(0, 0, 280, 280);
  DISC.tick++;
  const tick = DISC.tick;

  // 1) 中心径向辉光：根据 discIntensity 渲染微弱光晕，给圆盘深度
  const haloGrad = ctx.createRadialGradient(
    DISC.cx, DISC.cy, 8,
    DISC.cx, DISC.cy, 138
  );
  haloGrad.addColorStop(0, `rgba(${sealR},${sealG},${sealB},${0.04 + discIntensity * 0.18})`);
  // 中段稍暗一档，模拟径向衰减
  haloGrad.addColorStop(0.55, `rgba(${Math.round(sealR*0.5)},${Math.round(sealG*0.5)},${Math.round(sealB*0.5)},${0.02 + discIntensity * 0.07})`);
  haloGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = haloGrad;
  ctx.fillRect(0, 0, 280, 280);

  // 2) 冲击波（最底层，在轨道粒子之下）
  for (let i = DISC.shockwaves.length - 1; i >= 0; i--) {
    const s = DISC.shockwaves[i];
    s.radius += (s.maxRadius - s.radius) * 0.055 + 0.4;
    s.life -= s.decay;
    if (s.life <= 0) { DISC.shockwaves.splice(i, 1); continue; }
    ctx.beginPath();
    ctx.arc(DISC.cx, DISC.cy, s.radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${s.r},${s.g},${s.b},${s.life * 0.35})`;
    ctx.lineWidth = 1.6 * s.life;
    ctx.stroke();
  }

  // 3) 轨道粒子
  for (const o of DISC.orbitals) {
    o.angle += o.speed;
    const tw = 0.55 + 0.45 * Math.sin(tick * 0.045 + o.twinklePhase);
    const x = DISC.cx + Math.cos(o.angle) * o.radius;
    const y = DISC.cy + Math.sin(o.angle) * o.radius;
    // 大粒子加柔光晕
    if (o.size > 1.5) {
      ctx.beginPath();
      ctx.arc(x, y, o.size * 3.2, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${sealR},${sealG},${sealB},${0.10 * tw})`;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(x, y, o.size * (0.7 + 0.3 * tw), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${sealR},${sealG},${sealB},${0.85 * tw})`;
    ctx.fill();
  }

  // 4) 环境火花：在轨道边缘出现，缓慢向中心漂，体现"星尘被吸入"
  //    生成数量随 discIntensity 提升。
  const sparkSpawnRate = 0.04 + discIntensity * 0.32;
  if (Math.random() < sparkSpawnRate) {
    const angle = Math.random() * Math.PI * 2;
    const r = 100 + Math.random() * 32;
    DISC.sparks.push({
      x: DISC.cx + Math.cos(angle) * r,
      y: DISC.cy + Math.sin(angle) * r,
      vx: -Math.cos(angle) * (0.18 + Math.random() * 0.25),
      vy: -Math.sin(angle) * (0.18 + Math.random() * 0.25),
      life: 1,
      decay: 0.008 + Math.random() * 0.012,
      size: 0.8 + Math.random() * 1.6,
    });
    if (DISC.sparks.length > 60) DISC.sparks.shift();
  }
  for (let i = DISC.sparks.length - 1; i >= 0; i--) {
    const p = DISC.sparks[i];
    p.x += p.vx; p.y += p.vy;
    // 越靠近中心速度越快（向心加速），模拟引力
    const distToCenter = Math.hypot(p.x - DISC.cx, p.y - DISC.cy);
    if (distToCenter > 6) {
      const accel = 0.012 + (140 - Math.min(140, distToCenter)) * 0.0004;
      p.vx += (-(p.x - DISC.cx) / distToCenter) * accel;
      p.vy += (-(p.y - DISC.cy) / distToCenter) * accel;
    }
    p.life -= p.decay;
    if (p.life <= 0 || distToCenter < 8) { DISC.sparks.splice(i, 1); continue; }
    // 拖尾（用渐变短线代替模糊以节省性能）
    const tailLen = 6;
    const speed = Math.hypot(p.vx, p.vy) || 1;
    const tx = p.x - (p.vx / speed) * tailLen;
    const ty = p.y - (p.vy / speed) * tailLen;
    const grad = ctx.createLinearGradient(p.x, p.y, tx, ty);
    grad.addColorStop(0, `rgba(${sealR},${sealG},${sealB},${p.life * 0.85})`);
    grad.addColorStop(1, `rgba(${sealR},${sealG},${sealB},0)`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = p.size * p.life;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
  }

  // 5) 径向喷射（高层数时偶发）
  if (discIntensity > 0.55 && Math.random() < (discIntensity - 0.55) * 0.45) {
    spawnJet();
  }
  for (let i = DISC.jets.length - 1; i >= 0; i--) {
    const j = DISC.jets[i];
    j.x += j.vx; j.y += j.vy;
    j.life -= j.decay;
    if (j.life <= 0
        || j.x < -10 || j.x > 290
        || j.y < -10 || j.y > 290) {
      DISC.jets.splice(i, 1); continue;
    }
    ctx.beginPath();
    ctx.arc(j.x, j.y, j.size * (0.6 + 0.4 * j.life), 0, Math.PI * 2);
    // 喷射粒子稍亮：每个通道 +25 后封顶 255
    const jr = Math.min(255, sealR + 25);
    const jg = Math.min(255, sealG + 25);
    const jb = Math.min(255, sealB + 25);
    ctx.fillStyle = `rgba(${jr},${jg},${jb},${j.life * 0.9})`;
    ctx.fill();
  }

  requestAnimationFrame(animateParticles);
}

function generateSealSVG() {
  const ticks = document.getElementById('seal-ticks');
  let ticksHTML = '';
  for (let i = 0; i < 36; i++) {
    const angle = i * 10;
    const len = i % 3 === 0 ? 8 : 4;
    const r1 = 95;
    const r2 = r1 - len;
    const x1 = 100 + r1 * Math.cos(angle * Math.PI / 180);
    const y1 = 100 + r1 * Math.sin(angle * Math.PI / 180);
    const x2 = 100 + r2 * Math.cos(angle * Math.PI / 180);
    const y2 = 100 + r2 * Math.sin(angle * Math.PI / 180);
    ticksHTML += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(255,255,255,0.12)" stroke-width="0.8"/>`;
  }
  ticks.innerHTML = ticksHTML;
  const runes = document.getElementById('seal-runes');
  let runesHTML = '';
  for (let i = 0; i < 6; i++) {
    const angle = i * 60 - 90;
    const r = 70;
    const x = 100 + r * Math.cos(angle * Math.PI / 180);
    const y = 100 + r * Math.sin(angle * Math.PI / 180);
    const x2 = 100 + r * Math.cos((angle + 60) * Math.PI / 180);
    const y2 = 100 + r * Math.sin((angle + 60) * Math.PI / 180);
    runesHTML += `<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke="rgba(255,255,255,0.08)" stroke-width="0.5"/>`;
    runesHTML += `<circle cx="${x}" cy="${y}" r="2" fill="rgba(255,255,255,0.1)"/>`;
  }
  runes.innerHTML = runesHTML;
}

function initSealInteraction() {
  const wrapper = document.getElementById('seal-wrapper');
  const slider = document.getElementById('seal-slider');
  let isDragging = false;
  let startX = 0;
  let startLayer = 0;

  // 挑战模式下星陨圆盘被 .challenge-locked 遮罩覆盖；
  // 由于伪元素事件会冒泡到宿主元素，必须显式检查锁定状态，避免拖拽/滚轮/双击仍生效。
  const isLocked = () => wrapper && wrapper.classList.contains('challenge-locked');

  wrapper.addEventListener('mousedown', (e) => {
    if (isLocked()) return;
    isDragging = true;
    startX = e.clientX;
    startLayer = state.starLayer;
    document.body.style.cursor = 'ew-resize';
    e.preventDefault();
  });
  document.addEventListener('mousemove', (e) => {
    if (!isDragging || isLocked()) return;
    const dx = e.clientX - startX;
    const newLayer = Math.max(0, Math.min(99, startLayer + Math.round(dx / 4)));
    setStarLayer(newLayer);
  });
  document.addEventListener('mouseup', () => {
    isDragging = false;
    document.body.style.cursor = '';
  });
  wrapper.addEventListener('touchstart', (e) => {
    if (isLocked()) return;
    isDragging = true;
    startX = e.touches[0].clientX;
    startLayer = state.starLayer;
    e.preventDefault();
  }, { passive: false });
  document.addEventListener('touchmove', (e) => {
    if (!isDragging || isLocked()) return;
    const dx = e.touches[0].clientX - startX;
    const newLayer = Math.max(0, Math.min(99, startLayer + Math.round(dx / 4)));
    setStarLayer(newLayer);
  }, { passive: false });
  document.addEventListener('touchend', () => { isDragging = false; });
  wrapper.addEventListener('wheel', (e) => {
    if (isLocked()) return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? -1 : 1;
    setStarLayer(Math.max(0, Math.min(99, state.starLayer + delta)));
  }, { passive: false });
  slider.addEventListener('input', (e) => {
    if (isLocked()) return;
    setStarLayer(parseInt(e.target.value));
  });
  wrapper.addEventListener('dblclick', () => {
    if (isLocked()) return;
    setStarLayer(0);
  });
}

function setStarLayer(value) {
  const old = state.starLayer;
  state.starLayer = Math.round(value);
  const numberEl = document.getElementById('seal-number');
  const slider = document.getElementById('seal-slider');
  animateNumber(numberEl, old, state.starLayer, 200);
  slider.value = state.starLayer;
  updateSealGlow();
  // 同步星空 / 圆盘主题：色相、明度、轨道粒子数量都跟层数挂钩。
  updateStarTheme();
  rebuildOrbitals();
  if (old !== state.starLayer) {
    numberEl.classList.remove('number-pop');
    void numberEl.offsetWidth;
    numberEl.classList.add('number-pop');
    // 一次操作内仅在跳跃幅度 ≥ 3 时触发冲击波，避免拖拽时刷屏。
    const jump = Math.abs(state.starLayer - old);
    if (jump >= 3) {
      emitShockwave();
    }
  }
  // 挑战模式答题阶段（picking）不实时计算伤害：保持空圆环直到用户提交。
  // 提交后（answered）或非挑战模式才计算。
  if (state.challenge.phase !== 'picking') {
    calculateDamage();
  }
}

function updateSealGlow() {
  const layer = state.starLayer;
  const t = layer / 99;
  let r, g, b;
  if (t < 0.5) {
    const p = t / 0.5;
    r = Math.round(100 + 155 * p);
    g = Math.round(140 + 75 * p);
    b = Math.round(255 - 255 * p);
  } else {
    const p = (t - 0.5) / 0.5;
    r = 255;
    g = Math.round(215 + 40 * p);
    b = Math.round(0 + 200 * p);
  }
  const glowSize = 8 + layer * 1.5;
  const glowAlpha = 0.15 + t * 0.5;
  const pulseSpeed = 3 - t * 2;
  const root = document.documentElement;
  root.style.setProperty('--seal-glow-color', `rgba(${r},${g},${b},${glowAlpha})`);
  root.style.setProperty('--seal-glow-size', `${glowSize}px`);
  root.style.setProperty('--seal-pulse-speed', `${pulseSpeed}s`);
  const runes = document.getElementById('seal-runes');
  if (runes) runes.setAttribute('opacity', (0.2 + t * 0.8).toFixed(2));
  const svgCircles = document.querySelectorAll('#seal-svg circle');
  svgCircles.forEach(c => {
    c.setAttribute('stroke', `rgba(${r},${g},${b},${0.05 + t * 0.15})`);
  });
}

function animateNumber(el, from, to, duration) {
  const start = performance.now();
  const diff = to - from;
  function update(time) {
    const elapsed = time - start;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = Math.round(from + diff * eased);
    el.textContent = current;
    if (progress < 1) requestAnimationFrame(update);
  }
  requestAnimationFrame(update);
}

// ============================================================
// INLINE SPIRIT PICKER
// 精灵选择直接渲染在精灵面板中（不再使用模态弹窗）
//   - 未选或进入“选择中”状态 → 渲染内嵌选择器
//   - 选中后 → 渲染精灵卡，点击卡片可切回选择器
//   - 选择器中支持搜索（名称/拼音/首字母）和筛选（常见 + 系别）
// ============================================================

// Picker 中可作为筛选 chip 使用的系别 key 列表（按 ELEMENTS 声明顺序）。
// 排除 FALLBACK_EL ("无")。
const PICKER_ELEMENT_KEYS = Object.keys(ELEMENTS).filter(k => k !== FALLBACK_EL.name);

// HTML attribute 简单转义。搜索框文本会原样写入 input 的 value 属性，
// 用户输入的 < > & " ' 都需要转义，否则会破坏 HTML。
function escapeAttr(s) {
  return String(s).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

// 把一组 [id, sprite] 列表渲染为 picker grid 内部 HTML（不含外层 grid 容器）。
// 这样既能在 renderSpiritPicker 中复用，也能在 refreshPickerGrid 中增量更新。
function _renderPickerOptionsHTML(side, list) {
  const spirit = side === 'attacker' ? state.attacker : state.defender;
  if (list.length === 0) {
    return `<div class="spirit-picker-empty">${t('picker.empty')}<button type="button" onclick="resetPickerFilter('${side}')">${t('picker.clearFilter')}</button></div>`;
  }
  return list.map(([id, s]) => {
    const name = displayName(s);
    const initial = escapeAttr(name.slice(0, 1));
    const types = (s.types || []).map(raw => elOf(raw));
    const primaryColor = types[0]?.color || '#888';
    const tagsHTML = types.map(el =>
      el.iconUrl
        ? `<img class="type-icon" src="${el.iconUrl}" loading="lazy" alt="${escapeAttr(displayEl(el))}">`
        : `<span class="type-tag" style="--tag-color:${el.color};--tag-bg:${el.color}20;">${el.emoji} ${displayEl(el)}</span>`
    ).join('');
    // 立绘是带透明通道的 PNG：占位块必须叠在图片之上（img 在前），
    // 图片加载完成后由 CSS 把占位块隐藏，否则占位会透出来
    // 与立绘叠在一起（img + .placeholder 相邻选择器，见 styles.css）。
    // 只有当前窗口内的十几~三十几张卡片会渲染（见 Picker grid 窗口化渲染），
    // 所以这里直接写 src，配合 loading="lazy" / decoding="async" 即可；
    // 加载衔接（缓存命中不淡入、失败回退占位）在 _hydratePickerThumbs 里处理。
    const illus = `
      ${s.illustration_url ? `<img class="picker-thumb" src="${escapeAttr(s.illustration_url)}" loading="lazy" decoding="async" alt="">` : ''}
      <div class="placeholder" style="--el-color:${primaryColor}">${initial}</div>
    `;
    const isCurrent = !!(spirit && spirit.id === id);
    const optionAria = t('picker.option.aria', {
      name,
      current: isCurrent ? t('picker.option.current') : ''
    });
    return `
      <div class="spirit-picker-option ${isCurrent ? 'current' : ''}" role="button" tabindex="0"
           aria-label="${escapeAttr(optionAria)}"
           data-spirit-id="${id}"
           style="--el-color:${primaryColor}"
           onclick="selectSpirit('${side}', '${id}')"
           onkeydown="onSpiritPickerOptionKey(event, '${side}', '${id}')">
        <div class="picker-image">${illus}</div>
        <div class="picker-name" title="${name}">${name}</div>
        <div class="picker-types">${tagsHTML}</div>
      </div>
    `;
  }).join('');
}

// ============================================================
// Picker 缩略图加载衔接
// 窗口化渲染已经把 DOM 里的 <img> 限制在十几~三十几个，不需要再做
// 按视口增删 src 的懒加载层。这里只处理三种加载状态：
//   · 插入后同一帧内就加载完成（缓存命中）：直接显示，不播淡入，
//     避免占位块闪现一下再淡出
//   · 真正需要下载：插入后的下一帧才启用 0.18s 淡入，完成后覆盖占位块
//   · 加载失败：隐藏 img，退回占位块（深色底 + 元素色细边框 + 首字）
// ============================================================
function _hydratePickerThumbs(scope) {
  if (!scope) return;
  const thumbs = scope.querySelectorAll('img.picker-thumb:not([data-thumb-ready])');
  if (!thumbs.length) return;
  thumbs.forEach(img => {
    img.dataset.thumbReady = '1';
    if (img.complete) {
      img.classList.add(img.naturalWidth > 0 ? 'is-loaded' : 'is-broken');
      return;
    }
    img.addEventListener('load', () => img.classList.add('is-loaded'), { once: true });
    img.addEventListener('error', () => img.classList.add('is-broken'), { once: true });
    // 下一帧仍未加载完成 → 说明确实要等下载，这时才需要淡入过渡
    requestAnimationFrame(() => {
      if (!img.classList.contains('is-loaded')) img.classList.add('is-fading');
    });
  });
}

// 按当前 filter 过滤 SPRITES，返回 [id, sprite] 列表。
//   - common   : 命中 OTHERS 中对应侧的 id
//   - elements : 精灵必须同时包含所有选中的系别（AND 关系；选 2 个系别
//                即可筛出"双系精灵"，单系精灵会被排除）
//   - text     : 精灵名 / pinyin / pinyin_initials 三者任一 includes 命中
// common / elements / text 三组筛选条件之间也是 AND 关系（必须同时满足）。
function filterSpirits(side, filter) {
  // 兼容中文/英文括号：把"（）"统一为"()"，避免用户用半角括号搜不到数据
  const normParens = str => (str || '').replace(/[（）]/g, ch => ch === '（' ? '(' : ')');
  // 精灵名/拼音/首字母/图鉴 id 都不含空格，因此搜索时同时去掉查询与字段
  // 中的所有空格，避免用户误打/复制时多一个空格导致搜不到。
  const stripSpaces = str => (str || '').replace(/\s+/g, '');
  const text = stripSpaces(normParens((filter.text || '').trim())).toLowerCase();
  const commonList = getCommonSpirits(side);
  const commonSet = new Set(commonList);
  const wantEls = filter.elements;   // Set<string>
  const all = SPRITES_ENTRIES;        // loadData 末尾预计算，避免每次按键重新分配
  const out = [];
  for (let i = 0; i < all.length; i++) {
    const [id, s] = all[i];
    if (filter.common && !commonSet.has(id)) continue;
    if (wantEls.size > 0) {
      const spiritEls = (s.types || []).map(t => stripXi(t));
      // AND：精灵必须包含每一个被选中的系别。
      // 例：选了"火"和"飞行"，只有同时是火系和飞行系的精灵才命中。
      let allMatch = true;
      for (const want of wantEls) {
        if (!spiritEls.includes(want)) { allMatch = false; break; }
      }
      if (!allMatch) continue;
    }
    if (text) {
      const name = stripSpaces(normParens(s.name || '')).toLowerCase();
      const nameEn = stripSpaces(normParens(s.name_en || '')).toLowerCase();
      const py = stripSpaces(normParens(s.pinyin || ''));
      const ini = stripSpaces(normParens(s.pinyin_initials || ''));
      let matched = name.includes(text) || nameEn.includes(text) || py.includes(text) || ini.includes(text);
      // 纯数字输入时，也按图鉴 id (hbid) 搜索
      if (!matched && /^\d+$/.test(text)) {
        matched = String(s.hbid ?? '').includes(text);
      }
      if (!matched) continue;
    }
    out.push(all[i]);
  }
  return out;
}

// ============================================================
// Picker grid 窗口化渲染
// 663 个选项一次性 innerHTML + 布局的成本极高：实测 6x CPU 节流的
// Chromium 上 innerHTML ≈ 360ms、随后的布局 ≈ 430ms，iOS WebKit 更慢，
// 表现就是点击精灵卡片后主线程被同步占满 1~2 秒、选择器迟迟不出现。
// 这里只渲染滚动视口附近的行（上下各留 2 行缓冲），未渲染的行用上下两个
// spacer 撑出等价高度；滚动时按需向下追加 / 向上前置，离视口太远的行会被
// 从 DOM 剔除，因此 DOM 数量始终保持在几十个以内。已渲染的卡片不重建，
// 避免图片反复卸载重载闪烁。行高 / 列数用最多 6 个卡片的探针实测。
// ============================================================
const PICKER_WINDOW_BUFFER_ROWS = 2;   // 视口上下各多渲染的行数
const PICKER_WINDOW_GROW_ROWS = 3;     // 每次滚动触发时追加/前置的行数
const PICKER_WINDOW_KEEP_ROWS = 4;     // 视口外最多保留的行数（超出即从 DOM 剔除）
const _pickerWindow = { attacker: null, defender: null };

function _pickerGridGap(inner) {
  const cs = getComputedStyle(inner);
  return parseFloat(cs.rowGap || cs.gap) || 0;
}

// 列数 / 行高测量结果按"容器宽度"缓存：同一宽度下不必每次都跑探针。
const _pickerGridMetricsCache = { attacker: null, defender: null };

// 探针：一次渲染最多 6 个卡片，实测列数（同一行内 top 相同的卡片数）与行高。
// 不解析 getComputedStyle().gridTemplateColumns —— WebKit 下它可能返回
// 未展开的 repeat(...)，按空格切分会把列数算成 1。
function _measurePickerGrid(side, inner, list) {
  const width = inner.clientWidth;
  const cached = _pickerGridMetricsCache[side];
  if (cached && Math.abs(cached.width - width) < 1) return cached;

  const gap = _pickerGridGap(inner);
  inner.innerHTML = _renderPickerOptionsHTML(side, list.slice(0, Math.min(6, list.length)));
  const probes = Array.from(inner.querySelectorAll('.spirit-picker-option'));
  const probeTop = probes.length ? probes[0].getBoundingClientRect().top : 0;
  const cols = Math.max(1, probes.filter(el => Math.abs(el.getBoundingClientRect().top - probeTop) < 1).length);
  const rowH = probes.length ? probes[0].getBoundingClientRect().height : 0;
  const metrics = { width, cols, rowH, gap };
  if (rowH > 0) _pickerGridMetricsCache[side] = metrics;
  return metrics;
}

// 计算上下 spacer 应当占的高度：
//   总高度 = rows*rowH + (rows-1)*gap（与全量渲染时完全一致）
//   top spacer 高度 + 其后的 gap = startRow 行的高度，保证首行位置精确。
function _pickerWindowSpacers(win) {
  const { rows, rowH, gap, startRow, endRow } = win;
  const stride = rowH + gap;
  const total = rows * rowH + Math.max(0, rows - 1) * gap;
  const viewRows = endRow - startRow;
  const topH = startRow > 0 ? startRow * stride - gap : 0;
  const contentH = viewRows * rowH + Math.max(0, viewRows - 1) * gap;
  const offsetOfFirst = topH > 0 ? topH + gap : 0;
  const remaining = total - offsetOfFirst - contentH;
  const bottomH = endRow < rows ? Math.max(0, remaining - gap) : Math.max(0, remaining);
  return { topH, bottomH };
}

function _createPickerSpacer(pos) {
  const el = document.createElement('div');
  el.className = 'picker-window-spacer';
  el.dataset.pos = pos;
  el.setAttribute('aria-hidden', 'true');
  return el;
}

// 滚动增量渲染后同步 spacer（行数变化 → 高度变化）
function _syncPickerWindowSpacers(win) {
  const { topH, bottomH } = _pickerWindowSpacers(win);
  const inner = win.inner;

  let top = inner.querySelector('.picker-window-spacer[data-pos="top"]');
  if (topH > 0) {
    if (!top) {
      top = _createPickerSpacer('top');
      inner.insertBefore(top, inner.firstElementChild);
    }
    top.style.height = `${topH}px`;
  } else if (top) {
    top.remove();
  }

  let bottom = inner.querySelector('.picker-window-spacer[data-pos="bottom"]');
  if (bottomH > 0) {
    if (!bottom) {
      bottom = _createPickerSpacer('bottom');
      inner.appendChild(bottom);
    }
    bottom.style.height = `${bottomH}px`;
  } else if (bottom) {
    bottom.remove();
  }
}

function _pickerWindowSliceHTML(win, startRow, endRow) {
  return _renderPickerOptionsHTML(
    win.side,
    win.list.slice(startRow * win.cols, Math.min(win.list.length, endRow * win.cols))
  );
}

// 全量重建窗口（打开选择器 / 筛选条件变化 / 大跨度跳动时）
function _renderPickerWindow(win, startRow, endRow) {
  win.startRow = startRow;
  win.endRow = endRow;
  const { topH, bottomH } = _pickerWindowSpacers(win);
  const top = topH > 0
    ? `<div class="picker-window-spacer" data-pos="top" aria-hidden="true" style="height:${topH}px"></div>`
    : '';
  const bottom = bottomH > 0
    ? `<div class="picker-window-spacer" data-pos="bottom" aria-hidden="true" style="height:${bottomH}px"></div>`
    : '';
  // 整块替换后旧节点全部失效
  win.inner.innerHTML = top + _pickerWindowSliceHTML(win, startRow, endRow) + bottom;
  _hydratePickerThumbs(win.inner);
}

// 增量追加（dir='down'）/ 前置（dir='up'）若干行，返回是否真的扩了窗口。
// 前置时 top spacer 同步缩短同样的高度，两者抵消 → scrollTop 不需要补偿。
function _growPickerWindow(win, dir) {
  let html = null;
  if (dir === 'down') {
    const endRow = Math.min(win.rows, win.endRow + PICKER_WINDOW_GROW_ROWS);
    if (endRow <= win.endRow) return false;
    html = _pickerWindowSliceHTML(win, win.endRow, endRow);
    win.endRow = endRow;
  } else {
    const startRow = Math.max(0, win.startRow - PICKER_WINDOW_GROW_ROWS);
    if (startRow >= win.startRow) return false;
    html = _pickerWindowSliceHTML(win, startRow, win.startRow);
    win.startRow = startRow;
  }

  if (dir === 'down') {
    const bottomSpacer = win.inner.querySelector('.picker-window-spacer[data-pos="bottom"]');
    if (bottomSpacer) bottomSpacer.insertAdjacentHTML('beforebegin', html);
    else win.inner.insertAdjacentHTML('beforeend', html);
  } else {
    const topSpacer = win.inner.querySelector('.picker-window-spacer[data-pos="top"]');
    if (topSpacer) topSpacer.insertAdjacentHTML('afterend', html);
    else win.inner.insertAdjacentHTML('afterbegin', html);
  }
  _syncPickerWindowSpacers(win);
  _hydratePickerThumbs(win.inner);
  return true;
}

// 把离视口太远的行从 DOM 剔除（spacer 同步补高，可视位置完全不变），
// 避免长时间上下滚动后 DOM 无限增长。
function _trimPickerWindow(win) {
  const scrollTop = win.inner.scrollTop;
  const firstVisible = Math.floor(scrollTop / win.stride);
  const lastVisible = Math.ceil((scrollTop + win.inner.clientHeight) / win.stride);
  const minRow = Math.max(0, firstVisible - PICKER_WINDOW_BUFFER_ROWS - PICKER_WINDOW_KEEP_ROWS);
  const maxRow = Math.min(win.rows, lastVisible + PICKER_WINDOW_BUFFER_ROWS + PICKER_WINDOW_KEEP_ROWS);
  if (minRow <= win.startRow && maxRow >= win.endRow) return;

  // 上方：删掉行 [startRow, minRow)
  if (minRow > win.startRow) {
    const els = win.inner.querySelectorAll('.spirit-picker-option');
    const removeCount = (minRow - win.startRow) * win.cols;
    for (let i = 0; i < removeCount && i < els.length; i++) els[i].remove();
    win.startRow = minRow;
  }
  // 下方：删掉行 [maxRow, endRow)
  if (maxRow < win.endRow) {
    const els = win.inner.querySelectorAll('.spirit-picker-option');
    const keepCount = Math.max(0, maxRow * win.cols - win.startRow * win.cols);
    for (let i = els.length - 1; i >= keepCount; i--) els[i].remove();
    win.endRow = maxRow;
  }
  _syncPickerWindowSpacers(win);
}

function _onPickerGridScroll(side) {
  const win = _pickerWindow[side];
  if (!win || !win.inner.isConnected) return;
  const buffer = PICKER_WINDOW_BUFFER_ROWS;
  const scrollTop = win.inner.scrollTop;
  const viewRows = Math.max(1, Math.ceil(win.inner.clientHeight / win.stride));
  const firstVisible = Math.floor(scrollTop / win.stride);
  const lastVisible = firstVisible + viewRows;
  // 当前窗口已覆盖视口 + 缓冲
  if (lastVisible + buffer <= win.endRow && firstVisible - buffer >= win.startRow) {
    _trimPickerWindow(win);
    return;
  }

  const windowRows = Math.max(1, win.endRow - win.startRow);
  // 与上面的"已覆盖"判断严格互补：
  //   下方剩余行 = endRow - lastVisible，不足 buffer → needDown > 0
  //   上方剩余行 = firstVisible - startRow，不足 buffer → needUp > 0
  // （旧写法把 buffer 减在了 firstVisible 一侧，导致向上必须先滚出
  //   2~3 行空白才开始补行。）
  const needDown = lastVisible + buffer - win.endRow;
  const needUp = win.startRow + buffer - firstVisible;
  // 位移超过一整个窗口（拖滚动条直接跳、惯性长滑）：按新位置整块重建，
  // 不要逐行增量扩，否则一次跳转要插入上百行。
  if (needDown > windowRows || needUp > windowRows) {
    const startRow = Math.min(win.rows - 1, Math.max(0, firstVisible - buffer));
    _renderPickerWindow(win, startRow, Math.min(win.rows, startRow + windowRows));
    win.inner.scrollTop = scrollTop;
    return;
  }
  // 少量越界：按行增量扩，已渲染的卡片不重建
  for (let guard = 0; guard < 8; guard++) {
    const down = lastVisible + buffer - win.endRow;
    const up = win.startRow + buffer - firstVisible;
    if (down > 0) {
      if (!_growPickerWindow(win, 'down')) break;
    } else if (up > 0) {
      if (!_growPickerWindow(win, 'up')) break;
    } else {
      break;
    }
  }
  _trimPickerWindow(win);
}

// 初始化（或重建）某一侧选择器的窗口。opts.scrollTop 用于恢复上次滚动位置。
function _initPickerGrid(side, opts) {
  const inner = document.querySelector(`#${side}-picker-grid > .spirit-picker-grid-inner`);
  if (!inner) return;
  _pickerWindow[side] = null;

  const list = filterSpirits(side, state.spiritPickerFilter[side]);

  // 空结果：直接渲染空态文案（无需窗口化）
  if (!list.length) {
    inner.innerHTML = _renderPickerOptionsHTML(side, list);
    return;
  }

  const { cols, rowH, gap } = _measurePickerGrid(side, inner, list);
  if (!rowH) {
    // 面板不可见 / 极端布局下量不到行高：退化为一次性渲染（不影响功能）
    inner.innerHTML = _renderPickerOptionsHTML(side, list);
    _hydratePickerThumbs(inner);
    return;
  }

  const rows = Math.ceil(list.length / cols);
  const stride = rowH + gap;
  const viewH = inner.clientHeight || 438;
  const windowRows = Math.max(1, Math.ceil(viewH / stride)) + PICKER_WINDOW_BUFFER_ROWS * 2;
  const total = rows * rowH + Math.max(0, rows - 1) * gap;
  const maxScroll = Math.max(0, total - viewH);
  const desired = Math.min(maxScroll, Math.max(0, (opts && opts.scrollTop) || 0));

  let startRow = Math.max(0, Math.floor(desired / stride) - PICKER_WINDOW_BUFFER_ROWS);
  startRow = Math.min(startRow, rows - 1);
  const endRow = Math.min(rows, startRow + windowRows);

  const win = {
    side, inner, list, cols, rowH, gap, stride, rows,
    startRow: -1, endRow: -1,
    width: inner.clientWidth,
  };
  _pickerWindow[side] = win;
  _renderPickerWindow(win, startRow, endRow);

  if (inner.dataset.pickerWinBound !== '1') {
    inner.dataset.pickerWinBound = '1';
    inner.addEventListener('scroll', () => _onPickerGridScroll(side), { passive: true });
  }
  // 始终显式设置滚动位置：innerHTML 替换后浏览器可能保留旧的 scrollTop，
  // 而窗口是从 desired 处渲染的。若旧位置仍落在总高度内，scrollTop 不会变化、
  // 也不会触发 scroll 事件，视口就会停在 bottom spacer 的空白里（直到用户
  // 再滚一下才恢复）。这里同时主动同步一次窗口，避免依赖事件。
  inner.scrollTop = desired;
  _onPickerGridScroll(side);
}

// 渲染 picker 顶部的 toolbar：搜索框（内含"常见"chip + × 清空按钮）+ 系别 chip 行。
function renderPickerToolbar(side, filter) {
  const commonActive = filter.common ? ' active' : '';
  const commonList = (side === 'attacker' ? OTHERS.common_attackers : OTHERS.common_defenders) || [];

  const elementChips = PICKER_ELEMENT_KEYS.map(key => {
    const el = ELEMENTS[key];
    if (!el) return '';
    const isActive = filter.elements.has(key);
    const elName = displayEl(el);
    const iconHTML = el.iconUrl
      ? `<img class="chip-icon" src="${el.iconUrl}" loading="lazy" alt="${elName}">`
      : `<span class="chip-emoji" aria-hidden="true">${el.emoji}</span>`;
    const tipKey = filter.elements.has(key)
      ? 'picker.element.cancel'
      : (filter.elements.size >= 2 ? 'picker.element.max' : 'picker.element.filter');
    return `<button type="button" class="spirit-picker-chip element-chip${isActive ? ' active' : ''}"
              data-element="${key}"
              onclick="togglePickerElement('${side}', '${key}')"
              aria-pressed="${isActive ? 'true' : 'false'}"
              title="${t('picker.element.title', { element: elName, tip: t(tipKey) })}">${iconHTML}</button>`;
  }).join('');

  const searchVal = escapeAttr(filter.text || '');

  return `
    <div class="spirit-picker-toolbar">
      <div class="spirit-picker-search">
        <svg class="search-icon" xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
          <path d="M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001c.03.04.062.078.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1.007 1.007 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z"/>
        </svg>
        <input id="${side}-picker-search" type="text" inputmode="search"
               value="${searchVal}"
               oninput="onPickerSearchInput('${side}', this.value)"
               placeholder="${t('picker.search.placeholder')}"
               aria-label="${t('picker.search.aria')}">
      </div>
      <button type="button" class="spirit-picker-chip common${commonActive}"
              onclick="togglePickerCommon('${side}')"
              aria-pressed="${filter.common ? 'true' : 'false'}"
              title="${filter.common ? t('picker.common.on') : t('picker.common.off')}">
        <svg class="chip-icon" xmlns="http://www.w3.org/2000/svg" width="64" height="64" fill="currentColor" viewBox="0 0 256 256" aria-hidden="true" focusable="false"><path d="M234.29,114.85l-45,38.83L203,211.75a16.4,16.4,0,0,1-24.5,17.82L128,198.49,77.47,229.57A16.4,16.4,0,0,1,53,211.75l13.76-58.07-45-38.83A16.46,16.46,0,0,1,31.08,86l59-4.76,22.76-55.08a16.36,16.36,0,0,1,30.27,0l22.75,55.08,59,4.76a16.46,16.46,0,0,1,9.37,28.86Z"></path></svg>
      </button>
      ${elementChips}
    </div>
  `;
}

// ============ Picker Toolbar 自适应布局 ============
// 目标：让搜索行 + 18 个系别 chip（+ "常" chip = 20 个 grid item）
// 在任意容器宽度下，元素等大且无右边缘留白，且 toolbar 背景/边框能
// 完整包裹所有行（不溢出到下方内容）；同时避免"最后一行只塞 2 个徽章"
// 这类视觉不平衡的残缺布局，强制选择行行填满的方案（3 行×9 或 4 行×6）。
//
// 实现要点：
// - .spirit-picker-toolbar 是 `repeat(N, 1fr)` 的 grid，列数 N 由 JS 写入 --cols。
// - 1fr 列在数学上必然填满容器宽度，所以 N 变化时不会出现"右边少一截"。
// - 搜索行 grid-column: span (N-1) 跨多列，"常" chip 占 1 列。
// - 每个 chip 内部用 width: 100% + aspect-ratio: 1 保证正方形。
// - N 的选取：根据当前内宽 + gap 反算 chip 边长，在所有合法 N 中
//   选"chip 边长最接近理想值、且最后一行无残留徽章"的那个：
//     评分 = -|chip-理想| - uglinessPenalty*25 - rowPenalty*2
//   uglinessPenalty = 最后一行缺格数 / N（0 表示 clean，越大越残缺），
//   重罚使 N=8/7/5 等"残缺"方案被淘汰，只剩 N=9（3 行）或 N=6（4 行）。
// - toolbar 高度 = (1 + ceil(18/N)) 行 × chip 边长 + 行间 gap + 上下 padding，
//   这个高度必须严格覆盖所有 grid item，否则背景/边框不会包裹溢出的行。
const PICKER_CHIP_IDEAL = 34;   // 理想 chip 边长
const PICKER_CHIP_MIN   = 22;   // 最小可接受 chip 边长
const PICKER_CHIP_TOTAL = 18;   // 系别 chip 总数（grid item 之一）

function fitPickerToolbar(toolbar) {
  if (!toolbar || !toolbar.isConnected) return;
  const cs = getComputedStyle(toolbar);
  const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
  const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  // CSS 里 grid 的 gap
  const gap = parseFloat(cs.rowGap || cs.gap) || 6;
  const innerW = toolbar.clientWidth - padX;
  if (innerW <= 0) return;

  // 遍历候选 N（从大到小），挑 chip 边长最接近理想值、
  // 且最后一行无"残留徽章"（要么 0，要么满行）的那个。
  //
  // 为什么加"丑陋度"惩罚：N=8 会产生 4 行但最后一行只剩 2 个徽章的"残缺"布局
  // （rows 2-3 = 8, row 4 = 2）。这种布局视觉上不平衡，用户偏好以下两种之一：
  //   A. 3 行 × 9 列（chip 小一些，N=9），18 个徽章填满 2 行
  //   B. 4 行 × 6 列（chip 大一些，N=6），18 个徽章填满 3 行
  // 两者都"行行满"。N=8/7 等"残缺"方案重罚淘汰。
  let bestN = 3, bestSize = 0, bestScore = -Infinity;
  for (let n = 18; n >= 3; n--) {
    const size = (innerW - (n - 1) * gap) / n;
    if (size < PICKER_CHIP_MIN) continue;
    // 行数 = 1（search+常）+ ceil(18/n)（18 个系别占的行数）
    const elementRows = Math.ceil(PICKER_CHIP_TOTAL / n);
    const totalRows = 1 + elementRows;
    // 最后一行的"空缺"格数 = n*elementRows - 18
    //   = 0  → 最后一行满（clean，例如 N=9→2×9=18，N=6→3×6=18）
    //   > 0  → 最后一行不满，缺 (n - lastRowCount) 个徽章
    const lastRowCount = n * elementRows - PICKER_CHIP_TOTAL;
    // 丑陋度 = 缺格数 / n（0=clean, 越大越不平衡）
    const ugliness = lastRowCount > 0 ? lastRowCount / n : 0;
    // 丑陋惩罚：每缺 1% 的格子扣 40 分（重罚，让 clean 方案在 chip 大小相近时必胜）
    const uglinessPenalty = ugliness * 40;
    // 行数惩罚：每超出 3 行扣 2 分（轻微，避免 5+ 行布局）
    const rowPenalty = Math.max(0, totalRows - 3) * 2;
    // 越接近理想值越好；同等接近时偏好 N 大的
    const score = -Math.abs(size - PICKER_CHIP_IDEAL) - uglinessPenalty - rowPenalty + n * 0.001;
    if (score > bestScore) {
      bestN = n;
      bestSize = size;
      bestScore = score;
    }
  }
  // 兜底：若所有 N 都不满足最小边长（极端窄），用最小 N
  if (bestSize === 0) {
    bestN = 3;
    bestSize = (innerW - (bestN - 1) * gap) / bestN;
  }

  toolbar.style.setProperty('--cols', String(bestN));
  // search 跨 N-1 列，剩 1 列给 "常" chip。
  toolbar.style.setProperty('--search-span', String(Math.max(1, bestN - 1)));

  // 关键修复：行数必须 = 1（search+常）+ ceil(18/N)（系别占的行），
  // 之前用 ceil(20/N) 算错，导致 N<=8 时高度少了 1 行，4 行的内容
  // 溢出 toolbar 边界、背景不包裹、第 4 行 chip 落到下面的卡片上重叠。
  const elementRows = Math.ceil(PICKER_CHIP_TOTAL / bestN);
  const totalRows = 1 + elementRows;
  const targetH = totalRows * bestSize + (totalRows - 1) * gap + padY;
  toolbar.style.height = `${targetH}px`;
}

// 监听所有 toolbar 的尺寸变化；toolbar 是动态创建的（renderSpiritPicker 重建），
// 所以用 MutationObserver 跟踪新增/移除的 toolbar。
const _pickerToolbarSet = new Set();
const _pickerToolbarRO = new ResizeObserver(entries => {
  for (const e of entries) fitPickerToolbar(e.target);
});
const _pickerToolbarMO = new MutationObserver(() => {
  document.querySelectorAll('.spirit-picker-toolbar').forEach(t => {
    if (!_pickerToolbarSet.has(t)) {
      _pickerToolbarSet.add(t);
      _pickerToolbarRO.observe(t);
      fitPickerToolbar(t);
    }
  });
  // 清理已移除的
  for (const t of _pickerToolbarSet) {
    if (!t.isConnected) {
      _pickerToolbarRO.unobserve(t);
      _pickerToolbarSet.delete(t);
    }
  }
});

// 启动观察（DOMContentLoaded 后保证 body 已存在）
function startPickerToolbarAutoFit() {
  _pickerToolbarMO.observe(document.body, { childList: true, subtree: true });
  // 兜底：立即跑一遍 + 监听 window resize
  document.querySelectorAll('.spirit-picker-toolbar').forEach(t => {
    if (!_pickerToolbarSet.has(t)) {
      _pickerToolbarSet.add(t);
      _pickerToolbarRO.observe(t);
    }
    fitPickerToolbar(t);
  });
  window.addEventListener('resize', () => {
    document.querySelectorAll('.spirit-picker-toolbar').forEach(fitPickerToolbar);
    // 容器宽度变化（窗口缩放 / 手机横竖屏切换）→ 列数与行高都可能变，
    // 重新测量并重建窗口，保持当前滚动位置。
    for (const side of ['attacker', 'defender']) {
      const win = _pickerWindow[side];
      if (!win || !win.inner.isConnected) continue;
      if (Math.abs(win.inner.clientWidth - win.width) < 1) continue;
      _initPickerGrid(side, { scrollTop: win.inner.scrollTop });
    }
  });
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startPickerToolbarAutoFit);
} else {
  startPickerToolbarAutoFit();
}

function renderSpiritArea(side, opts) {
  const spirit = side === 'attacker' ? state.attacker : state.defender;
  // 处于“选择中”或尚未选精灵 → 渲染选择器
  if (state.spiritPicking[side] || !spirit) {
    renderSpiritPicker(side, opts);
  } else {
    renderSpiritCard(side, opts);
  }
  // 面板重渲染时同步中心交换按钮的可用态（两侧都已选 → 显示）
  _syncSwapBtn();
}

function renderSpiritPicker(side, opts) {
  const selectArea = document.getElementById(`${side}-select-area`);
  const skillsSection = document.getElementById(`${side}-skills`);
  const statsSection = document.getElementById(`${side}-stats`);
  const spirit = side === 'attacker' ? state.attacker : state.defender;

  // 处于选择中时，属性配置与技能列表应隐藏（待新精灵确定后再渲染）
  skillsSection.style.display = 'none';
  statsSection.style.display = 'none';

  const titleText = t(side === 'attacker' ? 'picker.title.attacker' : 'picker.title.defender');
  // 始终渲染“取消”按钮，未选精灵时用 is-hidden 保留占位，避免排版跳动
  const cancelHiddenCls = spirit ? '' : ' is-hidden';
  const cancelBtn = `<button class="picker-btn${cancelHiddenCls}" type="button" onclick="exitSpiritPicker('${side}')" aria-label="${t('picker.cancel.aria')}" tabindex="${spirit ? 0 : -1}">${t('picker.cancel')}</button>`;

  const filter = state.spiritPickerFilter[side];
  const toolbarHTML = renderPickerToolbar(side, filter);
  // skipAnimation 走 inline style：element 创建时就抑制 spiritAreaIn，
  // 比 body class 路线可靠（body class 移除时浏览器会重新计算 style，可能反而触发动画）。
  const animAttr = (opts && opts.skipAnimation) ? ' style="animation: none"' : '';

  selectArea.innerHTML = `
    <div class="spirit-picker"${animAttr}>
      <div class="spirit-picker-header">
        <span class="picker-title">${titleText}</span>
        ${cancelBtn}
      </div>
      ${toolbarHTML}
      <div class="spirit-picker-grid" id="${side}-picker-grid"><div class="spirit-picker-grid-inner"></div></div>
    </div>
  `;
  // 立即算一次列数（避免 MutationObserver 异步触发导致的视觉跳动）
  const tb = selectArea.querySelector('.spirit-picker-toolbar');
  if (tb) fitPickerToolbar(tb);
  // grid 只渲染视口附近的行（见 Picker grid 窗口化渲染）
  _initPickerGrid(side, { scrollTop: opts && opts.pickerScrollTop });
}

// 增量更新 grid（仅在搜索/筛选输入变化时调用，避免重渲 toolbar 失去焦点）。
// 注意：滚动 + grid 在内层 .spirit-picker-grid-inner 上（外层只负责高度/对齐，
// 见 styles.css 注释）；筛选变化后列表整体变了，窗口从顶部重新开始。
function refreshPickerGrid(side) {
  _initPickerGrid(side, { scrollTop: 0 });
}

// 增量更新 toolbar 中各 chip 的 active 状态（不重建 DOM，因此 spirit-picker
// 上的 spiritAreaIn 动画不会被重播）。搜索框 input 不在此处触碰。
function refreshPickerToolbar(side) {
  const toolbar = document.querySelector(`#${side}-select-area .spirit-picker-toolbar`);
  if (!toolbar) return;
  const filter = state.spiritPickerFilter[side];

  // 常见 chip
  const commonChip = toolbar.querySelector('.spirit-picker-chip.common');
  if (commonChip) {
    commonChip.classList.toggle('active', filter.common);
    commonChip.setAttribute('aria-pressed', filter.common ? 'true' : 'false');
    commonChip.title = filter.common
      ? t('picker.common.on')
      : t('picker.common.off');
  }

  // 系别 chip
  toolbar.querySelectorAll('.element-chip').forEach(chip => {
    const key = chip.dataset.element;
    const el = ELEMENTS[key];
    if (!el) return;
    const active = filter.elements.has(key);
    chip.classList.toggle('active', active);
    chip.setAttribute('aria-pressed', active ? 'true' : 'false');
    const tipKey = active
      ? 'picker.element.cancel'
      : (filter.elements.size >= 2 ? 'picker.element.max' : 'picker.element.filter');
    chip.title = t('picker.element.title', { element: displayEl(el), tip: t(tipKey) });
  });
}

// --- Picker interactions (search + filter chips) ---

function onPickerSearchInput(side, val) {
  state.spiritPickerFilter[side].text = val;
  refreshPickerGrid(side);
}
// chip 切换和清除筛选全部走增量更新：仅刷新 chip 高亮 + grid，
// 不重建 spirit-picker 容器，避免重播 spiritAreaIn 动画。
function togglePickerCommon(side) {
  state.spiritPickerFilter[side].common = !state.spiritPickerFilter[side].common;
  refreshPickerToolbar(side);
  refreshPickerGrid(side);
}
function togglePickerElement(side, elKey) {
  const filter = state.spiritPickerFilter[side];
  if (filter.elements.has(elKey)) {
    filter.elements.delete(elKey);
  } else {
    // 最多选 2 个：第 3 次点击直接忽略（用户需先取消一个）
    if (filter.elements.size >= 2) return;
    filter.elements.add(elKey);
  }
  refreshPickerToolbar(side);
  refreshPickerGrid(side);
}
function resetPickerFilter(side) {
  const f = state.spiritPickerFilter[side];
  f.text = '';
  f.common = false;
  f.elements = new Set();
  // 同步搜索框 UI
  const input = document.getElementById(`${side}-picker-search`);
  if (input) input.value = '';
  refreshPickerToolbar(side);
  refreshPickerGrid(side);
}

function renderSpiritCard(side, opts) {
  const spirit = side === 'attacker' ? state.attacker : state.defender;
  if (!spirit) return;
  const selectArea = document.getElementById(`${side}-select-area`);
  const skillsSection = document.getElementById(`${side}-skills`);
  const types = (spirit.types || []).map(raw => elOf(raw));
  const primaryColor = types[0]?.color || '#888';
  const tagsHTML = types.map(el =>
    el.iconUrl
      ? `<img class="type-icon" src="${el.iconUrl}" loading="lazy" alt="${escapeAttr(displayEl(el))}">`
      : `<span class="type-tag" style="--tag-color:${el.color};--tag-bg:${el.color}20;">${el.emoji} ${displayEl(el)}</span>`
  ).join('');
  const spiritName = displayName(spirit);
  const initial = escapeAttr(spiritName.slice(0, 1));
  const illus = spirit.illustration_url
    ? `<img src="${spirit.illustration_url}" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'placeholder',textContent:'${initial}',style:'--el-color:${primaryColor}'}))">`
    : `<div class="placeholder" style="--el-color:${primaryColor}">${initial}</div>`;
  // skipAnimation 走 inline style：element 创建时就抑制 spiritAreaIn，
  // 比 body class 路线可靠（见 renderSpiritPicker 注释）。
  const skipAnim = !!(opts && opts.skipAnimation);
  const animStyle = skipAnim ? '; animation: none' : '';
  const changeAria = t('spirit.changeAria', {
    side: t(side === 'attacker' ? 'side.attacker' : 'side.defender'),
    name: spiritName
  });
  selectArea.innerHTML = `
    <div class="spirit-card" role="button" tabindex="0"
         aria-label="${escapeAttr(changeAria)}"
         onclick="enterSpiritPicker('${side}')"
         onkeydown="onSpiritCardKey(event, '${side}')"
         style="--el-color:${primaryColor}${animStyle}">
      <div class="spirit-image">${illus}</div>
      <div class="name">${spiritName}</div>
      <div class="type-tags">${tagsHTML}</div>
      <div class="change-hint">${t('spirit.changeHint')}</div>
    </div>
  `;
  skillsSection.style.display = 'block';
  renderSkills(side);
  renderStatsConfig(side);
  renderModIcons(side);
  if (side === 'attacker') renderPowerBoostChip();
}

// 进入/退出“选择中”状态
// 滚动位置读写都走内层 .spirit-picker-grid-inner（外层不滚动，见 styles.css 注释）。
function enterSpiritPicker(side) {
  state.spiritPicking[side] = true;
  // 保留上次筛选状态与滚动位置（滚动恢复由 _initPickerGrid 直接把窗口定位到目标行）
  renderSpiritArea(side, { pickerScrollTop: state._pickerScrollTop[side] || 0 });
  // 星标按钮 → 重置按钮（220ms 淡出 → 切换 → 220ms 淡入）
  _swapLabelAction(side, true);
}
function exitSpiritPicker(side) {
  // 保存当前滚动位置，下次打开时恢复
  const inner = document.querySelector(`#${side}-picker-grid > .spirit-picker-grid-inner`);
  state._pickerScrollTop[side] = inner ? inner.scrollTop : 0;
  state.spiritPicking[side] = false;
  renderSpiritArea(side);
  // 重置按钮 → 星标按钮
  _swapLabelAction(side, false);
}

// 选择一个精灵
function selectSpirit(side, id) {
  const s = SPRITES[id];
  if (!s) return;
  // 给精灵对象附带 id 字段（便于在选择器中识别当前选中项）
  const spirit = { id, ...s };
  // 切换精灵：清空该侧 customSkillPrevSkill（保存的 idx 是上一只精灵的，
  // 新精灵技能池不同，idx 不再适用；onCustomSkillInput 未命中分支会 fallback 到 opts[0]）
  state.customSkillPrevSkill[side] = null;
  if (side === 'attacker') {
    state.attacker = spirit;
    // 加载该精灵攻击方侧的全部可调配置（性格/个体/buff/skill）。
    // 命中存档则整体回放；未命中则走默认（性格默认 + 个体默认 +
    // buff 全 0 + 第一个技能）。每条 entry 包含该侧所有可调字段，
    // 保证"读到的就是该精灵在此侧的全部设置"。
    const opts = getAttackSkillOptions(spirit);
    const savedA = loadSpiritConfig(id, 'attacker');
    if (savedA) {
      state.attackerNature = { up: savedA.nature.up, down: savedA.nature.down };
      state.attackerIVs    = savedA.ivs.slice();
      state.attackerBuff   = { atk: savedA.buff.atk || 0, matk: savedA.buff.matk || 0 };
      state.attackerSpeed  = savedA.buff.spd   || 0;
      state.attackerPowerBoost = savedA.buff.power || 0;
      state.attackerCombo  = savedA.buff.combo || 0;
      state.skillModInputs.attacker = { ...(savedA.skillModInputs || {}) };
      // 技能 id 可能因精灵 / 数据更新失效，找不到对应 idx 就回退到第一个
      const restoredIdx = savedA.skillId
        ? opts.findIndex(sk => sk.id === savedA.skillId)
        : -1;
      if (restoredIdx >= 0) {
        state.attackSkill    = opts[restoredIdx];
        state.attackSkillIdx = restoredIdx;
        state.customSkillResolved.attacker = null;
        state.customSkillInput.attacker    = '';
      } else if (savedA.skillId && SKILLS[savedA.skillId] && SKILLS[savedA.skillId].category === '攻击') {
        // 自定义技能：保存的 id 在 SKILLS 中但不在该精灵技能池里
        const customSk = SKILLS[savedA.skillId];
        state.attackSkill    = { id: savedA.skillId, ...customSk };
        state.attackSkillIdx = CUSTOM_SKILL_IDX;
        state.customSkillResolved.attacker = state.attackSkill;
        state.customSkillInput.attacker    = displayName(customSk);
      } else {
        state.attackSkill    = opts[0] || null;
        state.attackSkillIdx = state.attackSkill ? 0 : -1;
        state.customSkillResolved.attacker = null;
        state.customSkillInput.attacker    = '';
      }
    } else {
      state.attackerNature     = { ...DEFAULT_NATURE.attacker };
      state.attackerIVs        = DEFAULT_IVS.attacker.slice();
      state.attackerBuff       = { atk: 0, matk: 0 };
      state.attackerSpeed      = 0;
      state.attackerPowerBoost = 0;
      state.attackerCombo      = 0;
      state.skillModInputs.attacker = {};
      state.attackSkill        = opts[0] || null;
      state.attackSkillIdx     = state.attackSkill ? 0 : -1;
      state.customSkillResolved.attacker = null;
      state.customSkillInput.attacker    = '';
    }
    state.spiritPicking.attacker = false;
    // 保存滚动位置以便下次打开时恢复
    { const g = document.querySelector('#attacker-picker-grid > .spirit-picker-grid-inner'); state._pickerScrollTop.attacker = g ? g.scrollTop : 0; }
    renderSpiritArea('attacker');
    _scrollSkillListToSelected('attacker');
  } else if (side === 'defender') {
    state.defender = spirit;
    // 加载该精灵防御方侧的全部可调配置（性格/个体/buff/skill）。
    const opts = getDefenseSkillOptions(spirit);
    const savedD = loadSpiritConfig(id, 'defender');
    if (savedD) {
      state.defenderNature = { up: savedD.nature.up, down: savedD.nature.down };
      state.defenderIVs    = savedD.ivs.slice();
      state.defenderBuff   = { def: savedD.buff.def || 0, mdef: savedD.buff.mdef || 0 };
      state.defenderSpeed  = savedD.buff.spd   || 0;
      state.skillModInputs.defender = { ...(savedD.skillModInputs || {}) };
      // 防御方第一项是 "无"（id='__none__'），不传 skillId 时默认 0
      const restoredIdx = savedD.skillId
        ? opts.findIndex(sk => sk.id === savedD.skillId)
        : -1;
      if (restoredIdx >= 0) {
        state.defenseSkill    = opts[restoredIdx];
        state.defenseSkillIdx = restoredIdx;
        state.customSkillResolved.defender = null;
        state.customSkillInput.defender    = '';
      } else if (savedD.skillId && SKILLS[savedD.skillId] && SKILLS[savedD.skillId].category === '防御') {
        // 自定义技能：保存的 id 在 SKILLS 中但不在该精灵技能池里
        const customSk = SKILLS[savedD.skillId];
        state.defenseSkill    = { id: savedD.skillId, ...customSk };
        state.defenseSkillIdx = CUSTOM_SKILL_IDX;
        state.customSkillResolved.defender = state.defenseSkill;
        state.customSkillInput.defender    = displayName(customSk);
      } else {
        state.defenseSkill    = opts[0]; // "无"
        state.defenseSkillIdx = 0;
        state.customSkillResolved.defender = null;
        state.customSkillInput.defender    = '';
      }
    } else {
      state.defenderNature = { ...DEFAULT_NATURE.defender };
      state.defenderIVs    = DEFAULT_IVS.defender.slice();
      state.defenderBuff   = { def: 0, mdef: 0 };
      state.defenderSpeed  = 0;
      state.skillModInputs.defender = {};
      state.defenseSkill    = opts[0]; // "无"
      state.defenseSkillIdx = 0;
      state.customSkillResolved.defender = null;
      state.customSkillInput.defender    = '';
    }
    state.spiritPicking.defender = false;
    // 保存滚动位置以便下次打开时恢复
    { const g = document.querySelector('#defender-picker-grid > .spirit-picker-grid-inner'); state._pickerScrollTop.defender = g ? g.scrollTop : 0; }
    renderSpiritArea('defender');
    _scrollSkillListToSelected('defender');
    // 防御方精灵换 → 攻击方 power-badge 颜色依赖防御方减伤率，需刷新
    if (state.attacker) renderSkills('attacker');
  }
  // 选择精灵 = 退出选择器：重置按钮 → 星标按钮（与 exitSpiritPicker 同款 220ms 过渡）
  _swapLabelAction(side, false);
  calculateDamage();
}

// 交换双方精灵：不交换任何配置，等同于双方各自重新选择对方的精灵——
// selectSpirit 会按 (精灵, 该侧) 加载各自的记忆配置（无记忆则用该侧默认值），
// 技能也随新精灵的技能池重新解析。
function swapSpirits() {
  const attackerId = state.attacker && state.attacker.id;
  const defenderId = state.defender && state.defender.id;
  if (!attackerId || !defenderId) return;
  // 顺序无关：两侧配置各自从独立存档读取
  selectSpirit('attacker', defenderId);
  selectSpirit('defender', attackerId);
}

// 中心交换按钮：未选齐双方时隐藏但保留占位（宽松布局不跳动），并禁用。
function _syncSwapBtn() {
  const btn = document.getElementById('seal-swap-btn');
  if (!btn) return;
  const ready = !!(state.attacker && state.defender);
  btn.classList.toggle('is-hidden', !ready);
  btn.disabled = !ready;
}

// ============================================================
// STATS CONFIG: 3x2 grid, clickable nature & IV slots
// ============================================================
function renderStatsConfig(side) {
  const spirit = side === 'attacker' ? state.attacker : state.defender;
  if (!spirit) return;
  const statsSection = document.getElementById(`${side}-stats`);
  const grid = document.getElementById(`${side}-stats-grid`);
  statsSection.style.display = 'block';

  const nature = getNature(side);
  const ivs = getIVs(side);
  const ivFull = ivs.length >= MAX_IV;

  // Buff chips in title (replaces old "个体 X/3 / 性格 ↑A / ↓B" text)
  renderBuffChips(side);

  // Build 3x2 grid
  const dyn = getDisplayDynamicMods();
  grid.innerHTML = STAT_KEYS.map(statKey => {
    const isUp   = nature.up   === statKey;
    const isDown = nature.down === statKey;
    const hasIV  = ivs.includes(statKey);
    const finalVal = getDisplayStatValue(side, statKey, dyn);
    const statLabel = t(`stat.${statKey}`);
    const natureState = t(isUp ? 'nature.up' : isDown ? 'nature.down' : 'nature.unset');
    const ivState = t(hasIV ? 'iv.selected' : 'iv.unselected');
    const natureAria = t('stat.nature.aria', { stat: statLabel, state: natureState });
    const natureTitle = t('stat.nature.title', { state: natureState });
    const ivAria = t('stat.iv.aria', { stat: statLabel, state: ivState });
    const ivTitle = t('stat.iv.title', { state: ivState });
    // Determine if this slot can be assigned (only if both natures are not yet set, and slot is empty)
    // The slot is "available" if: (no up and no down) OR (only up set and this slot is not the up) OR (only down set and this slot is not the down)
    const noNature = !nature.up && !nature.down;
    const onlyUp   = nature.up && !nature.down;
    const onlyDown = !nature.up && nature.down;
    const natureAvailable = (isUp || isDown)
      ? false // already set, click clears
      : (noNature || onlyUp || onlyDown);
    const ivAddable = !hasIV && !ivFull;
    return `
      <div class="stat-cell" data-stat="${statKey}">
        <div class="nature-slot ${isUp ? 'up' : ''} ${isDown ? 'down' : ''} ${!isUp && !isDown && !natureAvailable ? 'disabled' : ''}"
             role="button" tabindex="${(!isUp && !isDown && !natureAvailable) ? -1 : 0}"
             aria-label="${escapeAttr(natureAria)}"
             aria-pressed="${(isUp || isDown) ? 'true' : 'false'}"
             title="${escapeAttr(natureTitle)}"
             onclick="onNatureSlotClick('${side}', '${statKey}', event)"
             onkeydown="onNatureSlotKey(event, '${side}', '${statKey}')">
          ${isUp ? '▲' : isDown ? '▼' : ''}
        </div>
        <div class="stat-center">
          <div class="stat-label">${statLabel}</div>
          <div class="stat-value">${finalVal}</div>
        </div>
        <div class="iv-slot ${hasIV ? 'active' : ''} ${!hasIV && !ivAddable ? 'disabled' : ''}"
             role="button" tabindex="${!hasIV && !ivAddable ? -1 : 0}"
             aria-label="${escapeAttr(ivAria)}"
             aria-pressed="${hasIV ? 'true' : 'false'}"
             title="${escapeAttr(ivTitle)}"
             onclick="onIVSlotClick('${side}', '${statKey}', event)"
             onkeydown="onIVSlotKey(event, '${side}', '${statKey}')">
          ${hasIV ? '(+60)' : ''}
        </div>
      </div>
    `;
  }).join('');
}

// Nature slot click behavior (E2):
// - If slot has value (▲/▼): clear that side
// - If slot is empty:
//     - no up & no down: assign ▲ (up)
//     - only up set: assign ▼ (down)
//     - only down set: assign ▲ (up)
//     - both set: do nothing
function onNatureSlotClick(side, statKey, ev) {
  ev.stopPropagation();
  const nature = { ...getNature(side) };
  if (nature.up === statKey) {
    nature.up = null;
  } else if (nature.down === statKey) {
    nature.down = null;
  } else {
    // slot is empty
    if (nature.up && nature.down) return; // both already set
    if (!nature.up && !nature.down) {
      nature.up = statKey;       // first → up
    } else if (nature.up) {
      nature.down = statKey;      // missing negative
    } else {
      nature.up = statKey;        // missing positive
    }
  }
  setNature(side, nature);
  // 持久化整个 side 的可调配置（性格 / 个体 / buff / 技能）。
  saveSpiritConfig(side);
  renderStatsConfig(side);
  calculateDamage();
}

// IV slot click: toggle on/off (subject to MAX_IV)
function onIVSlotClick(side, statKey, ev) {
  ev.stopPropagation();
  const ivs = getIVs(side).slice();
  const idx = ivs.indexOf(statKey);
  if (idx >= 0) {
    ivs.splice(idx, 1);
  } else {
    if (ivs.length >= MAX_IV) return;
    ivs.push(statKey);
  }
  setIVs(side, ivs);
  // 持久化整个 side 的可调配置（性格 / 个体 / buff / 技能）。
  saveSpiritConfig(side);
  renderStatsConfig(side);
  calculateDamage();
}

// ============================================================
// CHIP DRAG INFRA: shared press-and-drag horizontal adjust +
// wheel + dblclick-reset for `.buff-chip` elements. Pure glue —
// the factory owns event wiring, pointer capture, the
// "dragging" class, and live DOM updates (text +
// positive/negative/neutral class). The caller supplies the
// value model: how a drag delta or wheel tick maps to a new
// value, plus the read/write/format hooks.
//
// Two callers in this file:
//   - BUFF CHIP:        continuous pct, range [-990, 990], step 10
//   - POWER-BOOST CHIP: discrete-level step (40 or 20), range [0, 990]
//
// Lifecycle hooks (called in this order during a press-drag-release):
//   onChange  : each onMove + onWheel + onDbl — runs on every value
//               change during the gesture; used for live re-render /
//               damage recalc. NEVER for persistence (too noisy during
//               drag — could fire dozens of times per second).
//   onCommit  : once on onUp + onWheel + onDbl — runs once per
//               "completed user operation" (gesture end / discrete
//               wheel tick / reset). Used for localStorage writes.
//               onMove deliberately does NOT call onCommit, so a long
//               drag only triggers one save at pointerup.
// ============================================================
function attachChipDrag(chip, opts) {
  const {
    getVal,            // () => currentValue
    setVal,            // (newVal) => void  (writes to state)
    formatVal,         // (val) => string
    prepareDrag,       // () => startExtra object | null | false (false = abort)
    dragValue,         // (dx, startVal, startExtra) => newVal | null
    wheelValue,        // (curVal, dir, isShift) => newVal | null
    reset,             // () => void  (writes 0, full re-render)
    onChange,          // () => void  (e.g. calculateDamage, fires on every step)
    onCommit,          // () => void  (e.g. localStorage write, fires on gesture end)
  } = opts;
  let drag = null;

  function applyLive(newVal) {
    const span = chip.querySelector('.buff-val');
    if (span) span.textContent = formatVal(newVal);
    chip.classList.remove('positive', 'negative', 'neutral');
    chip.classList.add(_buffChipClass(newVal));
  }

  function onDown(e) {
    e.preventDefault();
    e.stopPropagation();
    const startExtra = prepareDrag ? prepareDrag() : null;
    if (startExtra === false) return;   // caller aborted (e.g. no config)
    drag = { startX: e.clientX, startVal: getVal(), pointerId: e.pointerId, startExtra };
    try { chip.setPointerCapture(e.pointerId); } catch (_) {}
    chip.classList.add('dragging');
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    e.preventDefault();
    const newVal = dragValue(e.clientX - drag.startX, drag.startVal, drag.startExtra);
    if (newVal == null || newVal === getVal()) return;
    setVal(newVal);
    applyLive(newVal);
    // 拖动中：仅实时算伤害，**不**触发持久化（避免高频 localStorage 写入）。
    onChange && onChange();
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    try { chip.releasePointerCapture(e.pointerId); } catch (_) {}
    chip.classList.remove('dragging');
    const wasDragging = drag;
    drag = null;
    // 拖动结束：仅在这次手势期间值发生过变化时才提交，避免无意义的空写。
    if (wasDragging && onCommit) onCommit();
  }
  function onWheel(e) {
    e.preventDefault();
    // dir = ±1（方向），isShift 由 wheelValue 自行决定步长语义：
    //   普通 chip：isShift 时步长从 10 减为 1（精细调整）；
    //   连击 chip：isShift 无效果，永远步长 1。
    const dir = e.deltaY < 0 ? 1 : -1;
    const newVal = wheelValue(getVal(), dir, e.shiftKey);
    if (newVal == null || newVal === getVal()) return;
    setVal(newVal);
    applyLive(newVal);
    // 滚轮是离散、一步一格的输入：每次都立即算 + 立即保存。
    onChange && onChange();
    onCommit && onCommit();
  }
  function onDbl(e) {
    e.stopPropagation();
    e.preventDefault();
    if (getVal() === 0) return;
    reset();
    onChange && onChange();
    // 双击重置：算 + 保存。
    onCommit && onCommit();
  }

  chip.addEventListener('pointerdown',   onDown);
  chip.addEventListener('pointermove',   onMove);
  chip.addEventListener('pointerup',     onUp);
  chip.addEventListener('pointercancel', onUp);
  chip.addEventListener('wheel',         onWheel, { passive: false });
  chip.addEventListener('dblclick',      onDbl);
}

// ============================================================
// BUFF CHIPS: press-and-drag horizontal to adjust the atk/matk
// (or def/mdef) stat by ±10% per 8px; double-click to reset.
// ============================================================
const BUFF_STAT_CONFIGS = {
  attacker: [{ key: 'atk' }, { key: 'matk' }],
  defender: [{ key: 'def' }, { key: 'mdef' }]
};
const BUFF_DRAG_PX_PER_STEP = 8;   // 8px → 10% step
const BUFF_STEP_PCT = 10;
const BUFF_MAX_PCT = 990;
const BUFF_MIN_PCT = -100;

function _buffChipClass(val) {
  return val > 0 ? 'positive' : val < 0 ? 'negative' : 'neutral';
}

function renderBuffChips(side) {
  const container = document.getElementById(`${side}-buff-chips`);
  if (!container) return;
  const configs = BUFF_STAT_CONFIGS[side] || [];

  // Speed chip comes FIRST so it visually appears on the left of the
  // atk/matk (or def/mdef) chips. Always present on both sides.
  const val = getSpeed(side);
  const cls = _buffChipClass(val);
  const speedLabel = t('buffLabel.speed');
  const speedHTML = `<div class="buff-chip ${cls}"
                          aria-label="${escapeAttr(t('buff.adjust.aria', { label: speedLabel, value: formatSpeed(val) }))}"
                          data-side="${side}" data-stat="speed"
                          title="${escapeAttr(t('buff.title'))}">${speedLabel} <span class="buff-val">${formatSpeed(val)}</span></div>`;

  const buffsHTML = configs.map(c => {
    const bv = getBuff(side, c.key);
    const bcls = _buffChipClass(bv);
    const label = t(`buffLabel.${c.key}`);
    return `<div class="buff-chip ${bcls}"
                 aria-label="${escapeAttr(t('buff.adjust.aria', { label, value: formatBuff(bv) }))}"
                 data-side="${side}" data-stat="${c.key}"
                 title="${escapeAttr(t('buff.title'))}">${label} <span class="buff-val">${formatBuff(bv)}</span></div>`;
  }).join('');

  container.innerHTML = speedHTML + buffsHTML;

  const speedChip = container.querySelector(`.buff-chip[data-stat="speed"]`);
  if (speedChip) {
    attachChipDrag(speedChip, {
      getVal: () => getSpeed(side),
      setVal: (v) => setSpeed(side, v),
      formatVal: formatSpeed,
      dragValue: (dx, startVal) => {
        const delta = Math.round(dx / SPEED_DRAG_PX_PER_STEP) * SPEED_STEP;
        return Math.max(SPEED_MIN, Math.min(SPEED_MAX, startVal + delta));
      },
      // shift+滚轮：步长从 10 减为 1（精细调整）。
      wheelValue: (cur, dir, isShift) => {
        const step = isShift ? 1 : SPEED_STEP;
        return Math.max(SPEED_MIN, Math.min(SPEED_MAX, cur + dir * step));
      },
      reset: () => { setSpeed(side, 0); renderBuffChips(side); },
      onChange: calculateDamage,
      onCommit: () => saveSpiritConfig(side),
    });
  }

  for (const c of configs) {
    const chip = container.querySelector(`.buff-chip[data-stat="${c.key}"]`);
    if (!chip) continue;
    attachChipDrag(chip, {
      getVal: () => getBuff(side, c.key),
      setVal: (v) => setBuff(side, c.key, v),
      formatVal: formatBuff,
      dragValue: (dx, startVal) => {
        const delta = Math.round(dx / BUFF_DRAG_PX_PER_STEP) * BUFF_STEP_PCT;
        return Math.max(BUFF_MIN_PCT, Math.min(BUFF_MAX_PCT, startVal + delta));
      },
      // shift+滚轮：步长从 10 减为 1（精细调整）。
      wheelValue: (cur, dir, isShift) => {
        const step = isShift ? 1 : BUFF_STEP_PCT;
        return Math.max(BUFF_MIN_PCT, Math.min(BUFF_MAX_PCT, cur + dir * step));
      },
      reset: () => { setBuff(side, c.key, 0); renderBuffChips(side); },
      onChange: calculateDamage,
      onCommit: () => saveSpiritConfig(side),
    });
  }
}

// ============================================================
// 威力 / 连击数 CHIPS
// Both chips live in the attacker's skill header (the same DOM
// container). 连击数 sits to the LEFT of 威力. They are always
// visible, share the .buff-chip visual style, and behave like the
// stat-buff chips (press-and-drag horizontal, wheel, dblclick to
// reset).
//
//   威力:    flat addition to skill base power.  Range [-990, +990], step 10.
//   连击数:  flat addition to skill combo count. Range [-99,  +99], step  1.
//
//   Replaces the old 化劲/羽化 chips (which had per-pet step
//   values of 40 and 20 respectively and a [0, 990] range) with a
//   single always-visible 威力 chip, and adds a symmetric
//   连击数 chip for adjusting the hit count.
// ============================================================
const POWER_MIN = -990;
const POWER_MAX = 990;
const POWER_STEP = 10;
const POWER_DRAG_PX_PER_STEP = 8;

const COMBO_MIN = -99;
const COMBO_MAX = 99;
const COMBO_STEP = 1;
const COMBO_DRAG_PX_PER_STEP = 8;

function getPowerBoost() { return state.attackerPowerBoost; }
function setPowerBoost(val) {
  // 不再强制 10 的倍数：shift+滚轮以 1 为步长精细调整。
  const clamped = Math.max(POWER_MIN, Math.min(POWER_MAX, Math.round(val)));
  state.attackerPowerBoost = clamped;
}
function formatPowerBoost(val) {
  if (val > 0) return '+' + val;
  if (val < 0) return String(val);   // already has minus sign
  return '+0';
}

function getComboBoost() { return state.attackerCombo; }
function setComboBoost(val) {
  // COMBO_STEP = 1，本就允许任意整数；统一写法。
  const clamped = Math.max(COMBO_MIN, Math.min(COMBO_MAX, Math.round(val)));
  state.attackerCombo = clamped;
}
function formatComboBoost(val) {
  if (val > 0) return '+' + val;
  if (val < 0) return String(val);   // already has minus sign
  return '+0';
}

function renderPowerBoostChip() {
  const container = document.getElementById('attacker-power-boost-chip');
  if (!container) return;
  // Defensive: clamp stale out-of-range values before displaying.
  setPowerBoost(getPowerBoost());
  setComboBoost(getComboBoost());

  // 连击数 chip — rendered first so it sits to the LEFT of 威力.
  const comboVal = getComboBoost();
  const comboCls = _buffChipClass(comboVal);
  const comboLabel = t('buffLabel.combo');
  const comboHTML = `<div class="buff-chip ${comboCls}"
                            aria-label="${escapeAttr(t('buff.adjust.aria.combo', { label: comboLabel, value: formatComboBoost(comboVal) }))}"
                            data-stat="combo"
                            title="${escapeAttr(t('buff.title.combo'))}">${comboLabel} <span class="buff-val">${formatComboBoost(comboVal)}</span></div>`;

  // 威力 chip.
  const powerVal = getPowerBoost();
  const powerCls = _buffChipClass(powerVal);
  const powerLabel = t('buffLabel.power');
  const powerHTML = `<div class="buff-chip ${powerCls}"
                            aria-label="${escapeAttr(t('buff.adjust.aria', { label: powerLabel, value: formatPowerBoost(powerVal) }))}"
                            data-stat="power"
                            title="${escapeAttr(t('buff.title'))}">${powerLabel} <span class="buff-val">${formatPowerBoost(powerVal)}</span></div>`;

  container.innerHTML = comboHTML + powerHTML;

  const comboChip = container.querySelector('.buff-chip[data-stat="combo"]');
  if (comboChip) {
    attachChipDrag(comboChip, {
      getVal: getComboBoost,
      setVal: (v) => { state.attackerCombo = v; },
      formatVal: formatComboBoost,
      dragValue: (dx, startVal) => {
        const delta = Math.round(dx / COMBO_DRAG_PX_PER_STEP) * COMBO_STEP;
        return Math.max(COMBO_MIN, Math.min(COMBO_MAX, startVal + delta));
      },
      // 连击数 step 本就为 1，shift 无效果（永远步长 1）。
      wheelValue: (cur, dir) => {
        return Math.max(COMBO_MIN, Math.min(COMBO_MAX, cur + dir * COMBO_STEP));
      },
      reset: () => { state.attackerCombo = 0; renderPowerBoostChip(); },
      onChange: calculateDamage,
      onCommit: () => saveSpiritConfig('attacker'),
    });
  }

  const powerChip = container.querySelector('.buff-chip[data-stat="power"]');
  if (powerChip) {
    attachChipDrag(powerChip, {
      getVal: getPowerBoost,
      setVal: (v) => { state.attackerPowerBoost = v; },
      formatVal: formatPowerBoost,
      dragValue: (dx, startVal) => {
        const delta = Math.round(dx / POWER_DRAG_PX_PER_STEP) * POWER_STEP;
        return Math.max(POWER_MIN, Math.min(POWER_MAX, startVal + delta));
      },
      // shift+滚轮：步长从 10 减为 1（精细调整）。
      wheelValue: (cur, dir, isShift) => {
        const step = isShift ? 1 : POWER_STEP;
        return Math.max(POWER_MIN, Math.min(POWER_MAX, cur + dir * step));
      },
      reset: () => { state.attackerPowerBoost = 0; renderPowerBoostChip(); },
      onChange: calculateDamage,
      onCommit: () => saveSpiritConfig('attacker'),
    });
  }
}

// ============================================================
// SPEED CHIP: 速度 — flat addition to the pet's speed stat.
// Always shown on BOTH attacker and defender sides (each side
// stores its own value). Reuses the .buff-chip visual style;
// behaviour mirrors the buff chips (press-and-drag horizontal,
// wheel, dblclick to reset). Range [-990, +990], step 10.
// ============================================================
const SPEED_MIN = -990;
const SPEED_MAX = 990;
const SPEED_STEP = 10;
const SPEED_DRAG_PX_PER_STEP = 8;

function getSpeed(side) {
  return side === 'attacker' ? state.attackerSpeed : state.defenderSpeed;
}
function setSpeed(side, val) {
  // 不再强制 10 的倍数：shift+滚轮以 1 为步长精细调整。
  const clamped = Math.max(SPEED_MIN, Math.min(SPEED_MAX, Math.round(val)));
  if (side === 'attacker') state.attackerSpeed = clamped;
  else                     state.defenderSpeed = clamped;
}
function formatSpeed(val) {
  if (val > 0) return '+' + val;
  if (val < 0) return String(val);   // already has minus sign
  return '+0';
}

// Keyboard support for spirit-card (Enter/Space to open the picker)
function onSpiritCardKey(e, side) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    enterSpiritPicker(side);
  }
}

// Keyboard support for spirit-picker-option (Enter/Space to select)
function onSpiritPickerOptionKey(e, side, id) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    selectSpirit(side, id);
  }
}

// Keyboard support for nature slot (Enter/Space to toggle)
function onNatureSlotKey(e, side, statKey) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    onNatureSlotClick(side, statKey, e);
  }
}

// Keyboard support for IV slot (Enter/Space to toggle)
function onIVSlotKey(e, side, statKey) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    onIVSlotClick(side, statKey, e);
  }
}

function renderSkillIconHTML(sk, el) {
  // Main skill icon (real url or element-emoji placeholder)
  let main;
  if (sk.icon_url) {
    main = `<img src="${sk.icon_url}" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'placeholder',textContent:'${el.emoji}',style:'--el-color:${el.color}'}))">`;
  } else {
    main = `<div class="placeholder" style="--el-color:${el.color}">${el.emoji}</div>`;
  }
  // Element icon overlay at top-left corner (only when an iconUrl is available)
  let elOverlay = '';
  if (el && el.iconUrl) {
    elOverlay = `<div class="el-overlay"><img src="${el.iconUrl}" loading="lazy" alt="${escapeAttr(displayEl(el))}"></div>`;
  }
  return main + elOverlay;
}

// 获取精灵的当前特性技能（spirit.skills 中第一个 category === '特性' 的技能）
function getSpiritAbility(spirit) {
  if (!spirit) return null;
  for (const sid of (spirit.skills || [])) {
    const sk = SKILLS[sid];
    if (sk && sk.category === '特性') return { id: sid, ...sk };
  }
  return null;
}

// 判断某技能是否在 SKILL_MODS 中存在特别适配
function hasSkillMod(skill) {
  if (!skill) return false;
  return !!(SKILL_MODS[skill.modKey] || SKILL_MODS[skill.id]);
}

// 判断某技能的 mod 在指定侧（攻击方/防御方）是否可能触发，用于 mod-icon 显示决策。
// 与 isSkillModActive 的区别：这里只看方向相关性（fn.sides），不看运行时条件是否满足。
// 方向不匹配时返回 false，避免显示永远不可能触发的灰色 icon。
function isSkillModRelevant(skill, side) {
  if (!skill || !hasSkillMod(skill)) return false;
  const fn = SKILL_MODS[skill.modKey] || SKILL_MODS[skill.id];
  const sides = fn.sides || 'both';
  if (sides === 'both') return true;
  return (sides === 'attacker') === (side === 'attacker');
}

// 构造 SKILL_MODS 函数需要的公共 ctx，伤害计算与标题栏 mod 图标共用。
// 所有参数可为空，内部用空对象 / 0 兜底，避免调用方重复拼装。
function buildSkillModCtx(
  attacker, attackSkill, attackerNature, attackerIVs,
  defender, defenseSkill, defenderNature, defenderIVs,
  starLayer, attackerLevel = DEFAULT_LEVEL, defenderLevel = DEFAULT_LEVEL
) {
  const atkSpeedBonus = state.attackerSpeed;
  const defSpeedBonus = state.defenderSpeed;
  // 基线速度 = 性格/个体修正后的最终速度 + 速度 chip（百分比速度修正的基数）
  const atkBaseSpeed = attacker
    ? getFinalStat(attacker, 'spd', attackerNature, attackerIVs, attackerLevel) + atkSpeedBonus
    : 0;
  const defBaseSpeed = defender
    ? getFinalStat(defender, 'spd', defenderNature, defenderIVs, defenderLevel) + defSpeedBonus
    : 0;
  return {
    starLayer: starLayer ?? 0,
    attackSkill: attackSkill || {},
    attacker: attacker || {},
    defender: defender || {},
    defenseSkill: defenseSkill || { category: '' },
    attackerNature,
    defenderNature,
    attackerIVs,
    defenderIVs,
    attackerLevel,
    defenderLevel,
    attackerSpeedBonus: atkSpeedBonus,
    defenderSpeedBonus: defSpeedBonus,
    // 基线速度（不含动态修正）与当前有效速度（会被 speedAdd/speedPctAdd 更新）
    attackerBaseSpeed: atkBaseSpeed,
    defenderBaseSpeed: defBaseSpeed,
    attackerEffectiveSpeed: atkBaseSpeed,
    defenderEffectiveSpeed: defBaseSpeed,
  };
}

// 计算技能实际能耗：部分技能会根据战场状态减免能耗。
// 调用方传入技能对象与当前星陨印记层数，返回该技能本次的生效能耗（不低于 0）。
// 新增"能耗减免"类技能时，在此处集中适配，避免散落在各调用点。
function getSkillEnergy(skill, starLayer = 0) {
  if (!skill) return 0;
  let energy = skill.energy || 0;
  // 四维降解：敌方每有1层星陨印记，本技能能耗-1。
  if (skill.name === '四维降解' && starLayer > 0) {
    energy = Math.max(0, energy - starLayer);
  }
  return energy;
}

// 判断指定技能的特别适配在当前状态下是否生效
function isSkillModActive(skill, side) {
  if (!skill || !hasSkillMod(skill)) return false;
  const fn = SKILL_MODS[skill.modKey] || SKILL_MODS[skill.id];
  // 手动技能：触发状态由用户输入决定，不运行时计算。
  // 部分数字型技能 0 也有效（如魔能爆 0 能量仍有基础威力），由配置标记。
  if (fn.manual) {
    const cfg = getSkillModManualConfig(skill);
    if (cfg && cfg.activeWhenZero) return true;
    return !!getSkillModInput(skill, side);
  }
  const fromAttacker = side === 'attacker';
  const ctx = buildSkillModCtx(
    state.attacker, state.attackSkill, state.attackerNature, state.attackerIVs,
    state.defender, state.defenseSkill, state.defenderNature, state.defenderIVs,
    state.starLayer, getLevel('attacker'), getLevel('defender')
  );
  try {
    return fn(ctx, fromAttacker) !== null;
  } catch (err) {
    return false;
  }
}

// 判断某技能的 mod 是否需要手动输入（无法自动计算触发条件）
function isSkillModManual(skill) {
  if (!skill) return false;
  const fn = SKILL_MODS[skill.modKey] || SKILL_MODS[skill.id];
  return !!(fn && fn.manual);
}

// 获取某技能 mod 的当前手动输入值（仅对 manual mod 有效）。
// 未设置时回退到 fn.defaultInput。返回值类型由 mod 决定（布尔 / 数字等）。
function getSkillModInput(skill, side) {
  if (!isSkillModManual(skill)) return undefined;
  const fn = SKILL_MODS[skill.modKey] || SKILL_MODS[skill.id];
  const skillKey = skill.modKey || skill.id;
  const v = state.skillModInputs[side][skillKey];
  return v === undefined ? fn.defaultInput : v;
}

// 切换某技能 mod 的手动输入值（布尔 toggle）。
// 更新 state 并持久化到 localStorage（跟随 spirit config 记忆）。
function toggleSkillModInput(skill, side) {
  if (!isSkillModManual(skill)) return;
  const skillKey = skill.modKey || skill.id;
  const current = getSkillModInput(skill, side);
  state.skillModInputs[side][skillKey] = !current;
  saveSpiritConfig(side);
}

// 读取手动技能的注册配置（SKILL_MODS_MANUAL）；非手动技能返回 null。
function getSkillModManualConfig(skill) {
  if (!skill) return null;
  const key = skill.modKey || skill.id;
  return SKILL_MODS_MANUAL[key] || null;
}

// 该手动技能是否需要弹窗输入数值（不是简单开关）。
// inputType === 'number' 的手动技能点击 icon 时打开 #mod-modal 选择数值；
// 其余（布尔）仍直接 toggle。
function skillModUsesModal(skill) {
  const cfg = getSkillModManualConfig(skill);
  return !!(cfg && cfg.inputType === 'number');
}

// 设置数字型手动技能的输入值（按配置 min/max clamp），并持久化。
function setSkillModInput(skill, side, value) {
  const cfg = getSkillModManualConfig(skill);
  if (!cfg || cfg.inputType !== 'number') return;
  const clamped = Math.max(cfg.min, Math.min(cfg.max, Math.round(Number(value) || 0)));
  const skillKey = skill.modKey || skill.id;
  state.skillModInputs[side][skillKey] = clamped;
  saveSpiritConfig(side);
}

// mod-icon 的 tooltip 文案。手动技能额外提示交互方式；数字型带上当前数值。
function getModIconTitle(skill, side) {
  if (!skill) return '';
  let title = t('mod.title', { name: displayName(skill), desc: displayDesc(skill) });
  const cfg = getSkillModManualConfig(skill);
  if (!cfg) return title;
  if (cfg.inputType === 'number') {
    const val = getSkillModInput(skill, side);
    const unit = cfg.unitKey ? t(cfg.unitKey) : '';
    const value = unit ? `${val} ${unit}` : String(val);
    title += `\n${t('mod.current', { value })}`;
  } else {
    title += `\n${t('mod.toggleHint')}`;
  }
  return title;
}

// 手动技能数值调整弹窗（复用 .modal-overlay / .modal-card 样式）。
// 用于"不是一个开关就能调整"的手动技能（inputType === 'number'），
// 如虫群鼓舞 / 虫群突袭：选择队伍中其他虫系精灵数量（0~5）。
function openSkillModModal(skill, side) {
  const cfg = getSkillModManualConfig(skill);
  const overlay = document.getElementById('mod-modal');
  if (!cfg || cfg.inputType !== 'number' || !overlay) return;
  const titleEl    = document.getElementById('mod-modal-title');
  const bodyEl     = document.getElementById('mod-modal-body');
  const closeBtn   = overlay.querySelector('.modal-close');
  const cancelBtn  = overlay.querySelector('.modal-cancel');
  const confirmBtn = document.getElementById('mod-modal-confirm');
  if (!titleEl || !bodyEl || !closeBtn || !cancelBtn || !confirmBtn) return;

  // pending 为弹窗内的临时选择，确认后才写入 state（取消 / 关闭不生效）
  let pending = Number(getSkillModInput(skill, side)) || 0;
  const clampValue = (v) => Math.max(cfg.min, Math.min(cfg.max, Math.round(Number(v) || 0)));

  titleEl.textContent = displayName(skill);
  const modLabel = t(cfg.labelKey);
  bodyEl.innerHTML = `
    <p class="mod-modal-desc">${displayDesc(skill)}</p>
    <div class="mod-modal-label">${t('mod.modal.label', { label: modLabel, min: cfg.min, max: cfg.max })}</div>
    <div class="mod-modal-slider">
      <input type="range" class="mod-modal-range" min="${cfg.min}" max="${cfg.max}" step="1"
             value="${pending}" aria-label="${modLabel}">
      <input type="number" class="mod-modal-number" min="${cfg.min}" max="${cfg.max}" step="1"
             value="${pending}" inputmode="numeric" aria-label="${t('mod.modal.numberAria', { label: modLabel })}">
    </div>
  `;
  const rangeEl  = bodyEl.querySelector('.mod-modal-range');
  const numberEl = bodyEl.querySelector('.mod-modal-number');
  // 滑条已填充部分用 CSS 变量驱动（跨浏览器一致的进度色，iOS 也生效）
  const syncRangeFill = () => {
    const span = cfg.max - cfg.min;
    const pct = span > 0 ? ((pending - cfg.min) / span) * 100 : 0;
    rangeEl.style.setProperty('--range-pct', `${pct}%`);
  };
  const onRangeInput = () => {
    pending = clampValue(rangeEl.value);
    numberEl.value = String(pending);
    syncRangeFill();
  };
  const onNumberInput = () => {
    // 输入框清空 / 中间态（如先输入 "-"）时保留文本，等待用户继续输入
    if (numberEl.value === '') return;
    const n = Number(numberEl.value);
    if (Number.isNaN(n)) return;
    pending = clampValue(n);
    rangeEl.value = String(pending);
    syncRangeFill();
  };
  // 失焦时把输入框回写为合法值（处理清空 / 越界后未回写的情况）
  const onNumberBlur = () => { numberEl.value = String(pending); };
  // 拖动中反馈：按下时给滑条加 .is-dragging（松手 / 取消时移除）
  const onRangePointerDown = () => rangeEl.classList.add('is-dragging');
  const onRangePointerUp = () => rangeEl.classList.remove('is-dragging');
  syncRangeFill();
  rangeEl.addEventListener('input', onRangeInput);
  rangeEl.addEventListener('pointerdown', onRangePointerDown);
  window.addEventListener('pointerup', onRangePointerUp);
  window.addEventListener('pointercancel', onRangePointerUp);
  numberEl.addEventListener('input', onNumberInput);
  numberEl.addEventListener('blur', onNumberBlur);

  const lastFocus = document.activeElement;
  const open = () => {
    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  };
  const close = () => {
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    // 清理一次性事件监听
    rangeEl.classList.remove('is-dragging');
    rangeEl.removeEventListener('input', onRangeInput);
    rangeEl.removeEventListener('pointerdown', onRangePointerDown);
    window.removeEventListener('pointerup', onRangePointerUp);
    window.removeEventListener('pointercancel', onRangePointerUp);
    numberEl.removeEventListener('input', onNumberInput);
    numberEl.removeEventListener('blur', onNumberBlur);
    closeBtn.removeEventListener('click', onClose);
    cancelBtn.removeEventListener('click', onClose);
    confirmBtn.removeEventListener('click', onConfirmClick);
    overlay.removeEventListener('click', onOverlayClick);
    document.removeEventListener('keydown', onKeydown);
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  };
  const onClose = () => close();
  const onConfirmClick = () => {
    setSkillModInput(skill, side, pending);
    close();
    calculateDamage();
  };
  const onOverlayClick = (e) => { if (e.target === overlay) close(); };
  const onKeydown = (e) => {
    if (overlay.classList.contains('is-open') && e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  };

  closeBtn.addEventListener('click', onClose);
  cancelBtn.addEventListener('click', onClose);
  confirmBtn.addEventListener('click', onConfirmClick);
  overlay.addEventListener('click', onOverlayClick);
  document.addEventListener('keydown', onKeydown);
  open();
}

// 把随机池里的手动技能输入值规整到该技能的合法范围 / 类型。
// 未登记为手动技能的 key 返回 undefined（调用方忽略）。
function normalizeSkillModValue(skillKey, value) {
  const cfg = SKILL_MODS_MANUAL[skillKey];
  if (!cfg) return undefined;
  if (cfg.inputType === 'number') {
    return Math.max(cfg.min, Math.min(cfg.max, Math.round(Number(value) || 0)));
  }
  return !!value;
}

// 挑战模式出题时解析某侧的手动技能输入：
//   1. 记忆优先：特性跟随 useMemoryStats，非特性技能跟随 useMemorySkill；
//   2. 记忆未提供时，从该精灵随机池的 mods 中按权重抽值；
//   3. 都没有 → 不写入（计算侧回退该技能的 defaultInput）。
// 只有本题实际生效的技能（精灵特性 + 本侧选中的技能）才会参与随机池抽样。
function resolveSkillModInputs(side, spirit, abilityId, selectedSkillId) {
  const saved = loadSpiritConfig(spirit?.id, side)?.skillModInputs || {};
  const result = {};
  for (const [key, val] of Object.entries(saved)) {
    const sk = SKILLS[key];
    const isAbility = sk && sk.category === '特性';
    const useMem = isAbility
      ? state.challenge.useMemoryStats[side]
      : state.challenge.useMemorySkill[side];
    if (useMem) result[key] = val;
  }
  const modPools = _getRandomPool(side, spirit?.id)?.mods || {};
  const relevantKeys = new Set([abilityId, selectedSkillId].filter(Boolean));
  for (const key of relevantKeys) {
    if (!SKILL_MODS_MANUAL[key]) continue;     // 只处理已登记的手动技能
    if (result[key] !== undefined) continue;   // 记忆优先
    const picked = _pickModValue(modPools[key]);
    if (!picked.hit) continue;
    const value = normalizeSkillModValue(key, picked.value);
    if (value !== undefined) result[key] = value;
  }
  return result;
}

// mod-icon 过渡时长（须与 styles.css 中 .mod-icon 的 transition 时长一致）
const MOD_ICON_TRANSITION_MS = 220;

// 构建 mod 图标 DOM 节点（带初始 .enter 类，附加到 DOM 后由调用方移除以触发进入过渡）
// side 用于 manual mod 的点击交互（toggle 该侧 state.skillModInputs）。
function buildModIconNode(skill, active, side) {
  if (!skill) return null;
  const el = elOf(skill.element);
  const span = document.createElement('span');
  span.className = `mod-icon ${active ? 'active' : 'inactive'} enter`;
  span.title = getModIconTitle(skill, side);
  // 可点击的 manual mod：附加点击 / 键盘交互 + 悬停样式。
  // 数字型（skillModUsesModal）点击打开 #mod-modal；布尔型直接 toggle。
  if (isSkillModManual(skill)) {
    span.classList.add('clickable');
    span.setAttribute('role', 'button');
    span.setAttribute('tabindex', '0');
    if (skillModUsesModal(skill)) {
      span.setAttribute('aria-haspopup', 'dialog');
    } else {
      span.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    const onClick = (e) => {
      e.stopPropagation();
      // 挑战模式答题期间面板锁定，不应响应键盘 / 点击
      if (state.challenge.running) return;
      if (skillModUsesModal(skill)) {
        openSkillModModal(skill, side);
        return;
      }
      toggleSkillModInput(skill, side);
      calculateDamage();
    };
    span.addEventListener('click', onClick);
    span.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        onClick(e);
      }
    });
  } else {
    span.setAttribute('aria-hidden', 'true');
  }
  if (skill.icon_url) {
    const img = document.createElement('img');
    img.src = skill.icon_url;
    img.loading = 'lazy';
    img.alt = displayName(skill);
    img.onerror = () => {
      const ph = document.createElement('div');
      ph.className = 'mod-icon-placeholder';
      ph.textContent = el.emoji;
      ph.style.setProperty('--el-color', el.color);
      img.replaceWith(ph);
    };
    span.appendChild(img);
  } else {
    const ph = document.createElement('div');
    ph.className = 'mod-icon-placeholder';
    ph.style.setProperty('--el-color', el.color);
    ph.textContent = el.emoji;
    span.appendChild(ph);
  }
  // 数字型手动技能：图标右下角显示当前数值
  if (skillModUsesModal(skill)) {
    const badge = document.createElement('span');
    badge.className = 'mod-icon-badge';
    badge.textContent = String(getSkillModInput(skill, side));
    span.appendChild(badge);
  }
  return span;
}

// 刷新指定侧 panel-label 中间的 mod 图标。
// 只有特性或选中技能在 SKILL_MODS 中存在适配时才显示；
// 两个都存在时特性在左、技能在右。
// 过渡策略：
//   - 仅 active/inactive 切换：复用已有 DOM，仅切换 class，触发 CSS 过渡
//   - 结构变化：旧图标淡出后，新图标淡入
//   - 无可显示：旧图标淡出后清空
function renderModIcons(side) {
  const container = document.getElementById(`${side}-mod-icons`);
  if (!container) return;

  const spirit = side === 'attacker' ? state.attacker : state.defender;
  const ability = spirit ? getSpiritAbility(spirit) : null;
  const selectedSkill = side === 'attacker' ? state.attackSkill : state.defenseSkill;
  const abilityHasMod = ability ? isSkillModRelevant(ability, side) : false;
  const skillHasMod = isSkillModRelevant(selectedSkill, side);

  // 计算目标状态（desired 为空表示该侧无可显示的 mod）
  const desired = [];
  if (abilityHasMod || skillHasMod) {
    const abilityActive = isSkillModActive(ability, side);
    const skillActive = isSkillModActive(selectedSkill, side);
    if (abilityHasMod) desired.push({ skill: ability, active: abilityActive });
    if (skillHasMod) desired.push({ skill: selectedSkill, active: skillActive });
  }

  // 结构 key（仅 skill id）与状态 key 分离：
  //   - 状态变化时复用 DOM、仅切换 class 触发过渡；
  //   - 合并 key 用于完全无变化时的早返回（避免 iOS Safari 图片闪烁）。
  // 数字型手动技能把当前数值纳入状态 key：数值变化（如 2→3）时也走复用
  // 分支刷新 tooltip，避免显示旧值。
  const structureKey = desired.map(d => d.skill.id).join('|');
  const stateKey = desired.map(d => {
    const cfg = getSkillModManualConfig(d.skill);
    if (cfg && cfg.inputType === 'number') {
      return String(getSkillModInput(d.skill, side));
    }
    return d.active ? 1 : 0;
  }).join('|');
  const modKey = structureKey + '@' + stateKey;

  // 1. 完全无变化：早返回
  if (container.dataset.modKey === modKey) return;

  // 2. 仅状态变化（结构未变且无进行中的淡出）：复用 DOM，切换 class 触发 CSS 过渡
  //    淡出期间 modStructure 已被删除，不会误入此分支
  if (container.dataset.modStructure === structureKey
      && !container.querySelector('.mod-icon.leave')) {
    const icons = container.querySelectorAll('.mod-icon:not(.leave)');
    icons.forEach((icon, i) => {
      if (desired[i].active) {
        icon.classList.remove('inactive');
        icon.classList.add('active');
      } else {
        icon.classList.remove('active');
        icon.classList.add('inactive');
      }
      // 同步可点击 icon 的 aria-pressed（复用 DOM 时不重建节点）
      if (icon.hasAttribute('aria-pressed')) {
        icon.setAttribute('aria-pressed', desired[i].active ? 'true' : 'false');
      }
      // 数字型手动技能的 tooltip / 右下角数值徽标含当前值，复用 DOM 时同步刷新
      icon.title = getModIconTitle(desired[i].skill, side);
      const badge = icon.querySelector('.mod-icon-badge');
      if (badge) badge.textContent = String(getSkillModInput(desired[i].skill, side));
    });
    container.dataset.modKey = modKey;
    return;
  }

  // 3. 正在进行淡出（有 .leave 图标 + pending timeout）：不打断淡出，
  //    仅更新 pending 目标，让现有 timeout 触发后构建最新状态。
  //    这避免了切换精灵时 calculateDamage() → refreshAllModIcons() 的二次
  //    调用取消 pending 淡出、立即重建导致淡出动画被跳过的问题。
  if (container._modIconTimeout && container.querySelector('.mod-icon.leave')) {
    container._modIconPending = { desired, modKey, structureKey };
    return;
  }

  // 4. 结构变化或消失：旧图标淡出 → 构建（或清空）
  //    到达此处说明无进行中的淡出（case 3 未命中），若有 pending timeout 则为残留，清理之
  if (container._modIconTimeout) {
    clearTimeout(container._modIconTimeout);
    container._modIconTimeout = null;
  }
  const existing = container.querySelectorAll('.mod-icon:not(.leave)');
  delete container.dataset.modKey;
  delete container.dataset.modStructure;

  const finalize = () => {
    // 读取 pending 目标（淡出期间可能被后续 renderModIcons 调用更新）
    const pending = container._modIconPending;
    const finalDesired = pending ? pending.desired : desired;
    const finalModKey = pending ? pending.modKey : modKey;
    const finalStructureKey = pending ? pending.structureKey : structureKey;

    container.innerHTML = '';
    finalDesired.forEach(({ skill, active }) => {
      const node = buildModIconNode(skill, active, side);
      if (node) container.appendChild(node);
    });
    // 无论是否构建了图标都写入 key，使后续无变化调用走 case 1 早返回
    container.dataset.modKey = finalModKey;
    container.dataset.modStructure = finalStructureKey;
    // 强制 reflow 使初始 .enter 样式生效，再移除 .enter 触发进入过渡
    if (finalDesired.length > 0) {
      void container.offsetWidth;
      container.querySelectorAll('.mod-icon.enter').forEach(ic => ic.classList.remove('enter'));
    }
    container._modIconTimeout = null;
    container._modIconPending = null;
  };

  if (existing.length > 0) {
    existing.forEach(ic => {
      ic.classList.remove('enter');
      ic.classList.add('leave');
    });
    container._modIconPending = null;
    container._modIconTimeout = setTimeout(finalize, MOD_ICON_TRANSITION_MS);
  } else {
    // 无旧图标：直接构建（无需淡出）
    finalize();
  }
}

function refreshAllModIcons() {
  renderModIcons('attacker');
  renderModIcons('defender');
}

// Build the badge row (伤害类型 + 威力，或减伤) — 单行显示
// `powerClass` optionally adds 'super-effective' / 'not-effective' to the power badge
function renderInlineBadge(sk, powerClass = '') {
  if (sk._pseudo) return '';
  const badges = [];
  if (sk.damage_class) {
    // 伤害类型与威力合并成一枚徽章（中英文同一套渲染逻辑）：
    //   zh: 物攻 100 / 魔攻 100 / 自适应 100
    //   en: PHYS 100 / MAG 100 / ADP 100
    // 合并后宽度足够放进技能卡右侧文本列，不会再压到左侧 48px icon。
    const dcKey = sk.damage_class === '物攻' ? 'atk'
                : sk.damage_class === '魔攻' ? 'matk'
                : sk.damage_class === '自适应' ? 'auto'
                : '';
    const comboSuffix = sk.combo != null ? `x${sk.combo}` : '';
    const powerValue = `${sk.power}${comboSuffix}`;
    const cls = powerClass ? `skill-badge power ${powerClass}` : 'skill-badge power';
    const label = dcKey
      ? `${t(`badge.${dcKey}Short`)} ${powerValue}`
      : t('badge.power', { power: powerValue });
    const title = dcKey
      ? `${t(`badge.${dcKey}`)} · ${t('badge.power', { power: powerValue })}`
      : label;
    badges.push(`<span class="${cls}" title="${escapeAttr(title)}">${label}</span>`);
  }
  if (sk.reduction !== undefined) {
    // defense skill: show reduction
    const pct = Math.round((1 - (sk.reduction ?? 0)) * 100);
    badges.push(
      `<span class="skill-badge reduction" title="${escapeAttr(t('badge.reductionTitle', { pct }))}">${t('badge.reduction', { pct })}</span>`
    );
  }
  return badges.join('');
}

// 技能名自动缩字：.skill-name 在 CSS 中限制为最多两行。
// 两行仍放不下（极长英文名 / 窄屏）时逐级缩小字号，最低 10.5px
// （保证 375px 屏的 "Super Acceleration" 这类长单词也能完整放进两行）；
// 仍未放下则由 -webkit-line-clamp 显示省略号。
const SKILL_NAME_MIN_FONT = 10.5;
function fitSkillNamesIn(scope) {
  if (!scope) return;
  const names = scope.querySelectorAll('.skill-name');
  if (!names.length) return;

  // 先写后读再写，避免"每测一个元素就强制一次布局"的读写抖动：
  // 旧实现里 62 个技能名各自 style 写入 + client/scroll 读取交替进行，
  // 实测移动端 6x CPU 节流下要 270ms+。
  for (const el of names) el.style.fontSize = '';

  // 一次布局内读完所有元素
  const overflow = [];
  for (const el of names) {
    if (!el.clientWidth || !el.clientHeight) continue;   // 隐藏状态不测量
    if (el.scrollHeight > el.clientHeight + 1) overflow.push(el);
  }

  // 只对真正放不下的（极长英文名 / 窄屏）逐个缩小，通常只有 0~5 个
  for (const el of overflow) {
    let size = parseFloat(getComputedStyle(el).fontSize);
    while (el.scrollHeight > el.clientHeight + 1 && size > SKILL_NAME_MIN_FONT) {
      size = Math.max(SKILL_NAME_MIN_FONT, size - 0.5);
      el.style.fontSize = `${size}px`;
    }
  }
}

// 面板宽度随断点/布局变化时重新适配。.skill-list-inner 在 renderSkills
// 中复用，重复 observe 同一元素是幂等的，不会产生重复回调。
const _skillNameRO = typeof ResizeObserver === 'function'
  ? new ResizeObserver(entries => entries.forEach(entry => fitSkillNamesIn(entry.target)))
  : null;

function renderSkills(side) {
  // .skill-list 是外层（高度对齐 + 宽度补偿），实际 grid 在
  // .skill-list-inner 里（见 styles.css .skill-list 结构注释）。
  // 这里拿到 inner，renderSkills 的输出直接进 grid。
  const _inner = (list) => list.querySelector('.skill-list-inner') || list;
  if (side === 'attacker') {
    const list = document.getElementById('attacker-skill-list');
    const inner = _inner(list);
    const opts = getAttackSkillOptions(state.attacker);
    if (!opts.length) {
      inner.innerHTML = `<div style="grid-column:1/-1;color:var(--text-secondary);font-size:0.8rem;padding:8px;">${t('skills.noAttackSkills')}</div>`;
      return;
    }
    // For each attack skill, determine power-badge color based on
    // type-effectiveness against the (current) defender's types.
    // 3  = 双重克制 (darker green)
    // 2  = 单重克制 (light green)
    // 0.5 = 单重抵抗 (light red)
    // 0.25 = 双重抵抗 (darker red)
    const defenderTypes = state.defender ? (state.defender.types || []) : [];
    inner.innerHTML = opts.map((sk, idx) => {
      const el = elOf(sk.element);
      const eff = effectiveness(sk.element, defenderTypes);
      let powerClass = '';
      if (eff === 3)        powerClass = 'super-effective double';
      else if (eff === 2)   powerClass = 'super-effective';
      else if (eff === 0.5) powerClass = 'not-effective';
      else if (eff === 0.25) powerClass = 'not-effective double';
      return `
        <button class="skill-btn ${idx === state.attackSkillIdx ? 'active' : ''}"
                data-idx="${idx}"
                onclick="selectAttackSkill(${idx})">
          <div class="skill-icon"${displayDesc(sk) ? ` title="${escapeAttr(displayDesc(sk))}"` : ''}>${renderSkillIconHTML(sk, el)}</div>
          <div class="skill-content">
            <span class="skill-name" title="${escapeAttr(displayName(sk))}">${displayName(sk)}</span>
            <div class="skill-badges-row">${renderInlineBadge(sk, powerClass)}</div>
          </div>
        </button>
      `;
    }).join('') + _buildCustomSkillSlotHTML('attacker');
    fitSkillNamesIn(inner);
    if (_skillNameRO) _skillNameRO.observe(inner);
  } else {
    const list = document.getElementById('defender-skill-list');
    const inner = _inner(list);
    const opts = getDefenseSkillOptions(state.defender);
    inner.innerHTML = opts.map((sk, idx) => {
      const isNone = sk._pseudo;
      const el = elOf(isNone ? '' : sk.element);
      const iconHTML = isNone
        ? `<div class="placeholder" style="--el-color:#666">—</div>`
        : renderSkillIconHTML(sk, el);
      return `
        <button class="skill-btn ${idx === state.defenseSkillIdx ? 'active' : ''}"
                data-idx="${idx}"
                onclick="selectDefenseSkill(${idx})">
          <div class="skill-icon"${displayDesc(sk) ? ` title="${escapeAttr(displayDesc(sk))}"` : ''}>${iconHTML}</div>
          <div class="skill-content">
            <span class="skill-name" title="${escapeAttr(isNone ? t('skills.none') : displayName(sk))}">${isNone ? t('skills.none') : displayName(sk)}</span>
            <div class="skill-badges-row">${renderInlineBadge(sk)}</div>
          </div>
        </button>
      `;
    }).join('') + _buildCustomSkillSlotHTML('defender');
    fitSkillNamesIn(inner);
    if (_skillNameRO) _skillNameRO.observe(inner);
  }
}

// ----------------------------------------------------------------
// 自定义技能槽：固定附加在攻击 / 防御技能列表末尾的"自定义技能"入口。
//   - 默认（未解析）：仅显示一个输入框，点击任意部分聚焦输入框，不可选中。
//   - 输入匹配 SKILLS（按 name + category）：槽位"变成"该技能（显示 icon /
//     badges），并自动触发选中（skillIdx = CUSTOM_SKILL_IDX）。输入框依然
//     可用，用户可继续修改。
//   - 输入不再匹配：槽位回到未解析态；若此前选中的是自定义槽，回退到列表
//     第一项（attacker: 第一个攻击技能；defender: "无"）。
//   - 记忆：saveSpiritConfig 存的是 resolved skill 的真实 id。加载时若该 id
//     在 SKILLS 中但不在精灵技能池里，selectSpirit / applyQuestion 会把它
//     当作自定义技能恢复（customSkillInput = skill.name, resolved = skill）。
//
// 槽位结构（与 .skill-btn 同级 grid item，但用 <div> 而非 <button>，因为
// <input> 不能嵌套在 <button> 里）：
//   <div class="skill-btn custom-skill-slot [resolvable] [active]" data-idx="custom">
//     <div class="skill-icon">...</div>
//     <div class="skill-content">
//       <input class="custom-skill-input" ...>
//       <div class="skill-badges-row">...</div>
//     </div>
//   </div>
// ----------------------------------------------------------------

// 构造自定义槽的完整 HTML（用于 renderSkills 全量重渲）。
// 挑战答题阶段（c.running）下输入框 disabled，避免用户修改。
function _buildCustomSkillSlotHTML(side) {
  const resolved = state.customSkillResolved[side];
  const idxField = side === 'attacker' ? 'attackSkillIdx' : 'defenseSkillIdx';
  const isActive = state[idxField] === CUSTOM_SKILL_IDX;
  const inputText = state.customSkillInput[side] || '';
  // 转义输入文本，防止 " / < / > / & 破坏属性
  const escapedInput = String(inputText)
    .replace(/&/g, '&amp;').replace(/"/g, '&quot;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // icon: resolved → 真实技能 icon；未解析 → 问号占位
  let iconHTML;
  if (resolved) {
    const el = elOf(resolved.element);
    iconHTML = renderSkillIconHTML(resolved, el);
  } else {
    iconHTML = `<div class="placeholder custom-skill-placeholder" style="--el-color:#666">?</div>`;
  }

  // badges: resolved → 与普通技能一致的 badge（attacker 含 powerClass）
  let badgesHTML = '';
  if (resolved) {
    let powerClass = '';
    if (side === 'attacker') {
      const defenderTypes = state.defender ? (state.defender.types || []) : [];
      const eff = effectiveness(resolved.element, defenderTypes);
      if (eff === 3)        powerClass = 'super-effective double';
      else if (eff === 2)   powerClass = 'super-effective';
      else if (eff === 0.5) powerClass = 'not-effective';
      else if (eff === 0.25) powerClass = 'not-effective double';
    }
    badgesHTML = renderInlineBadge(resolved, powerClass);
  }

  const resolvedDesc = resolved ? displayDesc(resolved) : '';
  const titleAttr = resolvedDesc ? ` title="${escapeAttr(resolvedDesc)}"` : '';
  const disabledAttr = state.challenge.running ? ' disabled' : '';

  return `
    <div class="skill-btn custom-skill-slot ${resolved ? 'resolvable' : ''} ${isActive ? 'active' : ''}"
         data-idx="custom"
         onclick="onCustomSlotClick('${side}', event)">
      <div class="skill-icon"${titleAttr}>${iconHTML}</div>
      <div class="skill-content">
        <input class="custom-skill-input"
               type="text"
               value="${escapedInput}"
               placeholder="${escapeAttr(t('skills.custom.placeholder'))}"
               ${disabledAttr}
               onclick="event.stopPropagation()"
               oninput="onCustomSkillInput('${side}', this.value)">
        <div class="skill-badges-row">${badgesHTML}</div>
      </div>
    </div>
  `;
}

// 增量更新自定义槽（不替换 input 元素，避免输入时丢焦点）。
// 用于 onCustomSkillInput：用户每打一个字都调用一次，只更新 icon / badges /
// active / resolvable class，input 本身保持不动（其 value 由浏览器维护）。
function _renderCustomSkillSlot(side) {
  const list = document.getElementById(side + '-skill-list');
  if (!list) return;
  const scope = list.querySelector('.skill-list-inner') || list;
  const slot = scope.querySelector('.skill-btn[data-idx="custom"]');
  if (!slot) return;
  const resolved = state.customSkillResolved[side];
  const idxField = side === 'attacker' ? 'attackSkillIdx' : 'defenseSkillIdx';
  const isActive = state[idxField] === CUSTOM_SKILL_IDX;
  // class 切换
  slot.classList.toggle('resolvable', !!resolved);
  slot.classList.toggle('active', isActive && !!resolved);
  // icon
  const iconEl = slot.querySelector('.skill-icon');
  if (iconEl) {
    if (resolved) {
      const el = elOf(resolved.element);
      iconEl.innerHTML = renderSkillIconHTML(resolved, el);
      const desc = displayDesc(resolved);
      if (desc) iconEl.setAttribute('title', desc);
      else iconEl.removeAttribute('title');
    } else {
      iconEl.innerHTML = `<div class="placeholder custom-skill-placeholder" style="--el-color:#666">?</div>`;
      iconEl.removeAttribute('title');
    }
  }
  // badges
  const badgesEl = slot.querySelector('.skill-badges-row');
  if (badgesEl) {
    let powerClass = '';
    if (resolved && side === 'attacker') {
      const defenderTypes = state.defender ? (state.defender.types || []) : [];
      const eff = effectiveness(resolved.element, defenderTypes);
      if (eff === 3)        powerClass = 'super-effective double';
      else if (eff === 2)   powerClass = 'super-effective';
      else if (eff === 0.5) powerClass = 'not-effective';
      else if (eff === 0.25) powerClass = 'not-effective double';
    }
    badgesEl.innerHTML = resolved ? renderInlineBadge(resolved, powerClass) : '';
  }
}

function selectAttackSkill(idx) {
  const opts = getAttackSkillOptions(state.attacker);
  if (idx < 0 || idx >= opts.length) return;
  // 仅切换 active class；不要重渲 list —— 重渲会把所有 <img> 重新插入 DOM，
  // 在 iOS Safari 滚动容器 + display:grid 内会触发图标整体闪烁（cached
  // image 短暂回到底色再重绘）。list 真正变化时（精灵切换 / 防御方切
  // 换 / 挑战切题 / 退出挑战）renderSkills 仍会被调用。
  const prevIdx = state.attackSkillIdx;
  if (prevIdx === idx) return;
  state.attackSkillIdx = idx;
  state.attackSkill = opts[idx];
  _setActiveSkill('attacker', prevIdx, idx);
  // 持久化整个 attacker 侧的可调配置（含新选的技能 id）。
  saveSpiritConfig('attacker');
  calculateDamage();
}
function selectDefenseSkill(idx) {
  const opts = getDefenseSkillOptions(state.defender);
  if (idx < 0 || idx >= opts.length) return;
  // 同 selectAttackSkill：仅切 active class，不重渲。
  const prevIdx = state.defenseSkillIdx;
  if (prevIdx === idx) return;
  state.defenseSkillIdx = idx;
  state.defenseSkill = opts[idx];
  _setActiveSkill('defender', prevIdx, idx);
  // 持久化整个 defender 侧的可调配置（含新选的技能 id）。
  saveSpiritConfig('defender');
  calculateDamage();
}

// ----------------------------------------------------------------
// 自定义技能槽交互
// ----------------------------------------------------------------

// 点击自定义槽（非 input 区域）：
//   - 已解析 → 选中该技能（与 selectAttackSkill / selectDefenseSkill 对等）
//   - 未解析 → 聚焦输入框（让用户直接打字）
// input 上的 onclick stopPropagation，所以点击 input 本身不会进到这里。
function onCustomSlotClick(side, event) {
  if (event && event.target && event.target.tagName === 'INPUT') return;
  const resolved = state.customSkillResolved[side];
  if (resolved) {
    selectCustomSkill(side);
  } else {
    const list = document.getElementById(side + '-skill-list');
    const input = list && list.querySelector('.custom-skill-input');
    if (input) input.focus();
  }
}

// 选中自定义槽的技能（仅当 resolved 非空时有效）。
// 与 selectAttackSkill / selectDefenseSkill 对等：切 active、持久化、重算。
function selectCustomSkill(side) {
  const resolved = state.customSkillResolved[side];
  if (!resolved) return;
  if (side === 'attacker') {
    const prevIdx = state.attackSkillIdx;
    if (prevIdx === CUSTOM_SKILL_IDX) {
      // 已选中自定义槽，但 resolved 可能换了一个技能 → 同步 attackSkill
      if (state.attackSkill && state.attackSkill.id === resolved.id) return;
      state.attackSkill = resolved;
      calculateDamage();
      return;
    }
    // 从普通技能切到自定义槽：保存"切之前选中的技能"，供 onCustomSkillInput
    // 未命中分支回退（避免输入失效后丢失之前的选中）
    state.customSkillPrevSkill.attacker = { idx: prevIdx, skill: state.attackSkill };
    state.attackSkillIdx = CUSTOM_SKILL_IDX;
    state.attackSkill = resolved;
    _setActiveSkill('attacker', prevIdx, CUSTOM_SKILL_IDX);
    saveSpiritConfig('attacker');
    calculateDamage();
  } else {
    const prevIdx = state.defenseSkillIdx;
    if (prevIdx === CUSTOM_SKILL_IDX) {
      if (state.defenseSkill && state.defenseSkill.id === resolved.id) return;
      state.defenseSkill = resolved;
      calculateDamage();
      return;
    }
    state.customSkillPrevSkill.defender = { idx: prevIdx, skill: state.defenseSkill };
    state.defenseSkillIdx = CUSTOM_SKILL_IDX;
    state.defenseSkill = resolved;
    _setActiveSkill('defender', prevIdx, CUSTOM_SKILL_IDX);
    saveSpiritConfig('defender');
    calculateDamage();
  }
}

// 自定义槽输入框 oninput：
//   1. 更新 customSkillInput[side]
//   2. findSkillByName 查 SKILLS（按 name + category）
//   3. 命中 → customSkillResolved[side] = skill；若该技能与当前已选中不同，
//      自动选中自定义槽（trigger click logic）；增量重渲槽位 icon/badges
//   4. 未命中 → customSkillResolved[side] = null；若此前选中的是自定义槽，
//      回退到列表第一项（attacker: opts[0]；defender: opts[0] = "无"）
//   5. 持久化 + 重算（只在选中状态变化时）
function onCustomSkillInput(side, value) {
  state.customSkillInput[side] = value;
  const category = side === 'attacker' ? '攻击' : '防御';
  const resolved = findSkillByName(value, category);
  const prevResolved = state.customSkillResolved[side];
  state.customSkillResolved[side] = resolved;

  // 增量更新槽位外观（不替换 input，保住焦点）
  _renderCustomSkillSlot(side);

  if (resolved) {
    // 命中：若与当前已选中的自定义技能不同，自动选中
    const idxField = side === 'attacker' ? 'attackSkillIdx' : 'defenseSkillIdx';
    const skillField = side === 'attacker' ? 'attackSkill' : 'defenseSkill';
    const alreadySelected = state[idxField] === CUSTOM_SKILL_IDX
      && state[skillField] && state[skillField].id === resolved.id;
    if (!alreadySelected) {
      // selectCustomSkill 内部会做 prevIdx / active / save / calculate
      selectCustomSkill(side);
    }
  } else {
    // 未命中：若此前选中的是自定义槽，回退到"切到自定义槽之前的技能"。
    //   没有保存值（理论不应发生：selectCustomSkill 一定会先保存）才 fallback 到 opts[0]。
    //   原因：用户可能临时输入试错（如打错字 / 想换一个）——回到列表第一项会
    //   丢失之前选中的技能，体验割裂。回退到 prevSkill 可让用户随时再切回。
    const idxField = side === 'attacker' ? 'attackSkillIdx' : 'defenseSkillIdx';
    if (state[idxField] === CUSTOM_SKILL_IDX) {
      const opts = side === 'attacker'
        ? getAttackSkillOptions(state.attacker)
        : getDefenseSkillOptions(state.defender);
      const prev = state.customSkillPrevSkill[side];
      let fallbackIdx, fallbackSkill;
      if (prev && prev.idx != null && prev.idx >= 0
          && prev.idx < opts.length
          && prev.skill && opts[prev.idx] && opts[prev.idx].id === prev.skill.id) {
        // 保存值仍有效 → 用它
        fallbackIdx = prev.idx;
        fallbackSkill = opts[prev.idx];
      } else if (prev && prev.skill
                 && opts.some(s => s.id === prev.skill.id)) {
        // idx 失效但技能 id 仍在 opts 中 → 用 id 重新定位
        fallbackIdx = opts.findIndex(s => s.id === prev.skill.id);
        fallbackSkill = opts[fallbackIdx];
      } else {
        // 没有保存值或已失效 → 列表第一项
        fallbackIdx = 0;
        fallbackSkill = opts[fallbackIdx] || null;
      }
      const prevIdx = state[idxField];
      state[idxField] = fallbackIdx;
      if (side === 'attacker') state.attackSkill = fallbackSkill;
      else                     state.defenseSkill = fallbackSkill;
      _setActiveSkill(side, prevIdx, fallbackIdx);
      saveSpiritConfig(side);
      calculateDamage();
    }
  }
}

// 切换 .skill-btn 的 active class；list 元素必须是当前已渲染的子集
// （prevIdx / newIdx 在 list 范围内）。找不到对应按钮时静默失败。
// 注意：.skill-btn 现在挂在 .skill-list-inner 里（见 styles.css
// .skill-list 结构注释），所以 querySelector 要走 inner。
// CUSTOM_SKILL_IDX (-2) 对应 data-idx="custom" 的自定义槽。
function _setActiveSkill(side, prevIdx, newIdx) {
  const list = document.getElementById(side + '-skill-list');
  if (!list) return;
  const scope = list.querySelector('.skill-list-inner') || list;
  const idxSelector = (i) => i === CUSTOM_SKILL_IDX
    ? '.skill-btn[data-idx="custom"]'
    : '.skill-btn[data-idx="' + i + '"]';
  if (prevIdx === CUSTOM_SKILL_IDX || prevIdx >= 0) {
    const prevBtn = scope.querySelector(idxSelector(prevIdx));
    if (prevBtn) prevBtn.classList.remove('active');
  }
  if (newIdx === CUSTOM_SKILL_IDX || newIdx >= 0) {
    const newBtn = scope.querySelector(idxSelector(newIdx));
    if (newBtn) newBtn.classList.add('active');
  }
}

// ============================================================
// DYNAMIC SKILL MODIFIERS: skill-id-keyed function dictionary.
// Each entry takes (ctx, fromAttacker, input) and returns either null or
//   {
//     comboAdd?: number, comboMult?: number, powerMult?: number, powerAdd?: number,
//     powerOverride?: number,
//     ignoreResist?: boolean, elementOverride?: string,
//     matkAdd?: number, atkPctAdd?: number, physAtkPctAdd?: number, defPctAdd?: number,
//     speedAdd?: number, speedPctAdd?: number,
//     notes?: string[],
//   }.
// ignoreResist: true ⇒ the defender's type resistance (effectiveness < 1)
//   is neutralized to 1 (weak/super-effective multipliers are preserved).
// powerOverride: 用指定值替换技能基础威力（如魔能爆按消耗能量查表），
//   用户的"威力" chip 与动态 powerAdd 仍在此基础上叠加。
// elementOverride: if set, replaces skill.element for STAB / effectiveness /
//   幻-element checks during damage calculation (e.g. 展翅 changes
//   普通系 → 翼系). The original skill.element is preserved.
// matkAdd: flat percentage points added to the attacker's 魔攻 buff
//   (additive with the user's chip buff). Only takes effect when the
//   skill deals magic damage (isMagic === true).
// atkPctAdd: percentage points added to the holder's attack buff
//   (物攻/魔攻通用，与 chip buff 相加)。伤害公式只取攻击方的这份加成；
//   防御方持有的部分仅用于属性面板显示。
// physAtkPctAdd: percentage points added to the holder's 物攻 only
//   (仅物攻，不动魔攻；与 chip buff 相加)。如圣龙的守护：每提升 1 级物攻 +5%。
//   伤害公式只取攻击方的这份加成；防御方持有的部分仅用于属性面板显示。
// defPctAdd: percentage points added to the holder's defense buff
//   (物防/魔防通用，与 chip buff 相加)。伤害公式只取防御方的这份加成；
//   攻击方持有的部分仅用于属性面板显示。
// speedAdd: flat speed points added to the attacker's (or defender's,
//   depending on fromAttacker) effective speed. Applied in-place to
//   ctx.attackerEffectiveSpeed / ctx.defenderEffectiveSpeed during the
//   apply loop, so subsequent isFirstStrike checks (顺风, 疾风刺, etc.)
//   see the updated speed.
// speedPctAdd: percentage of the baseline speed (final stat + speed chip)
//   added to that side's effective speed. 手动技能的速度修正在主循环前
//   统一预应用（见 computeSkillDynamicModifiers），保证先手判定读到双方
//   特性的最终速度。
// input: 手动技能的用户输入值（fn.manual=true 时由 state 读取），
//   布尔型为 true/false，数字型为 number；自动 mod 为 undefined。
// The aggregator (computeSkillDynamicModifiers) merges them.
//
// The ctx object always carries:
//   starLayer, activeSkill, attacker, defender
//   attackerNature, defenderNature, attackerIVs, defenderIVs
//   attackerSpeedBonus, defenderSpeedBonus
//   attackerEffectiveSpeed, defenderEffectiveSpeed
// (effective speed = finalSpeed(stat-block) + speedChip bonus)
// ============================================================
function isFirstStrike(ctx) {
  const firstStrike = !!FIRST_STRIKE_SKILLS[ctx.attackSkill.id];
  const lastStrike = !!LAST_STRIKE_SKILLS[ctx.attackSkill.id];
  const faster = ctx.attackerEffectiveSpeed > ctx.defenderEffectiveSpeed;
  const reacted = ctx.attackSkill.desc.includes('应对状态：') && ctx.defenseSkill.category === '状态';
  if (ctx.defenseSkill.category === '防御' || lastStrike) return [false, null];
  if (!(firstStrike || faster || reacted)) return [false, null];
  const reason = firstStrike
    ? { key: 'reason.firstStrikeSkill', params: { skill: displayName(ctx.attackSkill) } }
    : reacted
    ? { key: 'reason.counterAlwaysFirst' }
    : {
        key: 'reason.speedHigher',
        params: {
          attacker: ctx.attackerEffectiveSpeed,
          defender: ctx.defenderEffectiveSpeed
        }
      };
  return [true, reason];
}
function reasonText(reason) {
  return reason ? t(reason.key, reason.params) : '';
}
const SKILL_MODS = {
  // 多维击打：敌方每有 1 层星陨，本次连击 +1
  多维击打(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (!ctx.starLayer) return null;
    return {
      comboAdd: ctx.starLayer,
      notes: [{ key: 'mod.comboStar', params: { add: ctx.starLayer, layer: ctx.starLayer } }],
    };
  },
  // 观星：地系技能威力每层星陨 +20%
  观星(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (stripXi(ctx.attackSkill.element) !== '地') return null;
    if (!ctx.starLayer) return null;
    const multAdd = 0.2 * ctx.starLayer;
    return {
      powerMultAdd: multAdd,
      notes: [{ key: 'mod.powerStarPct', params: { pct: Math.floor(multAdd * 100), layer: ctx.starLayer } }],
    };
  },
  // 坠星：全技能威力每层星陨 +20%
  坠星(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (!ctx.starLayer) return null;
    const multAdd = 0.2 * ctx.starLayer;
    return {
      powerMultAdd: multAdd,
      notes: [{ key: 'mod.powerStarPct', params: { pct: Math.floor(multAdd * 100), layer: ctx.starLayer } }],
    };
  },
  // 天体吸积：每 1 层星陨印记，技能威力 +20
  天体吸积(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (!ctx.starLayer) return null;
    const add = 20 * ctx.starLayer;
    return {
      powerAdd: add,
      notes: [{ key: 'mod.powerStarFlat', params: { add, layer: ctx.starLayer } }],
    };
  },
  // 星痕：若对手有印记，本次技能威力 +40
  星痕(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (!ctx.starLayer) return null;
    return {
      powerAdd: 40,
      notes: [{ key: 'mod.powerMark' }],
    };
  },
  // 狂欢开始：本精灵受到的克制伤害+25%
  狂欢开始(ctx, fromAttacker) {
    if (fromAttacker) return null;
    if (effectiveness(ctx.attackSkill.element, ctx.defender.types) <= 1) return null;
    return {
      powerMult: 1.25,
      notes: [{ key: 'mod.powerExtraSuper' }],
    };
  },
  // 顺风（岚鸟特性）：若先于敌方攻击，本次技能威力 +50%。
  // 判定"先于敌方攻击"的条件（任一满足即触发）：
  //   (a) 攻击技能本身是必先手技能（FIRST_STRIKE_SKILLS）
  //   (b) 攻击方有效速度严格大于防御方有效速度（平速在游戏内会拼速，在这里直接不算）
  //   (c) 防御方没有使用防御技能（应对成功必定先手）
  // 有效速度 = 性格/个体修正后的最终速度 + 速度 chip 调整。
  顺风(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    const [firstStrike, reason] = isFirstStrike(ctx);
    if (!firstStrike) return null;
    return {
      powerMultAdd: 0.5,
      notes: [{ key: 'mod.powerFirst', params: { pct: 50, reason: reasonText(reason) } }],
    };
  },
  // 破空（霜翼领主特性）：若先于敌方攻击，本次技能威力 +75%
  破空(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    const [firstStrike, reason] = isFirstStrike(ctx);
    if (!firstStrike) return null;
    return {
      powerMultAdd: 0.75,
      notes: [{ key: 'mod.powerFirst', params: { pct: 75, reason: reasonText(reason) } }],
    };
  },
  // 扇风：若先于敌方攻击，本次技能威力 +50%
  扇风(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    const [firstStrike, reason] = isFirstStrike(ctx);
    if (!firstStrike) return null;
    return {
      powerMultAdd: 0.5,
      notes: [{ key: 'mod.powerFirst', params: { pct: 50, reason: reasonText(reason) } }],
    };
  },
  // 疾风刺：若先于敌方攻击，改为3连击
  疾风刺(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    const [firstStrike, reason] = isFirstStrike(ctx);
    if (!firstStrike) return null;
    return {
      comboAdd: 2,
      notes: [{ key: 'mod.comboFirst', params: { combo: 3, reason: reasonText(reason) } }],
    };
  },
  // 展翅：自己携带的普通系技能变为翼系技能，若后于对手行动，自己受到的伤害+25%
  展翅(ctx, fromAttacker) {
    if (fromAttacker) {
      // 通过 elementOverride 在伤害计算时把 effective element 替换为翼系，
      if (stripXi(ctx.attackSkill.element) !== '普通') return null;
      return {
        elementOverride: '翼系',
        notes: [{ key: 'mod.commonToWing' }],
      };
    }
    else {
      const [firstStrike, reason] = isFirstStrike(ctx);
      if (!firstStrike) return null;
      return {
        powerMult: 1.25,
        notes: [{ key: 'mod.powerAfter', params: { mult: 1.25, reason: reasonText(reason) } }],
      };
    }
  },
  // 铁蒺藜：应对状态：本次伤害翻倍
  铁蒺藜(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') return null;
    return {
      powerMult: 2,
      notes: [{ key: 'mod.powerDoubleCounter' }],
    };
  },
  // 龙卷风：应对状态：本次技能威力变为1.5倍
  龙卷风(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') return null;
    return {
      powerMult: 1.5,
      notes: [{ key: 'mod.powerMultCounter', params: { mult: 1.5 } }],
    };
  },
  // 追打：应对状态：本技能变为3连击
  追打(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') return null;
    return {
      comboAdd: 2,
      notes: [{ key: 'mod.comboCounter', params: { combo: 3 } }],
    };
  },
  // 炙热波动：应对状态：本次技能威力和赋予灼烧翻倍
  炙热波动(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') return null;
    return {
      powerMult: 2,
      notes: [{ key: 'mod.powerDoubleCounter' }],
    };
  },
  // 虫击：应对状态：本次技能威力变为2倍，无视敌方系别抵抗
  虫击(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') return null;
    return {
      powerMult: 2,
      ignoreResist: true,
      notes: [{ key: 'mod.powerIgnoreResist', params: { mult: 2 } }],
    };
  },
  // 突袭：应对状态：本次技能威力变为3倍
  突袭(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') return null;
    return {
      powerMult: 3,
      notes: [{ key: 'mod.powerMultCounter', params: { mult: 3 } }],
    };
  },
  // 暗突袭：应对状态：本次技能威力翻倍
  暗突袭(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') return null;
    return {
      powerMult: 2,
      notes: [{ key: 'mod.powerDoubleCounter' }],
    };
  },
  // 爆冲：应对状态：本次技能威力变为5倍
  爆冲(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') return null;
    return {
      powerMult: 5,
      notes: [{ key: 'mod.powerMultCounter', params: { mult: 5 } }],
    };
  },
  // 技巧打击：应对状态：本次技能威力变为10倍
  技巧打击(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') return null;
    return {
      powerMult: 10,
      notes: [{ key: 'mod.powerMultCounter', params: { mult: 10 } }],
    };
  },
  // 无影脚：应对状态：本次技能威力变为2倍
  无影脚(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') return null;
    return {
      powerMult: 2,
      notes: [{ key: 'mod.powerMultCounter', params: { mult: 2 } }],
    };
  },
  // 偷袭：应对状态：本次技能威力变为3倍
  偷袭(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') return null;
    return {
      powerMult: 3,
      notes: [{ key: 'mod.powerMultCounter', params: { mult: 3 } }],
    };
  },
  // 散手：应对状态：本技能改为6连击
  散手(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') return null;
    return {
      comboAdd: 4,
      notes: [{ key: 'mod.comboCounter', params: { combo: 6 } }],
    };
  },
  // 连续爪击：应对状态：本次技能连击数翻倍
  连续爪击(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') return null;
    return {
      comboMult: 2,
      notes: [{ key: 'mod.comboDoubleCounter' }],
    };
  },
  // 滚雪球：应对状态：额外获得2层，本次技能威力翻倍
  滚雪球(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') return null;
    return {
      powerMult: 2,
      notes: [{ key: 'mod.powerDoubleCounter' }],
    };
  },
  // 吹炎：应对状态：本次技能威力翻倍
  吹炎(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') return null;
    return {
      powerMult: 2,
      notes: [{ key: 'mod.powerDoubleCounter' }],
    };
  },
  // 地陷：应对状态：本次技能威力翻倍，且物防额外+70%
  地陷(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') return null;
    return {
      powerMult: 2,
      notes: [{ key: 'mod.powerDoubleCounter' }],
    };
  },
  // 闪燃：应对状态：本次技能威力变为4倍
  闪燃(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') return null;
    return {
      powerMult: 4,
      notes: [{ key: 'mod.powerMultCounter', params: { mult: 4 } }],
    };
  },
  // 灾厄：对自己造成物伤，应对状态：改为对敌方造成物伤，且本次技能威力+120
  灾厄(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') {
      return {
        // 相当于不造成伤害
        powerAdd: -9999,
        notes: [{ key: 'mod.selfPhysicalDamage' }],
      };
    }
    else {
      return {
        powerAdd: 120,
        notes: [{ key: 'mod.powerFlatCounter', params: { add: 120 } }],
      };
    }
  },
  // 变形活画：敌方每有1层增益，本次技能威力+10%，速度+5
  变形活画(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    const speedLayers = Math.max(0, Math.floor(ctx.defenderSpeedBonus / 10));
    const defLayers   = Math.max(0, Math.floor(getBuff('defender', 'def')  / 10));
    const mdefLayers  = Math.max(0, Math.floor(getBuff('defender', 'mdef') / 10));
    const layers = speedLayers + defLayers + mdefLayers;
    if (layers === 0) return null;
    return {
      powerMultAdd: layers * 0.1,
      speedAdd: layers * 5,
      notes: [{ key: 'mod.powerSpeedPerBuff', params: { powerPct: layers * 10, speedAdd: layers * 5, layers } }],
    };
  },
  // 急中生智：自己有减益时，本次技能威力 +40
  急中生智(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    const speed = ctx.attackerSpeedBonus;
    const atk   = getBuff('attacker', 'atk');
    const matk  = getBuff('attacker', 'matk');
    const powerBoost = state.attackerPowerBoost;
    const combo = state.attackerCombo;
    for (const b of [speed, atk, matk, powerBoost, combo]) {
      if (b < 0) {
        return {
          powerAdd: 40,
          notes: [{ key: 'mod.powerDebuff' }],
        };
      }
    }
    return null;
  },
  // 闪击：速度比敌方越高，本次技能威力越高
  闪击(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    const spdGap = ctx.attackerEffectiveSpeed - ctx.defenderEffectiveSpeed;
    if (spdGap <= 0) return null;
    let powerAdd;
    if (spdGap <= 120) {
      powerAdd = (1 + Math.floor((spdGap - 1) / 30)) * 20;
    }
    else {
      powerAdd = Math.min(140, 80 + (1 + Math.floor((spdGap - 121) / 30)) * 10);
    }
    return {
      powerAdd,
      notes: [{ key: 'mod.powerSpeedGap', params: { add: powerAdd, gap: spdGap } }],
    };
  },
  // 鸣沙陷阱：物防比敌方越高，本次技能威力越高
  鸣沙陷阱(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    const attackerDef = Math.max(0, Math.round(getFinalStat(ctx.attacker, 'def', ctx.attackerNature, ctx.attackerIVs, ctx.attackerLevel) * (1 + getBuff('attacker', 'def') / 100)));
    const defenderDef = Math.max(0, Math.round(getFinalStat(ctx.defender, 'def', ctx.defenderNature, ctx.defenderIVs, ctx.defenderLevel) * (1 + getBuff('defender', 'def') / 100)));
    const defGap = attackerDef - defenderDef;
    if (defGap <= 0) return null;
    let powerAdd;
    if (defGap <= 120) {
      powerAdd = (1 + Math.floor((defGap - 1) / 30)) * 20;
    }
    else {
      powerAdd = Math.min(140, 80 + (1 + Math.floor((defGap - 121) / 30)) * 10);
    }
    return {
      powerAdd,
      notes: [{ key: 'mod.powerDefGap', params: { add: powerAdd, gap: defGap } }],
    };
  },
  // 愿力冲击：应对状态：技能威力 +150%。伤害类型由精灵当前最终
  // 物攻/魔攻中的较高者决定（在 calculateDamage 中通过 modKey 命中）。
  // modKey 共享 __yuanli__，apply() 会按 modKey 回退查找。
  __yuanli__(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.defenseSkill.category !== '状态') return null;
    return {
      // 愿力是乘算
      powerMult: 2.5,
      notes: [{ key: 'mod.powerMultCounter', params: { mult: 2.5 } }],
    };
  },
  // 和弦共振：双方场上每有1种不同的印记，自己获得魔攻+50%。
  和弦共振(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (!ctx.starLayer) return null;
    return {
      matkAdd: 50,
      notes: [{ key: 'mod.matkMark', params: { pct: 50 } }],
    };
  },
  // 目空：携带的非光系技能，威力+25%
  目空(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (stripXi(ctx.attackSkill.element) === '光') return null;
    return {
      powerMultAdd: 0.25,
      notes: [{ key: 'mod.powerNonLight' }],
    };
  },
  // 勇敢：携带的能耗大于3的技能，威力+40%
  勇敢(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (!(getSkillEnergy(ctx.attackSkill, ctx.starLayer) > 3)) return null;
    return {
      powerMultAdd: 0.4,
      notes: [{ key: 'mod.powerHighEnergy' }],
    };
  },
  // 挺起胸脯：携带的能耗为1的技能，威力+50%
  挺起胸脯(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (getSkillEnergy(ctx.attackSkill, ctx.starLayer) !== 1) return null;
    return {
      powerMultAdd: 0.5,
      notes: [{ key: 'mod.powerEnergyOne' }],
    };
  },
  // 共鸣：携带的「虫鸣」技能威力+20
  共鸣(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    if (ctx.attackSkill.name !== '虫鸣') return null;
    return {
      powerAdd: 20,
      notes: [{ key: 'mod.powerInsectSong' }],
    };
  },
  // 涂鸦：使用非本系技能时威力+50%
  涂鸦(ctx, fromAttacker) {
    if (!fromAttacker) return null;
    const skillEl = stripXi(ctx.attackSkill.element);
    if (!skillEl) return null;
    const attackerTypes = (ctx.attacker.types || []).map(t => stripXi(t));
    if (attackerTypes.includes(skillEl)) return null;
    return {
      powerMultAdd: 0.5,
      notes: [{ key: 'mod.powerNonStab' }],
    };
  },
  // 绝对秩序：受到非敌方系别的技能攻击时伤害-50%
  // "敌方系别"指攻击方自身的系别；攻击技能的系别不属于攻击方本系时触发。
  绝对秩序(ctx, fromAttacker) {
    if (fromAttacker) return null;
    const skillEl = stripXi(ctx.attackSkill.element);
    if (!skillEl) return null;
    const attackerTypes = (ctx.attacker.types || []).map(t => stripXi(t));
    if (attackerTypes.includes(skillEl)) return null;
    return {
      powerMult: 0.5,
      notes: [{ key: 'mod.powerOffClass' }],
    };
  },
  // 色散：对混血精灵造成伤害+50%。计算器无法判断防御方是否混血，
  // 由用户手动点击 mod-icon 切换（input=true 表示防御方是混血）。
  // 这是"手动技能"——fn.manual=true，触发状态由 state.skillModInputs
  // 决定，而非运行时自动计算。详见 SKILL_MODS_MANUAL。
  色散(ctx, fromAttacker, input) {
    if (!fromAttacker) return null;
    if (!input) return null;
    return {
      powerMult: 1.5,
      notes: [{ key: 'mod.powerVsHybrid' }],
    };
  },
  // 偏振（特性）：受到自己携带技能系别的攻击伤害-40%。
  // "携带技能"指精灵装备的技能（游戏中可携带有限数量），计算器无法判断
  // 防御方实际携带了哪些技能，由用户手动点击 mod-icon 切换。
  // 仅防御方生效（减伤）。input=true 时受到伤害 ×0.6（-40%）。
  偏振(ctx, fromAttacker, input) {
    if (fromAttacker) return null;
    if (!input) return null;
    return {
      powerMult: 0.6,
      notes: [{ key: 'mod.damageTakenCarried' }],
    };
  },
  // 恶龙的奢望（特性）：初始等级 +39（60 → 99），回合结束时等级 -10。
  // 等级本身由数值型手动 mod 输入（1~99），并通过 getLevel 透传给属性公式；
  // 这里只处理"低于 80 级时自身受到的伤害 +40%"。
  // 仅在持有者作为防御方时影响本次计算；攻击方视角不涉及"受到伤害"。
  // 按现有约定，+40% 走 powerMult 通道，因此只作用于技能伤害，不影响星陨伤害。
  恶龙的奢望(ctx, fromAttacker, input) {
    if (fromAttacker) return null;
    const level = Number(input) || 0;
    if (level <= 0 || level >= 80) return null;
    return {
      powerMult: 1.4,
      notes: [{ key: 'mod.damageTakenLowLevel', params: { level, pct: 40 } }],
    };
  },
  // 圣龙的心愿（特性）：己方精灵每使用 1 次能耗为 3 的技能，自己入场前等级 +2。
  // 等级同样由数值型手动 mod 输入（1~99，默认 60），通过 getLevel 参与属性公式；
  // 这里只处理"低于 80 级时自身受到的伤害 +30%"（仅防御方视角生效）。
  圣龙的心愿(ctx, fromAttacker, input) {
    if (fromAttacker) return null;
    const level = Number(input) || 0;
    if (level <= 0 || level >= 80) return null;
    return {
      powerMult: 1.3,
      notes: [{ key: 'mod.damageTakenLowLevel', params: { level, pct: 30 } }],
    };
  },
  // 圣龙的守护（特性）：在战斗中每提升 1 级（相对基础 60 级），物攻 +5%；
  // 低于 80 级时自身受到的伤害 +30%。等级由手动输入（1~99，默认 60）提供，
  // 等级本身通过 getLevel 参与属性公式，这里只处理物攻加成与受伤加成。
  圣龙的守护(ctx, fromAttacker, input) {
    const level = Number(input) || 0;
    if (level <= 0) return null;
    const mod = {};
    const gained = Math.max(0, level - DEFAULT_LEVEL);
    if (gained > 0) {
      const pct = gained * 5;
      mod.physAtkPctAdd = pct;
      mod.notes = [{ key: 'mod.physAtkPerLevel', params: { pct, level } }];
    }
    if (!fromAttacker && level < 80) {
      mod.powerMult = 1.3;
      (mod.notes || (mod.notes = [])).push(
        { key: 'mod.damageTakenLowLevel', params: { level, pct: 30 } }
      );
    }
    return Object.keys(mod).length ? mod : null;
  },
  // 虫群鼓舞（特性）：队伍中每有 1 只其他虫系精灵，自己入场时攻防速 +10%。
  // 计算器没有队伍概念，由用户点击 mod-icon 在弹窗中选择数量（0~5）。
  // input = 其他虫系精灵数量；攻/防/速均为百分比加成：
  //   atkPctAdd  → 持有者的攻击（物攻/魔攻通用）
  //   defPctAdd  → 持有者的防御（物防/魔防通用）
  //   speedPctAdd→ 影响先手判定（顺风 / 破空 / 扇风 / 疾风刺 / 闪击）
  虫群鼓舞(ctx, fromAttacker, input) {
    const count = Number(input) || 0;
    if (count <= 0) return null;
    const pct = 10 * count;
    return {
      atkPctAdd: pct,
      defPctAdd: pct,
      speedPctAdd: pct,
      notes: [{ key: 'mod.swarmStat', params: { pct, count, perPct: 10 } }],
    };
  },
  // 虫群突袭（特性）：机制同虫群鼓舞，每只其他虫系精灵 +15%。
  虫群突袭(ctx, fromAttacker, input) {
    const count = Number(input) || 0;
    if (count <= 0) return null;
    const pct = 15 * count;
    return {
      atkPctAdd: pct,
      defPctAdd: pct,
      speedPctAdd: pct,
      notes: [{ key: 'mod.swarmStat', params: { pct, count, perPct: 15 } }],
    };
  },
  // 魔能爆（攻击）：使用时消耗所有能量，消耗越高威力越高。
  // 计算器没有"当前能量"概念，由用户点击 mod-icon 在弹窗中选择消耗能量数
  // （0~10），威力按官方数值表查得后覆盖技能基础威力。
  魔能爆(ctx, fromAttacker, input) {
    if (!fromAttacker) return null;
    const energy = Math.max(0, Math.min(10, Math.round(Number(input) || 0)));
    // 消耗能量 → 威力（0~10）
    const table = [46, 71, 91, 111, 136, 156, 166, 181, 191, 201, 211];
    const power = table[energy];
    return {
      powerOverride: power,
      notes: [{ key: 'mod.powerEnergyCost', params: { power, energy } }],
    };
  },
  // Add more skills here as they're introduced.
};

// 同族技能共享适配：夺目与目空效果一致，齐鸣与共鸣效果一致。
SKILL_MODS.夺目 = SKILL_MODS.目空;
SKILL_MODS.齐鸣 = SKILL_MODS.共鸣;
SKILL_MODS["“国王”的威严"] = SKILL_MODS.挺起胸脯;

// 标注每个 mod 的触发方向（'attacker' / 'defender' / 'both'），用于 mod-icon
// 显示决策：方向不匹配时该侧 icon 不显示，避免显示永远不可能触发的特性。
// 未标注的 mod 默认 'both'（向后兼容）。新增 mod 时请同步登记方向。
const SKILL_MODS_SIDES = {
  // 只在攻击方触发
  多维击打: 'attacker', 观星: 'attacker', 坠星: 'attacker', 天体吸积: 'attacker',
  星痕: 'attacker', 顺风: 'attacker', 破空: 'attacker', 扇风: 'attacker',
  疾风刺: 'attacker', 铁蒺藜: 'attacker', 龙卷风: 'attacker', 追打: 'attacker',
  炙热波动: 'attacker', 虫击: 'attacker', 突袭: 'attacker', 暗突袭: 'attacker',
  爆冲: 'attacker', 技巧打击: 'attacker', 无影脚: 'attacker', 偷袭: 'attacker',
  散手: 'attacker', 连续爪击: 'attacker', 滚雪球: 'attacker', 吹炎: 'attacker',
  地陷: 'attacker', 闪燃: 'attacker', 灾厄: 'attacker', 变形活画: 'attacker',
  急中生智: 'attacker', 闪击: 'attacker', 鸣沙陷阱: 'attacker',
  __yuanli__: 'attacker', 和弦共振: 'attacker',
  目空: 'attacker', 夺目: 'attacker', 勇敢: 'attacker', 挺起胸脯: 'attacker',
  共鸣: 'attacker', 齐鸣: 'attacker', 涂鸦: 'attacker', 色散: 'attacker',
  魔能爆: 'attacker',
  // 只在防御方触发
  狂欢开始: 'defender', 绝对秩序: 'defender', 偏振: 'defender',
  // 双方都可能触发（特性随持有者在哪一侧生效）
  展翅: 'both', 虫群鼓舞: 'both', 虫群突袭: 'both',
  圣龙的心愿: 'both', 圣龙的守护: 'both',
};
SKILL_MODS_SIDES["“国王”的威严"] = 'attacker';
// 把 sides 挂到对应函数上，isSkillModRelevant 通过 fn.sides 查询
for (const [key, sides] of Object.entries(SKILL_MODS_SIDES)) {
  if (SKILL_MODS[key]) SKILL_MODS[key].sides = sides;
}

// 标注需要"手动输入"的 mod：触发条件无法自动计算（如色散无法判断防御方
// 是否混血、偏振无法判断防御方实际携带了哪些技能），由用户点击 mod-icon
// 调整。fn.manual=true 时：
//   - mod-icon 可点击（带 .clickable 类 + 悬停动画）
//   - 触发状态由 state.skillModInputs[side][skillKey] 决定，而非运行时计算
//   - fn.defaultInput 为用户未操作时的默认值
// inputType:
//   - 'toggle'（默认）：布尔开关，点击 icon 直接切换
//   - 'number'：数值输入（min~max），点击 icon 打开 #mod-modal 弹窗选择；
//     弹窗文案通过 labelKey / unitKey 引用 i18n 词条，不写死中文。
// 只要不是简单开关的 mod，都通过 inputType/扩展字段走弹窗，后续新增同类
// 特性时只需在这里登记配置，无需改交互代码。
const SKILL_MODS_MANUAL = {
  色散: { defaultInput: false },
  偏振: { defaultInput: false },
  // 虫群系列：队伍中每有 1 只其他虫系精灵，入场时攻防速 +10% / +15%。
  // 队伍最多 6 只，其他虫系精灵数量范围 0~5。
  虫群鼓舞: {
    defaultInput: 0,
    inputType: 'number',
    min: 0,
    max: 5,
    labelKey: 'mod.manual.swarmCount.label',
    unitKey: 'mod.manual.swarmCount.unit',
  },
  虫群突袭: {
    defaultInput: 0,
    inputType: 'number',
    min: 0,
    max: 5,
    labelKey: 'mod.manual.swarmCount.label',
    unitKey: 'mod.manual.swarmCount.unit',
  },
  // 魔能爆：消耗所有能量，威力随消耗能量（0~10）查表。
  // 0 能量仍有基础威力（46），因此 0 也视为生效（icon 不置灰）。
  魔能爆: {
    defaultInput: 0,
    inputType: 'number',
    min: 0,
    max: 10,
    labelKey: 'mod.manual.energyCost.label',
    unitKey: 'mod.manual.energyCost.unit',
    activeWhenZero: true,
  },
  // 恶龙的奢望：自身当前等级 1~99。默认 99（初始 60 + 39）。
  // 与其它手动 mod 不同，该值会被 getLevel 读取并参与属性公式，
  // 因此"等级"本身不需要额外的 state 字段，随精灵配置一起持久化。
  恶龙的奢望: {
    defaultInput: LEVEL_MOD_DEFAULT,
    inputType: 'number',
    min: LEVEL_MIN,
    max: LEVEL_MAX,
    labelKey: 'mod.manual.dragonLevel.label',
    unitKey: 'mod.manual.dragonLevel.unit',
  },
  // 圣龙的心愿 / 圣龙的守护：自身当前等级 1~99，默认 60（基础等级）。
  // 与恶龙的奢望一样，该值会被 getLevel 读取并参与属性公式。
  圣龙的心愿: {
    defaultInput: DEFAULT_LEVEL,
    inputType: 'number',
    min: LEVEL_MIN,
    max: LEVEL_MAX,
    labelKey: 'mod.manual.dragonLevel.label',
    unitKey: 'mod.manual.dragonLevel.unit',
  },
  圣龙的守护: {
    defaultInput: DEFAULT_LEVEL,
    inputType: 'number',
    min: LEVEL_MIN,
    max: LEVEL_MAX,
    labelKey: 'mod.manual.dragonLevel.label',
    unitKey: 'mod.manual.dragonLevel.unit',
  },
};
for (const [key, cfg] of Object.entries(SKILL_MODS_MANUAL)) {
  if (SKILL_MODS[key]) {
    SKILL_MODS[key].manual = true;
    SKILL_MODS[key].defaultInput = cfg.defaultInput;
  }
}

// 必先手技能：使用这些技能时无视双方速度差，必定先于敌方行动。
// 与 skill_000049（顺风）配合：先手技能让顺风必定触发威力 +50%。
const FIRST_STRIKE_SKILLS = {
  'skill_000654': true, // 俯冲
  'skill_000304': true, // 先发制人
  'skill_000305': true, // 天旋地转
};
// 后手技能：使用这些技能时无视双方速度差，必定后于敌方行动。
const LAST_STRIKE_SKILLS = {
  'skill_000309': true, // 后发制人
};

// Returns { powerMult, powerAdd, comboAdd, comboMult, notes: [{source, key, params}, ...] }.
// Iterates the attacker's skills (category === '特性') to collect
// passive characteristics; no positional assumption is made.
//
// The ctx object passed to each SKILL_MODS function carries:
//   - starLayer, attackSkill, attacker, defender, defenseSkill
//   - attackerNature, defenderNature, attackerIVs, defenderIVs
//   - attackerSpeedBonus, defenderSpeedBonus   (the 速度 chip values)
//   - attackerBaseSpeed, defenderBaseSpeed
//     (finalSpeed from stat-block + speed chip; percentage speed mods use
//      this as their baseline)
//   - attackerEffectiveSpeed, defenderEffectiveSpeed
//     (baseline speed + dynamic speedAdd / speedPctAdd; this is the value
//      used by 顺风 / FIRST_STRIKE logic to decide who moves first)
function computeSkillDynamicModifiers(
  attacker, attackSkill,  attackerNature, attackerIVs,
  defender, defenseSkill, defenderNature, defenderIVs,
  starLayer, attackerLevel = DEFAULT_LEVEL, defenderLevel = DEFAULT_LEVEL
) {
  const ctx = buildSkillModCtx(
    attacker, attackSkill, attackerNature, attackerIVs,
    defender, defenseSkill, defenderNature, defenderIVs,
    starLayer, attackerLevel, defenderLevel
  );
  // atk/def 百分比按持有者一侧分别累计：攻击方的 atk+def、防御方的 atk+def
  // 都保留，伤害计算只取"攻击方的 atk"与"防御方的 def"，面板显示则四项全用。
  const result = {
    powerMultAdd: 1, powerMult: 1, powerAdd: 0, powerOverride: null,
    comboAdd: 0, comboMult: 1, matkAdd: 0,
    attackerAtkPctAdd: 0, attackerDefPctAdd: 0, attackerPhysAtkPctAdd: 0,
    defenderAtkPctAdd: 0, defenderDefPctAdd: 0, defenderPhysAtkPctAdd: 0,
    speedAdd: 0, ignoreResist: false, elementOverride: null, notes: []
  };

  // 取精灵的特性技能（skills 中第一个 category === '特性'）。
  const getAbility = (spirit) => {
    for (const sid of ((spirit && spirit.skills) || [])) {
      const sk = SKILLS[sid];
      if (sk && sk.category === '特性') return sk;
    }
    return null;
  };

  // 速度修正应用到 ctx（影响后续 isFirstStrike 判定）：
  //   speedAdd    → 固定值（+N 速度）
  //   speedPctAdd → 基线速度的百分比（基线 = stat + 速度 chip，不含动态修正）
  const applySpeedMod = (mod, fromAttacker) => {
    if (mod.speedAdd) {
      if (fromAttacker) ctx.attackerEffectiveSpeed += mod.speedAdd;
      else              ctx.defenderEffectiveSpeed += mod.speedAdd;
    }
    if (mod.speedPctAdd) {
      const base = fromAttacker ? ctx.attackerBaseSpeed : ctx.defenderBaseSpeed;
      const add = Math.round(base * mod.speedPctAdd / 100);
      if (fromAttacker) ctx.attackerEffectiveSpeed += add;
      else              ctx.defenderEffectiveSpeed += add;
    }
  };

  // 手动技能的速度修正预应用：手动技能的返回值只由用户输入决定（不读
  // 运行时 ctx），可以安全地在主循环前计算。必须提前应用——特性 apply 顺序
  // 中防御方特性晚于攻击技能，否则攻击技能的 isFirstStrike 判定会读到
  // 未计入防御方特性加速的速度。
  const preApplyManualSpeed = (skill, fromAttacker) => {
    const fn = SKILL_MODS[skill?.modKey] || SKILL_MODS[skill?.id];
    if (!fn || !fn.manual) return;
    const input = getSkillModInput(skill, fromAttacker ? 'attacker' : 'defender');
    const mod = fn(ctx, fromAttacker, input);
    if (!mod) return;
    if (mod.speedAdd) result.speedAdd += mod.speedAdd;
    applySpeedMod(mod, fromAttacker);
  };

  // (0) 手动技能速度修正：双方特性 + 攻击技能，先于所有先手判定生效。
  preApplyManualSpeed(getAbility(attacker), true);
  preApplyManualSpeed(getAbility(defender), false);
  preApplyManualSpeed(attackSkill, true);

  const apply = (skill, fromAttacker) => {
    // 优先用 modKey（用于把多个"同族"技能共享到同一条 SKILL_MODS），
    // 找不到时回退到 skill.id。
    const fn = SKILL_MODS[skill?.modKey] || SKILL_MODS[skill?.id];
    if (!fn) return;
    // 手动技能：传入用户输入值（fn.manual=true 时从 state 读取）；
    // 自动 mod：第3参数为 undefined（fn 不使用它）。
    const input = fn.manual
      ? getSkillModInput(skill, fromAttacker ? 'attacker' : 'defender')
      : undefined;
    const mod = fn(ctx, fromAttacker, input);
    if (!mod) return;
    // 速度修正：手动技能已在主循环前预应用（见 preApplyManualSpeed），
    // 这里只处理自动 mod，避免重复累加。
    if (!fn.manual) {
      if (mod.speedAdd) result.speedAdd += mod.speedAdd;
      applySpeedMod(mod, fromAttacker);
    }
    // 攻/防百分比加成：按持有者一侧累计，不再丢弃交叉项。
    // 伤害公式只读攻击方的攻击加成与防御方的防御加成，但属性面板需要
    // 同时展示攻击方的双防与防御方的双攻（如虫群鼓舞的攻防速 +N%）。
    if (mod.atkPctAdd) {
      if (fromAttacker) result.attackerAtkPctAdd += mod.atkPctAdd;
      else              result.defenderAtkPctAdd += mod.atkPctAdd;
    }
    if (mod.physAtkPctAdd) {
      if (fromAttacker) result.attackerPhysAtkPctAdd += mod.physAtkPctAdd;
      else              result.defenderPhysAtkPctAdd += mod.physAtkPctAdd;
    }
    if (mod.defPctAdd) {
      if (fromAttacker) result.attackerDefPctAdd += mod.defPctAdd;
      else              result.defenderDefPctAdd += mod.defPctAdd;
    }
    if (mod.powerOverride != null) result.powerOverride = mod.powerOverride;
    if (mod.comboAdd)     result.comboAdd     += mod.comboAdd;
    if (mod.powerAdd)     result.powerAdd     += mod.powerAdd;
    if (mod.powerMultAdd) result.powerMultAdd += mod.powerMultAdd;
    if (mod.powerMult)    result.powerMult    *= mod.powerMult;
    if (mod.comboMult)    result.comboMult    *= mod.comboMult;
    if (mod.matkAdd)      result.matkAdd      += mod.matkAdd;
    if (mod.ignoreResist) result.ignoreResist  = true;
    if (mod.elementOverride != null) result.elementOverride = mod.elementOverride;
    for (const note of (mod.notes || [])) {
      result.notes.push({ source: skill, ...note });
    }
  };

  // (1) Attacker's 特性 (characteristics). 只存在一个特性。
  apply(getAbility(attacker), true);

  // (2) Attack skill self-modifier.
  apply(attackSkill, true);

  // (3) Defender's 特性 (characteristics). 只存在一个特性。
  apply(getAbility(defender), false);

  // (4) Power multiplier.
  result.powerMult = result.powerMultAdd * result.powerMult;
  delete result.powerMultAdd;
  // 面板显示用：双方计入动态修正后的有效速度（与先手判定同源）。
  // 由 applySpeedMod 在计算过程中原地更新，这里一并透出。
  result.attackerEffectiveSpeed = ctx.attackerEffectiveSpeed;
  result.defenderEffectiveSpeed = ctx.defenderEffectiveSpeed;
  return result;
}

// ============================================================
// DAMAGE CALCULATION
// ============================================================
// 伤害计算：拆为两个函数。
//   computeFinalDamage(ctx) — 纯函数。读 ctx.*（不读全局 state），返回 data 对象。
//   calculateDamage()      — 副作用层。读 state，构造 ctx 调 computeFinalDamage，
//                           然后 renderResult + updateAtmosphere。
// 拆出的好处：挑战模式二分查找/最优点计算可重复调 computeFinalDamage，
// 不污染 DOM、不污染全局 state。
function computeFinalDamage(ctx) {
  const atk = ctx.attacker;
  const def = ctx.defender;
  const skill = ctx.attackSkill;
  const defSkill = ctx.defenseSkill || { reduction: 1, _pseudo: true };
  const n = ctx.starLayer;

  // 伤害类型决定：
  //   - damage_class === '自适应'（愿力冲击）：按精灵当前最终物攻/魔攻
  //     （含 buff）中较高者决定，物攻 ≥ 魔攻 → 物攻，否则魔攻。
  //   - 其他：保持原行为（'魔攻' → 魔攻，其余 → 物攻）。
  const atkNature = ctx.attackerNature;
  const defNature = ctx.defenderNature;
  const atkIVs    = ctx.attackerIVs;
  const defIVs    = ctx.defenderIVs;
  const atkLevel  = ctx.attackerLevel ?? DEFAULT_LEVEL;
  const defLevel  = ctx.defenderLevel ?? DEFAULT_LEVEL;
  const atkBaseNoBuff  = getFinalStat(atk, 'atk',  atkNature, atkIVs, atkLevel);
  const matkBaseNoBuff = getFinalStat(atk, 'matk', atkNature, atkIVs, atkLevel);
  let isMagic;
  if (skill.damage_class === '自适应') {
    const atkFull  = atkBaseNoBuff  * (1 + (ctx.attackerBuff.atk  || 0) / 100);
    const matkFull = matkBaseNoBuff * (1 + (ctx.attackerBuff.matk || 0) / 100);
    // 物攻 ≥ 魔攻 → 物攻；只有魔攻严格更高时才用魔攻。
    isMagic = matkFull > atkFull;
  } else {
    isMagic = skill.damage_class === '魔攻';
  }
  const atkStatKey = isMagic ? 'matk' : 'atk';
  const defStatKey = isMagic ? 'mdef' : 'def';

  // Dynamic modifiers from special skills (power boost / extra hits / stat
  // buffs tied to star layer, etc.). Computed before atkStat/defStat so that
  // dynamic stat modifiers (e.g. 和弦共振's +50% 魔攻) can be added to the
  // buff percentage below.
  const dyn = computeSkillDynamicModifiers(atk, skill, atkNature, atkIVs, def, defSkill, defNature, defIVs, n, atkLevel, defLevel);

  // Buff (in %) is applied on top of final stat. Floored at 0 to avoid
  // nonsensical negative stats from extreme debuffs. Dynamic stat modifiers
  // are additive with the chip buff:
  //   - matkAdd            : 仅魔攻（历史字段，如 和弦共振）
  //   - attackerAtkPctAdd  : 攻击方的物攻/魔攻通用加成（如 虫群鼓舞的攻 +N%）
  //   - attackerPhysAtkPctAdd : 攻击方的物攻加成（如 圣龙的守护：每级物攻 +5%）
  //   - defenderDefPctAdd  : 防御方的物防/魔防通用加成（如 虫群鼓舞的防 +N%）
  // 其余两项（攻击方的防 / 防御方的攻）只用于属性面板显示，不进入伤害公式。
  const atkBuffPct = (isMagic ? (ctx.attackerBuff.matk || 0) : (ctx.attackerBuff.atk || 0));
  const atkAddPct  = (isMagic
    ? (dyn.matkAdd || 0)
    : (dyn.attackerPhysAtkPctAdd || 0)) + (dyn.attackerAtkPctAdd || 0);
  const defBuffPct = (isMagic ? (ctx.defenderBuff.mdef || 0) : (ctx.defenderBuff.def  || 0));
  const defAddPct  = dyn.defenderDefPctAdd || 0;
  const atkStatBase = isMagic ? matkBaseNoBuff : atkBaseNoBuff;
  const defStatBase = getFinalStat(def, defStatKey, defNature, defIVs, defLevel);
  const atkStat = Math.max(0, Math.round(atkStatBase * (1 + (atkBuffPct + atkAddPct) / 100)));
  const defStat = Math.max(0, Math.round(defStatBase * (1 + (defBuffPct + defAddPct) / 100)));
  // Defender's max HP for HP bar / kill check uses final HP (NOT buffed)
  const defHP = getFinalStat(def, 'hp', defNature, defIVs, defLevel);
  // 等级系数：原 37/41 实际为 (攻击方等级 × 0.45 + 10) / 41（60 级时恰好是 37/41）。
  const levelFactor = (atkLevel * 0.45 + 10) / 41;
  // 威力 chip — flat addition to base power (always shown).
  const powerBoost = ctx.attackerPowerBoost || 0;
  // 连击数 chip — flat addition to base combo count (always shown).
  const attackerCombo = ctx.attackerCombo || 0;
  // Effective element for STAB / effectiveness / 幻 checks. Dynamic modifiers
  // (e.g. 展翅) can override the skill's original element (普通 → 翼) without
  // mutating the skill data.
  const effectiveElement = dyn.elementOverride || skill.element;
  // Skill damage (STAB applied BEFORE type effectiveness)
  const stab = getStabMultiplier(atk, skill, dyn.elementOverride);
  const skillEffRaw = effectiveness(effectiveElement, def.types);
  // ignoreResist（如 虫击：应对状态）：把敌方的系别抵抗（< 1）中和为 1，
  // 但保留克制/双重克制等 > 1 的加成不变。
  const skillEff = (dyn.ignoreResist && skillEffRaw < 1) ? 1 : skillEffRaw;
  // 连击数 chip only takes effect for skills with a defined combo count
  // (skill.combo != null). Single-hit skills (no combo) are unaffected
  // by the chip; they still pick up dyn.comboAdd from skill modifiers
  // (e.g. 多维击打's starLayer-based extra hits) but never the chip.
  const hasCombo = skill.combo != null;
  const chipCombo = hasCombo ? attackerCombo : 0;
  // 实际不应该出现小数combo，这里只是作为兜底。
  const combo = Math.max(0, Math.round(((skill.combo ?? 1) + dyn.comboAdd + chipCombo) * dyn.comboMult));
  // powerOverride（如魔能爆按消耗能量查表）替换技能基础威力，
  // 用户的威力 chip 与动态 powerAdd 仍在其上叠加。
  const basePower = dyn.powerOverride != null ? dyn.powerOverride : (skill.power ?? 0);
  const power = Math.max(0, (basePower + powerBoost + dyn.powerAdd) * dyn.powerMult);
  const skillDmg = Math.ceil(
    Math.floor(power * stab * skillEff) * (atkStat / defStat) * levelFactor * (defSkill.reduction ?? 1)
  ) * combo;

  // Starfall damage (幻 element)
  const starPower = n * n + 24 * n - 24;
  const isSkillIllusion = stripXi(effectiveElement) === '幻';
  const starTriggered = n > 0 && !isSkillIllusion;
  const starEff = effectiveness('幻系', def.types);
  let starDmg = 0;
  if (starTriggered) {
    starDmg = Math.ceil(
      Math.floor(starPower * starEff) * (atkStat / defStat) * levelFactor * (defSkill.reduction ?? 1)
    );
  }
  const finalDamage = skillDmg + starDmg;

  const hpPercent = (finalDamage / defHP) * 100;
  const remainingHP = Math.max(0, defHP - finalDamage);
  const remainingPercent = (remainingHP / defHP) * 100;
  const isKill = finalDamage >= defHP;
  const overflow = isKill ? finalDamage - defHP : 0;

  return {
    finalDamage, skillDmg, starDmg, starPower,
    skillEff, skillEffRaw, starEff, stab, combo,
    hpPercent, remainingHP, remainingPercent, isKill, overflow,
    defHP, skill, defSkill, atk, def,
    isSkillIllusion, starTriggered, n,
    atkStat, defStat, isMagic, dyn,
    atkStatBase, defStatBase,
    atkBuffPct, atkAddPct, defBuffPct, defAddPct,
    powerBoost, attackerCombo, hasCombo,
    atkLevel, defLevel, levelFactor,
  };
}

function calculateDamage() {
  // 属性面板显示值跟随 buff / 速度 chip / 动态修正实时刷新（与伤害同源）。
  // 只更新文本、不重建 DOM，可安全地在 chip 拖拽过程中高频调用。
  refreshStatDisplays();
  if (!state.attacker || !state.defender || !state.attackSkill) {
    renderWaiting();
    updateLethalReadout(null, 0);
    refreshAllModIcons();
    return;
  }
  // 构造 ctx 并调纯计算函数。挑战模式下，state 可能反映"上一题提交时的快照"，
  // 但 state.starLayer 仍随用户拖滑块实时变化，因此正常计算路径无需特殊处理。
  const ctx = {
    attacker: state.attacker,
    defender: state.defender,
    attackSkill: state.attackSkill,
    defenseSkill: state.defenseSkill,
    attackerNature: state.attackerNature,
    defenderNature: state.defenderNature,
    attackerIVs: state.attackerIVs,
    defenderIVs: state.defenderIVs,
    attackerBuff: state.attackerBuff,
    defenderBuff: state.defenderBuff,
    attackerSpeed: state.attackerSpeed,
    defenderSpeed: state.defenderSpeed,
    attackerPowerBoost: state.attackerPowerBoost,
    attackerCombo: state.attackerCombo,
    starLayer: state.starLayer,
    attackerLevel: getLevel('attacker'),
    defenderLevel: getLevel('defender'),
  };
  const data = computeFinalDamage(ctx);
  renderResult(data);
  updateAtmosphere(data.hpPercent, data.isKill);
  refreshAllModIcons();
  updateLethalReadout(ctx, data.defHP);
}

// 星陨滑条下方的最少致死层数读数：复用挑战模式的 findMinKillLayer，
// 展示当前对位/配置下刚好击杀防御方所需的最少星陨层数。
// 挑战模式下隐藏（并跳过计算），避免把答题答案直接摆在滑条下方。
function updateLethalReadout(ctx, defHP) {
  const el = document.getElementById('seal-lethal-label');
  if (!el) return;
  const c = state.challenge;
  if (!ctx || c.active || c.running) {
    el.hidden = true;
    return;
  }
  const lethal = findMinKillLayer(ctx, { defHP });
  el.textContent = lethal;
  el.style.left = computeLethalLabelLeft(lethal);
  el.hidden = false;
}

// 读数水平位置：默认按层数在滑条上的比例对齐（与 0/50/99 同一规则），
// 若与固定刻度标签重叠，则向远离该刻度的方向让开，保证四个数字都可读。
// .seal-slider-container 宽 200px，故 1 层 ≈ 2.02px。
function computeLethalLabelLeft(lethal) {
  const ROW_W = 200;
  const GAP = 4;                          // 让位后与固定刻度的最小间距
  const rowPx = (v) => (v / 99) * ROW_W;
  const halfPx = lethal >= 10 ? 6 : 3;    // 两位 / 一位数字的半宽（0.65rem 字号）
  const anchors = [
    { value: 0,  half: 3 },               // "0"
    { value: 50, half: 6 },               // "50"
    { value: 99, half: 6 },               // "99"
  ];
  let center = rowPx(lethal);
  for (const a of anchors) {
    // 数值与刻度相同时字形完全重合，无需让位
    if (lethal === a.value) continue;
    const aCenter = rowPx(a.value);
    const need = halfPx + a.half + GAP;
    const delta = center - aCenter;
    if (Math.abs(delta) < need) {
      center = aCenter + (delta >= 0 ? need : -need);
    }
  }
  return `${(center / ROW_W) * 100}%`;
}

// ============================================================
// RENDER RESULT (Result Ring + Info + Breakdown)
// ============================================================
// SVG arc geometry: r=80, circumference = 2*pi*80 = 502.65
const RESULT_RING_CIRC = 2 * Math.PI * 80;

// Ring now visualises DAMAGE taken (more intuitive):
// 0% damage = empty ring, 100% damage (kill) = full red ring.
// Colour anchors keep the old quarter-step hues, but every recalculation
// interpolates between them so the ring warms up continuously
// (green → yellow → orange → red) instead of snapping at 25/50/75%.
const RING_COLOR_STOPS = [
  { at: 0,   rgb: [0, 230, 118] },    // #00e676 — safe
  { at: 45,  rgb: [255, 204, 0] },    // #ffcc00 — moderate
  { at: 64,  rgb: [255, 140, 0] },    // #ff8c00 — heavy
  { at: 88,  rgb: [255, 59, 59] },    // #ff3b3b — critical
  { at: 100, rgb: [255, 0, 0] },      // #ff0000 — kill
];

function ringBarColor(data) {
  // Clamped to [0, 100]%; a kill (damage ≥ 100%) lands on the red stop.
  const pct = Math.max(0, Math.min(data.hpPercent, 100));
  let i = 1;
  while (i < RING_COLOR_STOPS.length - 1 && pct > RING_COLOR_STOPS[i].at) i++;
  const a = RING_COLOR_STOPS[i - 1];
  const b = RING_COLOR_STOPS[i];
  const k = (pct - a.at) / (b.at - a.at);
  const rgb = a.rgb.map((v, idx) => Math.round(v + (b.rgb[idx] - v) * k));
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

function renderResult(data) {
  const barColor = ringBarColor(data);
  document.documentElement.style.setProperty('--hp-bar-color', barColor);

  // --- Update the HP ring (SVG arc) — shows damage %, fills as damage grows ---
  const ringFill = document.getElementById('result-ring-fill');
  if (ringFill) {
    const damageRatio = Math.min(data.hpPercent, 100) / 100;   // 0 → empty, 1 → full
    const offset = (1 - damageRatio) * RESULT_RING_CIRC;
    ringFill.style.strokeDashoffset = String(offset);
    ringFill.style.stroke = barColor;
    ringFill.style.filter = `drop-shadow(0 0 8px ${barColor})`;
  }

  // --- Update the center text ---
  const pctEl = document.getElementById('result-pct');
  const dmgEl = document.getElementById('result-dmg');
  const displayPercent = Math.min(data.hpPercent, 999.9);
  if (pctEl) {
    pctEl.textContent = displayPercent.toFixed(1) + '%';
    pctEl.style.textShadow = `0 0 18px ${barColor}`;
    pctEl.classList.remove('number-pop');
    void pctEl.offsetWidth;
    pctEl.classList.add('number-pop');
  }
  if (dmgEl) {
    dmgEl.textContent = data.finalDamage.toLocaleString();
  }

  // --- Update the info section (below the ring) ---
  const infoEl = document.getElementById('result-info');
  if (infoEl) {
    // Chips: 克制 / 幻系触发 / 击杀溢出 (all share the same row; the row
    // has a fixed min-height so toggling the kill chip does not reflow
    // the damage ring above).
    let chipsHTML = '';
    const ignoredResist = data.dyn && data.dyn.ignoreResist && (data.skillEffRaw ?? 1) < 1;
    if (data.skillEff > 1) {
      chipsHTML += `<span class="result-chip super-effective">${t('result.super')} ×${data.skillEff}</span>`;
    } else if (data.skillEff < 1 && !ignoredResist) {
      chipsHTML += `<span class="result-chip not-effective">${t('result.resist')} ×${data.skillEff}</span>`;
    }
    if (ignoredResist) {
      const ignoreTip = escapeAttr(t('result.ignoreResist.title', { eff: data.skillEffRaw }));
      chipsHTML += `<span class="result-chip not-effective" title="${ignoreTip}">${t('result.ignoreResist')}</span>`;
    }
    if (data.n > 0) {
      if (data.isSkillIllusion) {
        chipsHTML += `<span class="result-chip not-effective">${t('result.illusionNone')}</span>`;
      } else if (data.starEff !== 1) {
        const cls = data.starEff > 1 ? 'super-effective' : 'not-effective';
        const label = data.starEff > 1 ? t('result.starSuper') : t('result.starResist');
        chipsHTML += `<span class="result-chip ${cls}">${label} ×${data.starEff}</span>`;
      }
    }
    if (data.isKill) {
      chipsHTML += `<span class="result-chip overflow">${t('result.overflow', { n: data.overflow.toLocaleString() })}</span>`;
    }
    // Always render the chips row (even when empty) so its height is
    // always the same — adding/removing chips does not push the ring.
    const chipsRow = `<div class="result-chips">${chipsHTML}</div>`;

    // Damage lines
    const dmgLinesHTML = `
      <div class="result-dmg-line">${t('result.dmgLine', { skill: data.skillDmg.toLocaleString(), star: data.starDmg.toLocaleString() })}</div>
    `;

    infoEl.innerHTML = chipsRow + dmgLinesHTML;
  }

  // --- Show the breakdown section ---
  const breakdownSection = document.getElementById('breakdown-section');
  if (breakdownSection) breakdownSection.classList.remove('is-hidden');

  // --- Build the breakdown list (full math) ---
  // 折叠（max-height: 0）时不重写 innerHTML —— 拖动星层时折叠的 DOM 是不可见的，
  // 反复拼接/解析字符串完全是浪费。展开时由 toggleBreakdown 用最新 data 兜底渲染。
  const breakdownList = document.getElementById('breakdown-list');
  _lastBreakdownData = data;
  const breakdownContent = document.getElementById('breakdown-content');
  const breakdownOpen = breakdownContent && breakdownContent.classList.contains('open');
  if (breakdownList && breakdownOpen) {
    renderBreakdownList(breakdownList, data);
  }

  if (data.isKill) triggerKillEffects();

  // 同步移动端结果条
  updateMobileResultBar(data);
}

/** 移动端横向进度条：从 renderResult / renderWaiting 调用，保持与桌面端圆环同步。 */
function updateMobileResultBar(data) {
  const fill = document.getElementById('mobile-result-bar-fill');
  const pctEl = document.getElementById('mobile-result-pct');
  const dmgEl = document.getElementById('mobile-result-dmg');
  const infoEl = document.getElementById('mobile-result-info-mob');

  if (!fill || !pctEl || !dmgEl || !infoEl) return;

  if (data === null) {
    // waiting 态：清空
    fill.style.transform = 'scaleX(0)';
    fill.style.background = 'rgba(255,255,255,0.1)';
    fill.style.filter = 'none';
    pctEl.textContent = '—';
    pctEl.style.textShadow = 'none';
    dmgEl.textContent = '—';
    infoEl.innerHTML = `<span class="result-waiting-mini">${t('waiting.pickBoth')}</span>`;
    return;
  }

  if (data._waitingMsg) {
    // renderWaiting 带自定义文案（如"提交答案后计算结果"）
    fill.style.transform = 'scaleX(0)';
    fill.style.background = 'rgba(255,255,255,0.1)';
    fill.style.filter = 'none';
    pctEl.textContent = '—';
    pctEl.style.textShadow = 'none';
    dmgEl.textContent = '—';
    infoEl.innerHTML = `<span class="result-waiting-mini">${data._waitingMsg}</span>`;
    return;
  }

  const barColor = ringBarColor(data);
  document.documentElement.style.setProperty('--hp-bar-color', barColor);

  // 进度条宽度（使用 transform: scaleX 做 GPU 加速动画，避免 iOS Safari 残留色块）
  const damageRatio = Math.min(data.hpPercent, 100) / 100;
  fill.style.transform = `scaleX(${damageRatio})`;
  fill.style.background = barColor;
  fill.style.filter = `drop-shadow(0 0 6px ${barColor})`;

  // 百分比 + 伤害数值
  const displayPercent = Math.min(data.hpPercent, 999.9);
  pctEl.textContent = displayPercent.toFixed(1) + '%';
  pctEl.style.textShadow = `0 0 12px ${barColor}`;
  dmgEl.textContent = data.finalDamage.toLocaleString();

  // chips + 伤害明细（inline 流式，与桌面端一致）
  let chipsHTML = '';
  const ignoredResist = data.dyn && data.dyn.ignoreResist && (data.skillEffRaw ?? 1) < 1;
  if (data.skillEff > 1) {
    chipsHTML += `<span class="result-chip super-effective">${t('result.super')} ×${data.skillEff}</span>`;
  } else if (data.skillEff < 1 && !ignoredResist) {
    chipsHTML += `<span class="result-chip not-effective">${t('result.resist')} ×${data.skillEff}</span>`;
  }
  if (ignoredResist) {
    chipsHTML += `<span class="result-chip not-effective">${t('result.ignoreResist')}</span>`;
  }
  if (data.n > 0 && !data.isSkillIllusion && data.starEff !== 1) {
    const cls = data.starEff > 1 ? 'super-effective' : 'not-effective';
    const label = data.starEff > 1 ? t('result.starSuper') : t('result.starResist');
    chipsHTML += `<span class="result-chip ${cls}">${label} ×${data.starEff}</span>`;
  }
  if (data.isKill) {
    chipsHTML += `<span class="result-chip overflow">${t('result.overflow', { n: data.overflow.toLocaleString() })}</span>`;
  }
  const dmgLine = `<span class="result-dmg-line">${t('result.dmgLine', { skill: data.skillDmg.toLocaleString(), star: data.starDmg.toLocaleString() })}</span>`;
  infoEl.innerHTML = chipsHTML + dmgLine;
}

function renderBreakdownList(breakdownList, data) {
  // Use the overridden element (e.g. 展翅: 普通 → 翼) for the displayed name.
  const skillElementRaw = (data.dyn && data.dyn.elementOverride) || data.skill.element;
  const skillNameEl = elLabel(skillElementRaw);
  const stabBadge = data.stab > 1
    ? ` <span class="skill-badge stab">${t('breakdown.stab')} ×1.25</span>`
    : '';
  const stabCoef = data.stab > 1 ? ' × ' + data.stab + ` (${t('breakdown.stab')})` : '';
  const dynMods = data.dyn || { powerMult: 1, powerAdd: 0, comboAdd: 0, comboMult: 1, notes: [] };
  const powerBoost = data.powerBoost || 0;
  const comboChip = data.attackerCombo || 0;
  // powerOverride（如魔能爆按消耗能量查表）优先于技能数据里的基础威力
  const basePower = dynMods.powerOverride != null ? dynMods.powerOverride : (data.skill.power ?? 0);
  const dynAdd = dynMods.powerAdd || 0;
  const basePowerWithBoost = Math.max(0, basePower + powerBoost + dynAdd);
  const hasCombo = data.hasCombo !== false;   // default true for legacy callers
  const baseCombo = hasCombo ? (data.skill.combo ?? 1) : 1;
  // The 连击数 chip is an additive term, so it lives inside the
  // multiplication, alongside dynMods.comboAdd. The chip is gated on
  // hasCombo — non-combo skills ignore it but still pick up
  // dynMods.comboAdd from skill modifiers (e.g. 多维击打). The final
  // combo (effCombo) is floored at 0 to match the damage formula.
  const comboChipGated = hasCombo ? comboChip : 0;
  const preMultCombo = Math.max(0, baseCombo + comboChipGated + dynMods.comboAdd);
  const effComboNoChip = preMultCombo * dynMods.comboMult;
  const effCombo  = Math.max(0, effComboNoChip);
  const effPowerStr = (basePowerWithBoost * dynMods.powerMult).toFixed(2).replace(/\.00$/, '');
  // Compose the 威力 line so it reflects the flat power boost, the dynamic
  // additive bonus, and the dynamic multiplier, e.g.
  //   100                                          (no boost, no add, no mult)
  //   100 × 1.20 = 120                             (mult only)
  //   100 + 40（威力） = 140                       (boost only)
  //   100 + 40（威力） + 60（天体吸积） = 200      (boost + add)
  //   100 + 40（威力） = 140 × 1.20 = 168          (boost + mult)
  //   100 + 40（威力） + 60（天体吸积） = 200 × 1.20 = 240 (all three)
  //   100 + 60（天体吸积） = 160                    (add only — no powerBoost)
  //   100 - 30（威力） = 70                        (negative 威力)
  // Build the additive step "<base> + <term1> + <term2> = <sum>", or null
  // when there's no additive term (so we don't render a stray " + 0" line).
  const addTerms = [];
  if (powerBoost > 0) addTerms.push(`+ ${powerBoost}`);
  else if (powerBoost < 0) addTerms.push(`- ${Math.abs(powerBoost)}`);
  if (dynAdd > 0) addTerms.push(`+ ${dynAdd}`);
  else if (dynAdd < 0) addTerms.push(`- ${Math.abs(dynAdd)}`);
  const additiveExpr = addTerms.length
    ? `${basePower} ${addTerms.join(' ')} = ${basePowerWithBoost}`
    : null;
  let multExpr;
  if (dynMods.powerMult !== 1) {
    multExpr = ` × ${dynMods.powerMult.toFixed(2)} = ${effPowerStr}`;
  }
  let powerText;
  if (additiveExpr && multExpr)      powerText = `${additiveExpr}${multExpr}`;
  else if (additiveExpr)             powerText = additiveExpr;
  else if (multExpr)                 powerText = `${basePower}${multExpr}`;
  else                               powerText = String(basePower);

  // Compose the 连击 line — same additive-then-multiplier style as 威力.
  //   1                                            (no chip, no add, no mult)
  //   1 + 2（连击数） = 3                          (chip only)
  //   1 + 2（连击数） + 1（星陨） = 4              (chip + add)
  //   1 (×2 勇击) = 2                              (mult only)
  //   1 - 3（连击数） = -2 (clamped to 0)
  //
  // When the skill has no inherent combo (hasCombo === false), the
  // 连击数 chip is ignored (per the damage formula) and we render
  // "无连击" to make it explicit. dynMods.comboAdd from skill
  // modifiers (e.g. 多维击打) still applies, since those are not the
  // user's chip input.
  // The chip's effective contribution, already gated on hasCombo above.
  // Format an additive term: positive → "+N", negative → "-N", zero skipped.
  const fmtTerm = (n) => {
    if (n > 0) return `+ ${n}`;
    if (n < 0) return `- ${Math.abs(n)}`;
    return null;
  };
  const comboAddTerms = [];
  const chipTerm = fmtTerm(comboChipGated);
  if (chipTerm) comboAddTerms.push(chipTerm);
  const dynAddTerm = fmtTerm(dynMods.comboAdd);
  if (dynAddTerm) comboAddTerms.push(dynAddTerm);
  const comboAdditiveExpr = comboAddTerms.length
    ? `${baseCombo} ${comboAddTerms.join(' ')} = ${preMultCombo}`
    : null;
  let comboMultExpr;
  if (dynMods.comboMult !== 1) {
    comboMultExpr = ` × ${dynMods.comboMult.toFixed(2)} = ${effComboNoChip}`;
  }
  let comboText;
  if (!hasCombo) {
    // No inherent combo: the chip is suppressed.
    comboText = t('breakdown.noCombo');
  } else if (comboAdditiveExpr && comboMultExpr) comboText = `${comboAdditiveExpr}${comboMultExpr}`;
  else if (comboAdditiveExpr)            comboText = comboAdditiveExpr;
  else if (comboMultExpr)                comboText = `${baseCombo}${comboMultExpr}`;
  else                                  comboText = String(baseCombo);
  const dynNotesHTML = dynMods.notes.length
    ? `<div><span class="label">${t('breakdown.dynamic')}:</span></div>` +
      dynMods.notes.map(n =>
        `<div style="padding-left:1.4em"><span class="multiplier">· ${displayName(n.source)}: ${t(n.key, n.params)}</span></div>`
      ).join('')
    : '';
  const atkStatLabel = t(data.isMagic ? 'stat.matk' : 'stat.atk');
  const defStatLabel = t(data.isMagic ? 'stat.mdef' : 'stat.def');
  // Compose the 攻击/防御 stat line — shows base × buff breakdown = final,
  // parallel to the 威力/连击 lines. Uses the multiplier form (not additive
  // contributions) because Math.round(base × pct/100) summed across terms
  // may not equal Math.round(base × (1 + sumPct/100)), which would make the
  // equation not actually hold. Examples:
  //   800                                       (no buff)
  //   800 × 1.30 = 1040                         (single buff)
  //   800 × (1 + 30% + 50%（动态）) = 1440       (chip + dynamic)
  //   800 × (1 - 30% + 50%（动态）) = 960        (mixed signs)
  const formatStatText = (base, buffPct, addPct, finalStat) => {
    if (!buffPct && !addPct) return String(base);
    const total = 1 + (buffPct + addPct) / 100;
    const totalStr = total.toFixed(2);
    const terms = [];
    if (buffPct > 0) terms.push(`+ ${(buffPct / 100).toFixed(2)}`);
    else if (buffPct < 0) terms.push(`- ${(Math.abs(buffPct) / 100).toFixed(2)}`);
    if (addPct > 0) terms.push(`+ ${(addPct / 100).toFixed(2)}`);
    else if (addPct < 0) terms.push(`- ${(Math.abs(addPct) / 100).toFixed(2)}`);
    if (terms.length === 1) return `${base} × ${totalStr} = ${finalStat}`;
    return `${base} × (1 ${terms.join(' ')}) = ${finalStat}`;
  };
  const atkStatText = formatStatText(data.atkStatBase, data.atkBuffPct, data.atkAddPct, data.atkStat);
  const defStatText = formatStatText(data.defStatBase, data.defBuffPct, data.defAddPct || 0, data.defStat);
  const ignoredResist = (dynMods.ignoreResist || (data.dyn && data.dyn.ignoreResist))
    && (data.skillEffRaw ?? 1) < 1;
  const effExpr = ignoredResist
    ? `${data.skillEff} <span class="label" style="font-size:0.7rem">${t('breakdown.resistIgnored', { eff: data.skillEffRaw })}</span>`
    : `${data.skillEff}`;
  // 等级系数：(攻击方等级 × 0.45 + 10) / 41；60 级时显示为 (37/41)。
  const levelFactorText = `(${Number((data.atkLevel * 0.45 + 10).toFixed(2))}/41)`;
  breakdownList.innerHTML = `
    <div class="label" style="color:var(--accent-cyan);font-weight:600;">—— ${t('breakdown.sectionSkill')} ——</div>
    <div><span class="label">${t('breakdown.attacker')}:</span> <span class="value">${displayName(data.atk)}</span></div>
    <div><span class="label">${t('breakdown.skill')}:</span> <span class="value">${displayName(data.skill)}</span> <span class="label" style="font-size:0.7rem">(${displayDamageClass(data.skill.damage_class)} · ${skillNameEl})</span>${stabBadge}</div>
    <div><span class="label">${atkStatLabel}:</span> <span class="value">${atkStatText}</span></div>
    <div><span class="label">${defStatLabel}:</span> <span class="value">${defStatText}</span></div>
    <div><span class="label">${t('buffLabel.power')}:</span> <span class="value">${powerText}</span></div>
    <div><span class="label">${t('buffLabel.combo')}:</span> <span class="value">${comboText}</span></div>
    <div><span class="label">${t('breakdown.multiplier')}:</span> <span class="multiplier">${data.atkStat} / ${data.defStat} × ${levelFactorText}${stabCoef} × ${effExpr} × ${(data.defSkill.reduction ?? 1).toFixed(2)}${effCombo !== 1 ? ' × ' + effCombo + ` (${t('buffLabel.combo')})` : ''}</span></div>
    ${dynNotesHTML}
    <div class="final-line"><span class="label">${t('breakdown.skillSubtotal')}:</span> <span class="value">${data.skillDmg.toLocaleString()}</span></div>
    <hr class="divider">
    <div class="label" style="color:var(--accent-gold);font-weight:600;">—— ${t('breakdown.sectionStar')} ——</div>
    <div><span class="label">${t('breakdown.starLayers')}:</span> <span class="value">${data.n}</span></div>
    <div><span class="label">${t('breakdown.starPower')}:</span> <span class="value">${data.n}² + 24×${data.n} - 24 = ${data.starPower}</span></div>
    ${data.isSkillIllusion ? `<div><span class="label">${t('breakdown.triggered')}:</span> <span class="value" style="color:#ff8c00">${t('breakdown.noStellar')}</span></div>`
      : (data.n > 0
        ? `<div><span class="label">${atkStatLabel}:</span> <span class="value">${atkStatText}</span></div>
           <div><span class="label">${defStatLabel}:</span> <span class="value">${defStatText}</span></div>
           <div><span class="label">${t('breakdown.stellarEffect')}:</span> <span class="multiplier">×${data.starEff}</span></div>
           <div><span class="label">${t('breakdown.multiplier')}:</span> <span class="multiplier">${data.starPower} × ${data.atkStat}/${data.defStat} × ${levelFactorText} × ${data.starEff} × ${(data.defSkill.reduction ?? 1).toFixed(2)}</span></div>`
        : `<div><span class="label">${t('breakdown.triggered')}:</span> <span class="value" style="color:var(--text-secondary)">${t('breakdown.noLayers')}</span></div>`)}
    <div class="final-line"><span class="label">${t('breakdown.starSubtotal')}:</span> <span class="value">${data.starDmg.toLocaleString()}</span></div>
    <hr class="divider">
    <div class="final-line"><span class="label">${t('breakdown.total')}:</span> <span class="value" style="color:var(--accent-cyan);font-size:1.1rem">${data.finalDamage.toLocaleString()}</span>
      <span class="label" style="font-size:0.7rem"> / ${data.defHP.toLocaleString()} HP (${data.hpPercent.toFixed(1)}%)</span></div>
  `;
}

function renderWaiting() {
  // 挑战模式答题阶段（c.running && c.phase === 'picking'）：双方精灵已就位、
  // 攻击技能也已确定，伤害要等用户点"提交答案"才计算。
  //   - 复用空圆环 + "—" 占位（用户调星陨层数时 ring 仍空、不闪烁）
  //   - 但提示语必须换成"提交答案后计算结果"，否则会沿用普通模式的
  //     "选择双方精灵开始计算"，与"双方已就位"的当前状态矛盾，误导用户。
  //   - 这条 check 放在最前面：进 if 后直接 return（不落到下面的 fallback 链），
  //     避免被 "state.attacker && state.defender && state.attackSkill 都在"
  //     的逻辑又覆盖回"选择双方精灵开始计算"。
  if (state.challenge.running && state.challenge.phase === 'picking') {
    // Reset ring
    const ringFill = document.getElementById('result-ring-fill');
    if (ringFill) {
      ringFill.style.strokeDashoffset = String(RESULT_RING_CIRC);
      ringFill.style.stroke = 'rgba(255,255,255,0.15)';
      ringFill.style.filter = 'none';
    }
    // Reset center text
    const pctEl = document.getElementById('result-pct');
    if (pctEl) {
      pctEl.textContent = '—';
      pctEl.style.textShadow = 'none';
      pctEl.classList.remove('number-pop');
    }
    const dmgEl = document.getElementById('result-dmg');
    if (dmgEl) dmgEl.textContent = '—';
    // Info 文案：覆盖默认"选择双方精灵开始计算"
    const infoEl = document.getElementById('result-info');
    if (infoEl) infoEl.innerHTML = `<div class="result-waiting-mini">${t('waiting.submitFirst')}</div>`;
    // Hide breakdown
    const breakdownSection = document.getElementById('breakdown-section');
    if (breakdownSection) breakdownSection.classList.add('is-hidden');
    const breakdownContent = document.getElementById('breakdown-content');
    if (breakdownContent) breakdownContent.classList.remove('open');
    updateAtmosphere(0, false);
    updateMobileResultBar({ _waitingMsg: t('waiting.submitFirst') });
    return;
  }

  // 普通模式（不在挑战答题中）的提示语
  let msg = t('waiting.pickBoth');
  if (state.attacker && !state.defender) msg = t('waiting.pickDefender');
  if (!state.attacker && state.defender) msg = t('waiting.pickAttacker');
  if (state.attacker && state.defender && !state.attackSkill) msg = t('waiting.noAttackSkills');

  // Reset ring
  const ringFill = document.getElementById('result-ring-fill');
  if (ringFill) {
    ringFill.style.strokeDashoffset = String(RESULT_RING_CIRC);   // empty arc
    ringFill.style.stroke = 'rgba(255,255,255,0.15)';
    ringFill.style.filter = 'none';
  }
  // Reset center text
  const pctEl = document.getElementById('result-pct');
  if (pctEl) {
    pctEl.textContent = '—';
    pctEl.style.textShadow = 'none';
    pctEl.classList.remove('number-pop');
  }
  const dmgEl = document.getElementById('result-dmg');
  if (dmgEl) dmgEl.textContent = '—';
  // Reset info
  const infoEl = document.getElementById('result-info');
  if (infoEl) infoEl.innerHTML = `<div class="result-waiting-mini">${msg}</div>`;
  // Hide breakdown
  const breakdownSection = document.getElementById('breakdown-section');
  if (breakdownSection) breakdownSection.classList.add('is-hidden');
  const breakdownContent = document.getElementById('breakdown-content');
  if (breakdownContent) breakdownContent.classList.remove('open');
  updateAtmosphere(0, false);
  updateMobileResultBar(null);
}

// ============================================================
// KILL EFFECTS, ATMOSPHERE, BREAKDOWN TOGGLE
// ============================================================
// 折叠期间 renderBreakdownList 被跳过；为保证下次展开时内容是最新的，
// 在 renderResult 里把 data 存到这里，toggleBreakdown 展开时兜底重渲染。
let _lastBreakdownData = null;
let lastKillState = false;
function triggerKillEffects() {
  if (lastKillState) return;
  lastKillState = true;
  const container = document.getElementById('main-container');
  container.classList.add('shake');
  setTimeout(() => container.classList.remove('shake'), 500);
  const flash = document.getElementById('flash-overlay');
  flash.classList.remove('flash');
  void flash.offsetWidth;
  flash.classList.add('flash');
}
function resetKillEffects() { lastKillState = false; }

function updateAtmosphere(damagePercent, isKill) {
  const root = document.documentElement;
  if (!state.attacker || !state.defender) {
    root.style.setProperty('--atmosphere-color', 'transparent');
    root.style.setProperty('--atmosphere-intensity', '0');
    resetKillEffects();
    return;
  }
  if (isKill) {
    root.style.setProperty('--atmosphere-color', 'rgba(255,30,30,0.15)');
    root.style.setProperty('--atmosphere-intensity', '1');
    triggerKillEffects();
  } else if (damagePercent >= 75) {
    root.style.setProperty('--atmosphere-color', 'rgba(255,140,0,0.1)');
    root.style.setProperty('--atmosphere-intensity', '1');
    resetKillEffects();
  } else if (damagePercent >= 50) {
    root.style.setProperty('--atmosphere-color', 'rgba(255,200,0,0.06)');
    root.style.setProperty('--atmosphere-intensity', '1');
    resetKillEffects();
  } else if (damagePercent >= 25) {
    root.style.setProperty('--atmosphere-color', 'rgba(0,230,118,0.03)');
    root.style.setProperty('--atmosphere-intensity', '1');
    resetKillEffects();
  } else {
    root.style.setProperty('--atmosphere-color', 'transparent');
    root.style.setProperty('--atmosphere-intensity', '0');
    resetKillEffects();
  }
}

function toggleBreakdown() {
  const content = document.getElementById('breakdown-content');
  const toggle = document.getElementById('breakdown-toggle');
  const isOpen = content.classList.toggle('open');
  toggle.classList.toggle('open', isOpen);
  toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  // 刚展开：用最新 data 兜底渲染。折叠期间 renderBreakdownList 被跳过，
  // 这里确保用户能看到当前最新的计算结果而不是旧的 DOM。
  if (isOpen && _lastBreakdownData) {
    const breakdownList = document.getElementById('breakdown-list');
    if (breakdownList) renderBreakdownList(breakdownList, _lastBreakdownData);
  }
}

// ============================================================
// INFO MODAL: 公告 / 使用说明
// ============================================================
// 维护指南：在数组开头追加新版本，html 字段支持 h3 / ul / li / code / a / hr 等行内结构。
// 修改后无需改 HTML：所有渲染都由 initInfoModal() 注入。
const MODAL_CONTENT_ZH = {
  announcement: {
    title: '更新公告',
    html: `
      <h3>Bilibili Toy适配 <span class="modal-date">· 2026-11-21</span></h3>
      <ul>
        <li>新增 B站 Toy 版：<a href="https://www.bilibili.com/toy/stardmg/index.html" target="_blank" rel="noopener noreferrer">https://www.bilibili.com/toy/stardmg/index.html</a></li>
        <li>支持云存档（按 B站 账号同步记忆与收藏）、手机端竖屏锁定与沉浸显示。</li>
      </ul>
      <hr>
      <h3>手动调整技能 <span class="modal-date">· 2026-11-17</span></h3>
      <ul>
        <li>新增适配部分可手动调整效果的技能，包括：色散、偏振、魔能爆、虫群鼓舞/突袭、恶龙的奢望、圣龙的心愿/守护。</li>
        <li>属性面板数值现随buff、等级动态更新。</li>
      </ul>
      <hr>
      <h3>S5 数据更新 <span class="modal-date">· 2026-11-05</span></h3>
      <ul>
        <li>更新了 S5 的数据。</li>
      </ul>
      <hr>
      <h3>国际化支持 <span class="modal-date">· 2026-11-03</span></h3>
      <ul>
        <li>新增英文界面，可在页脚「中文 · English」处切换。</li>
        <li>新增英文静态页：<a href="https://stardmg.top/en/" target="_blank" rel="noopener noreferrer">stardmg.top/en/</a>，并补充 hreflang 与 sitemap。</li>
        <li>伤害明细、修正说明、数据管理弹窗、使用说明与更新公告均已支持英文。</li>
        <li>精灵、技能和系别名称优先显示英文，缺少翻译时自动回退中文。</li>
        <li>新增星陨斩杀线层数提示，显示在星陨滑条下方。</li>
        <li>优化伤害圆环颜色，现在为真正的渐变色，而非之前的固定四个颜色。</li>
      </ul>
      <hr>
      <h3>S4 数据更新 <span class="modal-date">· 2026-09-10</span></h3>
      <ul>
        <li>更新了 S4 的数据。</li>
      </ul>
      <hr>
      <h3>特别适配提示 <span class="modal-date">· 2026-08-11</span></h3>
      <ul>
        <li>对于特别适配的特性和技能，如离心舞者的「和弦共振」，现在会在精灵面板顶部出现图标以提示其存在。</li>
        <li>优化了页面选取，现在不会意外选取到控件的文字了（特别是对于移动端）。</li>
        <li>修复了星陨滑条底部读数不准的问题。</li>
      </ul>
      <hr>
      <h3>数据管理 / 页脚 <span class="modal-date">· 2026-08-06</span></h3>
      <ul>
        <li>新增数据管理窗口（在副标题），可开关记忆功能，清除、导出、导入数据。</li>
        <li>新增页脚区域，加入版权声明，BWIKI 链接迁移至页脚。</li>
      </ul>
      <hr>
      <h3>精灵收藏 <span class="modal-date">· 2026-07-28</span></h3>
      <ul>
        <li>「常见」改名「收藏」。</li>
        <li>「收藏」筛选不再是一份固定列表：现在可以点击攻击方/防御方标签右侧的星标按钮，把当前精灵加入或移出收藏列表。</li>
        <li>打开精灵选择器时，星标按钮会变为重置按钮，点击可将收藏列表还原为默认。</li>
        <li>挑战模式中「收藏」精灵池也会跟随你的收藏列表，以此制定完全个性化的挑战题库。</li>
      </ul>
      <hr>
      <h3>自定义技能槽 <span class="modal-date">· 2026-07-25</span></h3>
      <ul>
        <li>现在可以通过技能列表底部的自定义技能槽让精灵使用自己无法学习的技能，模拟「借用 / 取念 / 复写 / 过山车 / 奇异」的情况。</li>
        <li>该功能同时也支持记忆和挑战模式。</li>
      </ul>
      <hr>
      <h3>移动端布局优化 <span class="modal-date">· 2026-07-23</span></h3>
      <ul>
        <li>优化了移动端的布局，现在可以通过左右滑动来在攻击方、星陨层数、防御方之间切换，而非之前的竖向布局。</li>
        <li>伤害结果从圆环改为横向进度条，避免占据过多空间，且始终在底部显示。</li>
        <li>移动端下的各种细节优化和修复。</li>
      </ul>
      <hr>
      <h3>buff / 技能自动记忆 <span class="modal-date">· 2026-07-22</span></h3>
      <ul>
        <li>作为之前性格个体自动记忆的补充：现在为每只精灵的 buff 和所选技能自动记忆，下次选择同一只精灵时会自动使用记忆配置。</li>
        <li>以及其它各种视觉效果优化和修复。</li>
      </ul>
      <hr>
      <h3>挑战模式 <span class="modal-date">· 2026-07-21</span></h3>
      <ul>
        <li><strong>挑战模式上线</strong>：这是一个考验你对星陨斩杀线的把握，辅助记忆斩杀线的小游戏。</li>
        <li>基本流程：挑战设置 → 开始挑战 → 自动出题 → 拖动星陨层数 → 提交答案 → 评分 → 下一道题 / 结算。</li>
        <li>双方精灵池支持「固定 / 常见 / 全部」；属性配置与技能选择支持「记忆 / 随机」；防御技能按相同减伤率兜底匹配。</li>
        <li>答题阶段精灵面板自动锁定（灰显、不可点），仅星陨层数可调；随时可「退出挑战」回到计算器状态。</li>
        <li>适配了「星痕」和「急中生智」两个技能。</li>
        <li>以及其他一些细节优化和bug修复。</li>
      </ul>
      <hr>
      <h3>性格个体自动记忆 <span class="modal-date">· 2026-07-20</span></h3>
      <ul>
        <li>现在在每次修改性格和个体后都会自动记忆（到localStorage），下次选择精灵时会自动使用记忆配置。</li>
      </ul>
      <hr>
      <h3>S3 数据更新 <span class="modal-date">· 2026-07-16</span></h3>
      <ul>
        <li>同步更新 S3 精灵与技能数据。</li>
        <li>常见精灵新增「离心舞者」「飞飞钥」。</li>
      </ul>
      <hr>
      <h3>信息弹窗 <span class="modal-date">· 2026-07-13</span></h3>
      <ul>
        <li>新增「使用说明」与「更新公告」信息弹窗（就是你现在看到的这个）。</li>
      </ul>
      <hr>
      <h3>「应对状态」与部分特性适配 <span class="modal-date">· 2026-07-08 ~ 07-10</span></h3>
      <ul>
        <li><strong>「应对状态」机制上线</strong>：防御方新增「聚能」选项；激活后，<strong>所有应对状态技能</strong>会按各自规则改变威力或连击数，覆盖铁蒺藜、龙卷风、追打、炙热波动、虫击、突袭、暗突袭、爆冲、技巧打击、无影脚、偷袭、散手、连续爪击、滚雪球、吹炎、地陷、闪燃、灾厄。</li>
        <li>适配 18 系「愿力冲击」：伤害类型自适应（自动取精灵物攻/魔攻较高者），应对状态时威力 +150%。</li>
        <li>「威力」调节器改为常驻显示：之前只有部分精灵会显示，现在所有精灵都能直接调节。</li>
        <li>新增「连击」调节器，可实时调整连击数；伤害明细中同步新增独立的连击计算行。</li>
        <li>新增「速度」调节器，可实时调整速度，用于影响「顺风 / 破空」「展翅」「扇风」「疾风刺」「闪击」的计算。</li>
        <li>适配「扇风」技能：先手时威力 +50%。</li>
        <li>适配「闪击」「鸣沙陷阱」技能，分别按速度差、物防差加成威力。</li>
        <li>适配「疾风刺」技能：先手时变为 3 连击。</li>
        <li>适配「岚鸟」家族特性：先手时威力 +50%；以及「霜翼领主」特性：先手时威力 +75%。</li>
        <li>适配「凡鹰」家族特性：携带的普通系技能变为翼系；后手时自身受到的伤害 +25%。</li>
        <li>适配「画间沉铁兽」特性：敌方每 1 层增益使本次技能威力 +10%。</li>
        <li>适配「机幕方舟」家族特性：被克制时自身受到的伤害 +25%。</li>
        <li>忽略搜索框中的空格，避免误打空格导致搜索不到精灵。</li>
        <li>鼠标悬停攻击/防御技能图标，可直接看到该技能的详细描述。</li>
        <li>修复了若干伤害计算 Bug。</li>
      </ul>
      <hr>
      <h3>站点发布 <span class="modal-date">· 2026-07-08</span></h3>
      <ul>
        <li>首发版本。</li>
        <li>完整伤害计算、18 系属性相克、连击数 / 减伤等功能。</li>
        <li>星陨层数 0~99，可视化脉动动画与滑块拖拽。</li>
      </ul>
      <p style="color:var(--text-secondary);margin-top:14px">完整历史与源码请见 <a href="https://github.com/Bartzh/roco-star-dmg" target="_blank" rel="noopener noreferrer">GitHub 仓库</a>。</p>
    `
  },
  guide: {
    title: '使用说明',
    html: `
      <h3>大致介绍</h3>
      <ul>
        <li>这是一个专为<strong>星陨</strong>设计的《洛克王国：世界》PVP 伤害计算器工具，有基本的伤害计算功能，便捷的星陨层数调整，以及一些精灵和技能的特别适配，此外还有挑战模式，可以测试自己对星陨斩杀线熟悉程度。</li>
        <li>该工具的首要设计目标是尽可能简洁好看，保持克制避免过于复杂，所以不会考虑支持所有游戏特性（我也懒得搞哈哈）。</li>
      </ul>

      <h3>基本流程</h3>
      <ol>
        <li>选择<strong>攻击方</strong>与<strong>防御方</strong>精灵（可搜索 / 筛选系别）。</li>
        <li>调整种族值、性格、个体以及其它各种buff。</li>
        <li>选择攻击技能（必选）与防御技能（可选）。</li>
        <li>拖动中央<strong>星陨层数</strong>滑块（0~99），实时查看伤害与剩余血量。</li>
        <li>点击「伤害计算明细」可展开完整公式逐项乘数。</li>
      </ol>

      <h3>特别适配</h3>
      <ul>
        <li>精灵特性，包括：仪式巨像家族、离心舞者家族、岚鸟家族、凡鹰家族、机幕方舟家族、画间沉铁兽、独角兽家族、风滚暮虫家族、蒲公英家族、墨鱿士家族、鸭吉吉家族。</li>
        <li>与星陨层数联动的技能，包括：多维击打、天体吸积。</li>
        <li>可以通过防御方的「聚能」来触发特殊的「应对状态」效果的攻击技能，包括：铁蒺藜、龙卷风、追打、炙热波动、虫击、突袭、暗突袭、爆冲、技巧打击、无影脚、偷袭、散手、连续爪击、滚雪球、吹炎、地陷、闪燃、灾厄，以及十八系愿力冲击。</li>
        <li>此外还有扇风、疾风刺、闪击、鸣沙陷阱、星痕、急中生智。</li>
      </ul>

      <h3>挑战模式</h3>
      <p>这是一个考验你对星陨斩杀线的把握，辅助记忆斩杀线的小游戏。</p>
      <ol>
        <li>点击顶部的「挑战模式」按钮，会进入挑战模式设置阶段，你可以设置挑战模式的参数，包括精灵池，属性配置，技能选择以及题数。</li>
        <li>设置好后，点击「开始挑战」按钮进入答题阶段，系统会根据你的设置随机出题，此时两侧精灵面板的交互会被全部锁定，伤害结果停止计算，只剩下星陨层数可以调整，这就是你的「作答区」。</li>
        <li>根据系统给出的双方精灵状态，判断此时攻击方需要多少层星陨印记可刚好将防御方斩杀（伤害占比超过100%），调整星陨层数至你认为的答案后点击「提交答案」按钮。</li>
        <li>此时伤害结果开始计算，系统会根据正确答案与你给出的答案之间的差来为你打分。</li>
        <li>点击「下一道题」，将从第二步开始重复步骤，直到所有题目都作答完毕。</li>
        <li>在任何阶段下，你都可以点击「退出挑战」按钮来将页面退回至计算器状态。</li>
      </ol>

      <h3>数据来源</h3>
      <ul>
        <li>精灵与技能数据来自 <a href="https://wiki.biligame.com/nrc" target="_blank" rel="noopener noreferrer">BWIKI</a>。</li>
        <li>数据更新于 2026-11-24。</li>
      </ul>

      <h3>关于</h3>
      <ul>
        <li>全球主站：<a href="https://stardmg.top/" target="_blank" rel="noopener noreferrer">stardmg.top</a></li>
        <li>B站Toy版：<a href="https://www.bilibili.com/toy/stardmg/index.html" target="_blank" rel="noopener noreferrer">https://www.bilibili.com/toy/stardmg/index.html</a></li>
        <li>备用镜像：<a href="https://bartzh.github.io/roco-star-dmg/" target="_blank" rel="noopener noreferrer">GitHub Pages</a></li>
        <li>开源仓库：<a href="https://github.com/Bartzh/roco-star-dmg" target="_blank" rel="noopener noreferrer">Bartzh/roco-star-dmg</a></li>
        <li>作者B站主页：<a href="https://space.bilibili.com/235905700" target="_blank" rel="noopener noreferrer">Bilibili Space</a></li>
        <li>所有代码以WTFPL协议（你他妈爱干嘛干嘛许可证）开源，欢迎贡献与反馈。</li>
      </ul>
    `
  }
};

const MODAL_CONTENT_EN = {
  announcement: {
    title: 'Update Announcement',
    html: `
      <h3>Bilibili Toy Support <span class="modal-date">· 2026-11-21</span></h3>
      <ul>
        <li>Now available as a Bilibili Toy: <a href="https://www.bilibili.com/toy/stardmg/index.html" target="_blank" rel="noopener noreferrer">https://www.bilibili.com/toy/stardmg/index.html</a></li>
        <li>Cloud saves (synced per Bilibili account), phone portrait lock and immersive display are supported.</li>
      </ul>
      <hr>
      <h3>Manual Skill Adjustments <span class="modal-date">· 2026-11-17</span></h3>
      <ul>
        <li>Added support for skills whose effects can be adjusted manually, including Dispersion, Polarization, Mana Burst, Swarm Rally / Swarm Blitz, 恶龙的奢望 and 圣龙的心愿/守护.</li>
        <li>Stat panel values now update dynamically with buffs and level.</li>
      </ul>
      <hr>
      <h3>S5 Data Update <span class="modal-date">· 2026-11-05</span></h3>
      <ul>
        <li>Updated S5 Jinie and skill data.</li>
      </ul>
      <hr>
      <h3>English Support <span class="modal-date">· 2026-11-03</span></h3>
      <ul>
        <li>Added an English UI. Switch languages via the footer links "中文 · English".</li>
        <li>Added a static English page at <a href="https://stardmg.top/en/" target="_blank" rel="noopener noreferrer">stardmg.top/en/</a>, with hreflang and sitemap entries.</li>
        <li>Damage breakdown, modifier notes, data-management dialogs, How to Use and Update Announcement are now localized.</li>
        <li>Jinie, skill and class names use English data when available and fall back to Chinese when missing.</li>
        <li>Added a Starfall kill-threshold layer hint, displayed below the Starfall slider.</li>
        <li>Improved the damage ring colors: it is now a true gradient instead of the previous four fixed colors.</li>
      </ul>
      <hr>
      <h3>S4 Data Update <span class="modal-date">· 2026-09-10</span></h3>
      <ul>
        <li>Updated S4 Jinie and skill data.</li>
      </ul>
      <hr>
      <h3>Special Support Notes <span class="modal-date">· 2026-08-11</span></h3>
      <ul>
        <li>Specially supported traits and skills, such as Centrina's "Chord Resonance", now show an icon at the top of the Jinie panel to indicate their presence.</li>
        <li>Improved text selection on the page, so control labels are no longer selected accidentally (especially on mobile).</li>
        <li>Fixed inaccurate readings at the bottom of the Starfall slider.</li>
      </ul>
      <hr>
      <h3>Data Management / Footer <span class="modal-date">· 2026-08-06</span></h3>
      <ul>
        <li>Added the Data Management modal (in the subtitle) to toggle memory and to clear, export or import data.</li>
        <li>Added a footer with copyright information and moved the BWIKI link there.</li>
      </ul>
      <hr>
      <h3>Favorites <span class="modal-date">· 2026-07-28</span></h3>
      <ul>
        <li>Renamed "Common" to "Favorites".</li>
        <li>The "Favorites" filter is no longer a fixed list: use the star button next to the attacker/defender label to add or remove the current Jinie.</li>
        <li>When the Jinie picker is open, the star button becomes a reset button that restores the default favorites list.</li>
        <li>The "Favorites" pool in Challenge Mode now follows your own favorites list, so you can build a fully personalized question set.</li>
      </ul>
      <hr>
      <h3>Custom Skill Slot <span class="modal-date">· 2026-07-25</span></h3>
      <ul>
        <li>The custom skill slot at the bottom of the skill list now lets a Jinie use skills it cannot normally learn, simulating "Borrow / Mind Read / Copy / Roller Coaster / Bizarre".</li>
        <li>This feature also works with memory and Challenge Mode.</li>
      </ul>
      <hr>
      <h3>Mobile Layout Improvements <span class="modal-date">· 2026-07-23</span></h3>
      <ul>
        <li>Improved the mobile layout: swipe left and right between the attacker, Starfall layers and defender instead of the previous vertical layout.</li>
        <li>Damage results moved from a ring to a horizontal bar at the bottom to save space.</li>
        <li>Various mobile detail improvements and fixes.</li>
      </ul>
      <hr>
      <h3>Buff / Skill Auto Memory <span class="modal-date">· 2026-07-22</span></h3>
      <ul>
        <li>Following nature/IV auto memory: buffs and the selected skill are now remembered for each Jinie and restored when you select the same Jinie again.</li>
        <li>Various visual improvements and fixes.</li>
      </ul>
      <hr>
      <h3>Challenge Mode <span class="modal-date">· 2026-07-21</span></h3>
      <ul>
        <li><strong>Challenge Mode released</strong>: a mini-game that tests your grasp of Starfall kill thresholds and helps you remember them.</li>
        <li>Flow: Challenge Setup → Start Challenge → random questions → drag Starfall layers → Submit Answer → score → Next Question / results.</li>
        <li>Both Jinie pools support "Fixed / Favorites / All"; stats and skill selection support "Memory / Random"; defense skills are matched by equal damage reduction.</li>
        <li>During answering, Jinie panels are locked (dimmed, non-clickable); only Starfall layers can be adjusted. You can exit at any time.</li>
        <li>Added support for "Astral Scar" and "Quick Wit".</li>
        <li>Other detail improvements and bug fixes.</li>
      </ul>
      <hr>
      <h3>Nature / IV Auto Memory <span class="modal-date">· 2026-07-20</span></h3>
      <ul>
        <li>Nature and IV changes are now automatically saved to localStorage and restored the next time you select a Jinie.</li>
      </ul>
      <hr>
      <h3>S3 Data Update <span class="modal-date">· 2026-07-16</span></h3>
      <ul>
        <li>Updated S3 Jinie and skill data.</li>
        <li>Added "Centrina" and "Wingletch" to the common Jinie list.</li>
      </ul>
      <hr>
      <h3>Info Modals <span class="modal-date">· 2026-07-13</span></h3>
      <ul>
        <li>Added the "How to Use" and "Updates" info modals (the one you are reading now).</li>
      </ul>
      <hr>
      <h3>Reaction State and Trait Support <span class="modal-date">· 2026-07-08 ~ 07-10</span></h3>
      <ul>
        <li><strong>Reaction State released</strong>: the defender now has a "Charge" option. When active, <strong>all Reaction State skills</strong> change their power or combo count according to their own rules, covering Iron Caltrop, Maelstrom, Pursuit, Scorching Wave, Swarm Strike, Blitz, Stealth Strike, Burst Charge, Tactical Strike, Shadow Kick, Sneak Attack, Freestyle Punch, Flurry Claws, Snowball Roll, Searing Breath, Earth Sink, Scorch Assault and Calamity.</li>
        <li>Added 18-class "Wishpower Strike": the damage type adapts automatically (using the Jinie's higher Attack or Magic Attack), and Power +150% during Reaction State.</li>
        <li>The "Power" chip is now always visible for every Jinie.</li>
        <li>Added a "Combo" chip and a separate combo row in the damage breakdown.</li>
        <li>Added a "Speed" chip, affecting Tailwind / Void Breaker, Spread Wings, Gust, Gale Stab and Flash Strike calculations.</li>
        <li>Gust: Power +50% when attacking first.</li>
        <li>Flash Strike and Sand Trap now add power based on the speed gap and the Physical Defense gap respectively.</li>
        <li>Gale Stab: becomes a 3-hit combo when attacking first.</li>
        <li>Swiftwing family trait: Power +50% when attacking first; Snowcrown trait: Power +75% when attacking first.</li>
        <li>Eyralon family trait: equipped Common-class skills become Wing-class; receives +25% damage when acting second.</li>
        <li>Framorn trait: each enemy buff layer grants +10% Power to this skill.</li>
        <li>Carnivark family trait: receives +25% damage when hit super-effectively.</li>
        <li>Spaces in the search box are ignored, so accidental spaces no longer hide results.</li>
        <li>Hovering over attack/defense skill icons now shows the full skill description.</li>
        <li>Fixed several damage calculation bugs.</li>
      </ul>
      <hr>
      <h3>Site Launch <span class="modal-date">· 2026-07-08</span></h3>
      <ul>
        <li>Initial release.</li>
        <li>Full damage calculation, 18-class type effectiveness, combo count / damage reduction and more.</li>
        <li>Starfall layers 0–99 with pulse animation and slider dragging.</li>
      </ul>
      <p style="color:var(--text-secondary);margin-top:14px">Full history and source code: <a href="https://github.com/Bartzh/roco-star-dmg" target="_blank" rel="noopener noreferrer">GitHub repository</a>.</p>
    `
  },
  guide: {
    title: 'How to Use',
    html: `
      <h3>Overview</h3>
      <ul>
        <li>This is a PvP damage calculator for <strong>Roco Kingdom: World</strong>, designed specifically for <strong>Starfall</strong>. It provides basic damage calculation, convenient Starfall layer adjustment, special support for some Jinies and skills, and a Challenge Mode to test your familiarity with Starfall kill thresholds.</li>
        <li>The primary design goal is to stay clean and simple and avoid unnecessary complexity, so not every game mechanic is supported (and I'm too lazy to add them all, haha).</li>
      </ul>

      <h3>Basic Flow</h3>
      <ol>
        <li>Select an <strong>attacker</strong> and a <strong>defender</strong> Jinie (search or filter by class).</li>
        <li>Adjust base stats, nature, IVs and other buffs.</li>
        <li>Select an attacking skill (required) and a defending skill (optional).</li>
        <li>Drag the central <strong>Starfall Layers</strong> slider (0–99) to see damage and remaining HP in real time.</li>
        <li>Click "Damage Breakdown" to expand every multiplier in the full formula.</li>
      </ol>

      <h3>Special Support</h3>
      <ul>
        <li>Jinie traits, including the Relthor family, Centrina family, Swiftwing family, Eyralon family, Carnivark family, Framorn, Unicorn family, Tumblebug family, Puffly family, Squidle family and Duck Jiji family.</li>
        <li>Skills that scale with Starfall layers, including Dimensional Strike and Celestial Accretion.</li>
        <li>Attacking skills that can trigger special Reaction State effects through the defender's "Charge", including Iron Caltrop, Maelstrom, Pursuit, Scorching Wave, Swarm Strike, Blitz, Stealth Strike, Burst Charge, Tactical Strike, Shadow Kick, Sneak Attack, Freestyle Punch, Flurry Claws, Snowball Roll, Searing Breath, Earth Sink, Scorch Assault and Calamity, plus the 18-class Wishpower Strike.</li>
        <li>Also supported: Gust, Gale Stab, Flash Strike, Sand Trap, Astral Scar and Quick Wit.</li>
      </ul>

      <h3>Challenge Mode</h3>
      <p>A mini-game that tests your grasp of Starfall kill thresholds and helps you remember them.</p>
      <ol>
        <li>Click the "Challenge Mode" button at the top to enter the setup stage, where you can configure the Jinie pool, stats, skill selection and number of questions.</li>
        <li>Click "Start Challenge" to begin. The system generates random questions based on your settings. Both Jinie panels are locked and damage calculation is paused; only Starfall layers can be adjusted. This is your answer area.</li>
        <li>Based on the displayed Jinie states, decide how many Starfall layers the attacker needs to exactly kill the defender (damage over 100%), adjust the slider, then click "Submit Answer".</li>
        <li>Damage is then calculated and you are scored according to the difference between your answer and the optimal answer.</li>
        <li>Click "Next Question" to repeat from step 2 until all questions are answered.</li>
        <li>At any stage you can click "Exit Challenge" to return to the calculator.</li>
      </ol>

      <h3>Data Source</h3>
      <ul>
        <li>Jinie and skill data come from <a href="https://wiki.biligame.com/nrc" target="_blank" rel="noopener noreferrer">BWIKI</a>.</li>
        <li>Data updated on 2026-11-24.</li>
      </ul>

      <h3>About</h3>
      <ul>
        <li>Primary site: <a href="https://stardmg.top/" target="_blank" rel="noopener noreferrer">stardmg.top</a></li>
        <li>Bilibili Toy version: <a href="https://www.bilibili.com/toy/stardmg/index.html" target="_blank" rel="noopener noreferrer">https://www.bilibili.com/toy/stardmg/index.html</a></li>
        <li>Mirror: <a href="https://bartzh.github.io/roco-star-dmg/" target="_blank" rel="noopener noreferrer">GitHub Pages</a></li>
        <li>Source repository: <a href="https://github.com/Bartzh/roco-star-dmg" target="_blank" rel="noopener noreferrer">Bartzh/roco-star-dmg</a></li>
        <li>Author's Bilibili page: <a href="https://space.bilibili.com/235905700" target="_blank" rel="noopener noreferrer">Bilibili Space</a></li>
        <li>All code is open source under the WTFPL (Do What The Fuck You Want To Public License). Contributions and feedback are welcome.</li>
      </ul>
    `
  }
};

const MODAL_CONTENT = { zh: MODAL_CONTENT_ZH, en: MODAL_CONTENT_EN };

// 初始化弹窗：触发按钮、ESC、点击遮罩、底部确认按钮均可关闭。
// 打开时锁定 body 滚动，关闭后恢复焦点到触发按钮。
function initInfoModal() {
  const overlay = document.getElementById('info-modal');
  if (!overlay) return;
  const titleEl    = document.getElementById('modal-title');
  const bodyEl     = document.getElementById('modal-body');
  const closeBtn   = overlay.querySelector('.modal-close');
  const confirmBtn = overlay.querySelector('.modal-confirm');
  const triggers   = document.querySelectorAll('.nav-link[data-modal]');
  if (!titleEl || !bodyEl || !closeBtn || !confirmBtn || triggers.length === 0) return;

  let lastFocus = null;

  const open = (type) => {
    const data = MODAL_CONTENT[I18N.isEn() ? 'en' : 'zh'][type];
    if (!data) return;
    titleEl.textContent = data.title;
    bodyEl.innerHTML    = data.html;
    lastFocus = document.activeElement;
    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');
    // 锁定背景滚动，避免长公告内容滚动时背景跟着动
    document.body.style.overflow = 'hidden';
    // 焦点移入弹窗，方便键盘 / 屏幕阅读器用户操作
    setTimeout(() => closeBtn.focus(), 0);
  };
  const close = () => {
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (lastFocus && typeof lastFocus.focus === 'function') {
      lastFocus.focus();
    }
  };

  triggers.forEach(btn => {
    btn.addEventListener('click', () => open(btn.dataset.modal));
  });
  closeBtn.addEventListener('click', close);
  confirmBtn.addEventListener('click', close);
  // 点击遮罩（卡片外）关闭
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  // ESC 关闭
  document.addEventListener('keydown', (e) => {
    if (overlay.classList.contains('is-open') && e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  });
}

// 数据管理弹窗初始化：触发按钮、开关同步、各功能按钮事件。
// 结构与 initInfoModal 一致（遮罩 / ESC / 关闭按钮均可关闭），但 body
// 是静态 HTML，无需注入；打开时仅同步自动记忆开关状态。
function initDataManagerModal() {
  const overlay = document.getElementById('data-mgr-modal');
  if (!overlay) return;
  const trigger    = document.getElementById('data-mgr-trigger');
  const closeBtn   = overlay.querySelector('.modal-close');
  const confirmBtn = overlay.querySelector('.modal-confirm');
  const toggle     = document.getElementById('memory-toggle');
  const clearMemBtn  = document.getElementById('clear-memory-btn');
  const clearFavBtn  = document.getElementById('clear-favorites-btn');
  const exportBtn    = document.getElementById('export-btn');
  const importBtn    = document.getElementById('import-btn');
  const importFile   = document.getElementById('import-file');
  if (!trigger || !closeBtn || !toggle) return;

  let lastFocus = null;

  const open = () => {
    toggle.checked = isMemoryEnabled();
    lastFocus = document.activeElement;
    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    setTimeout(() => closeBtn.focus(), 0);
  };
  const close = () => {
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  };

  trigger.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  if (confirmBtn) confirmBtn.addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', (e) => {
    if (overlay.classList.contains('is-open') && e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  });

  toggle.addEventListener('change', () => setMemoryEnabled(toggle.checked));
  if (clearMemBtn) clearMemBtn.addEventListener('click', clearAllMemory);
  if (clearFavBtn) clearFavBtn.addEventListener('click', clearAllFavorites);
  if (exportBtn) exportBtn.addEventListener('click', exportData);
  if (importBtn && importFile) {
    importBtn.addEventListener('click', () => importFile.click());
    importFile.addEventListener('change', () => {
      if (importFile.files && importFile.files[0]) {
        importData(importFile.files[0]);
        importFile.value = '';   // 允许重复选同一文件
      }
    });
  }
}

// ============================================================
// CHALLENGE MODE (UI 控件层)
// ------------------------------------------------------------
// 本文件此次只承载"控件 + 过渡"：进入/退出挑战模式、预设/题数 chip、
// 侧栏 label ↔ chip 切换动画。业务逻辑（出题、提交、评分）后续 PR。
//
// 关键不变量：
//   1. 精灵池（攻击方/防御方）是**单选** chip 组：3 个 chip（全部/常见/固定）
//      同时只有一个 .active，**不能空选**。点击当前选中项保持选中不变。
//   2. 「随机」chip 是**开关**：在 .active 和无 .active 之间切换。
//   3. 所有 chip 都复用 .buff-chip 的视觉（.label-chip），并带按压特效
//      （pointerdown 期间加 .pressing 类）。
//   4. 进入挑战模式：body 加 .challenge-mode；隐藏星陨/伤害结果，
//      显示 .challenge-setup；侧栏 label-text 淡出，label-chip-group 淡入。
//   5. 退出：反向。display 切换串在 Web Animations API 动画的 onfinish 时机。
//   6. seal-container 宽度固定 280px，避免进入/退出时 .battle-area 横向抖动。
// ============================================================

const CHALLENGE_LABEL_TRANSITION_MS = 220;   // label ↔ chip 淡入淡出时长

// 缓动曲线（Material Design 命名）
// EASING_STANDARD：cubic-bezier(0.4, 0, 0.2, 1) — Material "standard" 缓动
//   加速进入、减速退出，曲线对称、视觉中性。
//   用于：
//     - 所有动画
//
// EASING_DECELERATE：cubic-bezier(0.16, 1, 0.3, 1) — Material "deceleration" 缓动
//   极速进入（前 25% 进度就跑完 ~70%），最后慢慢"落定"，模拟物理减速到位。
//   让"新内容进场"有一种"轻盈落定"的感觉。
//   用于：
//     - 暂时不使用
const EASING_STANDARD = 'cubic-bezier(0.4, 0, 0.2, 1)';
const EASING_DECELERATE = 'cubic-bezier(0.16, 1, 0.3, 1)';

// 工具：用 Web Animations API 播放「淡出 → 隐藏 → 淡出对方/淡入自己」序列。
//   fadeOut: true 时把元素淡出后 display:none；fadeIn: true 时把元素从 display:none
//   切到 inline-flex 后淡入。两个参数可同时为 false（仅同步样式）。
function _swapLabelVisibility(textEl, chipEl, opts) {
  const { showChip } = opts;

  // 进入或退出前，**先取消**这两个元素上残留的 Web Animations（避免旧的
  // fill:'forwards' 在新动画结束后"复活"，把元素重新拉到 opacity:0）。
  // 这是双向切换必须的清理，否则第二次进入/退出后 chip 或文本会"卡死"。
  _cancelAnimations(textEl);
  _cancelAnimations(chipEl);

  if (showChip) {
    // 文本淡出 → 隐藏 → chip 取消 hidden 并淡入
    if (textEl && textEl.style.display !== 'none') {
      const a = textEl.animate(
        [
          { opacity: 1, transform: 'translateY(0)' },
          { opacity: 0, transform: 'translateY(-4px)' },
        ],
        { duration: CHALLENGE_LABEL_TRANSITION_MS, easing: EASING_STANDARD }
      );
      a.onfinish = () => {
        textEl.style.display = 'none';
        if (chipEl) {
          chipEl.hidden = false;
          chipEl.animate(
            [
              { opacity: 0, transform: 'translateY(4px)' },
              { opacity: 1, transform: 'translateY(0)' },
            ],
            { duration: CHALLENGE_LABEL_TRANSITION_MS, easing: EASING_STANDARD }
          );
        }
      };
    } else if (chipEl) {
      // 文本已经隐藏（再次进入时），直接让 chip 淡入
      chipEl.hidden = false;
      chipEl.animate(
        [
          { opacity: 0, transform: 'translateY(4px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: CHALLENGE_LABEL_TRANSITION_MS, easing: EASING_STANDARD }
      );
    }
  } else {
    // chip 淡出 → 隐藏 → 文本取消 hidden 并淡入
    if (chipEl && !chipEl.hidden) {
      const a = chipEl.animate(
        [
          { opacity: 1, transform: 'translateY(0)' },
          { opacity: 0, transform: 'translateY(-4px)' },
        ],
        { duration: CHALLENGE_LABEL_TRANSITION_MS, easing: EASING_STANDARD }
      );
      a.onfinish = () => {
        chipEl.hidden = true;
        if (textEl) {
          textEl.style.display = '';
          textEl.animate(
            [
              { opacity: 0, transform: 'translateY(4px)' },
              { opacity: 1, transform: 'translateY(0)' },
            ],
            { duration: CHALLENGE_LABEL_TRANSITION_MS, easing: EASING_STANDARD }
          );
        }
      };
    } else if (textEl) {
      // chip 已经隐藏，文本直接淡入
      textEl.style.display = '';
      textEl.animate(
        [
          { opacity: 0, transform: 'translateY(4px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: CHALLENGE_LABEL_TRANSITION_MS, easing: EASING_STANDARD }
      );
    }
  }
}

// 取消元素上所有 Web Animations（包括 fill:'forwards' 残留的"最终态"）。
// 双向切换前调用，避免旧动画在"后"相位把元素拉回 opacity:0 的"卡死"态。
function _cancelAnimations(el) {
  if (!el || typeof el.getAnimations !== 'function') return;
  for (const a of el.getAnimations()) {
    try { a.cancel(); } catch (_) {}
  }
}

// 统一取消挑战模式相关元素的所有 Web Animations。
// 在 enter / exit / show / hide 启动新动画前调用，避免新旧 .animate() 互相
// 反向覆盖同一元素（Element.animate() 不会自动取消旧 animation，必须显式 cancel）。
//   - 中心区域：.seal-top / .seal-middle / .result-bottom / #challenge-setup /
//     #challenge-answer-result
//   - 侧栏：所有 .label-text ↔ .label-chip-group 对
function _cancelChallengeAnimations() {
  document.querySelectorAll(
    '.seal-top, .seal-middle, .result-bottom, ' +
    '#challenge-setup, #challenge-answer-result'
  ).forEach(el => _cancelAnimations(el));
  for (const pair of _collectLabelSwapPairs()) {
    _cancelAnimations(pair.textEl);
    _cancelAnimations(pair.chipEl);
  }
}

// 收集挑战模式下需要切换的 (text, chip) 对：
//   - 攻击方 / 防御方 的 panel-label
//   - 属性配置 / 攻击技能 / 防御技能 的 section-title
function _collectLabelSwapPairs() {
  const groups = document.querySelectorAll('.label-chip-group');
  return Array.from(groups).map(g => ({
    textEl: g.parentElement.querySelector('.label-text'),
    chipEl: g,
  })).filter(p => p.textEl && p.chipEl);
}

// 进入挑战模式：把 chip 组淡入到 label 位置；显示 .challenge-setup；
// 隐藏星陨/伤害结果。按钮文案切换为"退出挑战"。
//
// 关键时序（必须与侧栏 label 切换 440ms 对齐）：
//   t=0    开始：星陨/伤害结果淡出 (220ms) + 侧栏 label-text 淡出 (220ms) [并行]
//   t=220  完成：星陨/伤害结果 → body.challenge-mode (display:none) + 挑战设置淡入 (220ms) + 侧栏 chip 淡入 (220ms) [并行]
//   t=440  全部完成
//   旧实现：body.challenge-mode 立即加上 → 星陨/伤害结果瞬间消失 → 挑战设置 220ms 淡入。
//   这导致中心比两侧 chip 早 220ms 完成（侧栏是 text 淡出 220 + chip 淡入 220 = 440ms）。
//
// 快速连点防御（2026-07-18）：
//   1) 进入前先 _cancelChallengeAnimations() 取消所有 sections / setup / label
//      pairs 上正在跑的 animation——避免与"上次 exit 留下的 fade"反向覆盖。
//   2) 启动时 transitionGen++ 并快照 myGen；Promise.all 回调里检查
//      transitionGen === myGen，不等则 no-op（已被新的 enter/exit 接管）。
//      这覆盖了"用户在 220ms 内点退出"导致的旧回调反扑。
function enterChallengeMode() {
  if (state.challenge.active) return;
  // 进入前先清理所有相关元素上正在跑的 animation（修复连点 toggle 时
  // 上一次 enter 留下的 .animate() 反向动画的 bug）。
  _cancelChallengeAnimations();
  const myGen = ++state.challenge.transitionGen;
  state.challenge.active = true;
  // 锁住 toggle click handler（2026-07-18）：440ms 完整动画期间忽略点击，
  // 防止"enter + exit 各 440ms、视觉上闪两次"。末尾 setup 淡入 onfinish
  // 释放（带 gen 守卫，cancel 时不释放，被新动画接管时由新动画释放）。
  state.challenge.toggleAnimating = true;

  // 切换按钮文案 + 视觉
  const btn = document.getElementById('challenge-toggle-btn');
  const text = btn && btn.querySelector('.challenge-toggle-text');
  const icon = btn && btn.querySelector('.challenge-toggle-icon');
  if (btn) {
    btn.classList.add('is-active');
    btn.setAttribute('aria-pressed', 'true');
  }
  if (text) text.textContent = t('challenge.exit');
  // 现在没有icon了
  if (icon) icon.textContent = '✕';

  // 1) 星陨/伤害结果淡出 → 2) body.challenge-mode + challenge-setup 淡入
  // 与退出对称：先让旧内容淡出，再让新内容淡入，使总时长对齐 chip 的 440ms。
  const sections = document.querySelectorAll('.seal-top, .seal-middle, .result-bottom');
  const sectionAnims = Array.from(sections).map(s =>
    s.animate(
      [
        { opacity: 1, transform: 'translateY(0)' },
        { opacity: 0, transform: 'translateY(-4px)' },
      ],
      { duration: CHALLENGE_LABEL_TRANSITION_MS, easing: EASING_STANDARD }
    )
  );
  Promise.all(sectionAnims.map(a => a.finished)).then(() => {
    // gen 守卫：回调触发时若 transitionGen 已变化（用户在淡出期间点了退出），
    // 说明已被 exit 接管，本次回调 no-op，避免 body 状态被反向写入。
    if (state.challenge.transitionGen !== myGen) return;
    sections.forEach(s => {
      s.style.opacity = '';
      s.style.transform = '';
    });
    // 此时才让 body.challenge-mode 生效（星陨/伤害结果回归 display:none）。
    document.body.classList.add('challenge-mode');

    // 显示挑战设置区。**必须先取消 setup 上残留的 Web Animations**——上次 exit
    // 的 Animation 留在 getAnimations() 里、其 fill:'forwards' 会把 setup 钉在
    // opacity:0；不取消的话，setup.hidden = false 后会被 fill 拉回 0（出现一下就消失）。
    const setup = document.getElementById('challenge-setup');
    if (setup) {
      _cancelAnimations(setup);
      setup.style.opacity = '';
      setup.style.transform = '';
      setup.hidden = false;
      const setupAnim = setup.animate(
        [
          { opacity: 0, transform: 'translateY(6px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: CHALLENGE_LABEL_TRANSITION_MS, easing: EASING_STANDARD }
      );
      // 完整 440ms 动画结束（sections 淡出 220 + setup 淡入 220）后释放
      // toggle 锁；gen 守卫确保只在"本次 enter 没被抢断"时释放——
      // 若已被 exit 接管（transitionGen 变了），由 exit 自己的 onfinish 释放。
      setupAnim.onfinish = () => {
        if (state.challenge.transitionGen !== myGen) { setupAnim.cancel(); return; }
        setupAnim.cancel();
        state.challenge.toggleAnimating = false;
      };
    }
  });

  // 逐对 label 做淡出 → 淡入 chip 组的过渡（与星陨/伤害结果淡出并行开始；总 440ms）
  for (const pair of _collectLabelSwapPairs()) {
    _swapLabelVisibility(pair.textEl, pair.chipEl, { showChip: true });
  }
}

// 退出挑战模式：反向过渡；隐藏 .challenge-setup；按钮恢复"挑战模式"。
// 关键顺序：1) setup 淡出 → 2) hidden → 3) body.challenge-mode 移除（星陨/伤害结果
// 重新出现）→ 4) 星陨/伤害结果淡入。**不能**先移除 body.challenge-mode 再淡出 setup，
// 否则两者会同时存在导致布局挤兑（星陨/伤害结果被 setup 顶到下面挤在一起）。
//
// 快速连点防御（2026-07-18）：
//   1) 进入前 _cancelChallengeAnimations() 取消 sections / setup / label pairs 上
//      正在跑的 animation——避免与"上次 enter 留下的 fade"反向覆盖。
//   2) transitionGen++ 并快照 myGen；setup.animate 与 sections.animate 的 onfinish
//      内检查 transitionGen === myGen，不等则 no-op。
function exitChallengeMode() {
  if (!state.challenge.active) return;
  // 进入前先清理所有相关元素上正在跑的 animation（修复连点 toggle 时
  // 上一次 enter 留下的 .animate() 反向动画的 bug）。
  _cancelChallengeAnimations();
  const myGen = ++state.challenge.transitionGen;
  state.challenge.active = false;
  // 锁住 toggle click handler（2026-07-18）：440ms 完整动画期间忽略点击，
  // 防止"enter + exit 各 440ms、视觉上闪两次"。末尾 sections 淡入 onfinish
  // 释放（带 gen 守卫，被新动画接管时由新动画释放）。
  state.challenge.toggleAnimating = true;

  const btn = document.getElementById('challenge-toggle-btn');
  const text = btn && btn.querySelector('.challenge-toggle-text');
  const icon = btn && btn.querySelector('.challenge-toggle-icon');
  if (btn) {
    btn.classList.remove('is-active');
    btn.setAttribute('aria-pressed', 'false');
  }
  if (text) text.textContent = t('challenge.toggle');
  if (icon) icon.textContent = '⚔';

  // 逐对 label 做反向过渡（与 setup 淡出并行）
  for (const pair of _collectLabelSwapPairs()) {
    _swapLabelVisibility(pair.textEl, pair.chipEl, { showChip: false });
  }

  // 挑战设置淡出 → 隐藏 → 移除 body.challenge-mode → 星陨/伤害结果淡入
  const setup = document.getElementById('challenge-setup');
  if (setup) {
    _cancelAnimations(setup);
    const a = setup.animate(
      [
        { opacity: 1, transform: 'translateY(0)' },
        { opacity: 0, transform: 'translateY(-6px)' },
      ],
      { duration: CHALLENGE_LABEL_TRANSITION_MS, easing: EASING_STANDARD }
    );
    a.onfinish = () => {
      // gen 守卫：若已被新的 enter 接管（用户在淡出期间点了"挑战模式"），
      // 不再继续改 body class 与启动 sections 淡入——避免两者打架。
      if (state.challenge.transitionGen !== myGen) { a.cancel(); return; }
      setup.hidden = true;
      setup.style.opacity = '';
      setup.style.transform = '';
      a.cancel();  // 主动取消，避免 fill 残留到下次 enter
      // 此时才让 body.challenge-mode 移除（星陨/伤害结果回归），并用淡入过渡消解"突然出现"。
      document.body.classList.remove('challenge-mode');
      const sections = document.querySelectorAll('.seal-top, .seal-middle, .result-bottom');
      sections.forEach(s => {
        const anim = s.animate(
          [{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }],
          { duration: CHALLENGE_LABEL_TRANSITION_MS, easing: EASING_STANDARD }
        );
        anim.onfinish = () => {
          // 同样的 gen 守卫
          if (state.challenge.transitionGen !== myGen) { anim.cancel(); return; }
          s.style.opacity = '';
          s.style.transform = '';
          anim.cancel();
          // 完整 440ms 动画结束（setup 淡出 220 + sections 淡入 220）后释放
          // toggle 锁；只在"本次 exit 没被抢断"时释放。
          state.challenge.toggleAnimating = false;
        };
      });
    };
  }
}

// ============================================================
// CHALLENGE MODE (业务逻辑层：题目池 / 答题流程 / 评分)
// ------------------------------------------------------------
// 题目池生成（解耦的 3 个工厂 + 1 个 orchestrator）。每个工厂返回一个
// 生成器 () => 本题具体值，便于后续调整每个维度的"随机策略"而不动其他维度。
// 业务逻辑（startChallenge / applyQuestion / submitAnswer / nextQuestion /
// exitChallenge / findMinKillLayer）也放在本段。
// ============================================================

// 工具：从数组里等概率随机一个元素。防御技能"无"权重更大的随机：把
// __none__ 在候选数组里重复多份实现加权采样。
function _pickRandom(arr) {
  if (!arr || arr.length === 0) return null;
  return arr[Math.floor(Math.random() * arr.length)];
}

// 取本道题新精灵的挑战模式随机池（可能为 null）。
//   side    : 'attacker' | 'defender'
//   spriteId: 精灵 id
// 池数据来自 OTHERS.attacker_random_pools / OTHERS.defender_random_pools，
// 由 make_final_jsons.py 产出。每个池含 default_weight 与 combos：
//   - 总权重 = sum(combos.weight) + default_weight
//   - 抽到 default_weight 区间 → 走"普通随机"（未命中预设组合）
//   - 抽到 combo → 返回 combo.combo
function _getRandomPool(side, spriteId) {
  if (!spriteId) return null;
  const pools = (side === 'attacker')
    ? OTHERS.attacker_random_pools
    : OTHERS.defender_random_pools;
  return pools?.[spriteId] || null;
}

// 按权重从池里抽一个 combo；落在 default_weight 区间或池为空时返回 null。
// 返回 null 表示"未命中预设组合"，由调用方走普通随机兜底。
function _pickFromPool(pool) {
  if (!pool) return null;
  const combos = pool.combos || [];
  const defaultW = pool.default_weight || 0;
  const totalW = combos.reduce((s, c) => s + c.weight, 0) + defaultW;
  if (totalW <= 0) return null;
  let r = Math.random() * totalW;
  for (const c of combos) {
    r -= c.weight;
    if (r < 0) return c.combo;
  }
  return null;
}

// 从随机池的手动技能配置中按权重抽一个输入值。
// 返回 { hit, value }；落入 default_weight 区间 / 池为空时 hit=false，
// 调用方不写入该技能（计算侧回退 defaultInput）。
function _pickModValue(modPool) {
  if (!modPool) return { hit: false, value: undefined };
  const values = modPool.values || [];
  const defaultW = modPool.default_weight || 0;
  const totalW = values.reduce((s, v) => s + v.weight, 0) + defaultW;
  if (totalW <= 0) return { hit: false, value: undefined };
  let r = Math.random() * totalW;
  for (const v of values) {
    r -= v.weight;
    if (r < 0) return { hit: true, value: v.value };
  }
  return { hit: false, value: undefined };
}

// 挑战模式技能随机兜底的权重表（具体数值可调）。
//  - 攻击方：愿力冲击（id 以 __yuanli_ 开头，共 18 个变体）权重低；
//    精灵自身攻击技能权重高。
//  - 防御方：__none__（无）> __state__（聚能）> 精灵自身防御技能。
// 概率 = weight / sum(weights)，精灵自身技能数量越多，其总占比越高。
const CHALLENGE_SKILL_WEIGHTS = {
  attacker: { yuanli: 4, other: 5 },
  defender: { none:   5, state: 4, other: 2 },
};

// 按 CHALLENGE_SKILL_WEIGHTS 从 opts 抽一个技能对象（调用方取 .id）。
//   side = 'attacker' | 'defender'
//   全部权重 ≤ 0 时返回 null（调用方需有兜底）
function _pickWeightedSkill(opts, side) {
  if (!opts || opts.length === 0) return null;
  const W = CHALLENGE_SKILL_WEIGHTS[side];
  const weighted = opts.map(s => {
    let w;
    if (side === 'attacker') {
      w = s.id.startsWith('__yuanli_') ? W.yuanli : W.other;
    } else {
      if (s.id === '__none__')       w = W.none;
      else if (s.id === '__state__') w = W.state;
      else                           w = W.other;
    }
    return { s, w };
  });
  const totalW = weighted.reduce((sum, x) => sum + x.w, 0);
  if (totalW <= 0) return null;
  let r = Math.random() * totalW;
  for (const x of weighted) {
    r -= x.w;
    if (r < 0) return x.s;
  }
  return weighted[weighted.length - 1].s; // 浮点累加误差兜底
}

// ------------------------------------------------------------
// 题目池生成：3 个独立工厂 + 1 个 orchestrator
// ------------------------------------------------------------

// 精灵池工厂：返回 () => 精灵 id
//   pool[side] = 'all'    : 从所有 SPRITES 中等概率采样
//   pool[side] = 'common' : 从用户收藏列表（getCommonSpirits，回退 OTHERS.common_*）
//                           中等概率采样——与筛选"常见"chip 同源
//   pool[side] = 'custom' : 固定返回 state[side].id（固定必须已选好精灵）
function buildSpiritRng(side) {
  const mode = state.challenge.pool[side];
  if (mode === 'all') {
    const allIds = Object.keys(SPRITES);
    return () => _pickRandom(allIds);
  }
  if (mode === 'common') {
    const ids = getCommonSpirits(side).slice();
    return () => _pickRandom(ids);
  }
  // 'custom' — 固定当前用户选的精灵
  const fixedId = (side === 'attacker') ? state.attacker?.id : state.defender?.id;
  if (!fixedId) {
    // 固定池但精灵未选：兜底用常见池（避免抛错）
    const ids = getCommonSpirits(side).slice();
    return () => _pickRandom(ids);
  }
  return () => fixedId;
}

// 属性配置工厂：返回 (spirit) => { nature, ivs, buff, speed, power, combo }
//   useMemoryStats[side] = true : 优先从 loadSpiritConfig 加载已记忆配置；
//                                 无存档或数据不合法时走随机兜底
//   useMemoryStats[side] = false: 直接走随机：先按 spirit 的随机池抽 nature+ivs /
//                                 buff-spd / power / combo（落入 default_weight
//                                 区间则走普通随机）；威力/连击仅攻击方，防御方恒为 0
//   关键：必须传入"本道题新生成的精灵"——与 buildSkillRng 一致，避免误用
//   state.[side]（上一个题目 / 用户在普通计算器里选的精灵）的旧 pool。
function buildStatsRng(side) {
  if (state.challenge.useMemoryStats[side]) {
    // 记忆配置：优先从 localStorage 加载已记忆配置；无存档走随机兜底
    return (spirit) => {
      const saved = loadSpiritConfig(spirit.id, side);
      if (saved) {
        return {
          nature: saved.nature,
          ivs: saved.ivs,
          buff: saved.buff,
          speed: saved.buff.spd || 0,
          power: side === 'attacker' ? (saved.buff.power || 0) : 0,
          combo: side === 'attacker' ? (saved.buff.combo || 0) : 0,
        };
      }
      // 无存档：走随机兜底（与 !useMemoryStats 分支共享）
      return _randomStatsFallback(spirit, side);
    };
  }
  // 随机：先看 spirit 的随机池，再走普通兜底
  return (spirit) => _randomStatsFallback(spirit, side);
}

// 随机属性兜底（抽随机池 → 普通随机）
function _randomStatsFallback(spirit, side) {
  const pool = _getRandomPool(side, spirit?.id);
  // 1. nature + ivs（来自 pool.stats；未命中走普通随机）
  const statsPicked = _pickFromPool(pool?.stats);
  let nature, ivs;
  if (statsPicked) {
    nature = { up: statsPicked.nature.up, down: statsPicked.nature.down };
    ivs = statsPicked.ivs.slice();
  } else {
    // 兜底：性格从 6 个 statKey 里抽 2 个不同（up != down）
    const keys = STAT_KEYS.slice();
    const upIdx = Math.floor(Math.random() * keys.length);
    let downIdx = Math.floor(Math.random() * (keys.length - 1));
    if (downIdx >= upIdx) downIdx += 1;
    nature = { up: keys[upIdx], down: keys[downIdx] };
    // 兜底：IVs 从 6 个 statKey 里抽 3 个不同
    const ivKeys = keys.slice();
    ivs = [];
    for (let i = 0; i < MAX_IV; i++) {
      const idx = Math.floor(Math.random() * ivKeys.length);
      ivs.push(ivKeys.splice(idx, 1)[0]);
    }
  }
  // 2. buff / spd / power / combo（来自 pool.buffs；未命中则全 0）
  //    pool.buffs.combo 是 list[dict]，每个 dict 的 key 分流：
  //      - atk / matk / def / mdef → 写入"常量 buff"对象（由 side 决定哪些 key 有效）
  //      - spd / power / combo      → 独立字段；威力/连击仅攻击方
  const buffPicked = _pickFromPool(pool?.buffs);
  const buff = side === 'attacker'
    ? { atk: 0, matk: 0 }
    : { def: 0, mdef: 0 };
  let spd = 0, power = 0, combo = 0;
  if (buffPicked) {
    for (const b of buffPicked) {
      // 独立字段
      if (b.spd   != null) spd = b.spd;
      if (side === 'attacker') {
        if (b.power != null) power = b.power;
        if (b.combo != null) combo = b.combo;
      }
      // 常量 buff：从 b 复制一份去掉 spd/power/combo 的版本写入
      const { spd: _s, power: _p, combo: _c, ...rest } = b;
      Object.assign(buff, rest);
    }
  }
  return { nature, ivs, buff, speed: spd, power, combo };
}

// 技能选择工厂：返回 (spirit) => 技能 id
//   关键：必须传入"本道题新生成的精灵"作为参数（而不是闭包 state.[side]），
//   因为题目池模式下（新精灵 != state.[side]）如果用 state，pool/opts
//   兜底会从旧精灵的数据里挑，导致选出来的 id 在新精灵里查不到，
//   applyQuestion 触发 opts[0] 兜底——看起来"必然选第一个技能"。
// 记忆配置分支（useMemorySkill=true）：
//   优先从 loadSpiritConfig 加载已记忆技能 id；该 id 不在新精灵可用列表
//   中时走兜底
// 随机分支（useMemorySkill=false）：
//   直接走兜底：spirit 池 → 加权随机（CHALLENGE_SKILL_WEIGHTS）
function buildSkillRng(side) {
  const useMemory = state.challenge.useMemorySkill[side];
  // 兜底：先看 spirit 池；未命中/不合法走加权随机
  //   池外技能处理：若 picked 不在该精灵的 opts 里，但在 SKILLS 中且
  //   category 匹配（用户为该精灵特别配置的"池外技能"），仍然返回 picked
  //   ——applyQuestion 会把它当作自定义技能加载（customSkillInput = skill.name，
  //   resolved = skill，skillIdx = CUSTOM_SKILL_IDX）。这样随机池可以包含
  //   该精灵正常无法学习、但游戏中可通过特殊办法使用的技能。
  const fallback = (spirit, opts, noneId) => {
    const pool = _getRandomPool(side, spirit?.id);
    const picked = _pickFromPool(pool?.skills);
    if (picked) {
      // 1. 在精灵技能池里 → 直接返回
      if (opts.some(s => s.id === picked)) return picked;
      // 2. 池外但在 SKILLS 中（category 匹配）→ 作为自定义技能返回
      const expectedCategory = side === 'attacker' ? '攻击' : '防御';
      if (SKILLS[picked] && SKILLS[picked].category === expectedCategory) return picked;
    }
    // 3. 兜底：加权随机
    const weighted = _pickWeightedSkill(opts, side);
    return weighted ? weighted.id : noneId;
  };

  if (side === 'attacker') {
    if (useMemory) {
      // 记忆配置：优先从 localStorage 加载已记忆技能；不匹配走兜底。
      // 自定义技能：若 userId 在 SKILLS 中但不在精灵技能池里，仍然返回
      // userId（applyQuestion 会把它当作自定义技能加载）。
      return (attacker) => {
        const opts = getAttackSkillOptions(attacker);
        const saved = loadSpiritConfig(attacker.id, side);
        const userId = saved?.skillId;
        if (userId && opts.some(s => s.id === userId)) return userId;
        if (userId && SKILLS[userId] && SKILLS[userId].category === '攻击') return userId;
        return fallback(attacker, opts, YUANLI_SKILLS[0].id);
      };
    }
    // 随机：直接走兜底
    return (attacker) => {
      const opts = getAttackSkillOptions(attacker);
      return fallback(attacker, opts, YUANLI_SKILLS[0].id);
    };
  }
  // 防御方
  if (useMemory) {
    // 记忆配置：优先从 localStorage 加载已记忆技能
    return (defender) => {
      const opts = getDefenseSkillOptions(defender);
      const saved = loadSpiritConfig(defender.id, side);
      const userId = saved?.skillId;
      // 1. 优先：完全相同 id
      if (userId) {
        const hit = opts.find(s => s.id === userId);
        if (hit) return hit.id;
      }
      // 2. 自定义技能：在 SKILLS 中但不在精灵技能池里
      if (userId && SKILLS[userId] && SKILLS[userId].category === '防御') return userId;
      // 3. 兜底
      return fallback(defender, opts, '__none__');
    };
  }
  // 随机：直接走兜底
  return (defender) => {
    const opts = getDefenseSkillOptions(defender);
    return fallback(defender, opts, '__none__');
  };
}

// Orchestrator：取 6 个工厂各调用一次，组装成一道题快照。
// 快照中防御方最终 HP 也存起来，避免后续评分时再算一次。
function buildQuestionSnapshot(_index) {
  const atkId    = buildSpiritRng('attacker')();
  const defId    = buildSpiritRng('defender')();
  // 关键：先构造本题新精灵对象，再让属性/技能工厂用新精灵的 pool 与技能表
  // 去选/兜底，避免 buildStatsRng / buildSkillRng 误用 state.[side]（上一个题目
  // / 用户在普通计算器里选的精灵）的旧 pool 或技能表——那会导致选出来的 id
  // 在新精灵里查不到，触发 applyQuestion 的 opts[0] 兜底，看起来像"必然选
  // 第一个技能"。
  const attacker = { id: atkId, ...(SPRITES[atkId] || {}) };
  const defender = { id: defId, ...(SPRITES[defId] || {}) };
  const atkStats = buildStatsRng('attacker')(attacker);
  const defStats = buildStatsRng('defender')(defender);
  const atkSkId  = buildSkillRng('attacker')(attacker);
  const defSkId  = buildSkillRng('defender')(defender);
  // 手动技能输入：记忆优先（特性跟随 useMemoryStats，其他技能跟随
  // useMemorySkill）；记忆未提供时按该精灵随机池的 mods 权重抽样。
  // 只有本题实际生效的技能（精灵特性 + 本侧选中的技能）参与池抽样。
  const atkAbility = getSpiritAbility(attacker);
  const defAbility = getSpiritAbility(defender);
  const atkModInputs = resolveSkillModInputs('attacker', attacker, atkAbility?.id, atkSkId);
  const defModInputs = resolveSkillModInputs('defender', defender, defAbility?.id, defSkId);
  // 等级：只有持有升级类特性（恶龙的奢望 / 圣龙的心愿 / 圣龙的守护）
  // 的精灵会偏离 60 级；未手动设置时取 mod 默认值。
  const atkLevel = getLevelForAbility(atkModInputs, atkAbility);
  const defLevel = getLevelForAbility(defModInputs, defAbility);
  const defHP = getFinalStat(defender, 'hp', defStats.nature, defStats.ivs, defLevel);
  return {
    attacker,
    defender,
    attackerNature: atkStats.nature,
    defenderNature: defStats.nature,
    attackerIVs: atkStats.ivs,
    defenderIVs: defStats.ivs,
    attackerBuff: atkStats.buff,
    defenderBuff: defStats.buff,
    attackerSpeed: atkStats.speed,
    defenderSpeed: defStats.speed,
    // 威力 / 连击作为题目配置的一部分（仅攻击方；防御方无对应 state 字段）
    attackerPowerBoost: atkStats.power,
    attackerCombo: atkStats.combo,
    attackSkillId: atkSkId,
    defenseSkillId: defSkId,
    // 手动技能输入（如色散 toggle），applyQuestion 会写入 state 供伤害计算使用
    attackerModInputs: atkModInputs,
    defenderModInputs: defModInputs,
    // 等级：评分与最优点二分需要用与题目快照一致的等级重算伤害
    attackerLevel: atkLevel,
    defenderLevel: defLevel,
    defHP,
  };
}

// 二分查找：在 [0, 99] 范围内找能击杀的最少星陨层数。
// 单调性：finalDamage 关于 starLayer 单调非递减（已确认）。
// 99 层仍不能击杀 → 返回 99 作为"不可击杀"哨兵值。
// 哨兵选 99（不是 100）的原因：配合绝对值公式 |s - 99|，
//   submit 99 → |99-99|*10 = 0 → 100 分（用户的"不可击杀时提交99得100"语义）。
//   submit 0 → |0-99|*10 = 990 → 0 分（梯度）。
// 若用 100 作哨兵，s=99 时 |99-100|*10 = 10 → 90 分，与用户预期不符。
function findMinKillLayer(snap, q) {
  // 99 层也不能击杀
  const dmg99 = computeFinalDamage({ ...snap, starLayer: 99 }).finalDamage;
  if (dmg99 < q.defHP) return 99;
  // 0 层即可击杀
  const dmg0 = computeFinalDamage({ ...snap, starLayer: 0 }).finalDamage;
  if (dmg0 >= q.defHP) return 0;
  // 二分 [1, 99]
  let lo = 1, hi = 99;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const dmg = computeFinalDamage({ ...snap, starLayer: mid }).finalDamage;
    if (dmg >= q.defHP) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

// ------------------------------------------------------------
// 答题流程辅助函数
// ------------------------------------------------------------

// 锁定 / 解锁精灵面板：仅影响 .spirit-panel 及其后代；星陨层数控件不受影响。
function lockSpiritPanels() {
  for (const id of ['attacker-panel', 'defender-panel']) {
    const el = document.getElementById(id);
    if (el) el.classList.add('challenge-locked');
  }
}
function unlockSpiritPanels() {
  for (const id of ['attacker-panel', 'defender-panel']) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('challenge-locked');
  }
}

// 锁定 / 解锁星陨层数控件（#seal-wrapper 拖拽 + #seal-slider 滑块）。
// 锁定后：拖拽失效、滚轮失效、滑块 disabled。
function lockStarControls() {
  const wrapper = document.getElementById('seal-wrapper');
  const slider = document.getElementById('seal-slider');
  if (wrapper) wrapper.classList.add('challenge-locked');
  if (slider) slider.disabled = true;
}
function unlockStarControls() {
  const wrapper = document.getElementById('seal-wrapper');
  const slider = document.getElementById('seal-slider');
  if (wrapper) wrapper.classList.remove('challenge-locked');
  if (slider) slider.disabled = false;
}

// ------------------------------------------------------------
// 答题结果切换：把 .seal-middle（滑条）替换为 .challenge-answer-result。
// 与 enterChallengeMode / exitChallengeMode 共用同一套 Web Animations API
// 风格（220ms opacity + translateY 4-6px）。
//   - _showAnswerResult(opts): 答完一题后调用，淡出滑条 → 显示结果
//   - _hideAnswerResult(opts): 切到下一题 / 退出挑战时调用，淡出结果 → 淡入滑条
// 两个函数都接受 { animated } 选项；exitChallenge 会传 animated:false 走
// 原地退出（不播动画），与 toggle 按钮的"原地退出"语义一致。
// ------------------------------------------------------------
function _showAnswerResult({ score, optimal }) {
  const middle = document.getElementById('seal-middle');
  const result = document.getElementById('challenge-answer-result');
  const scoreEl = document.getElementById('challenge-answer-score');
  const optimalEl = document.getElementById('challenge-answer-optimal');
  if (!middle || !result || !scoreEl || !optimalEl) return;

  // 快速连点防御（2026-07-18）：
  //   - 进入前先取消 answerAnimating 期间可能存在的 _hideAnswerResult fade
  //   - 启动 transitionGen++ 并快照 myGen；fadeOut.onfinish 内检查 token，
  //     不等则 no-op——防止 _hideAnswerResult 抢在 fadeOut 完成前退出后，
  //     本回调反向把 body 重新加上 challenge-answered。
  //   - answerShown/answerAnimating 立即置 true，让 race 窗口内的
  //     _hideAnswerResult 能正确识别"结果已显示"（不再误判"还没加 body class"
  //     而早返回）。
  _cancelAnimations(middle);
  _cancelAnimations(result);
  const myGen = ++state.challenge.transitionGen;
  state.challenge.answerShown = true;
  state.challenge.answerAnimating = true;

  // 1. 填充内容 + 分数等级（高分绿/中分黄/低分红）
  scoreEl.textContent = score;
  optimalEl.textContent = optimal;
  let grade = 'low';
  if (score >= 80) grade = 'high';
  else if (score >= 50) grade = 'mid';
  scoreEl.dataset.grade = grade;

  // 2. 淡出滑条 → body.challenge-answered 触发 CSS 隐藏 + 显示结果 → 淡入
  // 关键：先做完淡出再加 body class，否则 body class 的 display:none 会让
  // 淡出动画"瞬间消失"，看起来像没动画。
  const fadeOut = middle.animate(
    [
      { opacity: 1, transform: 'translateY(0)' },
      { opacity: 0, transform: 'translateY(-4px)' },
    ],
    { duration: CHALLENGE_LABEL_TRANSITION_MS, easing: EASING_STANDARD }
  );
  fadeOut.onfinish = () => {
    // gen 守卫：若 _hideAnswerResult / _showAnswerResult 已被新调用接管
    // （transitionGen 已变），不再继续——避免 body 状态被反向写入导致
    // 答案信息残留与滑条共存。
    if (state.challenge.transitionGen !== myGen) return;
    // 淡出完成才切 display：CSS 让 .seal-middle 隐藏、.challenge-answer-result 显示
    document.body.classList.add('challenge-answered');
    result.hidden = false;
    _cancelAnimations(result);
    result.animate(
      [
        { opacity: 0, transform: 'translateY(4px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      { duration: CHALLENGE_LABEL_TRANSITION_MS, easing: EASING_STANDARD }
    );
    // 整个 show 流程（淡出滑条 + 切 display + 淡入结果）完成；
    // 答题结果区稳定显示，answerAnimating 复位。
    state.challenge.answerAnimating = false;
  };
}

// 答题结果 → 滑条 切换。
// 快速连点防御（2026-07-18）：
//   - 早返回判断改用 state.challenge.answerShown（与 c.phase 同步设置），
//     替代 "body.classList.contains('challenge-answered')"——后者在
//     _showAnswerResult 的 fadeOut 还没结束时为 false，会让 race 窗口内的
//     _hideAnswerResult 误判"已隐藏"而早返回，导致 body class 被提前移除。
//   - transitionGen++ 快照 myGen；fadeOut/fadeIn 的 onfinish 内 gen 守卫，
//     防止 _showAnswerResult 抢在 fadeOut 完成后反向写入 body 状态。
//   - answerShown/answerAnimating 立即维护为 hide 流程的最新状态。
function _hideAnswerResult({ animated = true } = {}) {
  const middle = document.getElementById('seal-middle');
  const result = document.getElementById('challenge-answer-result');
  if (!middle || !result) return Promise.resolve();
  // 已经在"滑条态"就直接返回（防重复调用）。**用 answerShown 而非 body class**：
  // _showAnswerResult 的 fadeOut 未结束时 body 还没有 challenge-answered，
  // 但 answerShown 已在调用入口置 true（与 c.phase 同步），能正确识别
  // "结果区在显示中"这一语义。
  if (!state.challenge.answerShown) return Promise.resolve();

  // 原地退出：不播动画，立即换回滑条（用于 exitChallenge 等"立即收尾"场景）
  if (!animated) {
    const myGen = ++state.challenge.transitionGen;
    state.challenge.answerShown = false;
    state.challenge.answerAnimating = false;
    document.body.classList.remove('challenge-answered');
    result.hidden = true;
    return Promise.resolve();
  }

  // 淡出答题结果 → 切回滑条 → 淡入滑条
  // 进入前先清理 answerAnimating 期间可能存在的 _showAnswerResult fadeOut
  // （虽然 _showAnswerResult 自己有 gen 守卫不再反扑，但保险起见清掉）
  _cancelAnimations(result);
  _cancelAnimations(middle);
  const myGen = ++state.challenge.transitionGen;
  state.challenge.answerAnimating = true;
  // 立即清 answerShown——这样若 race 窗口内 _showAnswerResult 被再次调用
  // （理论上不会，但防御），它会自己重新置 true + 启动新动画。
  state.challenge.answerShown = false;

  return new Promise(resolve => {
    const fadeOut = result.animate(
      [
        { opacity: 1, transform: 'translateY(0)' },
        { opacity: 0, transform: 'translateY(-4px)' },
      ],
      { duration: CHALLENGE_LABEL_TRANSITION_MS, easing: EASING_STANDARD }
    );
    fadeOut.onfinish = () => {
      // gen 守卫：若 _showAnswerResult / _hideAnswerResult 已被新调用接管
      // （用户在淡出期间又点了 submit），不再继续——避免 body 状态被
      // 错误地覆盖为 hide 终态（导致 result 残留或被强行隐藏）。
      if (state.challenge.transitionGen !== myGen) { fadeOut.cancel(); return; }
      // 切回滑条：移除 body class + 隐藏结果节点
      document.body.classList.remove('challenge-answered');
      result.hidden = true;
      // 淡入滑条
      const fadeIn = middle.animate(
        [
          { opacity: 0, transform: 'translateY(4px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: CHALLENGE_LABEL_TRANSITION_MS, easing: EASING_STANDARD }
      );
      // 等淡入完成再 resolve：调用方此时移除 body.challenge-running / .challenge-mode 才安全
      fadeIn.onfinish = () => {
        // gen 守卫：同样防止后续新动画接管后这个 callback 反向 reset state
        if (state.challenge.transitionGen !== myGen) { fadeIn.cancel(); return; }
        state.challenge.answerAnimating = false;
        resolve();
      };
    };
  });
}

// 渲染进度信息（"第 N / M 题 · 累计 X 分"）
function renderChallengeProgress() {
  const el = document.getElementById('challenge-progress-info');
  if (!el) return;
  const c = state.challenge;
  el.textContent = t('challenge.progress', {
    current: c.current + 1,
    total: c.total,
    score: c.totalScore
  });
}

// 渲染提交/下一道题/查看结果按钮文案 + 启用状态。
function renderSubmitButton() {
  const btn = document.getElementById('challenge-submit-btn');
  if (!btn) return;
  const c = state.challenge;
  const isLast = c.current >= c.total - 1;
  btn.classList.remove('is-next');
  if (c.phase === 'picking') {
    btn.textContent = t('challenge.submit');
    btn.disabled = false;
  } else if (c.phase === 'answered') {
    btn.textContent = isLast ? t('challenge.viewResults') : t('challenge.next');
    btn.disabled = false;
    btn.classList.add('is-next');
  } else {
    // 'idle' / 'done'
    btn.textContent = t('challenge.submit');
    btn.disabled = true;
  }
}

// 全部完成后的结算视图：进度条显示总分；提交按钮消失；星陨控件保持锁定。
// 原本会在 result-info 区域写每题明细，但发现那个区域在伤害圆环正下方，
// 文字过长会顶歪伤害明细的"伤害计算明细"按钮，且视觉上很拥挤，故暂时移除。
// 之后再考虑用更合适的方案展示每题得分（例如弹窗 / 折叠面板 / 单独页面）。
function renderChallengeResult() {
  const c = state.challenge;
  const info = document.getElementById('challenge-progress-info');
  if (info) info.textContent = t('challenge.done', { score: c.totalScore, max: c.total * 100 });
  // 提交按钮淡出（220ms），不直接 display:none 避免突兀。
  const btn = document.getElementById('challenge-submit-btn');
  if (btn) {
    btn.classList.remove('is-shown');
    btn.setAttribute('aria-hidden', 'true');
  }
  lockStarControls();
  c.phase = 'done';
}

// ------------------------------------------------------------
// 核心流程
// ------------------------------------------------------------

// 答题阶段：自动把技能列表滚动到当前选中的技能（.skill-btn.active）。
// 精灵面板已锁定交互（pointer-events: none），用户无法自己滚列表，
// 必须由 JS 在 renderSkills 后代为滚到中心位置，避免选中技能被遮挡。
// 注意：2026-07-21 把 .skill-list 拆成外层 + .skill-list-inner 后，
// overflow-y: auto 移到 inner 上，所以滚动的容器也是 inner。
function _scrollSkillListToSelected(side) {
  const list = document.getElementById(side + '-skill-list');
  if (!list) return;
  const scrollEl = list.querySelector('.skill-list-inner') || list;
  const selected = scrollEl.querySelector('.skill-btn.active');
  if (!selected) return;
  // 直接滚 list 自身的滚动条，不动整页。
  // 原实现用 selected.scrollIntoView() 会把所有祖先滚动容器（包括 <html>
  // 页面）都滚到元素可见；移动端竖向布局（attacker → seal → defender）下，
  // defender 那次调用会把整页跳到防御方位置，体验割裂。
  const listRect = scrollEl.getBoundingClientRect();
  const selectedRect = selected.getBoundingClientRect();
  // 选中技能顶部到列表可见区域顶部的偏移；scrollTo 把元素对齐到列表顶部，
  // 行为与 scrollIntoView({ block: 'start' }) 等价。
  const offsetInList = selectedRect.top - listRect.top;
  if (offsetInList === 0) return;
  scrollEl.scrollTo({ top: scrollEl.scrollTop + offsetInList, behavior: 'smooth' });
}

// 应用一道题：替换 state 全字段并重渲染。
// 关键：绕过 selectSpirit / selectAttackSkill / selectDefenseSkill（它们会
// 清空 nature/IVs/buff/speed/power/combo，并触发 calculateDamage 副作用）。
function applyQuestion(index) {
  const q = state.challenge.questions[index];
  if (!q) return;
  // 1. 替换 state 全部相关字段（深拷贝避免污染快照）
  state.attacker = { ...q.attacker };
  state.defender = { ...q.defender };
  state.attackerNature = { ...q.attackerNature };
  state.defenderNature = { ...q.defenderNature };
  state.attackerIVs = q.attackerIVs.slice();
  state.defenderIVs = q.defenderIVs.slice();
  state.attackerBuff = { ...q.attackerBuff };
  state.defenderBuff = { ...q.defenderBuff };
  state.attackerSpeed = q.attackerSpeed;
  state.defenderSpeed = q.defenderSpeed;
  // 威力 / 连击：题目配置的一部分（与双攻/双防/速度同级），不再每题重置
  state.attackerPowerBoost = q.attackerPowerBoost;
  state.attackerCombo = q.attackerCombo;
  // 手动技能输入（如色散 toggle）：从题目快照恢复，供伤害计算与 mod-icon 显示使用
  state.skillModInputs.attacker = { ...(q.attackerModInputs || {}) };
  state.skillModInputs.defender = { ...(q.defenderModInputs || {}) };
  state.spiritPicking.attacker = false;
  state.spiritPicking.defender = false;
  // 2. 攻击技能：在新精灵的可用列表中找对应 id
  //    customSkillPrevSkill：题目应用普通技能时保存为该技能（供退出挑战后
  //    用户在自定义槽输入不存在技能时回退）；题目应用自定义技能时不保存
  //    （已经在自定义槽，无"之前的技能"可回退）。
  const atkOpts = getAttackSkillOptions(state.attacker);
  const atkIdx = atkOpts.findIndex(s => s.id === q.attackSkillId);
  if (atkIdx >= 0) {
    state.attackSkillIdx = atkIdx;
    state.attackSkill = atkOpts[atkIdx];
    state.customSkillResolved.attacker = null;
    state.customSkillInput.attacker    = '';
    state.customSkillPrevSkill.attacker = { idx: atkIdx, skill: state.attackSkill };
  } else if (q.attackSkillId && SKILLS[q.attackSkillId] && SKILLS[q.attackSkillId].category === '攻击') {
    // 自定义技能：题目 id 在 SKILLS 中但不在该精灵技能池里
    const customSk = SKILLS[q.attackSkillId];
    state.attackSkill    = { id: q.attackSkillId, ...customSk };
    state.attackSkillIdx = CUSTOM_SKILL_IDX;
    state.customSkillResolved.attacker = state.attackSkill;
    state.customSkillInput.attacker    = displayName(customSk);
    state.customSkillPrevSkill.attacker = null;
  } else {
    // 题目的 id 在新精灵里不可用 → 用 opts[0] 兜底
    state.attackSkillIdx = 0;
    state.attackSkill = atkOpts[0] || null;
    state.customSkillResolved.attacker = null;
    state.customSkillInput.attacker    = '';
    state.customSkillPrevSkill.attacker = state.attackSkill ? { idx: 0, skill: state.attackSkill } : null;
  }
  // 3. 防御技能
  const defOpts = getDefenseSkillOptions(state.defender);
  const defIdx = defOpts.findIndex(s => s.id === q.defenseSkillId);
  if (defIdx >= 0) {
    state.defenseSkillIdx = defIdx;
    state.defenseSkill = defOpts[defIdx];
    state.customSkillResolved.defender = null;
    state.customSkillInput.defender    = '';
    state.customSkillPrevSkill.defender = { idx: defIdx, skill: state.defenseSkill };
  } else if (q.defenseSkillId && SKILLS[q.defenseSkillId] && SKILLS[q.defenseSkillId].category === '防御') {
    // 自定义技能：题目 id 在 SKILLS 中但不在该精灵技能池里
    const customSk = SKILLS[q.defenseSkillId];
    state.defenseSkill    = { id: q.defenseSkillId, ...customSk };
    state.defenseSkillIdx = CUSTOM_SKILL_IDX;
    state.customSkillResolved.defender = state.defenseSkill;
    state.customSkillInput.defender    = displayName(customSk);
    state.customSkillPrevSkill.defender = null;
  } else {
    state.defenseSkillIdx = 0;
    state.defenseSkill = defOpts[0] || { id: '__none__', name: '无', name_en: 'None', reduction: 1, _pseudo: true };
    state.customSkillResolved.defender = null;
    state.customSkillInput.defender    = '';
    state.customSkillPrevSkill.defender = { idx: 0, skill: state.defenseSkill };
  }
  // 4. 重置星陨层数 + 题目元数据
  state.starLayer = 0;
  state.challenge.current = index;
  state.challenge.phase = 'picking';
  // 5. 同步 UI
  renderSpiritArea('attacker');
  renderSpiritArea('defender');
  // 5a. 题目应用后两侧均为"已选精灵"态：动画同步 label 动作按钮为星标按钮。
  //     挑战期间面板交互被 .challenge-locked 锁定，按钮不可点；但视觉状态需正确，
  _swapLabelAction('attacker', false);
  _swapLabelAction('defender', false);
  renderSkills('attacker');
  renderSkills('defender');
  // 5b. 滚动技能列表到选中的技能（面板已锁定交互，必须 JS 代滚）
  _scrollSkillListToSelected('attacker');
  _scrollSkillListToSelected('defender');
  renderStatsConfig('attacker');
  renderStatsConfig('defender');
  renderBuffChips('attacker');
  renderBuffChips('defender');
  renderPowerBoostChip();
  setStarLayer(0);
  // 6. 答题阶段不计算伤害：保持空圆环 + 等待提交
  renderWaiting();
  refreshAllModIcons();
  // 7. 进度条 + 提交按钮
  renderChallengeProgress();
  renderSubmitButton();
  // 8. 解锁星陨层数（每题开始都让用户能拖）
  unlockStarControls();
  // 9. 切到答题态：先移除 challenge-mode 让 seal/结果回归显示（避免其 CSS
  //    display:none 把星陨/伤害结果钉死），再加 challenge-running。
  //    设置阶段（enterChallengeMode）时 body 有 challenge-mode，applyQuestion
  //    需要同时清理掉，否则星陨盘 + 伤害圆环不会显示。
  //
  //    **第一题**（setup → running 首次切换）：seal 区域需要走"setup 淡出 →
  //    swap body class → seal 淡入"的 440ms 过渡，与 exitChallengeMode 对称。
  //    之前是同步切换：.seal-* 元素从 display:none 直接变 display:flex，
  //    看起来"突然出现"。其他 UI（spirit 卡 spiritAreaIn、label-chip→label）
  //    已经在并行播，seal 区域补上同样的 Web Animations 即可。
  //    **后续题**：body 类与 setup.hidden 都在第一题设置过，这里就是 no-op，
  //    不用再走动画。
  //
  // 快速连点防御（2026-07-18）：
  //   - 第一题启动前 _cancelChallengeAnimations() + transitionGen++；setup
  //     淡出与 sections 淡入的 onfinish 内 gen 守卫——防止用户在 220ms 内点
  //     退出（exitChallenge 会 cancel 这些 animation + bump gen），即便
  //     onfinish 仍然 fire，gen 失配也会 no-op。
  //
  //   **不在这里清 answerShown/answerAnimating**：nextQuestion 路径下
  //     _hideAnswerResult 入口立即把 answerAnimating 设为 true（防 submit
  //     click 在 440ms 内重入），紧接着 applyQuestion(next) 同步执行——
  //     如果这里再设 false，next 之后那 440ms 的锁立即被吃掉，user 可以
  //     连点 submit/退出挑战再次触发链式动画。改为：_hideAnswerResult
  //     自己的 fadeIn.onfinish 负责设 false。
  if (index === 0) {
    const setup = document.getElementById('challenge-setup');
    if (setup) {
      _cancelAnimations(setup);
      const myGen = ++state.challenge.transitionGen;
      const fadeOut = setup.animate(
        [
          { opacity: 1, transform: 'translateY(0)' },
          { opacity: 0, transform: 'translateY(-6px)' },
        ],
        { duration: CHALLENGE_LABEL_TRANSITION_MS, easing: EASING_STANDARD }
      );
      fadeOut.onfinish = () => {
        // gen 守卫：若已被新的 enter/exit 接管（用户在 220ms 内点退出），
        // 不再继续——避免 body 状态被反向写入。
        if (state.challenge.transitionGen !== myGen) { fadeOut.cancel(); return; }
        // 此时才让 body 切到 running 态：先隐藏 setup + swap class，
        // 再淡入 seal-*，避免两者在 .seal-container（flex column）里同时存在造成挤兑。
        setup.hidden = true;
        setup.style.opacity = '';
        setup.style.transform = '';
        fadeOut.cancel();  // 主动取消，避免 fill 残留到下次 enter
        document.body.classList.remove('challenge-mode');
        document.body.classList.add('challenge-running');
        const sections = document.querySelectorAll('.seal-top, .seal-middle, .result-bottom');
        sections.forEach(s => {
          const anim = s.animate(
            [
              { opacity: 0, transform: 'translateY(4px)' },
              { opacity: 1, transform: 'translateY(0)' },
            ],
            { duration: CHALLENGE_LABEL_TRANSITION_MS, easing: EASING_STANDARD }
          );
          anim.onfinish = () => {
            // 同样的 gen 守卫
            if (state.challenge.transitionGen !== myGen) { anim.cancel(); return; }
            s.style.opacity = '';
            s.style.transform = '';
          };
        });
      };
    } else {
      // 兜底：找不到 setup 时直接切（不应该发生）
      document.body.classList.remove('challenge-mode');
      document.body.classList.add('challenge-running');
    }
  } else {
    // 后续题：body 类已经在第一次 applyQuestion 设置好（remove/add 都是 no-op），
    // setup 也已经 hidden，不再动它。
    document.body.classList.remove('challenge-mode');
    document.body.classList.add('challenge-running');
    const setup = document.getElementById('challenge-setup');
    if (setup) setup.hidden = true;
  }
  // 进度信息 + 提交按钮：CSS 控透明度（220ms 淡入），aria-hidden 与可见性同步
  // — 之前用 `hidden = true/false` 是二值切换，没有过渡，体验突兀。
  const info = document.getElementById('challenge-progress-info');
  if (info) {
    info.classList.add('is-shown');
    info.setAttribute('aria-hidden', 'false');
  }
  const submitBtn = document.getElementById('challenge-submit-btn');
  if (submitBtn) {
    submitBtn.classList.add('is-shown');
    submitBtn.setAttribute('aria-hidden', 'false');
  }
  // 10. 答题阶段：把侧栏 label-chip（精灵池单选/随机 chip）淡出，让 label-text
  //     淡入回归——与「从挑战设置退出挑战」时的视觉一致（见 exitChallengeMode）。
  //     不然进入答题态后还会看到「全部/常见/固定」「随机」等 chip，干扰注意力。
  //     **只在第一题播**：后续题目（nextQuestion）的 label 已经在第一题被换回 text，
  //     再播一次 _swapLabelVisibility 就是无意义的"文字淡入"——文字其实一直在那，
  //     看起来很奇怪。
  if (index === 0) {
    for (const pair of _collectLabelSwapPairs()) {
      _swapLabelVisibility(pair.textEl, pair.chipEl, { showChip: false });
    }
  }
}

// 提交答案：二分查找最优层数 → 评分 → 锁定星陨控件（保持用户提交的层数）。
function submitAnswer() {
  const c = state.challenge;
  if (c.phase !== 'picking') return;  // 防双击
  // 快速连点防御（2026-07-18）：如果 _showAnswerResult / _hideAnswerResult 还在
  // 播 220ms 过渡动画，忽略本次点击。否则会与上一次提交未完成的"结果区切换"
  // 动画叠加，触发 answer 信息残留 + body class 反向写入。
  if (c.answerAnimating) return;
  const q = c.questions[c.current];
  if (!q) return;
  const submitted = state.starLayer;
  // 临时 ctx 用于二分查找最优层数（不污染 state）
  const baseSnap = {
    attacker: q.attacker,
    defender: q.defender,
    attackSkill: state.attackSkill,   // 此时 state 已被 applyQuestion 同步
    defenseSkill: state.defenseSkill,
    attackerNature: q.attackerNature,
    defenderNature: q.defenderNature,
    attackerIVs: q.attackerIVs,
    defenderIVs: q.defenderIVs,
    attackerBuff: q.attackerBuff,
    defenderBuff: q.defenderBuff,
    attackerSpeed: q.attackerSpeed,
    defenderSpeed: q.defenderSpeed,
    attackerPowerBoost: state.attackerPowerBoost,
    attackerCombo: state.attackerCombo,
    starLayer: 0,
    // 等级必须与题目快照一致（升级类特性可能使等级不等于 60）
    attackerLevel: q.attackerLevel,
    defenderLevel: q.defenderLevel,
  };
  const optimal = findMinKillLayer(baseSnap, q);
  // 评分：score = 100 - |s - o| × 10，截断到 [0, 100]
  //   用 |s - o|（绝对差）而不是 (s - o)，让公式在击杀/未击杀两种情况下
  //   都给出合理梯度，与用户的"0层就死 submit 0 得 100、99层都不死
  //   submit 99 得 100、未击杀按偏离程度扣分"语义一致。
  //   - 击杀场景（o ∈ [0, 99]）：submit 偏离 o 越远，扣分越多（双向）
  //   - 不可击杀（哨兵 99）：submit 99 → 100；submit 0 → 0
  // 计算 userDamage 仅用于 isKill 字段（信息性展示），不影响分数。
  const userDamage = computeFinalDamage({ ...baseSnap, starLayer: submitted }).finalDamage;
  const userKills = userDamage >= q.defHP;
  const diff = Math.abs(submitted - optimal);
  const score = Math.max(0, Math.min(100, 100 - diff * 10));
  c.scores.push({
    layer: submitted,
    optimal,
    isKill: userKills,        // 信息性字段：用户提交层数是否实际击杀（不影响分数）
    score,
  });
  c.totalScore += score;
  c.phase = 'answered';
  // 锁定星陨层数（提交后不允许再调）；滑块保持用户提交的层数（不动），
  // 下方 calculateDamage 会用此层数算出真实伤害并显示。
  lockStarControls();
  // 把 .seal-middle（滑条）替换为 .challenge-answer-result，显示"得分"与"最优层数"。
  // 内部用 Web Animations API 淡出滑条 + 淡入结果（220ms + translateY），
  // 不直接 display:none 切换以避免突兀。
  _showAnswerResult({ score, optimal });
  // 刷新按钮 + 进度
  renderChallengeProgress();
  renderSubmitButton();
  // 提交后才计算伤害（让圆环显示最终结果）。
  // 此时 phase === 'answered'，setStarLayer 的 phase guard 不会阻止 calculateDamage。
  calculateDamage();
}

// 进入下一道题 / 最后一题显示结算
function nextQuestion() {
  const c = state.challenge;
  // 快速连点防御（2026-07-18）：如果 _showAnswerResult / _hideAnswerResult 还在
  // 播 220ms 过渡动画，忽略本次点击。否则会与未完成的"结果区切换"动画叠加，
  // 导致 applyQuestion 与 hide 的 body class 状态互相覆盖。
  if (c.answerAnimating) return;
  const next = c.current + 1;
  if (next >= c.total) {
    renderChallengeResult();
    return;
  }
  // 把答题结果切回滑条（在切题之前完成淡出 → 淡入，避免"切题后滑条突然出现"）。
  // 内部走 Web Animations API：淡出结果 → 切 display → 淡入滑条（220ms + translateY）。
  _hideAnswerResult();
  // 重置滑块控件
  unlockStarControls();
  setStarLayer(0);
  applyQuestion(next);
}

// 退出挑战：解除所有锁定、回到正常计算器状态。
// 不备份 state —— applyQuestion 期间会改写 state 字段，退出后 state 残留
// 的是最后提交的题目快照；用户重新调整即可，不专门设计"恢复原状态"。
//
// 快速连点防御（2026-07-18）：
//   1) 入口处 running 守卫：第二次点击的 exitChallenge 调用直接 no-op，
//      避免第一次未跑完就第二次进。
//   2) 先 transitionGen++ + _cancelChallengeAnimations()，确保 _showAnswerResult
//      / applyQuestion(0) 留下的 220ms onfinish 回调的 gen 失配、no-op，
//      不会再反向加回 body class。
//   3) 显式重置 answerAnimating。
//
//   **不要**在这里把 c.answerShown = false：_hideAnswerResult 入口用
//   `if (!answerShown) return Promise.resolve();` 早返回；这里清掉后
//   _hideAnswerResult 不会走完整流程，.challenge-answer-result 不会被
//   hidden=true、body 也不会 remove('challenge-answered')——最终 result
//   与 .seal-middle 同时显示（"答案信息留在这里 + 滑条瞬间出现"）。
//   answerShown 由 _showAnswerResult 入口设为 true，让 _hideAnswerResult
//   检测到它存在、走完整淡出 → 切 display → 淡入流程。
function exitChallenge() {
  const c = state.challenge;
  if (!c.running) return;  // 快速连点防御：第二次点击 no-op
  // 取消所有挑战相关元素上正在跑的 animation（含 _showAnswerResult 的
  // fadeOut.onfinish / applyQuestion(0) 的 setup 淡出 onfinish 等），
  // 并 bump transitionGen 让残留的 onfinish 回调 gen 失配、no-op。
  c.transitionGen++;
  _cancelChallengeAnimations();
  // 不清 c.answerShown：让 _hideAnswerResult 检测到"结果区在显示中"、
  // 走完整淡出 → 切 display → 淡入滑条流程（修复 2026-07-18 答案残留 bug）。
  c.answerAnimating = false;

  // 1. 解锁所有面板
  unlockSpiritPanels();
  unlockStarControls();
  // 1b. 如果当前在"已提交"态，答题结果区域正显示得分/最优层数；
  //     退出挑战时把它换回星陨滑条。走与 nextQuestion 同样的 220ms 淡出 →
  //     淡入过渡（与每道题之间的切换保持一致）。其余退出逻辑（重置状态、
  //     重渲染精灵面板等）与动画并行执行，中心区域的 swap 是用户视线焦点，
  //     周围 UI 的瞬时变化不会干扰体验。
  //
  //     **关键**：必须等 swap 全部完成（淡出 220 + 淡入 220 ≈ 440ms）后再
  //     移除 body.challenge-running / body.challenge-mode。否则 CSS 规则
  //       body.challenge-running.challenge-answered .seal-middle { display:none }
  //     在淡出过程中就失效——.seal-middle 立即显形（opacity:1、translateY:0），
  //     与正在淡出的 .challenge-answer-result 同时出现在 .seal-container
  //     （flex column）里上下排，呈现"上下挤在一起"的瞬态。
  //     _hideAnswerResult 现在返回 Promise：非 answered 态早返回时立即 resolve，
  //     下面 .then() 相当于同步执行（行为不变）。
  _hideAnswerResult().then(() => {
    // 4. body 退出 running（同时清理可能残留的 challenge-mode）
    //    放在 .then 末尾：等淡入滑条也播完再移除，让 CSS 规则覆盖期
    //    与 .seal-middle 的 220ms 淡入动画完整对齐。
    document.body.classList.remove('challenge-running');
    document.body.classList.remove('challenge-mode');
  });
  // 2. 进度信息 + 提交按钮淡出（220ms），aria-hidden 同步更新
  const info = document.getElementById('challenge-progress-info');
  if (info) {
    info.classList.remove('is-shown');
    info.setAttribute('aria-hidden', 'true');
  }
  const btn = document.getElementById('challenge-submit-btn');
  if (btn) {
    btn.classList.remove('is-shown');
    btn.setAttribute('aria-hidden', 'true');
    // 延迟移除 is-next / 设置 disabled = true：
    //   exitChallenge 在同一帧内如果同步把这两个也改了，浏览器会把这
    //   三次状态变更合批为一次过渡（.is-shown → 默认），于是：
    //     1) color 从 yellow (.is-next) → cyan 走 0.22s 过渡，和
    //        opacity 渐出同步发生 → 看起来像"淡出最后变蓝";
    //     2) :disabled 的 opacity: 0.45 覆盖掉默认 0，opacity 实际
    //        终点是 0.45（不是 0），到 0.22s visibility:hidden 突然
    //        生效 → 看起来像"卡了一下"。
    //   解决办法：淡出过程中保持按钮原状态（.is-shown.is-next / enabled），
    //   等 220ms 过渡结束 + 40ms buffer 再清理。这时按钮已经 visibility:hidden，
    //   color 变蓝与 disabled 置位都不可见。
    setTimeout(() => {
      if (!btn.isConnected) return;   // 防御：节点被移除就不动它
      btn.classList.remove('is-next');
      btn.disabled = true;
    }, 260);
  }
  // 3. 还原切换按钮的"挑战模式"状态（不要重新跑 exitChallengeMode 那一套
  //    440ms 过渡动画 — 用户原话"原地退出"）
  const toggleBtn = document.getElementById('challenge-toggle-btn');
  if (toggleBtn) {
    toggleBtn.classList.remove('is-active');
    toggleBtn.setAttribute('aria-pressed', 'false');
    const text = toggleBtn.querySelector('.challenge-toggle-text');
    const icon = toggleBtn.querySelector('.challenge-toggle-icon');
    if (text) text.textContent = t('challenge.toggle');
    if (icon) icon.textContent = '⚔';
  }
  // 4. body 退出 running（同时清理可能残留的 challenge-mode）—— 已移至
  //    上面 _hideAnswerResult().then() 里延后到 swap 动画完成后再移除。
  // 5. 重置 running 状态字段
  c.running = false;
  c.active = false;   // 同步把 setup 状态也清掉，让 toggle 按钮 3 路分支落到 "enter"
  c.phase = 'idle';
  c.current = 0;
  c.total = 0;
  c.questions = [];
  c.scores = [];
  c.totalScore = 0;
  // 6. 重渲染（state 已被 applyQuestion 改写——重新渲染以反映当前 state）
  // 退出时给 spirit 卡片走 skipAnimation：原地退出不应该播一个 250ms 的 spiritAreaIn。
  // 走 inline style（见 renderSpiritCard/renderSpiritPicker），element 创建时即抑制动画。
  renderSpiritArea('attacker', { skipAnimation: true });
  renderSpiritArea('defender', { skipAnimation: true });
  renderSkills('attacker');
  renderSkills('defender');
  renderStatsConfig('attacker');
  renderStatsConfig('defender');
  renderBuffChips('attacker');
  renderBuffChips('defender');
  renderPowerBoostChip();
  setStarLayer(state.starLayer);
  // 7. 重新计算伤害（恢复实时显示）
  calculateDamage();
}

// 开始挑战：生成题目池 + 启动第一题
function startChallenge() {
  const c = state.challenge;
  // 1. 校验固定池精灵已选
  for (const side of ['attacker', 'defender']) {
    if (c.pool[side] === 'custom') {
      const has = side === 'attacker' ? !!state.attacker : !!state.defender;
      if (!has) {
        // 简单提示：复用现有信息弹窗
        const modal = document.getElementById('info-modal');
        const title = document.getElementById('modal-title');
        const body = document.getElementById('modal-body');
        if (modal && title && body) {
          title.textContent = t('challenge.cannotStart');
          const whichSide = t(side === 'attacker' ? 'side.attacker' : 'side.defender');
          body.innerHTML = `<div style="line-height:1.7">${t('challenge.fixedNeedsSpirit', { side: whichSide })}</div>`;
          modal.classList.add('is-open');
          modal.setAttribute('aria-hidden', 'false');
        }
        return;
      }
    }
  }
  // 2. 生成题目
  c.questions = [];
  for (let i = 0; i < c.count; i++) {
    c.questions.push(buildQuestionSnapshot(i));
  }
  c.total = c.count;
  c.current = 0;
  c.scores = [];
  c.totalScore = 0;
  c.running = true;
  c.phase = 'idle';
  // 3. 锁定精灵面板
  lockSpiritPanels();
  // 4. 应用第一题（applyQuestion 内部会切到 challenge-running / 显示 progress）
  applyQuestion(0);
}

// 给 .label-chip 挂按压特效（pointerdown/pointerup/cancel）。
// 用 capturing=false 即可，chip 内部不再消费 pointerdown。
function _attachLabelChipPressEffect(chip) {
  if (chip.__pressBound) return;
  chip.__pressBound = true;
  const onDown = () => chip.classList.add('pressing');
  const release = () => chip.classList.remove('pressing');
  chip.addEventListener('pointerdown', onDown);
  chip.addEventListener('pointerup', release);
  chip.addEventListener('pointercancel', release);
  chip.addEventListener('pointerleave', release);
  // 键盘 Enter/Space 也复用该特效（按下时短暂加类）
  chip.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') onDown();
  });
  chip.addEventListener('keyup', release);
  chip.addEventListener('blur', release);
}

// 单选 chip 组：点击触发时把同组内 .active 切到目标 chip；点击当前 active
// 不做任何事（不能空选）。返回值表示是否真的切换了。
function _setSingleChoice(group, value) {
  const chips = group.querySelectorAll('.label-chip');
  let changed = false;
  chips.forEach(c => {
    const isTarget = c.dataset.value === value || c.dataset.pool === value;
    if (isTarget && !c.classList.contains('active')) {
      c.classList.add('active');
      c.setAttribute('aria-pressed', 'true');
      changed = true;
    } else if (isTarget) {
      // 已经是 active，也保持并同步 aria
      c.setAttribute('aria-pressed', 'true');
    } else if (c.classList.contains('active')) {
      c.classList.remove('active');
      c.setAttribute('aria-pressed', 'false');
      changed = true;
    }
  });
  return changed;
}

// 开关 chip：toggle .active。返回新状态（true=激活）。
function _toggleChip(chip) {
  const newActive = !chip.classList.contains('active');
  chip.classList.toggle('active', newActive);
  chip.setAttribute('aria-pressed', newActive ? 'true' : 'false');
  return newActive;
}

// 挑战模式预设配置表。
//   所有预设默认不使用记忆（属性/技能均随机）。
const CHALLENGE_PRESETS = {
  easy: {
    pool:        { attacker: 'common', defender: 'common' },
    useMemoryStats: { attacker: false,    defender: false    },
    useMemorySkill: { attacker: false,    defender: false    },
    count: 5,
  },
  standard: {
    pool:        { attacker: 'common', defender: 'all'    },
    useMemoryStats: { attacker: false,    defender: false    },
    useMemorySkill: { attacker: false,    defender: false    },
    count: 10,
  },
  hard: {
    pool:        { attacker: 'all',    defender: 'all'    },
    useMemoryStats: { attacker: false,    defender: false    },
    useMemorySkill: { attacker: false,    defender: false    },
    count: 20,
  },
};

// 取消预设 chip 选中（视觉 + state.challenge.preset = null）。
// 用户不能通过点击预设 chip 自身来触发；仅由非预设 chip 的点击回调调用，
// 表示「用户已偏离当前预设，按自定义处理」。
function _clearPresetSelection() {
  const group = document.querySelector('.challenge-setup-chips[data-group="preset"]');
  if (group) {
    group.querySelectorAll('.label-chip').forEach(c => {
      c.classList.remove('active');
      c.setAttribute('aria-pressed', 'false');
    });
  }
  state.challenge.preset = null;
}

// 同步单侧精灵池 chip 视觉 + state
function _syncPoolChip(side, value) {
  const group = document.querySelector(`.label-chip-group[data-kind="pool"][data-side="${side}"]`);
  if (group) _setSingleChoice(group, value);
  state.challenge.pool[side] = value;
}

// 同步单侧 memory chip 视觉 + state
function _syncMemoryChip(kind, side, value) {
  const chip = document.querySelector(`.label-chip-group[data-kind="${kind}"][data-side="${side}"] .label-chip`);
  if (chip) {
    chip.classList.toggle('active', !!value);
    chip.setAttribute('aria-pressed', value ? 'true' : 'false');
  }
  const key = kind === 'memory-stats' ? 'useMemoryStats' : 'useMemorySkill';
  state.challenge[key][side] = !!value;
}

// 同步题数 chip 视觉 + state
function _syncCountChip(value) {
  const group = document.querySelector('.challenge-setup-chips[data-group="count"]');
  if (group) _setSingleChoice(group, String(value));
  state.challenge.count = value;
}

// 应用预设：写入 state.challenge 并同步所有相关 chip 视觉。
// 注意：state.challenge.preset 由调用方负责更新；本函数不触碰它。
function _applyChallengePreset(presetName) {
  const cfg = CHALLENGE_PRESETS[presetName];
  if (!cfg) return;
  for (const side of ['attacker', 'defender']) {
    _syncPoolChip(side, cfg.pool[side]);
    _syncMemoryChip('memory-stats', side, cfg.useMemoryStats[side]);
    _syncMemoryChip('memory-skill', side, cfg.useMemorySkill[side]);
  }
  _syncCountChip(cfg.count);
}

// 初始化挑战模式：挂事件 + 让初始 chip 状态与 state.challenge 同步。
function initChallengeMode() {
  // —— 切换按钮：3 路分支（running / active / enter）——
  const btn = document.getElementById('challenge-toggle-btn');
  if (btn) {
    btn.addEventListener('click', () => {
      // 快速连点防御（2026-07-18）：
      //   - answerAnimating 守卫：答题结果区还在播 220ms 切换动画时，
      //     忽略 toggle 点击，避免动画进行中切模式状态导致 body class
      //     被反向写入。
      //   - **toggleAnimating 守卫（新增）**：enter/exit 正在播 440ms
      //     过渡动画时忽略 click——避免"enter 220ms sections 淡出 + exit
      //     220ms sections 淡入"在 880ms 内连续播放、视觉上闪两次。
      //     由 enter/exit 末尾 onfinish 释放。
      const c = state.challenge;
      if (c.answerAnimating) return;
      if (c.toggleAnimating) return;
      if (c.running) {
        // 答题阶段：原地退出（不弹 setup 过渡动画）
        exitChallenge();
      } else if (c.active) {
        // 设置阶段：退出设置
        exitChallengeMode();
      } else {
        // 首次进入挑战模式
        enterChallengeMode();
      }
    });
  }

  // 侧栏 pool chip（精灵池单选）
  document.querySelectorAll('.label-chip-group[data-kind="pool"]').forEach(group => {
    const side = group.dataset.side;        // 'attacker' | 'defender'
    const chips = group.querySelectorAll('.label-chip');
    chips.forEach(chip => _attachLabelChipPressEffect(chip));

    // 初始同步：state.challenge.pool[side] 与 chip.active 对齐
    const current = state.challenge.pool[side];
    _setSingleChoice(group, current);

    group.addEventListener('click', (e) => {
      const chip = e.target.closest('.label-chip');
      if (!chip || !group.contains(chip)) return;
      const val = chip.dataset.pool;
      if (!val) return;
      // 单选：点已选中的保持选中；不能空选
      const changed = _setSingleChoice(group, val);
      if (changed) {
        state.challenge.pool[side] = val;
        // 偏离当前预设 → 取消预设选中
        _clearPresetSelection();
      }
    });
  });

  // 侧栏 memory-stats / memory-skill chip（开关）
  document.querySelectorAll('.label-chip-group[data-kind="memory-stats"], .label-chip-group[data-kind="memory-skill"]').forEach(group => {
    const side = group.dataset.side;        // 'attacker' | 'defender'
    const kind = group.dataset.kind;        // 'memory-stats' | 'memory-skill'
    const chip = group.querySelector('.label-chip');
    if (!chip) return;
    _attachLabelChipPressEffect(chip);

    // 初始同步
    const key = kind === 'memory-stats' ? 'useMemoryStats' : 'useMemorySkill';
    chip.classList.toggle('active', state.challenge[key][side]);
    chip.setAttribute('aria-pressed', state.challenge[key][side] ? 'true' : 'false');

    chip.addEventListener('click', () => {
      const newActive = _toggleChip(chip);
      state.challenge[key][side] = newActive;
      // 偏离当前预设 → 取消预设选中
      _clearPresetSelection();
    });
  });

  // 挑战设置区 chip（预设 / 题数，都是单选）
  document.querySelectorAll('.challenge-setup-chips').forEach(group => {
    const groupName = group.dataset.group;  // 'preset' | 'count'
    const chips = group.querySelectorAll('.label-chip');
    chips.forEach(c => _attachLabelChipPressEffect(c));

    // 初始同步
    const initial = groupName === 'preset' ? state.challenge.preset : String(state.challenge.count);
    _setSingleChoice(group, initial);

    group.addEventListener('click', (e) => {
      const chip = e.target.closest('.label-chip');
      if (!chip || !group.contains(chip)) return;
      const val = chip.dataset.value;
      if (val == null) return;
      const changed = _setSingleChoice(group, val);
      if (!changed) return;
      if (groupName === 'preset') {
        state.challenge.preset = val;
        // 应用预设：覆盖其他相关 chip 与 state（用户主动选预设，不取消选中）
        _applyChallengePreset(val);
      } else if (groupName === 'count') {
        const n = parseInt(val, 10);
        if (Number.isFinite(n) && n > 0) {
          state.challenge.count = n;
          // 偏离当前预设 → 取消预设选中
          _clearPresetSelection();
        }
      }
    });
  });

  // —— 「开始挑战」按钮 ——
  const startBtn = document.getElementById('challenge-start-btn');
  if (startBtn) {
    startBtn.addEventListener('click', () => {
      if (state.challenge.running) return;   // 已在答题：忽略（防御性）
      startChallenge();
    });
  }

  // —— 「提交答案 / 下一道题 / 查看结果」按钮（按 phase 路由）——
  const submitBtn = document.getElementById('challenge-submit-btn');
  if (submitBtn) {
    submitBtn.addEventListener('click', () => {
      const c = state.challenge;
      if (!c.running) return;                // 非答题阶段：忽略
      // 快速连点防御（2026-07-18）：submitAnswer / nextQuestion 自身已经有
      // answerAnimating 守卫，这里再叠一层：动画进行中按钮直接 no-op，
      // 防止 click 事件多次入队导致 setTimeout 链错乱。
      if (c.answerAnimating) return;
      if (c.phase === 'picking') submitAnswer();
      else if (c.phase === 'answered') nextQuestion();
      // 'done' 阶段按钮已 hidden，不触发
    });
  }
}

// 移动端 carousel 分页指示器：根据滚动位置高亮当前面板（攻击方 / 星陨与挑战设置 / 防御方）。
function initMobileCarouselDots() {
  const carousel = document.querySelector('.battle-carousel');
  const dots = document.querySelectorAll('.mobile-carousel-dot');
  if (!carousel || dots.length === 0) return;

  function updateDots() {
    const width = carousel.clientWidth;
    if (!width) return;
    // 每个面板约等于 carousel 宽度，取最近的面板索引
    const index = Math.max(0, Math.min(2, Math.round(carousel.scrollLeft / width)));
    dots.forEach((dot, i) => {
      dot.classList.toggle('active', i === index);
    });
  }

  carousel.addEventListener('scroll', updateDots, { passive: true });
  window.addEventListener('resize', updateDots, { passive: true });
  updateDots();
}

function init() {
  initStarCanvas();
  generateSealSVG();
  initParticles();
  initSealInteraction();
  updateSealGlow();
  // 信息弹窗：公告 / 使用说明
  initInfoModal();
  // 数据管理弹窗：开关 / 删除 / 导出 / 导入
  initDataManagerModal();
  // 初始即渲染两侧的内嵌选择器（未选精灵时直接显示）
  renderSpiritArea('attacker');
  renderSpiritArea('defender');
  // 初始未选精灵 → 选择器态：瞬时显示重置按钮（覆盖 HTML 默认的 fav-btn 可见）
  _syncLabelActionNoAnim('attacker');
  _syncLabelActionNoAnim('defender');
  // 威力 chip 占位（未选攻击方时也常驻显示）
  renderPowerBoostChip();
  renderWaiting();
  // 挑战模式：仅挂事件、初始化 chip 状态，不主动进入
  initChallengeMode();
  // 移动端 carousel 分页指示器
  initMobileCarouselDots();
}

window.addEventListener('DOMContentLoaded', async () => {
  try {
    await loadData();
  } catch (e) {
    const info = document.getElementById('result-info');
    if (info) info.innerHTML = `<div class="result-waiting-mini" style="color:#ff3b3b;max-width:260px;line-height:1.5">${t('load.error', { msg: e.message || String(e) })}</div>`;
    return;
  }
  buildSkillIndices();
  init();
});
