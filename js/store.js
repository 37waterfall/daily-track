// State Management, LocalStorage Persistence, Statistics Engine & Backup/Export

import {
  STORAGE_KEY,
  THEME_KEY,
  createInitialState,
  createDemoState,
  formatDateStr,
  parseDateStr,
  shiftDateStr,
} from './constants.js';

class Store {
  constructor() {
    this.listeners = new Set();
    this.state = this.loadState();
  }

  loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.habits) && typeof parsed.records === 'object' && parsed.records !== null) {
          return this.normalizeState(parsed);
        }
      }
    } catch (err) {
      console.warn('Failed to parse saved DailyTrack data, loading initial state.', err);
    }
    const initial = createInitialState();
    this.persist(initial);
    return initial;
  }

  normalizeState(data) {
    const habits = (data.habits || [])
      .map((h, idx) => ({
        id: String(h.id || `event_${Date.now()}_${idx}`),
        name: String(h.name || '未命名事件').trim(),
        category: String(h.category || '').trim(),
        description: String(h.description || '').trim(),
        icon: String(h.icon || '✨'),
        color: /^#[0-9a-fA-F]{3,6}$/.test(h.color || '') ? h.color : '#6366F1',
        mode: h.mode === 'count' ? 'count' : 'boolean',
        dailyTarget: h.mode === 'count' ? Math.max(1, Number(h.dailyTarget) || 2) : 1,
        archived: Boolean(h.archived),
        order: typeof h.order === 'number' ? h.order : idx + 1,
      }))
      .sort((a, b) => a.order - b.order);

    const records = {};
    if (data.records && typeof data.records === 'object') {
      for (const [dateStr, dayMap] of Object.entries(data.records)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !dayMap || typeof dayMap !== 'object') continue;
        const cleanDay = {};
        for (const [habitId, entry] of Object.entries(dayMap)) {
          if (!entry || typeof entry !== 'object') continue;
          const count = Math.max(0, Number(entry.count) || 0);
          const completed = Boolean(entry.completed);
          const note = typeof entry.note === 'string' ? entry.note : '';
          if (count > 0 || completed || note.trim() !== '') {
            cleanDay[habitId] = { count, completed, note };
          }
        }
        if (Object.keys(cleanDay).length > 0) {
          records[dateStr] = cleanDay;
        }
      }
    }

    return {
      habits,
      records,
      isDemo: Boolean(data.isDemo),
    };
  }

  persist(nextState = this.state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    } catch (err) {
      console.error('Failed to persist state to localStorage:', err);
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    this.persist();
    this.listeners.forEach((fn) => fn(this.state));
  }

  // ---- Theme ----
  getTheme() {
    return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  }

  toggleTheme() {
    const isDark = document.documentElement.classList.toggle('dark');
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch (e) {}
    this.listeners.forEach((fn) => fn(this.state));
    return isDark ? 'dark' : 'light';
  }

  // ---- Habits CRUD ----
  getActiveHabits() {
    return this.state.habits.filter((h) => !h.archived).sort((a, b) => a.order - b.order);
  }

  getArchivedHabits() {
    return this.state.habits.filter((h) => h.archived).sort((a, b) => a.order - b.order);
  }

  getAllHabits() {
    return [...this.state.habits].sort((a, b) => a.order - b.order);
  }

  getHabitById(id) {
    return this.state.habits.find((h) => h.id === id) || null;
  }

  getCategories() {
    const set = new Set();
    for (const h of this.getActiveHabits()) {
      if (h.category && h.category.trim()) set.add(h.category.trim());
    }
    return Array.from(set);
  }

  addHabit(payload) {
    const maxOrder = this.state.habits.reduce((m, h) => Math.max(m, h.order || 0), 0);
    const id = `event_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const mode = payload.mode === 'count' ? 'count' : 'boolean';
    const habit = {
      id,
      name: payload.name.trim(),
      category: (payload.category || '').trim(),
      description: (payload.description || '').trim(),
      icon: payload.icon || '✨',
      color: payload.color || '#6366F1',
      mode,
      dailyTarget: mode === 'count' ? Math.max(1, Math.min(99, Number(payload.dailyTarget) || 2)) : 1,
      archived: false,
      order: maxOrder + 1,
    };
    this.state.habits.push(habit);
    this.state.isDemo = false;
    this.notify();
    return habit;
  }

  updateHabit(id, payload) {
    const habit = this.getHabitById(id);
    if (!habit) return null;
    const prevTarget = habit.dailyTarget;
    const prevMode = habit.mode;

    habit.name = payload.name.trim();
    habit.category = (payload.category || '').trim();
    habit.description = (payload.description || '').trim();
    habit.icon = payload.icon || habit.icon;
    habit.color = payload.color || habit.color;
    habit.mode = payload.mode === 'count' ? 'count' : 'boolean';
    habit.dailyTarget =
      habit.mode === 'count' ? Math.max(1, Math.min(99, Number(payload.dailyTarget) || 2)) : 1;

    // Re-evaluate completion status on today's record if target or mode changed
    if (prevTarget !== habit.dailyTarget || prevMode !== habit.mode) {
      const todayStr = formatDateStr(new Date());
      const todayRec = this.state.records[todayStr]?.[id];
      if (todayRec) {
        if (habit.mode === 'boolean') {
          todayRec.count = todayRec.count > 0 ? 1 : 0;
          todayRec.completed = todayRec.count >= 1;
        } else {
          todayRec.completed = todayRec.count >= habit.dailyTarget;
        }
      }
    }

    this.notify();
    return habit;
  }

  toggleArchiveHabit(id) {
    const habit = this.getHabitById(id);
    if (!habit) return null;
    habit.archived = !habit.archived;
    this.notify();
    return habit;
  }

  deleteHabit(id) {
    const idx = this.state.habits.findIndex((h) => h.id === id);
    if (idx === -1) return false;
    this.state.habits.splice(idx, 1);
    // Clean up records for this habit
    for (const dateStr of Object.keys(this.state.records)) {
      if (this.state.records[dateStr]?.[id]) {
        delete this.state.records[dateStr][id];
        if (Object.keys(this.state.records[dateStr]).length === 0) {
          delete this.state.records[dateStr];
        }
      }
    }
    this.reindexOrders();
    this.notify();
    return true;
  }

  moveHabitOrder(id, direction) {
    const active = this.getActiveHabits();
    const index = active.findIndex((h) => h.id === id);
    if (index === -1) return;
    const swapIdx = direction === 'up' ? index - 1 : index + 1;
    if (swapIdx < 0 || swapIdx >= active.length) return;

    const a = active[index];
    const b = active[swapIdx];
    const tmp = a.order;
    a.order = b.order;
    b.order = tmp;
    this.reindexOrders();
    this.notify();
  }

  reorderHabitsByDrag(sourceId, targetId) {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const active = this.getActiveHabits();
    const fromIdx = active.findIndex((h) => h.id === sourceId);
    const toIdx = active.findIndex((h) => h.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const [moved] = active.splice(fromIdx, 1);
    active.splice(toIdx, 0, moved);
    active.forEach((h, i) => {
      h.order = i + 1;
    });
    const archived = this.getArchivedHabits();
    archived.forEach((h, i) => {
      h.order = active.length + i + 1;
    });
    this.notify();
  }

  reindexOrders() {
    const active = this.getActiveHabits();
    active.forEach((h, i) => {
      h.order = i + 1;
    });
    const archived = this.getArchivedHabits();
    archived.forEach((h, i) => {
      h.order = active.length + i + 1;
    });
  }

  // ---- Check-in Records ----
  getRecord(dateStr, habitId) {
    return this.state.records[dateStr]?.[habitId] || { count: 0, completed: false, note: '' };
  }

  setRecord(dateStr, habitId, updater) {
    const habit = this.getHabitById(habitId);
    if (!habit) return null;

    if (!this.state.records[dateStr]) {
      this.state.records[dateStr] = {};
    }
    const prev = this.state.records[dateStr][habitId] || { count: 0, completed: false, note: '' };
    const next = updater({ ...prev }, habit);

    const count = Math.max(0, Number(next.count) || 0);
    const completed = habit.mode === 'boolean' ? count >= 1 : count >= habit.dailyTarget;
    const note = typeof next.note === 'string' ? next.note : prev.note;

    if (count === 0 && !completed && note.trim() === '') {
      delete this.state.records[dateStr][habitId];
      if (Object.keys(this.state.records[dateStr]).length === 0) {
        delete this.state.records[dateStr];
      }
    } else {
      this.state.records[dateStr][habitId] = { count, completed, note };
    }

    this.notify();
    return { count, completed, note };
  }

  toggleBooleanCheckin(dateStr, habitId) {
    return this.setRecord(dateStr, habitId, (rec) => {
      const nextCompleted = !rec.completed;
      return {
        ...rec,
        count: nextCompleted ? 1 : 0,
        completed: nextCompleted,
      };
    });
  }

  adjustCountCheckin(dateStr, habitId, delta) {
    return this.setRecord(dateStr, habitId, (rec, habit) => {
      const nextCount = Math.max(0, Math.min(999, (rec.count || 0) + delta));
      return {
        ...rec,
        count: nextCount,
        completed: nextCount >= habit.dailyTarget,
      };
    });
  }

  completeCountCheckin(dateStr, habitId) {
    return this.setRecord(dateStr, habitId, (rec, habit) => {
      const nextCount = rec.completed ? 0 : Math.max(rec.count || 0, habit.dailyTarget);
      return {
        ...rec,
        count: nextCount,
        completed: nextCount >= habit.dailyTarget,
      };
    });
  }

  saveNote(dateStr, habitId, noteText) {
    return this.setRecord(dateStr, habitId, (rec) => ({
      ...rec,
      note: noteText.trim(),
    }));
  }

  // ---- Demo & Records Control ----
  clearAllRecords() {
    this.state.records = {};
    this.state.isDemo = false;
    this.notify();
  }

  clearDemoAndStartFresh() {
    this.state = {
      habits: [],
      records: {},
      isDemo: false,
    };
    this.notify();
  }

  loadDefaultHabitsClean() {
    this.state = createInitialState();
    this.notify();
  }

  loadDemoData() {
    this.state = createDemoState();
    this.notify();
  }

  // ---- Backup & Export ----
  exportJSON() {
    return JSON.stringify(
      {
        version: '1.0',
        exportedAt: new Date().toISOString(),
        habits: this.state.habits,
        records: this.state.records,
      },
      null,
      2
    );
  }

  parseImportJSON(rawText) {
    const parsed = JSON.parse(rawText);
    if (!parsed || !Array.isArray(parsed.habits) || typeof parsed.records !== 'object' || parsed.records === null) {
      throw new Error('JSON 格式不正确：缺少 habits 数组或 records 对象');
    }
    const normalized = this.normalizeState({ ...parsed, isDemo: false });
    const recordDayCount = Object.keys(normalized.records).length;
    return {
      data: normalized,
      habitCount: normalized.habits.length,
      recordDayCount,
    };
  }

  applyImport(normalizedData, mode = 'replace') {
    if (mode === 'replace') {
      this.state = {
        habits: normalizedData.habits,
        records: normalizedData.records,
        isDemo: false,
      };
    } else {
      // Merge mode
      const existingIds = new Set(this.state.habits.map((h) => h.id));
      let maxOrder = this.state.habits.reduce((m, h) => Math.max(m, h.order || 0), 0);
      for (const h of normalizedData.habits) {
        if (!existingIds.has(h.id)) {
          maxOrder += 1;
          this.state.habits.push({ ...h, order: maxOrder });
        }
      }
      for (const [dateStr, dayMap] of Object.entries(normalizedData.records)) {
        if (!this.state.records[dateStr]) this.state.records[dateStr] = {};
        for (const [habitId, entry] of Object.entries(dayMap)) {
          this.state.records[dateStr][habitId] = { ...entry };
        }
      }
      this.state.isDemo = false;
    }
    this.notify();
  }

  exportCSV() {
    const habitMap = new Map(this.state.habits.map((h) => [h.id, h]));
    const rows = [['日期', '事件名称', '分类', '打卡模式', '每日目标', '完成次数', '是否达标', '执行备注']];

    const dates = Object.keys(this.state.records).sort((a, b) => b.localeCompare(a));
    for (const dateStr of dates) {
      const dayMap = this.state.records[dateStr];
      for (const [habitId, entry] of Object.entries(dayMap)) {
        const habit = habitMap.get(habitId);
        rows.push([
          dateStr,
          habit ? habit.name : habitId,
          habit?.category || '未分类',
          habit?.mode === 'count' ? '多次计数' : '单次完成',
          String(habit?.dailyTarget ?? 1),
          String(entry.count ?? 0),
          entry.completed ? '已完成' : '未达标',
          entry.note || '',
        ]);
      }
    }

    const escapeCell = (val) => {
      const s = String(val ?? '');
      if (/[",\r\n]/.test(s)) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    // Prefix UTF-8 BOM so Microsoft Excel renders Chinese cleanly
    return '\uFEFF' + rows.map((r) => r.map(escapeCell).join(',')).join('\r\n');
  }

  // ---- Statistics Engine ----

  /**
   * Check whether a given date counts as completed for a specific habitId or 'all'
   */
  isDateCompleted(dateStr, habitId = 'all') {
    const dayMap = this.state.records[dateStr];
    if (!dayMap) return false;
    if (habitId === 'all') {
      return Object.values(dayMap).some((r) => r.completed);
    }
    return Boolean(dayMap[habitId]?.completed);
  }

  /**
   * Compute Current Streak for a habit (or 'all') as of today.
   * Standard UX: if today is completed, count backwards from today;
   * otherwise if yesterday is completed, count backwards from yesterday so the streak stays alive during the day.
   */
  getCurrentStreak(habitId = 'all', todayStr = formatDateStr(new Date())) {
    let cursor = todayStr;
    if (!this.isDateCompleted(cursor, habitId)) {
      const yesterday = shiftDateStr(todayStr, -1);
      if (!this.isDateCompleted(yesterday, habitId)) {
        return 0;
      }
      cursor = yesterday;
    }

    let streak = 0;
    // Cap loop at 3650 days (~10 years) for safety
    for (let i = 0; i < 3650; i++) {
      if (this.isDateCompleted(cursor, habitId)) {
        streak += 1;
        cursor = shiftDateStr(cursor, -1);
      } else {
        break;
      }
    }
    return streak;
  }

  /**
   * Compute Best (longest historical) Streak for a habit or 'all'
   */
  getBestStreak(habitId = 'all') {
    const completedDates = Object.keys(this.state.records)
      .filter((d) => this.isDateCompleted(d, habitId))
      .sort();

    if (completedDates.length === 0) return 0;

    let best = 1;
    let current = 1;
    for (let i = 1; i < completedDates.length; i++) {
      const prev = parseDateStr(completedDates[i - 1]);
      const curr = parseDateStr(completedDates[i]);
      const diffDays = Math.round((curr - prev) / 86400000);
      if (diffDays === 1) {
        current += 1;
        if (current > best) best = current;
      } else if (diffDays > 1) {
        current = 1;
      }
    }
    return best;
  }

  /**
   * Comprehensive statistics summary for 'all' or a specific habitId
   */
  getStatsSummary(habitId = 'all', todayStr = formatDateStr(new Date())) {
    const currentStreak = this.getCurrentStreak(habitId, todayStr);
    const bestStreak = Math.max(currentStreak, this.getBestStreak(habitId));

    const monthPrefix = todayStr.slice(0, 7); // YYYY-MM
    const dayOfMonth = Number(todayStr.slice(8, 10));

    let monthCompletedDays = 0;
    let monthTotalCount = 0;
    let totalCompletedDays = 0;
    let totalCount = 0;

    for (const [dateStr, dayMap] of Object.entries(this.state.records)) {
      if (dateStr > todayStr) continue;
      const inCurrentMonth = dateStr.startsWith(monthPrefix);

      if (habitId === 'all') {
        const entries = Object.values(dayMap);
        const completedEntries = entries.filter((e) => e.completed);
        if (completedEntries.length > 0) {
          totalCompletedDays += 1;
          totalCount += completedEntries.length;
          if (inCurrentMonth) {
            monthCompletedDays += 1;
            monthTotalCount += completedEntries.length;
          }
        }
      } else {
        const entry = dayMap[habitId];
        if (entry) {
          const c = entry.count || (entry.completed ? 1 : 0);
          totalCount += c;
          if (entry.completed) totalCompletedDays += 1;
          if (inCurrentMonth) {
            monthTotalCount += c;
            if (entry.completed) monthCompletedDays += 1;
          }
        }
      }
    }

    const monthRate = dayOfMonth > 0 ? Math.min(100, Math.round((monthCompletedDays / dayOfMonth) * 100)) : 0;

    return {
      currentStreak,
      bestStreak,
      monthCompletedDays,
      monthTotalCount,
      totalCompletedDays,
      totalCount,
      monthRate,
      elapsedMonthDays: dayOfMonth,
    };
  }

  /**
   * Build day-by-day series for the last N days (for 30-day trend chart & consistency comparison)
   */
  getRecentTrendData(days = 30, habitId = 'all', todayStr = formatDateStr(new Date())) {
    const habits = this.getAllHabits();
    const series = [];

    for (let i = days - 1; i >= 0; i--) {
      const dateStr = shiftDateStr(todayStr, -i);
      const dayMap = this.state.records[dateStr] || {};
      const perHabit = {};
      let totalValue = 0;
      const notes = [];

      if (habitId === 'all') {
        for (const h of habits) {
          const rec = dayMap[h.id];
          const val = rec ? (rec.count || (rec.completed ? 1 : 0)) : 0;
          if (val > 0) {
            perHabit[h.id] = {
              value: val,
              completed: Boolean(rec.completed),
              note: rec.note || '',
              habit: h,
            };
            totalValue += val;
            if (rec.note) notes.push(`${h.icon} ${rec.note}`);
          }
        }
      } else {
        const h = this.getHabitById(habitId);
        const rec = dayMap[habitId];
        const val = rec ? (rec.count || (rec.completed ? 1 : 0)) : 0;
        if (val > 0 && h) {
          perHabit[habitId] = {
            value: val,
            completed: Boolean(rec.completed),
            note: rec.note || '',
            habit: h,
          };
          totalValue = val;
          if (rec.note) notes.push(rec.note);
        }
      }

      series.push({
        dateStr,
        label: dateStr.slice(5),
        totalValue,
        perHabit,
        notes,
      });
    }

    // Also compute per-habit 30-day comparison metrics
    const comparison = habits.map((h) => {
      let completedDays = 0;
      let totalActions = 0;
      let lastCompletedDate = null;

      for (let i = 0; i < days; i++) {
        const d = shiftDateStr(todayStr, -i);
        const rec = this.state.records[d]?.[h.id];
        if (rec) {
          totalActions += rec.count || (rec.completed ? 1 : 0);
          if (rec.completed) {
            completedDays += 1;
            if (!lastCompletedDate) lastCompletedDate = d;
          }
        }
      }

      let gapDays = null;
      if (lastCompletedDate) {
        gapDays = Math.round((parseDateStr(todayStr) - parseDateStr(lastCompletedDate)) / 86400000);
      }

      return {
        habit: h,
        completedDays,
        totalActions,
        rate: Math.round((completedDays / days) * 100),
        gapDays,
        currentStreak: this.getCurrentStreak(h.id, todayStr),
      };
    });

    return { series, comparison };
  }

  /**
   * Day completion summary for calendar & 7-day strip
   */
  getDaySummary(dateStr) {
    const activeHabits = this.getActiveHabits();
    const dayMap = this.state.records[dateStr] || {};
    const completedHabits = [];
    const partialHabits = [];

    for (const h of this.getAllHabits()) {
      const rec = dayMap[h.id];
      if (!rec) continue;
      if (rec.completed) {
        completedHabits.push({ habit: h, record: rec });
      } else if (rec.count > 0) {
        partialHabits.push({ habit: h, record: rec });
      }
    }

    const activeCompleted = activeHabits.filter((h) => dayMap[h.id]?.completed).length;

    return {
      completedHabits,
      partialHabits,
      activeTotal: activeHabits.length,
      activeCompleted,
    };
  }
}

export const store = new Store();
