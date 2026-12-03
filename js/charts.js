// Pure SVG Interactive Heatmap & 30-Day Trend Chart Renderer

import {
  WEEKDAY_NAMES_SHORT,
  formatDateStr,
  parseDateStr,
  shiftDateStr,
  hexWithAlpha,
} from './constants.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Registry storing rich tooltip HTML keyed by data-tip-id
const tooltipRegistry = new Map();

export function clearTooltipRegistry() {
  tooltipRegistry.clear();
}

export function registerTooltip(key, html) {
  tooltipRegistry.set(key, html);
}

export function getTooltipContent(key) {
  return tooltipRegistry.get(key) || '';
}

/**
 * Compute 5-level intensity color palette from a base hex color
 */
export function getHeatmapPalette(baseHex, isDark) {
  const empty = isDark ? '#1E293B' : '#F1F5F9';
  const color = baseHex || '#10B981';
  return [
    empty,
    hexWithAlpha(color, isDark ? 0.32 : 0.24),
    hexWithAlpha(color, isDark ? 0.55 : 0.48),
    hexWithAlpha(color, isDark ? 0.78 : 0.74),
    color,
  ];
}

/**
 * Build GitHub-style Annual (52w) or Quarterly (13w) Heatmap SVG
 */
export function renderHeatmapHTML({
  store,
  habitId = 'all',
  range = 'quarter', // 'quarter' | 'year'
  isDark = false,
  todayStr = formatDateStr(new Date()),
}) {
  const habit = habitId === 'all' ? null : store.getHabitById(habitId);
  const baseColor = habit ? habit.color : '#10B981';
  const palette = getHeatmapPalette(baseColor, isDark);

  const totalWeeks = range === 'year' ? 53 : 14;
  const todayDate = parseDateStr(todayStr);
  // Monday = 0 .. Sunday = 6
  const todayDowMon = (todayDate.getDay() + 6) % 7;

  // Start date = Monday of (totalWeeks - 1) weeks ago
  const daysBack = (totalWeeks - 1) * 7 + todayDowMon;
  const startDateStr = shiftDateStr(todayStr, -daysBack);

  const cellSize = range === 'year' ? 12 : 16;
  const gap = range === 'year' ? 3 : 4;
  const step = cellSize + gap;
  const leftPad = 26;
  const topPad = 20;

  const width = leftPad + totalWeeks * step + 8;
  const height = topPad + 7 * step + 6;

  // Pre-compute max value in range for scaling levels
  const cells = [];
  let maxVal = 1;
  const allHabits = store.getAllHabits();

  const totalDays = daysBack + 1;
  for (let i = 0; i < totalDays; i++) {
    const dateStr = shiftDateStr(startDateStr, i);
    const col = Math.floor(i / 7);
    const row = i % 7;
    const dayMap = store.state.records[dateStr] || {};

    let val = 0;
    let completed = false;
    let items = [];

    if (habitId === 'all') {
      for (const h of allHabits) {
        const rec = dayMap[h.id];
        if (rec && (rec.count > 0 || rec.completed || rec.note)) {
          const c = rec.count || (rec.completed ? 1 : 0);
          if (rec.completed) val += 1;
          else if (c > 0) val += 0.5;
          items.push({ habit: h, rec });
        }
      }
      completed = val >= 1;
    } else if (habit) {
      const rec = dayMap[habit.id];
      if (rec && (rec.count > 0 || rec.completed || rec.note)) {
        val = rec.count || (rec.completed ? 1 : 0);
        completed = Boolean(rec.completed);
        items.push({ habit, rec });
      }
    }

    if (val > maxVal) maxVal = val;
    cells.push({ dateStr, col, row, val, completed, items });
  }

  // Month labels along top
  const monthLabels = [];
  let lastMonth = -1;
  let lastLabelCol = -4;
  for (let w = 0; w < totalWeeks; w++) {
    const weekStartStr = shiftDateStr(startDateStr, w * 7);
    const dt = parseDateStr(weekStartStr);
    const m = dt.getMonth() + 1;
    if (m !== lastMonth && w - lastLabelCol >= 2) {
      monthLabels.push({ col: w, label: `${m}月` });
      lastMonth = m;
      lastLabelCol = w;
    }
  }

  const labelFill = isDark ? '#94A3B8' : '#64748B';
  const strokeToday = isDark ? '#F8FAFC' : '#0F172A';

  let svgParts = [];
  svgParts.push(
    `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" class="block select-none" role="img" aria-label="打卡热力图">`
  );

  // Month labels
  for (const ml of monthLabels) {
    const x = leftPad + ml.col * step;
    svgParts.push(
      `<text x="${x}" y="12" font-size="10" fill="${labelFill}" font-weight="500">${ml.label}</text>`
    );
  }

  // Weekday labels (一, 三, 五)
  const dayMarkers = [
    { row: 0, text: '一' },
    { row: 2, text: '三' },
    { row: 4, text: '五' },
  ];
  for (const dm of dayMarkers) {
    const y = topPad + dm.row * step + cellSize - 2;
    svgParts.push(
      `<text x="4" y="${y}" font-size="10" fill="${labelFill}">${dm.text}</text>`
    );
  }

  // Cells
  for (const cell of cells) {
    let level = 0;
    if (cell.val > 0) {
      if (habit && habit.mode === 'boolean') {
        level = cell.completed ? 4 : 1;
      } else {
        const target = habit ? habit.dailyTarget : Math.max(1, store.getActiveHabits().length);
        const ratio = cell.val / Math.max(target, maxVal * 0.75, 1);
        if (ratio >= 1) level = 4;
        else if (ratio >= 0.65) level = 3;
        else if (ratio >= 0.35) level = 2;
        else level = 1;
      }
    }

    const x = leftPad + cell.col * step;
    const y = topPad + cell.row * step;
    const fill = palette[level];
    const isToday = cell.dateStr === todayStr;

    const dt = parseDateStr(cell.dateStr);
    const weekday = WEEKDAY_NAMES_SHORT[dt.getDay()];
    const tipKey = `hm_${habitId}_${cell.dateStr}`;

    let bodyHtml = '';
    if (cell.items.length === 0) {
      bodyHtml = `<div class="text-slate-400 mt-1">当日暂无打卡记录</div>`;
    } else {
      bodyHtml = `<div class="mt-1.5 space-y-1.5">${cell.items
        .map(({ habit: h, rec }) => {
          const countBadge =
            h.mode === 'count'
              ? `<span class="font-medium">${rec.count}/${h.dailyTarget} 次</span>`
              : `<span class="font-medium">${rec.completed ? '已完成' : '未完成'}</span>`;
          const noteHtml = rec.note
            ? `<div class="text-[11px] text-slate-300 dark:text-slate-300 bg-white/10 rounded px-1.5 py-0.5 mt-0.5 break-words">📝 ${escapeHtml(rec.note)}</div>`
            : '';
          return `
            <div>
              <div class="flex items-center justify-between gap-3">
                <span class="flex items-center gap-1.5">
                  <span class="inline-block w-2 h-2 rounded-full shrink-0" style="background:${h.color}"></span>
                  <span>${escapeHtml(h.icon)} ${escapeHtml(h.name)}</span>
                </span>
                ${countBadge}
              </div>
              ${noteHtml}
            </div>
          `;
        })
        .join('')}</div>`;
    }

    registerTooltip(
      tipKey,
      `
        <div class="bg-slate-900 text-slate-100 border border-slate-700/80 rounded-xl px-3 py-2.5 shadow-xl text-xs leading-relaxed">
          <div class="flex items-center justify-between gap-3 font-semibold text-white">
            <span>${cell.dateStr} 周${weekday}</span>
            ${isToday ? '<span class="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/30 text-indigo-200">今天</span>' : ''}
          </div>
          ${bodyHtml}
          <div class="text-[10px] text-slate-400 mt-1.5 pt-1 border-t border-slate-800">点击格子可跳转至当天查看/补卡</div>
        </div>
      `
    );

    svgParts.push(
      `<rect
        x="${x}"
        y="${y}"
        width="${cellSize}"
        height="${cellSize}"
        rx="${range === 'year' ? 3 : 4}"
        fill="${fill}"
        ${isToday ? `stroke="${strokeToday}" stroke-width="1.4"` : ''}
        class="heatmap-cell"
        data-tip-id="${tipKey}"
        data-jump-date="${cell.dateStr}"
      />`
    );
  }

  svgParts.push(`</svg>`);

  const legendSwatches = palette
    .map(
      (c) =>
        `<span class="inline-block w-3 h-3 rounded-[3px] border border-black/5 dark:border-white/5" style="background:${c}"></span>`
    )
    .join('');

  return {
    svg: svgParts.join(''),
    legendHtml: `
      <div class="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        <span>少</span>
        ${legendSwatches}
        <span>多</span>
      </div>
    `,
  };
}

/**
 * Render 30-day Trend Chart (Bar or Line) as responsive interactive SVG
 */
export function renderTrendChartHTML({
  store,
  habitId = 'all',
  chartType = 'bar', // 'bar' | 'line'
  isDark = false,
  todayStr = formatDateStr(new Date()),
}) {
  const { series, comparison } = store.getRecentTrendData(30, habitId, todayStr);
  const allHabits = store.getAllHabits();
  const singleHabit = habitId === 'all' ? null : store.getHabitById(habitId);

  const viewW = 720;
  const viewH = 235;
  const padLeft = 34;
  const padRight = 14;
  const padTop = 20;
  const padBottom = 30;
  const plotW = viewW - padLeft - padRight;
  const plotH = viewH - padTop - padBottom;

  // Determine Y max
  let maxY = 1;
  if (habitId === 'all' && chartType === 'line') {
    for (const pt of series) {
      for (const info of Object.values(pt.perHabit)) {
        if (info.value > maxY) maxY = info.value;
      }
    }
  } else {
    for (const pt of series) {
      if (pt.totalValue > maxY) maxY = pt.totalValue;
    }
    if (singleHabit && singleHabit.dailyTarget > maxY) {
      maxY = singleHabit.dailyTarget;
    }
  }
  const yCeiling = Math.max(2, Math.ceil(maxY * 1.15));

  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const textColor = isDark ? '#94A3B8' : '#64748B';

  const yToPx = (val) => padTop + plotH - (val / yCeiling) * plotH;
  const stepX = plotW / series.length;

  let svg = [];
  svg.push(
    `<svg viewBox="0 0 ${viewW} ${viewH}" class="w-full h-auto block select-none overflow-visible" role="img" aria-label="近30天趋势图">`
  );

  // Defs for single-habit line gradient
  if (chartType === 'line' && singleHabit) {
    svg.push(`
      <defs>
        <linearGradient id="trendGrad_${singleHabit.id}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${singleHabit.color}" stop-opacity="0.32" />
          <stop offset="100%" stop-color="${singleHabit.color}" stop-opacity="0.02" />
        </linearGradient>
      </defs>
    `);
  }

  // Horizontal grid lines (4 ticks)
  const tickSteps = Math.min(4, yCeiling);
  for (let t = 0; t <= tickSteps; t++) {
    const val = Math.round((yCeiling / tickSteps) * t);
    const y = yToPx(val);
    svg.push(
      `<line x1="${padLeft}" y1="${y}" x2="${viewW - padRight}" y2="${y}" stroke="${gridColor}" stroke-width="1" stroke-dasharray="${t === 0 ? '0' : '3 3'}" />`
    );
    svg.push(
      `<text x="${padLeft - 8}" y="${y + 3.5}" text-anchor="end" font-size="10" fill="${textColor}">${val}</text>`
    );
  }

  // Target dashed line for single habit count mode
  if (singleHabit && singleHabit.mode === 'count') {
    const ty = yToPx(singleHabit.dailyTarget);
    svg.push(
      `<line x1="${padLeft}" y1="${ty}" x2="${viewW - padRight}" y2="${ty}" stroke="${singleHabit.color}" stroke-opacity="0.65" stroke-width="1.2" stroke-dasharray="5 4" />`
    );
    svg.push(
      `<text x="${viewW - padRight}" y="${ty - 5}" text-anchor="end" font-size="10" font-weight="600" fill="${singleHabit.color}">每日目标 ${singleHabit.dailyTarget}</text>`
    );
  }

  // Render Bars or Lines
  if (chartType === 'bar') {
    const barW = Math.max(6, Math.min(14, stepX * 0.62));
    series.forEach((pt, idx) => {
      const cx = padLeft + idx * stepX + stepX / 2;
      const x = cx - barW / 2;

      if (habitId === 'all') {
        let acc = 0;
        const segments = allHabits.filter((h) => pt.perHabit[h.id]?.value > 0);
        segments.forEach((h, sIdx) => {
          const val = pt.perHabit[h.id].value;
          const yBottom = yToPx(acc);
          acc += val;
          const yTop = yToPx(acc);
          const segH = Math.max(2, yBottom - yTop);
          const isTop = sIdx === segments.length - 1;
          svg.push(
            `<rect x="${x}" y="${yTop}" width="${barW}" height="${segH}" rx="${isTop ? 3 : 1}" fill="${h.color}" fill-opacity="0.9" />`
          );
        });
      } else if (singleHabit && pt.totalValue > 0) {
        const yTop = yToPx(pt.totalValue);
        const yBottom = yToPx(0);
        const barH = Math.max(3, yBottom - yTop);
        const reached = pt.perHabit[singleHabit.id]?.completed;
        svg.push(
          `<rect x="${x}" y="${yTop}" width="${barW}" height="${barH}" rx="3.5" fill="${singleHabit.color}" fill-opacity="${reached ? '0.95' : '0.45'}" />`
        );
      }
    });
  } else {
    // Line chart mode
    if (habitId === 'all') {
      const activeList = allHabits.filter((h) =>
        series.some((pt) => (pt.perHabit[h.id]?.value || 0) > 0)
      );
      const listToDraw = activeList.length > 0 ? activeList : allHabits.slice(0, 5);
      for (const h of listToDraw) {
        const points = series.map((pt, idx) => {
          const cx = padLeft + idx * stepX + stepX / 2;
          const val = pt.perHabit[h.id]?.value || 0;
          const cy = yToPx(val);
          return { cx, cy, val };
        });
        const pathD = points
          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.cx.toFixed(1)} ${p.cy.toFixed(1)}`)
          .join(' ');
        svg.push(
          `<path d="${pathD}" fill="none" stroke="${h.color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />`
        );
        for (const p of points) {
          if (p.val > 0) {
            svg.push(
              `<circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="3" fill="${h.color}" stroke="${isDark ? '#111827' : '#FFFFFF'}" stroke-width="1.4" />`
            );
          }
        }
      }
    } else if (singleHabit) {
      const points = series.map((pt, idx) => {
        const cx = padLeft + idx * stepX + stepX / 2;
        const cy = yToPx(pt.totalValue);
        return { cx, cy, val: pt.totalValue };
      });
      const lineD = points
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.cx.toFixed(1)} ${p.cy.toFixed(1)}`)
        .join(' ');
      const baseY = yToPx(0);
      const areaD = `${lineD} L ${points[points.length - 1].cx.toFixed(1)} ${baseY} L ${points[0].cx.toFixed(1)} ${baseY} Z`;

      svg.push(`<path d="${areaD}" fill="url(#trendGrad_${singleHabit.id})" />`);
      svg.push(
        `<path d="${lineD}" fill="none" stroke="${singleHabit.color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />`
      );
      for (const p of points) {
        if (p.val > 0) {
          svg.push(
            `<circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="3.4" fill="${singleHabit.color}" stroke="${isDark ? '#111827' : '#FFFFFF'}" stroke-width="1.6" />`
          );
        }
      }
    }
  }

  // X-axis labels (every 5 days + last day) & transparent interactive hit columns
  series.forEach((pt, idx) => {
    const cx = padLeft + idx * stepX + stepX / 2;
    if (idx === 0 || idx === series.length - 1 || idx % 5 === 4) {
      svg.push(
        `<text x="${cx}" y="${viewH - 8}" text-anchor="middle" font-size="10" fill="${textColor}">${pt.label}</text>`
      );
    }

    const dt = parseDateStr(pt.dateStr);
    const weekday = WEEKDAY_NAMES_SHORT[dt.getDay()];
    const tipKey = `tr_${habitId}_${chartType}_${pt.dateStr}`;

    const entries = Object.values(pt.perHabit);
    const detailHtml =
      entries.length === 0
        ? `<div class="text-slate-400 mt-1">当日无打卡</div>`
        : `<div class="mt-1.5 space-y-1">${entries
            .map((info) => {
              const unit = info.habit.mode === 'count' ? `${info.value}/${info.habit.dailyTarget} 次` : '已完成';
              return `
                <div class="flex items-center justify-between gap-3">
                  <span class="flex items-center gap-1.5">
                    <span class="inline-block w-2 h-2 rounded-full" style="background:${info.habit.color}"></span>
                    <span>${escapeHtml(info.habit.icon)} ${escapeHtml(info.habit.name)}</span>
                  </span>
                  <span class="font-semibold">${unit}</span>
                </div>
              `;
            })
            .join('')}</div>`;

    const notesHtml =
      pt.notes.length > 0
        ? `<div class="mt-1.5 pt-1 border-t border-slate-800 space-y-0.5 text-[11px] text-slate-300">${pt.notes
            .map((n) => `<div>📝 ${escapeHtml(n)}</div>`)
            .join('')}</div>`
        : '';

    registerTooltip(
      tipKey,
      `
        <div class="bg-slate-900 text-slate-100 border border-slate-700/80 rounded-xl px-3 py-2.5 shadow-xl text-xs leading-relaxed">
          <div class="font-semibold text-white">${pt.dateStr} 周${weekday}</div>
          ${detailHtml}
          ${notesHtml}
        </div>
      `
    );

    svg.push(
      `<rect
        x="${padLeft + idx * stepX}"
        y="${padTop}"
        width="${stepX}"
        height="${plotH}"
        fill="transparent"
        class="chart-hit-area hover:fill-slate-500/10 transition-colors"
        data-tip-id="${tipKey}"
        data-jump-date="${pt.dateStr}"
      />`
    );
  });

  svg.push(`</svg>`);

  return {
    svg: svg.join(''),
    comparison,
  };
}
