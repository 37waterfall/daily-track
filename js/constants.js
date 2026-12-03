// Constants, Presets & Default Habit Configuration

export const STORAGE_KEY = 'dailytrack_data_v1';
export const THEME_KEY = 'dailytrack_theme_v1';

export const THEME_COLORS = [
  { name: '头条红', hex: '#EF4444' },
  { name: '番茄橙', hex: '#F97316' },
  { name: '琥珀黄', hex: '#F59E0B' },
  { name: '翡翠绿', hex: '#10B981' },
  { name: '闲鱼青', hex: '#06B6D4' },
  { name: '晴空蓝', hex: '#3B82F6' },
  { name: '靛蓝紫', hex: '#6366F1' },
  { name: '丁香紫', hex: '#8B5CF6' },
  { name: '樱花粉', hex: '#EC4899' },
  { name: '石墨灰', hex: '#475569' },
];

export const EMOJI_PRESETS = [
  '📰', '📖', '🐟', '✍️', '🎬', '📱',
  '💡', '💰', '🚀', '🎯', '🔥', '📚',
  '🎨', '💻', '📊', '🎧', '🏋️', '☕',
  '✨', '📝', '🎙️', '📦', '🛍️', '🌱',
  '🧠', '⏱️', '📸', '🎵', '📌', '🏆',
];

export const CATEGORY_PRESETS = [
  '内容创作',
  '副业变现',
  '日常习惯',
  '学习成长',
  '健康运动',
];

export const WEEKDAY_NAMES_SHORT = ['日', '一', '二', '三', '四', '五', '六'];

/**
 * Format a Date object to local YYYY-MM-DD
 */
export function formatDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parse YYYY-MM-DD into a local Date (noon to avoid DST shift)
 */
export function parseDateStr(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

/**
 * Return YYYY-MM-DD shifted by deltaDays from baseDateStr
 */
export function shiftDateStr(baseDateStr, deltaDays) {
  const dt = parseDateStr(baseDateStr);
  dt.setDate(dt.getDate() + deltaDays);
  return formatDateStr(dt);
}

/**
 * Default curated habits list (clean slate with zero pre-checked records)
 */
export function createDefaultHabits() {
  return [
    {
      id: 'event_toutiao',
      name: '今日头条微头条',
      category: '内容创作',
      description: '',
      icon: '📰',
      color: '#EF4444',
      mode: 'count',
      dailyTarget: 2,
      archived: false,
      order: 1,
    },
    {
      id: 'event_1796288079627_4tsz',
      name: '小红书图文日更',
      category: '内容创作',
      description: '',
      icon: '📸',
      color: '#EC4899',
      mode: 'boolean',
      dailyTarget: 1,
      archived: false,
      order: 2,
    },
    {
      id: 'event_fanqie',
      name: '番茄短篇已发布',
      category: '内容创作',
      description: '番茄短故事：2w字以内',
      icon: '📖',
      color: '#F97316',
      mode: 'boolean',
      dailyTarget: 1,
      archived: false,
      order: 3,
    },
    {
      id: 'event_xianyu',
      name: '闲鱼虚拟资料上传',
      category: '副业变现',
      description: '上架虚拟资产、PPT、三视图等',
      icon: '🐟',
      color: '#06B6D4',
      mode: 'boolean',
      dailyTarget: 1,
      archived: false,
      order: 4,
    },
    {
      id: 'event_gongzhonghao',
      name: '公众号投稿',
      category: '内容创作',
      description: '',
      icon: '✍️',
      color: '#10B981',
      mode: 'boolean',
      dailyTarget: 1,
      archived: false,
      order: 5,
    },
    {
      id: 'event_doubao',
      name: '豆包拆书库',
      category: '内容创作',
      description: '',
      icon: '📚',
      color: '#6366F1',
      mode: 'count',
      dailyTarget: 3,
      archived: false,
      order: 6,
    },
  ];
}

/**
 * Initial clean state for fresh browsers / GitHub Pages deployment
 */
export function createInitialState() {
  return {
    habits: createDefaultHabits(),
    records: {},
    isDemo: false,
  };
}

/**
 * Optional demo state with simulated check-in history (available on demand)
 */
export function createDemoState() {
  const todayStr = formatDateStr(new Date());
  const habits = createDefaultHabits();
  const records = {};

  for (let offset = 29; offset >= 0; offset--) {
    const dateStr = shiftDateStr(todayStr, -offset);
    const dayRec = {};
    if (offset % 4 !== 1) {
      dayRec.event_toutiao = { count: 2, completed: true, note: '发布2条职场话题微头条' };
    }
    if (offset % 3 !== 2) {
      dayRec.event_fanqie = { count: 1, completed: true, note: '番茄短故事日更' };
    }
    if (offset % 5 !== 0) {
      dayRec.event_doubao = { count: 3, completed: true, note: '完成3篇拆书稿' };
    }
    if (Object.keys(dayRec).length > 0) {
      records[dateStr] = dayRec;
    }
  }

  return {
    habits,
    records,
    isDemo: true,
  };
}

/**
 * Convert hex color (#RRGGBB) to { r, g, b }
 */
export function hexToRgb(hex) {
  const clean = (hex || '#6366F1').replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

/**
 * Produce rgba string from hex + alpha
 */
export function hexWithAlpha(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
