// Bento UI Renderer, Modals, Drag-and-Drop, Confetti & Tooltip Interactions

import {
  THEME_COLORS,
  EMOJI_PRESETS,
  CATEGORY_PRESETS,
  WEEKDAY_NAMES_SHORT,
  formatDateStr,
  parseDateStr,
  shiftDateStr,
  hexWithAlpha,
} from './constants.js';
import {
  escapeHtml,
  clearTooltipRegistry,
  getTooltipContent,
  renderHeatmapHTML,
  renderTrendChartHTML,
} from './charts.js';

/**
 * Spawn subtle celebratory confetti burst from an anchor element
 */
export function spawnConfetti(anchorEl, color = '#10B981') {
  if (!anchorEl) return;
  const rect = anchorEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const colors = [color, '#F59E0B', '#6366F1', '#10B981', '#EC4899'];

  for (let i = 0; i < 12; i++) {
    const p = document.createElement('span');
    p.className = 'confetti-particle';
    const angle = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.4;
    const dist = 26 + Math.random() * 28;
    const tx = `${(Math.cos(angle) * dist).toFixed(1)}px`;
    const ty = `${(Math.sin(angle) * dist - 8).toFixed(1)}px`;
    const rot = `${Math.round((Math.random() - 0.5) * 320)}deg`;

    p.style.left = `${cx - 3.5}px`;
    p.style.top = `${cy - 3.5}px`;
    p.style.background = colors[i % colors.length];
    p.style.setProperty('--tx', tx);
    p.style.setProperty('--ty', ty);
    p.style.setProperty('--rot', rot);

    document.body.appendChild(p);
    setTimeout(() => p.remove(), 680);
  }
}

/**
 * Show a sleek floating toast notification
 */
export function showToast(message, type = 'success') {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const icons = {
    success: '✓',
    info: 'ℹ',
    warning: '!',
    error: '✕',
  };
  const colors = {
    success: 'bg-emerald-600 text-white',
    info: 'bg-slate-800 dark:bg-slate-700 text-white',
    warning: 'bg-amber-500 text-white',
    error: 'bg-rose-600 text-white',
  };

  const el = document.createElement('div');
  el.className =
    'toast-item pointer-events-auto flex items-center gap-2.5 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-lg rounded-xl px-3.5 py-2.5 text-sm font-medium';
  el.innerHTML = `
    <span class="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${colors[type] || colors.info}">${icons[type] || '✓'}</span>
    <span>${escapeHtml(message)}</span>
  `;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    el.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 2400);
}

/**
 * Trigger file download in browser
 */
export function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Main UI Controller
 */
export class UIController {
  constructor(store) {
    this.store = store;
    this.todayStr = formatDateStr(new Date());
    this.uiState = {
      activeTab: 'checkin', // 'checkin' | 'stats'
      selectedDate: this.todayStr,
      stripEndDate: this.todayStr,
      calendarOpen: false,
      calendarMonth: this.todayStr.slice(0, 7), // YYYY-MM
      categoryFilter: 'all',
      statsHabitId: 'all',
      heatmapRange: 'quarter', // 'quarter' | 'year'
      trendChartType: 'bar', // 'bar' | 'line'
      modal: null, // { type, ... }
      importPreview: null,
      justCheckedId: null,
    };

    this.dragSourceId = null;
    this.bindGlobalListeners();
  }

  setUI(patch, rerender = true) {
    Object.assign(this.uiState, patch);
    if (rerender) this.render();
  }

  /**
   * Main full render entry point
   */
  render() {
    this.todayStr = formatDateStr(new Date());
    clearTooltipRegistry();
    this.hideTooltip();

    const app = document.getElementById('app');
    if (!app) return;

    const isDark = this.store.getTheme() === 'dark';

    // Validate selected statsHabitId still exists
    if (
      this.uiState.statsHabitId !== 'all' &&
      !this.store.getHabitById(this.uiState.statsHabitId)
    ) {
      this.uiState.statsHabitId = 'all';
    }

    // Validate categoryFilter still exists
    const categories = this.store.getCategories();
    if (
      this.uiState.categoryFilter !== 'all' &&
      !categories.includes(this.uiState.categoryFilter)
    ) {
      this.uiState.categoryFilter = 'all';
    }

    app.innerHTML = `
      ${this.renderHeader(isDark)}
      <main class="flex-1 w-full max-w-5xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-5">
        ${this.store.state.isDemo ? this.renderDemoBanner() : ''}
        ${
          this.uiState.activeTab === 'checkin'
            ? this.renderCheckinView()
            : this.renderStatsView(isDark)
        }
      </main>
      <footer class="w-full max-w-5xl mx-auto px-4 sm:px-6 py-5 text-center text-xs text-slate-400 dark:text-slate-500">
        DailyTrack · 纯本地运行 · 数据安全存储于当前浏览器 localStorage · 建议定期导出 JSON 备份
      </footer>
    `;

    this.renderModal();
    this.attachDragHandlers();

    // Clear one-shot animation marker
    if (this.uiState.justCheckedId) {
      this.uiState.justCheckedId = null;
    }
  }

  // ---- Header ----
  renderHeader(isDark) {
    const activeTab = this.uiState.activeTab;
    return `
      <header class="sticky top-0 z-40 backdrop-blur-md bg-white/85 dark:bg-[#0B0F19]/85 border-b border-slate-200/80 dark:border-slate-800/80">
        <div class="max-w-5xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <!-- Brand -->
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-900 dark:bg-indigo-500 text-white flex items-center justify-center text-base sm:text-lg shadow-sm shrink-0">
              ⚡
            </div>
            <div class="min-w-0">
              <div class="font-bold text-sm sm:text-base tracking-tight text-slate-900 dark:text-white leading-tight truncate">
                DailyTrack
              </div>
              <div class="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                多平台内容与任务打卡看板
              </div>
            </div>
          </div>

          <!-- Center Segmented Tabs (desktop) -->
          <nav class="hidden md:flex items-center bg-slate-100 dark:bg-slate-800/90 p-1 rounded-xl border border-slate-200/60 dark:border-slate-700/60" aria-label="主导航">
            <button
              type="button"
              data-action="switch-tab"
              data-tab="checkin"
              class="px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'checkin'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }"
            >
              ✅ 今日打卡
            </button>
            <button
              type="button"
              data-action="switch-tab"
              data-tab="stats"
              class="px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'stats'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }"
            >
              📊 数据统计
            </button>
          </nav>

          <!-- Right Actions -->
          <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              data-action="open-new-habit"
              class="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-xs sm:text-sm font-semibold shadow-sm transition-all active:scale-[0.98]"
            >
              <span class="text-sm leading-none">+</span>
              <span class="hidden xs:inline sm:inline">新建打卡事件</span>
              <span class="xs:hidden sm:hidden">新建</span>
            </button>

            <button
              type="button"
              data-action="open-backup"
              title="数据备份与导出 (JSON / CSV)"
              class="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-medium transition-colors"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V3" />
              </svg>
              <span class="hidden lg:inline">备份/导出</span>
            </button>

            <button
              type="button"
              data-action="toggle-theme"
              title="${isDark ? '切换浅色模式' : '切换深色模式'}"
              aria-label="切换深色模式"
              class="p-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
            >
              ${
                isDark
                  ? `<svg class="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path stroke-linecap="round" d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"/></svg>`
                  : `<svg class="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>`
              }
            </button>
          </div>
        </div>

        <!-- Mobile / Narrow Sidebar Tab Switcher -->
        <div class="md:hidden px-3.5 pb-2.5">
          <div class="grid grid-cols-2 bg-slate-100 dark:bg-slate-800/90 p-1 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
            <button
              type="button"
              data-action="switch-tab"
              data-tab="checkin"
              class="py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all ${
                activeTab === 'checkin'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }"
            >
              ✅ 今日打卡
            </button>
            <button
              type="button"
              data-action="switch-tab"
              data-tab="stats"
              class="py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all ${
                activeTab === 'stats'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }"
            >
              📊 数据统计
            </button>
          </div>
        </div>
      </header>
    `;
  }

  // ---- Demo Banner ----
  renderDemoBanner() {
    return `
      <div class="bento-card px-4 py-3 bg-gradient-to-r from-indigo-50/90 via-white to-sky-50/80 dark:from-indigo-950/40 dark:via-slate-900 dark:to-sky-950/30 border-indigo-200/70 dark:border-indigo-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
          <span class="text-base shrink-0 mt-0.5 sm:mt-0">✨</span>
          <span>
            当前为<strong>演示数据</strong>（含头条微头条、番茄短篇、闲鱼资料及历史模拟打卡），可先体验各项功能。
          </span>
        </div>
        <button
          type="button"
          data-action="clear-demo"
          class="shrink-0 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-sm transition-colors self-start sm:self-auto"
        >
          清空示例 / 开始我的记录
        </button>
      </div>
    `;
  }

  // ---- Check-in Main View ----
  renderCheckinView() {
    const selectedDate = this.uiState.selectedDate;
    const isToday = selectedDate === this.todayStr;
    const activeHabits = this.store.getActiveHabits();
    const archivedHabits = this.store.getArchivedHabits();
    const categories = this.store.getCategories();

    const filteredHabits =
      this.uiState.categoryFilter === 'all'
        ? activeHabits
        : activeHabits.filter((h) => h.category === this.uiState.categoryFilter);

    const daySummary = this.store.getDaySummary(selectedDate);
    const completionPct =
      daySummary.activeTotal > 0
        ? Math.round((daySummary.activeCompleted / daySummary.activeTotal) * 100)
        : 0;

    return `
      <!-- Date Strip & Calendar Bento Card -->
      <section class="bento-card p-4 sm:p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <button
              type="button"
              data-action="toggle-calendar"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-sm font-semibold transition-colors"
            >
              <span>📅 ${selectedDate.slice(0, 4)}年${Number(selectedDate.slice(5, 7))}月</span>
              <svg class="w-4 h-4 transition-transform ${this.uiState.calendarOpen ? 'rotate-180' : ''}" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/>
              </svg>
            </button>
            ${
              !isToday
                ? `<button type="button" data-action="jump-today" class="px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/20 dark:hover:bg-indigo-500/30 text-indigo-600 dark:text-indigo-300 text-xs font-semibold transition-colors">回到今天</button>`
                : ''
            }
          </div>

          <div class="flex items-center gap-3">
            <div class="flex items-center gap-2 text-xs sm:text-sm">
              <span class="text-slate-500 dark:text-slate-400">${isToday ? '今日进度' : '当日进度'}</span>
              <span class="font-bold text-slate-900 dark:text-white">${daySummary.activeCompleted} / ${daySummary.activeTotal}</span>
              <div class="w-16 sm:w-20 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  class="h-full rounded-full transition-all duration-300 ${completionPct === 100 && daySummary.activeTotal > 0 ? 'bg-emerald-500' : 'bg-indigo-500'}"
                  style="width:${completionPct}%"
                ></div>
              </div>
            </div>
          </div>
        </div>

        <!-- 7-Day Horizontal Strip -->
        ${this.renderSevenDayStrip()}

        <!-- Expandable Monthly Calendar -->
        ${this.uiState.calendarOpen ? this.renderMonthlyCalendar() : ''}
      </section>

      <!-- Historical Backfill Notice -->
      ${
        !isToday
          ? `
            <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 text-amber-800 dark:text-amber-200 text-xs sm:text-sm">
              <span>⏪ 正在查看历史日期 <strong>${selectedDate}（周${WEEKDAY_NAMES_SHORT[parseDateStr(selectedDate).getDay()]}）</strong> · 可直接点击卡片补卡或补充执行备注，统计数据将自动重算。</span>
              <button type="button" data-action="jump-today" class="font-semibold underline underline-offset-2 hover:opacity-80">切回今天</button>
            </div>
          `
          : ''
      }

      <!-- Category Filter & Archived Entry -->
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 max-w-full">
          <button
            type="button"
            data-action="filter-category"
            data-category="all"
            class="shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
              this.uiState.categoryFilter === 'all'
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300'
            }"
          >
            全部 (${activeHabits.length})
          </button>
          ${categories
            .map((cat) => {
              const count = activeHabits.filter((h) => h.category === cat).length;
              const active = this.uiState.categoryFilter === cat;
              return `
                <button
                  type="button"
                  data-action="filter-category"
                  data-category="${escapeHtml(cat)}"
                  class="shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                  }"
                >
                  ${escapeHtml(cat)} (${count})
                </button>
              `;
            })
            .join('')}
        </div>

        ${
          archivedHabits.length > 0
            ? `
              <button
                type="button"
                data-action="open-archived"
                class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <span>📦 已归档事件 (${archivedHabits.length})</span>
              </button>
            `
            : ''
        }
      </div>

      <!-- Habit Cards Grid -->
      ${
        filteredHabits.length === 0
          ? this.renderEmptyHabitsState(activeHabits.length === 0)
          : `
            <section class="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4" id="habit-grid">
              ${filteredHabits
                .map((habit, idx) =>
                  this.renderHabitCard(habit, selectedDate, idx, filteredHabits.length)
                )
                .join('')}
            </section>
          `
      }
    `;
  }

  // ---- 7-Day Date Strip ----
  renderSevenDayStrip() {
    const endStr = this.uiState.stripEndDate;
    const canGoNext = endStr < this.todayStr;
    const days = [];
    for (let i = 6; i >= 0; i--) {
      days.push(shiftDateStr(endStr, -i));
    }

    return `
      <div class="flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          data-action="shift-strip"
          data-delta="-7"
          title="前一周"
          class="p-1.5 sm:p-2 rounded-xl border border-slate-200 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-colors shrink-0"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg>
        </button>

        <div class="grid grid-cols-7 gap-1 sm:gap-2 flex-1 min-w-0">
          ${days
            .map((dateStr) => {
              const dt = parseDateStr(dateStr);
              const dow = WEEKDAY_NAMES_SHORT[dt.getDay()];
              const dayNum = dt.getDate();
              const isToday = dateStr === this.todayStr;
              const isSelected = dateStr === this.uiState.selectedDate;
              const isFuture = dateStr > this.todayStr;
              const summary = this.store.getDaySummary(dateStr);

              const dots = summary.completedHabits
                .slice(0, 5)
                .map(
                  ({ habit }) =>
                    `<span class="w-1.5 h-1.5 rounded-full" style="background:${habit.color}"></span>`
                )
                .join('');

              return `
                <button
                  type="button"
                  data-action="select-date"
                  data-date="${dateStr}"
                  ${isFuture ? 'disabled' : ''}
                  class="group relative flex flex-col items-center justify-center py-2 sm:py-2.5 px-1 rounded-xl border transition-all ${
                    isSelected
                      ? 'bg-slate-900 dark:bg-indigo-500 text-white border-slate-900 dark:border-indigo-400 shadow-sm'
                      : isToday
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-200 border-indigo-200 dark:border-indigo-700/70 hover:bg-indigo-100/70'
                        : isFuture
                          ? 'opacity-40 cursor-not-allowed border-transparent text-slate-400'
                          : 'bg-slate-50/70 dark:bg-slate-800/50 border-transparent hover:border-slate-200 dark:hover:border-slate-700 text-slate-700 dark:text-slate-200'
                  }"
                >
                  <span class="text-[10px] sm:text-[11px] font-medium ${isSelected ? 'text-white/80' : 'text-slate-400 dark:text-slate-400'}">
                    ${isToday ? '今天' : `周${dow}`}
                  </span>
                  <span class="text-sm sm:text-base font-bold mt-0.5 leading-tight">${dayNum}</span>
                  <div class="flex items-center justify-center gap-0.5 mt-1.5 h-1.5">
                    ${dots || `<span class="w-1 h-1 rounded-full ${isSelected ? 'bg-white/25' : 'bg-slate-200 dark:bg-slate-700'}"></span>`}
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>

        <button
          type="button"
          data-action="shift-strip"
          data-delta="7"
          title="后一周"
          ${!canGoNext ? 'disabled' : ''}
          class="p-1.5 sm:p-2 rounded-xl border border-slate-200 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 transition-colors shrink-0 ${
            canGoNext
              ? 'hover:bg-slate-100 dark:hover:bg-slate-800'
              : 'opacity-35 cursor-not-allowed'
          }"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
        </button>
      </div>
    `;
  }

  // ---- Monthly Calendar ----
  renderMonthlyCalendar() {
    const [year, month] = this.uiState.calendarMonth.split('-').map(Number);
    const firstDay = new Date(year, month - 1, 1, 12);
    const daysInMonth = new Date(year, month, 0).getDate();
    // Monday-first offset (0=Mon .. 6=Sun)
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push(`<div class="h-12 sm:h-14"></div>`);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const isToday = dateStr === this.todayStr;
      const isSelected = dateStr === this.uiState.selectedDate;
      const isFuture = dateStr > this.todayStr;
      const summary = this.store.getDaySummary(dateStr);

      const completedDots = summary.completedHabits
        .slice(0, 6)
        .map(
          ({ habit }) =>
            `<span class="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full" style="background:${habit.color}" title="${escapeHtml(habit.name)} 已完成"></span>`
        )
        .join('');

      const partialDots = summary.partialHabits
        .slice(0, Math.max(0, 6 - summary.completedHabits.length))
        .map(
          ({ habit }) =>
            `<span class="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full border" style="border-color:${habit.color};background:${hexWithAlpha(habit.color, 0.25)}" title="${escapeHtml(habit.name)} 进行中"></span>`
        )
        .join('');

      cells.push(`
        <button
          type="button"
          data-action="select-date"
          data-date="${dateStr}"
          ${isFuture ? 'disabled' : ''}
          class="h-12 sm:h-14 rounded-xl border flex flex-col items-center justify-between py-1.5 px-1 transition-all ${
            isSelected
              ? 'bg-slate-900 dark:bg-indigo-500 text-white border-slate-900 dark:border-indigo-400 shadow-sm'
              : isToday
                ? 'bg-indigo-50/80 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-200 border-indigo-300 dark:border-indigo-700'
                : isFuture
                  ? 'opacity-35 cursor-not-allowed border-transparent text-slate-400'
                  : 'bg-white dark:bg-slate-900/70 border-slate-100 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-200'
          }"
        >
          <span class="text-xs font-semibold leading-none">${day}</span>
          <div class="flex flex-wrap items-center justify-center gap-0.5 max-w-full">
            ${completedDots}${partialDots}
          </div>
        </button>
      `);
    }

    const activeHabits = this.store.getActiveHabits();
    const currentMonthPrefix = this.todayStr.slice(0, 7);

    return `
      <div class="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
        <div class="flex items-center justify-between">
          <div class="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
            月度打卡日历 · ${year}年${month}月
          </div>
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              data-action="shift-month"
              data-delta="-1"
              class="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
            >
              ‹ 上月
            </button>
            <button
              type="button"
              data-action="shift-month"
              data-delta="0"
              class="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
            >
              本月
            </button>
            <button
              type="button"
              data-action="shift-month"
              data-delta="1"
              ${this.uiState.calendarMonth >= currentMonthPrefix ? 'disabled' : ''}
              class="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium ${
                this.uiState.calendarMonth >= currentMonthPrefix
                  ? 'opacity-40 cursor-not-allowed'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }"
            >
              下月 ›
            </button>
          </div>
        </div>

        <div class="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-400">
          <div>一</div><div>二</div><div>三</div><div>四</div><div>五</div><div>六</div><div>日</div>
        </div>

        <div class="grid grid-cols-7 gap-1 sm:gap-1.5">
          ${cells.join('')}
        </div>

        ${
          activeHabits.length > 0
            ? `
              <div class="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                <span class="font-medium">圆点图例：</span>
                ${activeHabits
                  .map(
                    (h) => `
                      <span class="inline-flex items-center gap-1">
                        <span class="w-2 h-2 rounded-full" style="background:${h.color}"></span>
                        <span>${escapeHtml(h.icon)} ${escapeHtml(h.name)}</span>
                      </span>
                    `
                  )
                  .join('')}
              </div>
            `
            : ''
        }
      </div>
    `;
  }

  // ---- Individual Habit Bento Card ----
  renderHabitCard(habit, dateStr, index, totalCount) {
    const rec = this.store.getRecord(dateStr, habit.id);
    const streak = this.store.getCurrentStreak(habit.id, this.todayStr);
    const isCompleted = rec.completed;
    const isJustChecked = this.uiState.justCheckedId === habit.id;
    const isFiltered = this.uiState.categoryFilter !== 'all';

    const progressPct =
      habit.mode === 'count'
        ? Math.min(100, Math.round((rec.count / habit.dailyTarget) * 100))
        : isCompleted
          ? 100
          : 0;

    return `
      <article
        class="habit-card bento-card bento-card-interactive relative overflow-hidden p-4 sm:p-5 flex flex-col justify-between gap-4 ${
          isCompleted ? 'ring-1 ring-inset' : ''
        }"
        style="${isCompleted ? `--tw-ring-color:${hexWithAlpha(habit.color, 0.32)};` : ''}"
        draggable="${!isFiltered ? 'true' : 'false'}"
        data-habit-id="${habit.id}"
      >
        <!-- Subtle top color accent bar -->
        <div
          class="absolute top-0 left-0 right-0 h-1 transition-opacity ${isCompleted ? 'opacity-100' : 'opacity-45'}"
          style="background:${habit.color}"
        ></div>

        <!-- Card Header -->
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-start gap-3 min-w-0">
            <div
              class="w-11 h-11 rounded-2xl flex items-center justify-center text-2xl shrink-0 border border-black/5 dark:border-white/5"
              style="background:${hexWithAlpha(habit.color, 0.14)}"
            >
              ${escapeHtml(habit.icon)}
            </div>
            <div class="min-w-0">
              <h3 class="font-semibold text-sm sm:text-base text-slate-900 dark:text-white leading-snug break-words">
                ${escapeHtml(habit.name)}
              </h3>
              ${
                habit.description
                  ? `<p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug break-words">${escapeHtml(habit.description)}</p>`
                  : ''
              }
              <div class="flex flex-wrap items-center gap-1.5 mt-1">
                ${
                  habit.category
                    ? `<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${escapeHtml(habit.category)}</span>`
                    : ''
                }
                <span
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                    streak > 0
                      ? 'bg-orange-50 dark:bg-orange-500/15 text-orange-600 dark:text-orange-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                  }"
                  title="当前连续达标天数"
                >
                  🔥 连续 ${streak} 天
                </span>
              </div>
            </div>
          </div>

          <!-- Card Quick Management Controls -->
          <div class="flex items-center gap-0.5 shrink-0">
            ${
              !isFiltered && totalCount > 1
                ? `
                  <span
                    class="hidden sm:inline-flex p-1 text-slate-300 dark:text-slate-600 cursor-grab active:cursor-grabbing"
                    title="拖拽卡片调整顺序"
                  >⋮⋮</span>
                  <button
                    type="button"
                    data-action="move-habit"
                    data-id="${habit.id}"
                    data-dir="up"
                    ${index === 0 ? 'disabled' : ''}
                    title="上移"
                    class="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-25 disabled:cursor-not-allowed text-xs"
                  >↑</button>
                  <button
                    type="button"
                    data-action="move-habit"
                    data-id="${habit.id}"
                    data-dir="down"
                    ${index === totalCount - 1 ? 'disabled' : ''}
                    title="下移"
                    class="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-25 disabled:cursor-not-allowed text-xs"
                  >↓</button>
                `
                : ''
            }
            <button
              type="button"
              data-action="edit-habit"
              data-id="${habit.id}"
              title="编辑事件"
              class="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536M9 11l6-6 3 3-6 6H9v-3zM5 19h14"/></svg>
            </button>
            <button
              type="button"
              data-action="archive-habit"
              data-id="${habit.id}"
              title="归档事件（保留历史统计数据）"
              class="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M20 7l-1 12a2 2 0 01-2 2H7a2 2 0 01-2-2L4 7m16 0H4m16 0l-1-3H5L4 7m6 4h4"/></svg>
            </button>
            <button
              type="button"
              data-action="confirm-delete-habit"
              data-id="${habit.id}"
              title="删除事件"
              class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3m-7 0h8"/></svg>
            </button>
          </div>
        </div>

        <!-- Check-in Control Area -->
        <div class="space-y-2.5">
          ${
            habit.mode === 'boolean'
              ? `
                <button
                  type="button"
                  data-action="toggle-boolean"
                  data-id="${habit.id}"
                  style="${
                    isCompleted
                      ? `background:${habit.color};border-color:${habit.color};--burst-color:${hexWithAlpha(habit.color, 0.45)};`
                      : `--burst-color:${hexWithAlpha(habit.color, 0.35)};`
                  }"
                  class="w-full py-2.5 px-4 rounded-xl border font-semibold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] ${
                    isJustChecked ? 'animate-check-pop' : ''
                  } ${
                    isCompleted
                      ? 'text-white shadow-sm hover:opacity-95'
                      : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }"
                >
                  <span class="w-5 h-5 rounded-full flex items-center justify-center text-xs ${
                    isCompleted
                      ? 'bg-white/25 text-white'
                      : 'border-2 border-slate-300 dark:border-slate-600'
                  }">${isCompleted ? '✓' : ''}</span>
                  <span>${isCompleted ? (dateStr === this.todayStr ? '今日已完成（点击取消）' : '当日已完成（点击取消）') : '一键打卡完成'}</span>
                </button>
              `
              : `
                <div class="space-y-2">
                  <div class="flex items-center justify-between text-xs">
                    <span class="text-slate-500 dark:text-slate-400">
                      当日计数进度 · <strong class="text-slate-900 dark:text-white">${rec.count} / ${habit.dailyTarget}</strong>
                    </span>
                    <span class="font-semibold" style="color:${isCompleted ? habit.color : ''}">
                      ${isCompleted ? '✓ 已达标' : `还差 ${Math.max(0, habit.dailyTarget - rec.count)} 次`}
                    </span>
                  </div>
                  <div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      class="h-full rounded-full transition-all duration-300"
                      style="width:${progressPct}%;background:${habit.color}"
                    ></div>
                  </div>
                  <div class="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      data-action="adjust-count"
                      data-id="${habit.id}"
                      data-delta="-1"
                      ${rec.count <= 0 ? 'disabled' : ''}
                      class="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-base disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                      title="减少 1 次"
                    >−</button>

                    <button
                      type="button"
                      data-action="adjust-count"
                      data-id="${habit.id}"
                      data-delta="1"
                      style="background:${habit.color};--burst-color:${hexWithAlpha(habit.color, 0.45)};"
                      class="flex-1 h-10 rounded-xl text-white font-semibold text-sm shadow-sm hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 ${
                        isJustChecked ? 'animate-check-pop' : ''
                      }"
                    >
                      <span>+1 打卡</span>
                      <span class="text-xs opacity-85">(${rec.count}/${habit.dailyTarget})</span>
                    </button>

                    <button
                      type="button"
                      data-action="quick-complete-count"
                      data-id="${habit.id}"
                      title="${isCompleted ? '重置为 0' : '一键达标'}"
                      class="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors shrink-0"
                    >
                      ${isCompleted ? '重置' : '一键达标'}
                    </button>
                  </div>
                </div>
              `
          }
        </div>

        <!-- Note Preview & Quick Entry -->
        <div class="pt-2.5 border-t border-slate-100 dark:border-slate-800/90 flex items-center justify-between gap-2">
          <button
            type="button"
            data-action="open-note"
            data-id="${habit.id}"
            class="flex-1 min-w-0 text-left group flex items-center gap-1.5 text-xs ${
              rec.note
                ? 'text-slate-600 dark:text-slate-300'
                : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
            }"
          >
            <span class="shrink-0">📝</span>
            <span class="truncate">
              ${rec.note ? escapeHtml(rec.note) : '点击添加当日执行备注（标题/章节/上架内容）...'}
            </span>
          </button>
          <button
            type="button"
            data-action="open-note"
            data-id="${habit.id}"
            class="shrink-0 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            ${rec.note ? '编辑备注' : '备注'}
          </button>
        </div>
      </article>
    `;
  }

  renderEmptyHabitsState(noHabitsAtAll) {
    return `
      <div class="bento-card p-8 sm:p-12 text-center space-y-4">
        <div class="w-14 h-14 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-3xl">
          ${noHabitsAtAll ? '🎯' : '🔍'}
        </div>
        <div class="space-y-1">
          <h3 class="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            ${noHabitsAtAll ? '还没有任何打卡事件' : '当前分类下暂无活跃事件'}
          </h3>
          <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            ${
              noHabitsAtAll
                ? '点击下方按钮创建你的第一个自定义打卡事件，支持自媒体发布、副业任务与习惯追踪。'
                : '你可以切换到「全部」分类，或为当前分类添加新的打卡事件。'
            }
          </p>
        </div>
        <div class="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            data-action="open-new-habit"
            class="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-sm font-semibold shadow-sm transition-colors"
          >
            + 新建打卡事件
          </button>
          ${
            noHabitsAtAll
              ? `
                <button
                  type="button"
                  data-action="restore-demo"
                  class="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-sm font-medium transition-colors"
                >
                  加载示例数据体验
                </button>
              `
              : `
                <button
                  type="button"
                  data-action="filter-category"
                  data-category="all"
                  class="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-sm font-medium transition-colors"
                >
                  查看全部事件
                </button>
              `
          }
        </div>
      </div>
    `;
  }

  // ---- Statistics Dashboard View ----
  renderStatsView(isDark) {
    const allHabits = this.store.getAllHabits();
    const selectedId = this.uiState.statsHabitId;
    const selectedHabit = selectedId === 'all' ? null : this.store.getHabitById(selectedId);
    const accentColor = selectedHabit ? selectedHabit.color : '#10B981';

    const stats = this.store.getStatsSummary(selectedId, this.todayStr);
    const heatmap = renderHeatmapHTML({
      store: this.store,
      habitId: selectedId,
      range: this.uiState.heatmapRange,
      isDark,
      todayStr: this.todayStr,
    });
    const trend = renderTrendChartHTML({
      store: this.store,
      habitId: selectedId,
      chartType: this.uiState.trendChartType,
      isDark,
      todayStr: this.todayStr,
    });

    const sortedComparison = [...trend.comparison].sort(
      (a, b) => b.completedDays - a.completedDays || b.totalActions - a.totalActions
    );

    return `
      <!-- Event Filter Bar -->
      <section class="bento-card p-3.5 sm:p-4">
        <div class="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            data-action="select-stats-habit"
            data-id="all"
            class="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all ${
              selectedId === 'all'
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white shadow-sm'
                : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-transparent hover:border-slate-200 dark:hover:border-slate-700'
            }"
          >
            <span>📊</span>
            <span>全部汇总</span>
          </button>

          ${allHabits
            .map((h) => {
              const active = selectedId === h.id;
              return `
                <button
                  type="button"
                  data-action="select-stats-habit"
                  data-id="${h.id}"
                  style="${active ? `background:${h.color};border-color:${h.color};` : ''}"
                  class="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-medium border transition-all ${
                    active
                      ? 'text-white shadow-sm font-semibold'
                      : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-transparent hover:border-slate-200 dark:hover:border-slate-700'
                  }"
                >
                  <span class="w-2 h-2 rounded-full ${active ? 'bg-white' : ''}" style="${active ? '' : `background:${h.color}`}"></span>
                  <span>${escapeHtml(h.icon)} ${escapeHtml(h.name)}</span>
                  ${h.archived ? `<span class="text-[10px] opacity-75">(已归档)</span>` : ''}
                </button>
              `;
            })
            .join('')}
        </div>
      </section>

      <!-- 4 Core KPI Metric Cards -->
      <section class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div class="bento-card p-4 sm:p-5">
          <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>当前连续天数</span>
            <span class="text-base">🔥</span>
          </div>
          <div class="mt-2 flex items-baseline gap-1">
            <span class="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">${stats.currentStreak}</span>
            <span class="text-xs font-medium text-slate-400">天</span>
          </div>
          <div class="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">
            ${stats.currentStreak > 0 ? '保持势头，别断更！' : '今天打卡即可开启连续记录'}
          </div>
        </div>

        <div class="bento-card p-4 sm:p-5">
          <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>历史最长连续</span>
            <span class="text-base">🏆</span>
          </div>
          <div class="mt-2 flex items-baseline gap-1">
            <span class="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">${stats.bestStreak}</span>
            <span class="text-xs font-medium text-slate-400">天</span>
          </div>
          <div class="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">
            ${stats.currentStreak >= stats.bestStreak && stats.bestStreak > 0 ? '🎉 正在刷新个人最佳！' : '个人历史最高纪录'}
          </div>
        </div>

        <div class="bento-card p-4 sm:p-5">
          <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>本月 / 累计完成</span>
            <span class="text-base">✅</span>
          </div>
          <div class="mt-2 flex items-baseline gap-1.5">
            <span class="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">${stats.monthTotalCount}</span>
            <span class="text-xs font-medium text-slate-400">/ 累计 ${stats.totalCount} 次</span>
          </div>
          <div class="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">
            本月达标 ${stats.monthCompletedDays} 天 · 累计 ${stats.totalCompletedDays} 天
          </div>
        </div>

        <div class="bento-card p-4 sm:p-5">
          <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>本月打卡率</span>
            <span class="text-base">📈</span>
          </div>
          <div class="mt-2 flex items-baseline gap-1">
            <span class="text-2xl sm:text-3xl font-extrabold tracking-tight" style="color:${accentColor}">${stats.monthRate}%</span>
          </div>
          <div class="mt-2 w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div class="h-full rounded-full transition-all duration-300" style="width:${stats.monthRate}%;background:${accentColor}"></div>
          </div>
          <div class="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
            本月已过 ${stats.elapsedMonthDays} 天
          </div>
        </div>
      </section>

      <!-- Contribution Heatmap Bento Card -->
      <section class="bento-card p-4 sm:p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span class="inline-block w-2.5 h-2.5 rounded-full" style="background:${accentColor}"></span>
              <span>${selectedHabit ? `${escapeHtml(selectedHabit.icon)} ${escapeHtml(selectedHabit.name)} · 打卡热力图` : '全部事件 · 打卡热力图'}</span>
            </h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              悬停格子查看当日完成次数与备注，点击格子直接跳转至当天
            </p>
          </div>

          <div class="flex items-center gap-3">
            <div class="inline-flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-xs font-medium">
              <button
                type="button"
                data-action="set-heatmap-range"
                data-range="quarter"
                class="px-2.5 py-1 rounded-md transition-colors ${
                  this.uiState.heatmapRange === 'quarter'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }"
              >近一季度</button>
              <button
                type="button"
                data-action="set-heatmap-range"
                data-range="year"
                class="px-2.5 py-1 rounded-md transition-colors ${
                  this.uiState.heatmapRange === 'year'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }"
              >近一年</button>
            </div>
          </div>
        </div>

        <div class="overflow-x-auto custom-scrollbar pb-1">
          ${heatmap.svg}
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span class="text-[11px] text-slate-400 dark:text-slate-500">
            颜色深浅代表当日完成频次 · 边框标出今日
          </span>
          ${heatmap.legendHtml}
        </div>
      </section>

      <!-- 30-Day Trend Chart & Platform Consistency Comparison -->
      <section class="bento-card p-4 sm:p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              近 30 天执行趋势${selectedHabit ? ` · ${escapeHtml(selectedHabit.name)}` : '（多平台对比）'}
            </h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              ${selectedHabit ? '每日完成次数趋势，悬停查看当日详情与备注' : '直观对比近 30 天各平台发布频次与活跃度'}
            </p>
          </div>

          <div class="inline-flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-xs font-medium">
            <button
              type="button"
              data-action="set-chart-type"
              data-type="bar"
              class="px-2.5 py-1 rounded-md transition-colors ${
                this.uiState.trendChartType === 'bar'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }"
            >柱状图</button>
            <button
              type="button"
              data-action="set-chart-type"
              data-type="line"
              class="px-2.5 py-1 rounded-md transition-colors ${
                this.uiState.trendChartType === 'line'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }"
            >折线图</button>
          </div>
        </div>

        <div class="w-full overflow-x-auto custom-scrollbar">
          <div class="min-w-[460px]">
            ${trend.svg}
          </div>
        </div>

        ${
          sortedComparison.length > 0
            ? `
              <div class="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div class="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  各事件近 30 天勤奋度与断更状态
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  ${sortedComparison
                    .map((item) => {
                      const gapBadge =
                        item.gapDays === null
                          ? `<span class="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">近30天未达标</span>`
                          : item.gapDays === 0
                            ? `<span class="text-[11px] px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-medium">今日已达标</span>`
                            : item.gapDays === 1
                              ? `<span class="text-[11px] px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 font-medium">今日待打卡</span>`
                              : `<span class="text-[11px] px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 font-medium">已断更 ${item.gapDays} 天</span>`;

                      return `
                        <button
                          type="button"
                          data-action="select-stats-habit"
                          data-id="${item.habit.id}"
                          class="text-left p-3 rounded-xl border transition-all ${
                            selectedId === item.habit.id
                              ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-slate-800/70'
                              : 'border-slate-100 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50'
                          }"
                        >
                          <div class="flex items-center justify-between gap-2">
                            <span class="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                              ${escapeHtml(item.habit.icon)} ${escapeHtml(item.habit.name)}
                            </span>
                            ${gapBadge}
                          </div>
                          <div class="mt-2 w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                            <div class="h-full rounded-full" style="width:${item.rate}%;background:${item.habit.color}"></div>
                          </div>
                          <div class="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span>达标 ${item.completedDays}/30 天 (${item.rate}%)</span>
                            <span>累计 ${item.totalActions} 次 · 🔥${item.currentStreak}天</span>
                          </div>
                        </button>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            `
            : ''
        }
      </section>
    `;
  }

  // ---- Modals ----
  renderModal() {
    const root = document.getElementById('modal-root');
    if (!root) return;
    const modal = this.uiState.modal;
    if (!modal) {
      root.innerHTML = '';
      return;
    }

    let innerHtml = '';
    if (modal.type === 'habit-form') {
      innerHtml = this.renderHabitFormModal(modal.habitId || null);
    } else if (modal.type === 'note') {
      innerHtml = this.renderNoteModal(modal.habitId, modal.dateStr);
    } else if (modal.type === 'archived') {
      innerHtml = this.renderArchivedModal();
    } else if (modal.type === 'backup') {
      innerHtml = this.renderBackupModal();
    } else if (modal.type === 'confirm') {
      innerHtml = this.renderConfirmModal(modal);
    }

    root.innerHTML = `
      <div
        class="modal-backdrop fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-3.5 sm:p-5 overflow-y-auto"
        data-action="modal-backdrop"
      >
        <div
          class="modal-panel w-full ${modal.type === 'backup' || modal.type === 'habit-form' ? 'max-w-lg' : 'max-w-md'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-auto"
          role="dialog"
          aria-modal="true"
        >
          ${innerHtml}
        </div>
      </div>
    `;

    // Auto-focus first input/textarea inside modal
    requestAnimationFrame(() => {
      const autofocusEl = root.querySelector('[data-autofocus]');
      if (autofocusEl) autofocusEl.focus();
    });
  }

  renderHabitFormModal(habitId) {
    const existing = habitId ? this.store.getHabitById(habitId) : null;
    const draft = this.uiState.modal.draft || {
      name: existing?.name || '',
      category: existing?.category || '',
      description: existing?.description || '',
      icon: existing?.icon || '📰',
      color: existing?.color || THEME_COLORS[0].hex,
      mode: existing?.mode || 'boolean',
      dailyTarget: existing?.dailyTarget || 2,
    };

    return `
      <form id="habit-form" data-habit-id="${habitId || ''}">
        <div class="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h3 class="font-bold text-base text-slate-900 dark:text-white">
            ${existing ? '编辑打卡事件' : '新建自定义打卡事件'}
          </h3>
          <button type="button" data-action="close-modal" class="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">✕</button>
        </div>

        <div class="p-5 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">
          <!-- Live Preview Pill -->
          <div class="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
            <div
              id="preview-icon-box"
              class="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0"
              style="background:${hexWithAlpha(draft.color, 0.16)}"
            >${escapeHtml(draft.icon)}</div>
            <div class="min-w-0 flex-1">
              <div id="preview-name" class="font-semibold text-sm text-slate-900 dark:text-white truncate">
                ${escapeHtml(draft.name || '事件名称预览')}
              </div>
              <div class="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500">
                <span id="preview-cat">${escapeHtml(draft.category || '未分类')}</span>
                <span>·</span>
                <span id="preview-mode">${draft.mode === 'count' ? `多次计数（每日目标 ${draft.dailyTarget} 次）` : '单次完成型'}</span>
              </div>
            </div>
            <span id="preview-dot" class="w-3 h-3 rounded-full shrink-0" style="background:${draft.color}"></span>
          </div>

          <!-- Name -->
          <div>
            <label class="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              事件名称 <span class="text-rose-500">*</span>
            </label>
            <input
              type="text"
              name="name"
              required
              maxlength="40"
              data-autofocus
              value="${escapeHtml(draft.name)}"
              placeholder="例如：今日头条微头条已发布、番茄短篇日更..."
              class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
            />
          </div>

          <!-- Description -->
          <div>
            <label class="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              固定说明 / 要求 <span class="text-slate-400 font-normal">（可选，常驻展示在卡片标题下方）</span>
            </label>
            <input
              type="text"
              name="description"
              maxlength="80"
              value="${escapeHtml(draft.description)}"
              placeholder="例如：番茄短故事：2w字以内、上架虚拟资产/PPT/三视图等"
              class="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
            />
          </div>

          <!-- Category -->
          <div>
            <label class="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              分类标签 <span class="text-slate-400 font-normal">（可选，用于筛选）</span>
            </label>
            <input
              type="text"
              name="category"
              maxlength="20"
              value="${escapeHtml(draft.category)}"
              placeholder="输入或点选下方常用分类"
              class="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
            />
            <div class="flex flex-wrap gap-1.5 mt-2">
              ${CATEGORY_PRESETS.map(
                (cat) => `
                  <button
                    type="button"
                    data-action="pick-category"
                    data-value="${escapeHtml(cat)}"
                    class="px-2.5 py-1 rounded-lg text-xs bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
                  >${escapeHtml(cat)}</button>
                `
              ).join('')}
            </div>
          </div>

          <!-- Icon Picker -->
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label class="text-xs font-semibold text-slate-700 dark:text-slate-200">
                选择图标 <span class="text-rose-500">*</span>
              </label>
              <input
                type="text"
                name="icon"
                maxlength="4"
                value="${escapeHtml(draft.icon)}"
                aria-label="自定义 Emoji"
                class="w-16 text-center px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                title="也可以直接粘贴任意 Emoji"
              />
            </div>
            <div class="grid grid-cols-10 gap-1.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800">
              ${EMOJI_PRESETS.map(
                (em) => `
                  <button
                    type="button"
                    data-action="pick-emoji"
                    data-value="${em}"
                    class="h-8 rounded-lg flex items-center justify-center text-lg hover:bg-white dark:hover:bg-slate-700 transition-all ${
                      draft.icon === em ? 'bg-white dark:bg-slate-700 ring-2 ring-indigo-500 shadow-sm' : ''
                    }"
                  >${em}</button>
                `
              ).join('')}
            </div>
          </div>

          <!-- Theme Color -->
          <div>
            <label class="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              主题色 <span class="text-rose-500">*</span>
            </label>
            <input type="hidden" name="color" value="${escapeHtml(draft.color)}" />
            <div class="grid grid-cols-5 sm:grid-cols-10 gap-2">
              ${THEME_COLORS.map(
                (c) => `
                  <button
                    type="button"
                    data-action="pick-color"
                    data-value="${c.hex}"
                    title="${c.name}"
                    class="h-8 rounded-xl flex items-center justify-center transition-transform hover:scale-105 ${
                      draft.color.toLowerCase() === c.hex.toLowerCase()
                        ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900 scale-105'
                        : ''
                    }"
                    style="background:${c.hex}"
                  >
                    ${
                      draft.color.toLowerCase() === c.hex.toLowerCase()
                        ? '<span class="text-white text-xs font-bold">✓</span>'
                        : ''
                    }
                  </button>
                `
              ).join('')}
            </div>
          </div>

          <!-- Check-in Mode -->
          <div>
            <label class="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              打卡模式
            </label>
            <input type="hidden" name="mode" value="${draft.mode}" />
            <div class="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-action="pick-mode"
                data-value="boolean"
                class="p-3 rounded-xl border text-left transition-all ${
                  draft.mode === 'boolean'
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15 ring-1 ring-indigo-500'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }"
              >
                <div class="text-xs font-bold text-slate-900 dark:text-white">✓ 单次完成型</div>
                <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">一键标记今日已完成</div>
              </button>
              <button
                type="button"
                data-action="pick-mode"
                data-value="count"
                class="p-3 rounded-xl border text-left transition-all ${
                  draft.mode === 'count'
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15 ring-1 ring-indigo-500'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }"
              >
                <div class="text-xs font-bold text-slate-900 dark:text-white">➕ 多次计数型</div>
                <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">每次 +1，适合多条发布</div>
              </button>
            </div>

            <div id="daily-target-row" class="mt-3 ${draft.mode === 'count' ? '' : 'hidden'}">
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                每日达标目标次数
              </label>
              <div class="flex items-center gap-2">
                <input
                  type="number"
                  name="dailyTarget"
                  min="1"
                  max="99"
                  value="${draft.dailyTarget}"
                  class="w-24 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-semibold text-slate-900 dark:text-white"
                />
                <span class="text-xs text-slate-500">次 / 天（达标后仍可继续 +1 记录超额完成）</span>
              </div>
            </div>
          </div>
        </div>

        <div class="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/60 dark:bg-slate-900">
          <button
            type="button"
            data-action="close-modal"
            class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            取消
          </button>
          <button
            type="submit"
            class="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-xs sm:text-sm font-semibold shadow-sm"
          >
            ${existing ? '保存修改' : '确认创建'}
          </button>
        </div>
      </form>
    `;
  }

  renderNoteModal(habitId, dateStr) {
    const habit = this.store.getHabitById(habitId);
    if (!habit) return '';
    const rec = this.store.getRecord(dateStr, habitId);

    return `
      <form id="note-form" data-habit-id="${habitId}" data-date="${dateStr}">
        <div class="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-xl">${escapeHtml(habit.icon)}</span>
            <div class="min-w-0">
              <h3 class="font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">${escapeHtml(habit.name)}</h3>
              <p class="text-[11px] text-slate-500">${dateStr} 执行详情备注</p>
            </div>
          </div>
          <button type="button" data-action="close-modal" class="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">✕</button>
        </div>

        <div class="p-5 space-y-3">
          <textarea
            name="note"
            rows="4"
            maxlength="300"
            data-autofocus
            placeholder="例如：爆款微头条标题、番茄短篇更新章节及字数、闲鱼上架的具体资料名称..."
            class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 resize-none"
          >${escapeHtml(rec.note || '')}</textarea>
          <div class="flex items-center justify-between text-[11px] text-slate-400">
            <span>备注会同步显示在卡片、热力图悬停浮窗与 CSV 导出表格中</span>
            <span>最多 300 字</span>
          </div>
        </div>

        <div class="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/60 dark:bg-slate-900">
          ${
            rec.note
              ? `<button type="button" data-action="clear-note" data-id="${habitId}" data-date="${dateStr}" class="text-xs font-medium text-rose-600 hover:underline">清空备注</button>`
              : '<span></span>'
          }
          <div class="flex items-center gap-2">
            <button
              type="button"
              data-action="close-modal"
              class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >取消</button>
            <button
              type="submit"
              class="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-xs sm:text-sm font-semibold shadow-sm"
            >保存备注</button>
          </div>
        </div>
      </form>
    `;
  }

  renderArchivedModal() {
    const archived = this.store.getArchivedHabits();
    return `
      <div>
        <div class="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h3 class="font-bold text-base text-slate-900 dark:text-white">📦 已归档事件 (${archived.length})</h3>
          <button type="button" data-action="close-modal" class="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">✕</button>
        </div>

        <div class="p-5 space-y-2.5 max-h-[65vh] overflow-y-auto custom-scrollbar">
          ${
            archived.length === 0
              ? `<p class="text-sm text-slate-500 text-center py-6">当前没有已归档的事件</p>`
              : archived
                  .map((h) => {
                    const stats = this.store.getStatsSummary(h.id, this.todayStr);
                    return `
                      <div class="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
                        <div class="flex items-center gap-2.5 min-w-0">
                          <span class="text-xl">${escapeHtml(h.icon)}</span>
                          <div class="min-w-0">
                            <div class="text-sm font-semibold text-slate-900 dark:text-white truncate">${escapeHtml(h.name)}</div>
                            <div class="text-[11px] text-slate-500">历史累计 ${stats.totalCount} 次 · 最高连续 ${stats.bestStreak} 天</div>
                          </div>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            data-action="unarchive-habit"
                            data-id="${h.id}"
                            class="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 text-xs font-semibold"
                          >恢复</button>
                          <button
                            type="button"
                            data-action="confirm-delete-habit"
                            data-id="${h.id}"
                            class="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 text-xs font-semibold"
                          >删除</button>
                        </div>
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>

        <div class="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
          <button type="button" data-action="close-modal" class="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs sm:text-sm font-medium">关闭</button>
        </div>
      </div>
    `;
  }

  renderBackupModal() {
    const preview = this.uiState.importPreview;
    const habitCount = this.store.state.habits.length;
    const recordDays = Object.keys(this.store.state.records).length;

    return `
      <div>
        <div class="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 class="font-bold text-base text-slate-900 dark:text-white">数据备份与导出</h3>
            <p class="text-xs text-slate-500 mt-0.5">当前共有 ${habitCount} 个事件、${recordDays} 天的历史打卡记录</p>
          </div>
          <button type="button" data-action="close-modal" class="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">✕</button>
        </div>

        <div class="p-5 space-y-3.5">
          <!-- JSON Export -->
          <div class="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-3">
            <div>
              <div class="text-sm font-semibold text-slate-900 dark:text-white">📦 导出 JSON 完整备份</div>
              <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">包含所有自定义事件配置与全部历史打卡及备注，可随时跨设备恢复</div>
            </div>
            <button
              type="button"
              data-action="export-json"
              class="shrink-0 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-xs font-semibold"
            >下载 JSON</button>
          </div>

          <!-- JSON Import -->
          <div class="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
            <div class="flex items-center justify-between gap-3">
              <div>
                <div class="text-sm font-semibold text-slate-900 dark:text-white">📥 导入 JSON 备份恢复</div>
                <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">选择之前导出的 .json 文件，支持覆盖恢复或合并导入</div>
              </div>
              <label class="shrink-0 cursor-pointer px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold">
                选择文件
                <input type="file" id="json-import-input" accept=".json,application/json" class="hidden" />
              </label>
            </div>

            ${
              preview
                ? `
                  <div class="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs space-y-2.5">
                    <div class="font-semibold text-emerald-800 dark:text-emerald-200">
                      ✓ 已解析备份文件：包含 ${preview.habitCount} 个事件、${preview.recordDayCount} 天打卡记录
                    </div>
                    <div class="flex flex-wrap gap-2">
                      <button
                        type="button"
                        data-action="apply-import"
                        data-mode="replace"
                        class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                      >覆盖当前数据</button>
                      <button
                        type="button"
                        data-action="apply-import"
                        data-mode="merge"
                        class="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 font-semibold"
                      >与当前数据合并</button>
                    </div>
                  </div>
                `
                : ''
            }
          </div>

          <!-- CSV Export -->
          <div class="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-3">
            <div>
              <div class="text-sm font-semibold text-slate-900 dark:text-white">📊 导出 CSV 复盘表格</div>
              <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">含日期、事件名称、完成次数与执行备注，UTF-8 BOM 编码，Excel 打开不乱码</div>
            </div>
            <button
              type="button"
              data-action="export-csv"
              class="shrink-0 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold"
            >下载 CSV</button>
          </div>

          <!-- Clear Records Only -->
          <div class="p-4 rounded-xl border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 flex items-center justify-between gap-3">
            <div>
              <div class="text-sm font-semibold text-rose-700 dark:text-rose-300">🧹 清空所有已打卡记录</div>
              <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">保留所有自定义事件配置与说明，仅清空历史打卡与统计计数</div>
            </div>
            <button
              type="button"
              data-action="confirm-clear-records"
              class="shrink-0 px-3.5 py-2 rounded-xl border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-300 text-xs font-semibold"
            >清空记录</button>
          </div>
        </div>
      </div>
    `;
  }

  renderConfirmModal(modal) {
    return `
      <div class="p-5 space-y-4">
        <div class="space-y-1.5">
          <h3 class="font-bold text-base text-slate-900 dark:text-white">${escapeHtml(modal.title)}</h3>
          <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">${escapeHtml(modal.message)}</p>
        </div>
        <div class="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            data-action="close-modal"
            class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >取消</button>
          <button
            type="button"
            data-action="execute-confirm"
            class="px-4 py-2 rounded-xl text-white text-xs sm:text-sm font-semibold shadow-sm ${
              modal.danger ? 'bg-rose-600 hover:bg-rose-500' : 'bg-indigo-600 hover:bg-indigo-500'
            }"
          >${escapeHtml(modal.confirmText || '确认')}</button>
        </div>
      </div>
    `;
  }

  // ---- Drag & Drop for Reordering ----
  attachDragHandlers() {
    const cards = document.querySelectorAll('.habit-card[draggable="true"]');
    cards.forEach((card) => {
      card.addEventListener('dragstart', (e) => {
        this.dragSourceId = card.dataset.habitId;
        card.classList.add('dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', this.dragSourceId);
        }
      });

      card.addEventListener('dragend', () => {
        this.dragSourceId = null;
        document.querySelectorAll('.habit-card').forEach((c) => {
          c.classList.remove('dragging', 'drag-over');
        });
      });

      card.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (card.dataset.habitId !== this.dragSourceId) {
          card.classList.add('drag-over');
        }
      });

      card.addEventListener('dragleave', () => {
        card.classList.remove('drag-over');
      });

      card.addEventListener('drop', (e) => {
        e.preventDefault();
        const targetId = card.dataset.habitId;
        card.classList.remove('drag-over');
        if (this.dragSourceId && targetId && this.dragSourceId !== targetId) {
          this.store.reorderHabitsByDrag(this.dragSourceId, targetId);
          showToast('已更新事件排序', 'info');
        }
      });
    });
  }

  // ---- Floating Tooltip Handling ----
  showTooltip(tipId, clientX, clientY) {
    const tipEl = document.getElementById('global-tooltip');
    if (!tipEl) return;
    const html = getTooltipContent(tipId);
    if (!html) return;

    tipEl.innerHTML = html;
    tipEl.style.opacity = '1';

    // Position cleanly inside viewport
    const rect = tipEl.getBoundingClientRect();
    const pad = 12;
    let left = clientX + 14;
    let top = clientY - rect.height - 12;

    if (left + rect.width > window.innerWidth - pad) {
      left = clientX - rect.width - 14;
    }
    if (left < pad) left = pad;
    if (top < pad) {
      top = clientY + 16;
    }

    tipEl.style.left = `${left}px`;
    tipEl.style.top = `${top}px`;
  }

  hideTooltip() {
    const tipEl = document.getElementById('global-tooltip');
    if (tipEl) {
      tipEl.style.opacity = '0';
    }
  }

  // ---- Event Delegation ----
  bindGlobalListeners() {
    // Click delegation
    document.addEventListener('click', (e) => {
      // Jump to date from heatmap / trend chart SVG cells
      const jumpEl = e.target.closest('[data-jump-date]');
      if (jumpEl && !e.target.closest('[data-action]')) {
        const dateStr = jumpEl.dataset.jumpDate;
        if (dateStr && dateStr <= this.todayStr) {
          this.hideTooltip();
          this.setUI({
            activeTab: 'checkin',
            selectedDate: dateStr,
            stripEndDate: dateStr > shiftDateStr(this.todayStr, -6) ? this.todayStr : dateStr,
            calendarMonth: dateStr.slice(0, 7),
          });
          showToast(`已跳转至 ${dateStr}`, 'info');
        }
        return;
      }

      const btn = e.target.closest('[data-action]');
      if (!btn) return;

      const action = btn.dataset.action;

      if (action === 'modal-backdrop') {
        if (e.target === btn) {
          this.setUI({ modal: null, importPreview: null });
        }
        return;
      }

      this.handleAction(action, btn, e);
    });

    // Form submit delegation
    document.addEventListener('submit', (e) => {
      if (e.target.id === 'habit-form') {
        e.preventDefault();
        this.handleHabitFormSubmit(e.target);
      } else if (e.target.id === 'note-form') {
        e.preventDefault();
        this.handleNoteFormSubmit(e.target);
      }
    });

    // Live input updates inside habit form
    document.addEventListener('input', (e) => {
      const form = e.target.closest('#habit-form');
      if (form) {
        this.syncHabitFormPreview(form);
      }
    });

    // File input change for JSON import
    document.addEventListener('change', (e) => {
      if (e.target.id === 'json-import-input') {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const preview = this.store.parseImportJSON(String(reader.result || ''));
            this.setUI({ importPreview: preview });
            showToast('备份文件解析成功，请选择恢复方式', 'info');
          } catch (err) {
            showToast(err.message || '无法解析 JSON 文件', 'error');
          }
        };
        reader.readAsText(file, 'utf-8');
      }
    });

    // Escape closes modal
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.uiState.modal) {
        this.setUI({ modal: null, importPreview: null });
      }
    });

    // Tooltip hover delegation for SVG charts & heatmap
    document.addEventListener('mousemove', (e) => {
      const tipTarget = e.target.closest('[data-tip-id]');
      if (tipTarget) {
        this.showTooltip(tipTarget.dataset.tipId, e.clientX, e.clientY);
      } else {
        this.hideTooltip();
      }
    });

    document.addEventListener('scroll', () => this.hideTooltip(), true);
  }

  handleAction(action, btn) {
    switch (action) {
      case 'switch-tab':
        this.setUI({ activeTab: btn.dataset.tab });
        break;

      case 'toggle-theme':
        this.store.toggleTheme();
        break;

      case 'open-new-habit':
        this.setUI({ modal: { type: 'habit-form', habitId: null } });
        break;

      case 'edit-habit':
        this.setUI({ modal: { type: 'habit-form', habitId: btn.dataset.id } });
        break;

      case 'close-modal':
        this.setUI({ modal: null, importPreview: null });
        break;

      case 'toggle-calendar':
        this.setUI({
          calendarOpen: !this.uiState.calendarOpen,
          calendarMonth: this.uiState.selectedDate.slice(0, 7),
        });
        break;

      case 'select-date': {
        const dateStr = btn.dataset.date;
        if (!dateStr || dateStr > this.todayStr) return;
        let stripEnd = this.uiState.stripEndDate;
        const stripStart = shiftDateStr(stripEnd, -6);
        if (dateStr < stripStart || dateStr > stripEnd) {
          stripEnd = dateStr > shiftDateStr(this.todayStr, -6) ? this.todayStr : dateStr;
        }
        this.setUI({
          selectedDate: dateStr,
          stripEndDate: stripEnd,
          calendarMonth: dateStr.slice(0, 7),
        });
        break;
      }

      case 'jump-today':
        this.setUI({
          selectedDate: this.todayStr,
          stripEndDate: this.todayStr,
          calendarMonth: this.todayStr.slice(0, 7),
        });
        break;

      case 'shift-strip': {
        const delta = Number(btn.dataset.delta);
        let nextEnd = shiftDateStr(this.uiState.stripEndDate, delta);
        if (nextEnd > this.todayStr) nextEnd = this.todayStr;
        this.setUI({ stripEndDate: nextEnd });
        break;
      }

      case 'shift-month': {
        const delta = Number(btn.dataset.delta);
        if (delta === 0) {
          this.setUI({ calendarMonth: this.todayStr.slice(0, 7) });
        } else {
          const [y, m] = this.uiState.calendarMonth.split('-').map(Number);
          const dt = new Date(y, m - 1 + delta, 1, 12);
          const nextMonth = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
          if (nextMonth <= this.todayStr.slice(0, 7)) {
            this.setUI({ calendarMonth: nextMonth });
          }
        }
        break;
      }

      case 'filter-category':
        this.setUI({ categoryFilter: btn.dataset.category });
        break;

      case 'toggle-boolean': {
        const habit = this.store.getHabitById(btn.dataset.id);
        if (!habit) return;
        const result = this.store.toggleBooleanCheckin(this.uiState.selectedDate, habit.id);
        if (result?.completed) {
          this.uiState.justCheckedId = habit.id;
          spawnConfetti(btn, habit.color);
          showToast(`${habit.icon}「${habit.name}」打卡完成！`);
        } else {
          showToast(`已取消「${habit.name}」打卡`, 'info');
        }
        this.render();
        break;
      }

      case 'adjust-count': {
        const habit = this.store.getHabitById(btn.dataset.id);
        const delta = Number(btn.dataset.delta);
        if (!habit) return;
        const prev = this.store.getRecord(this.uiState.selectedDate, habit.id);
        const result = this.store.adjustCountCheckin(this.uiState.selectedDate, habit.id, delta);
        if (delta > 0 && result?.completed && !prev.completed) {
          this.uiState.justCheckedId = habit.id;
          spawnConfetti(btn, habit.color);
          showToast(`🎉「${habit.name}」已达标 (${result.count}/${habit.dailyTarget})！`);
        } else if (delta > 0) {
          this.uiState.justCheckedId = habit.id;
        }
        this.render();
        break;
      }

      case 'quick-complete-count': {
        const habit = this.store.getHabitById(btn.dataset.id);
        if (!habit) return;
        const result = this.store.completeCountCheckin(this.uiState.selectedDate, habit.id);
        if (result?.completed) {
          this.uiState.justCheckedId = habit.id;
          spawnConfetti(btn, habit.color);
          showToast(`🎉「${habit.name}」已一键达标！`);
        } else {
          showToast(`已重置「${habit.name}」当日计数`, 'info');
        }
        this.render();
        break;
      }

      case 'open-note':
        this.setUI({
          modal: { type: 'note', habitId: btn.dataset.id, dateStr: this.uiState.selectedDate },
        });
        break;

      case 'clear-note':
        this.store.saveNote(btn.dataset.date, btn.dataset.id, '');
        this.setUI({ modal: null });
        showToast('已清空备注', 'info');
        break;

      case 'move-habit':
        this.store.moveHabitOrder(btn.dataset.id, btn.dataset.dir);
        break;

      case 'archive-habit': {
        const h = this.store.toggleArchiveHabit(btn.dataset.id);
        if (h) showToast(`已归档「${h.name}」，历史统计数据已保留`, 'info');
        break;
      }

      case 'unarchive-habit': {
        const h = this.store.toggleArchiveHabit(btn.dataset.id);
        if (h) showToast(`已恢复「${h.name}」到活跃列表`, 'success');
        if (this.store.getArchivedHabits().length === 0) {
          this.setUI({ modal: null });
        }
        break;
      }

      case 'open-archived':
        this.setUI({ modal: { type: 'archived' } });
        break;

      case 'confirm-delete-habit': {
        const habit = this.store.getHabitById(btn.dataset.id);
        if (!habit) return;
        this.setUI({
          modal: {
            type: 'confirm',
            title: `删除「${habit.name}」？`,
            message: '删除后该事件及其所有历史打卡记录和备注将被永久清除，无法恢复。如果只是暂时不做，建议选择「归档」以保留历史数据。',
            confirmText: '确认彻底删除',
            danger: true,
            onConfirm: () => {
              this.store.deleteHabit(habit.id);
              showToast(`已删除「${habit.name}」`, 'info');
            },
          },
        });
        break;
      }

      case 'confirm-clear-records':
        this.setUI({
          modal: {
            type: 'confirm',
            title: '清空全部已打卡记录？',
            message: '所有自定义事件名称、排序、颜色和说明都会保留，仅清空历史打卡记录与统计数据（建议先下载 JSON 备份）。',
            confirmText: '确认清空记录',
            danger: true,
            onConfirm: () => {
              this.store.clearAllRecords();
              showToast('已清空全部已打卡记录，事件配置已完整保留', 'success');
            },
          },
        });
        break;

      case 'clear-demo':
        this.setUI({
          modal: {
            type: 'confirm',
            title: '清空演示数据并开始你的记录？',
            message: '将清空预设的 3 个示例事件及模拟打卡记录，之后你可以自由创建专属的多平台打卡事件。',
            confirmText: '清空并开始',
            danger: false,
            onConfirm: () => {
              this.store.clearDemoAndStartFresh();
              showToast('示例数据已清空，快新建你的第一个事件吧！', 'success');
            },
          },
        });
        break;

      case 'restore-demo':
        this.store.loadDemoData();
        showToast('已重新加载演示数据', 'info');
        break;

      case 'execute-confirm': {
        const cb = this.uiState.modal?.onConfirm;
        this.uiState.modal = null;
        if (typeof cb === 'function') cb();
        this.render();
        break;
      }

      // Stats actions
      case 'select-stats-habit':
        this.setUI({ statsHabitId: btn.dataset.id });
        break;

      case 'set-heatmap-range':
        this.setUI({ heatmapRange: btn.dataset.range });
        break;

      case 'set-chart-type':
        this.setUI({ trendChartType: btn.dataset.type });
        break;

      // Backup & export actions
      case 'open-backup':
        this.setUI({ modal: { type: 'backup' }, importPreview: null });
        break;

      case 'export-json': {
        const json = this.store.exportJSON();
        downloadFile(json, `dailytrack-backup-${this.todayStr}.json`, 'application/json;charset=utf-8');
        showToast('JSON 备份文件已开始下载');
        break;
      }

      case 'export-csv': {
        const csv = this.store.exportCSV();
        downloadFile(csv, `dailytrack-records-${this.todayStr}.csv`, 'text/csv;charset=utf-8');
        showToast('CSV 复盘表格已导出（兼容 Excel）');
        break;
      }

      case 'apply-import': {
        const preview = this.uiState.importPreview;
        if (!preview) return;
        const mode = btn.dataset.mode;
        this.store.applyImport(preview.data, mode);
        this.setUI({ modal: null, importPreview: null });
        showToast(mode === 'replace' ? '已覆盖恢复备份数据！' : '已成功合并备份数据！');
        break;
      }

      // Habit Form picker interactions
      case 'pick-category': {
        const form = btn.closest('#habit-form');
        if (!form) return;
        form.querySelector('input[name="category"]').value = btn.dataset.value;
        this.syncHabitFormPreview(form);
        break;
      }

      case 'pick-emoji': {
        const form = btn.closest('#habit-form');
        if (!form) return;
        form.querySelector('input[name="icon"]').value = btn.dataset.value;
        form.querySelectorAll('[data-action="pick-emoji"]').forEach((b) => {
          b.classList.remove('bg-white', 'dark:bg-slate-700', 'ring-2', 'ring-indigo-500', 'shadow-sm');
        });
        btn.classList.add('bg-white', 'dark:bg-slate-700', 'ring-2', 'ring-indigo-500', 'shadow-sm');
        this.syncHabitFormPreview(form);
        break;
      }

      case 'pick-color': {
        const form = btn.closest('#habit-form');
        if (!form) return;
        form.querySelector('input[name="color"]').value = btn.dataset.value;
        form.querySelectorAll('[data-action="pick-color"]').forEach((b) => {
          b.classList.remove('ring-2', 'ring-offset-2', 'ring-slate-900', 'dark:ring-white', 'dark:ring-offset-slate-900', 'scale-105');
          b.innerHTML = '';
        });
        btn.classList.add('ring-2', 'ring-offset-2', 'ring-slate-900', 'dark:ring-white', 'dark:ring-offset-slate-900', 'scale-105');
        btn.innerHTML = '<span class="text-white text-xs font-bold">✓</span>';
        this.syncHabitFormPreview(form);
        break;
      }

      case 'pick-mode': {
        const form = btn.closest('#habit-form');
        if (!form) return;
        const mode = btn.dataset.value;
        form.querySelector('input[name="mode"]').value = mode;
        form.querySelectorAll('[data-action="pick-mode"]').forEach((b) => {
          const active = b.dataset.value === mode;
          b.className = `p-3 rounded-xl border text-left transition-all ${
            active
              ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15 ring-1 ring-indigo-500'
              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
          }`;
        });
        const targetRow = form.querySelector('#daily-target-row');
        if (targetRow) {
          targetRow.classList.toggle('hidden', mode !== 'count');
        }
        this.syncHabitFormPreview(form);
        break;
      }

      default:
        break;
    }
  }

  syncHabitFormPreview(form) {
    const name = form.querySelector('input[name="name"]')?.value.trim() || '事件名称预览';
    const cat = form.querySelector('input[name="category"]')?.value.trim() || '未分类';
    const icon = form.querySelector('input[name="icon"]')?.value.trim() || '✨';
    const color = form.querySelector('input[name="color"]')?.value || '#6366F1';
    const mode = form.querySelector('input[name="mode"]')?.value || 'boolean';
    const target = Number(form.querySelector('input[name="dailyTarget"]')?.value) || 2;

    const iconBox = form.querySelector('#preview-icon-box');
    const nameEl = form.querySelector('#preview-name');
    const catEl = form.querySelector('#preview-cat');
    const modeEl = form.querySelector('#preview-mode');
    const dotEl = form.querySelector('#preview-dot');

    if (iconBox) {
      iconBox.textContent = icon;
      iconBox.style.background = hexWithAlpha(color, 0.16);
    }
    if (nameEl) nameEl.textContent = name;
    if (catEl) catEl.textContent = cat;
    if (modeEl) modeEl.textContent = mode === 'count' ? `多次计数（每日目标 ${target} 次）` : '单次完成型';
    if (dotEl) dotEl.style.background = color;
  }

  handleHabitFormSubmit(form) {
    const habitId = form.dataset.habitId;
    const payload = {
      name: form.querySelector('input[name="name"]').value.trim(),
      category: form.querySelector('input[name="category"]').value.trim(),
      description: form.querySelector('input[name="description"]')?.value.trim() || '',
      icon: form.querySelector('input[name="icon"]').value.trim() || '✨',
      color: form.querySelector('input[name="color"]').value || '#6366F1',
      mode: form.querySelector('input[name="mode"]').value || 'boolean',
      dailyTarget: Number(form.querySelector('input[name="dailyTarget"]').value) || 2,
    };

    if (!payload.name) {
      showToast('请填写事件名称', 'warning');
      return;
    }

    if (habitId) {
      this.store.updateHabit(habitId, payload);
      showToast(`已保存「${payload.name}」的修改`);
    } else {
      this.store.addHabit(payload);
      showToast(`已创建新事件「${payload.name}」`);
    }

    this.setUI({ modal: null });
  }

  handleNoteFormSubmit(form) {
    const habitId = form.dataset.habitId;
    const dateStr = form.dataset.date;
    const noteText = form.querySelector('textarea[name="note"]').value;
    this.store.saveNote(dateStr, habitId, noteText);
    this.setUI({ modal: null });
    showToast('执行备注已保存');
  }
}
