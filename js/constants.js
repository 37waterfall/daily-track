// Constants, Presets & Demo Data Generator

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
 * Generate default demo state matching the PRD specification,
 * anchored to today's date so the 7-day bar, calendar, heatmap, and 30-day trend look rich immediately.
 */
export function createDemoState() {
  const todayStr = formatDateStr(new Date());

  const habits = [
    {
      id: 'event_toutiao',
      name: '今日头条微头条已发布',
      category: '内容创作',
      icon: '📰',
      color: '#EF4444',
      mode: 'count',
      dailyTarget: 2,
      archived: false,
      order: 1,
    },
    {
      id: 'event_fanqie',
      name: '番茄短篇已发布',
      category: '内容创作',
      icon: '📖',
      color: '#F97316',
      mode: 'boolean',
      dailyTarget: 1,
      archived: false,
      order: 2,
    },
    {
      id: 'event_xianyu',
      name: '闲鱼虚拟资料上传',
      category: '副业变现',
      icon: '🐟',
      color: '#06B6D4',
      mode: 'count',
      dailyTarget: 3,
      archived: false,
      order: 3,
    },
  ];

  const toutiaoNotes = [
    '发布2条职场话题微头条',
    '早高峰发1条AI效率技巧 + 晚间复盘心得',
    '拆解爆款热搜评论，互动破百',
    '分享副业避坑清单，阅读量 1.2w',
    '发布3条轻干货微头条，涨粉 48',
    '更新工具测评微头条，收藏率不错',
    '结合热点发2条观点短文',
  ];

  const fanqieNotes = [
    '更新第5章，约2800字',
    '更新第4章，推进反转剧情，2600字',
    '更新第3章，打磨开头黄金三章',
    '更新第2章，人物冲突拉满，3100字',
    '更新第1章，新脑洞短篇开坑',
    '完结上一篇甜宠短篇，全文1.1万字',
    '细纲整理并日更2400字',
  ];

  const xianyuNotes = [
    '上架1套PPT模板，还差2套',
    '上架3套简历模板+自动发货文案优化',
    '上新小红书运营SOP资料包×3',
    '优化封面主图并上架2套考研笔记',
    '上架4套Excel效率表格，出单2笔',
    '整理公考资料包并上架3个链接',
    '上新AI提示词合集×3，曝光上升',
  ];

  const records = {};

  // Seed deterministic realistic history over the past 45 days so both 7-day, 30-day trend, and heatmap shine
  for (let offset = 44; offset >= 0; offset--) {
    const dateStr = shiftDateStr(todayStr, -offset);
    const dayRec = {};

    if (offset === 0) {
      // Today: exact PRD sample snapshot!
      dayRec.event_toutiao = {
        count: 2,
        completed: true,
        note: '发布2条职场话题微头条',
      };
      dayRec.event_fanqie = {
        count: 1,
        completed: true,
        note: '更新第5章，约2800字',
      };
      dayRec.event_xianyu = {
        count: 1,
        completed: false,
        note: '上架1套PPT模板，还差2套',
      };
    } else if (offset <= 6) {
      // Past 6 days: lively streak and realistic variance
      const ttCount = offset === 3 ? 3 : 2;
      dayRec.event_toutiao = {
        count: ttCount,
        completed: ttCount >= 2,
        note: toutiaoNotes[offset % toutiaoNotes.length],
      };

      // Fanqie: 5-day streak ending today (missed 5 days ago)
      if (offset !== 5) {
        dayRec.event_fanqie = {
          count: 1,
          completed: true,
          note: fanqieNotes[offset % fanqieNotes.length],
        };
      }

      // Xianyu: varied counts across the week
      const xyMap = { 1: 3, 2: 3, 3: 2, 4: 4, 5: 3, 6: 0 };
      const xyCount = xyMap[offset] ?? 3;
      if (xyCount > 0) {
        dayRec.event_xianyu = {
          count: xyCount,
          completed: xyCount >= 3,
          note: xianyuNotes[offset % xianyuNotes.length],
        };
      }
    } else {
      // Days 7..44 ago: deterministic pseudo-random realistic activity
      const seed = offset * 17 + 7;
      if (seed % 5 !== 0) {
        const c = seed % 7 === 0 ? 3 : seed % 4 === 0 ? 1 : 2;
        dayRec.event_toutiao = {
          count: c,
          completed: c >= 2,
          note: c >= 2 ? toutiaoNotes[offset % toutiaoNotes.length] : '时间较紧，只发了1条',
        };
      }
      if (offset % 3 !== 2) {
        dayRec.event_fanqie = {
          count: 1,
          completed: true,
          note: offset % 6 === 0 ? fanqieNotes[offset % fanqieNotes.length] : '',
        };
      }
      if (offset % 4 !== 1) {
        const c = offset % 5 === 0 ? 4 : offset % 3 === 0 ? 2 : 3;
        dayRec.event_xianyu = {
          count: c,
          completed: c >= 3,
          note: offset % 5 === 0 ? xianyuNotes[offset % xianyuNotes.length] : '',
        };
      }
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
