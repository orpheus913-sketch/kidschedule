'use strict';

const { ipcMain, dialog, BrowserWindow } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const store = require('./store');
const engine = require('./engine');
const scheduler = require('./scheduler');
const report = require('./report');
const enc = require('../shared/encouragements');
const cultivation = require('../shared/cultivation');
const { TIERS, requirementText } = require('../shared/achievements');

let sendToRenderer = () => {};

function ageFromBirthdate(birthdate) {
  if (!birthdate) return null;
  const b = new Date(birthdate + 'T00:00:00');
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age -= 1;
  return age;
}

function nowHM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// 在 store.update 内修改"当前孩子"
function updateChild(fn) {
  store.update((db) => {
    const c = db.children.find((x) => x.id === db.activeChildId) || db.children[0];
    if (c) fn(c, db);
  });
}

// 评估当前孩子的成就，持久化"新解锁"与修为
function applyEvaluation() {
  const child = store.getActiveChild();
  if (!child) return { result: null, newly: [] };
  const result = engine.evaluate(child);
  const newly = [];
  store.update((db) => {
    const c = db.children.find((x) => x.id === child.id);
    if (!c) return;
    for (const a of result.achievements) {
      if (a.unlocked && !c.achievements.unlocked[a.id]) {
        c.achievements.unlocked[a.id] = new Date().toISOString();
        newly.push(a);
      }
    }
    c.achievements.points = result.points;
  });
  return { result, newly };
}

// 根据修为变化构造"庆祝"载荷（新成就 + 境界突破 + 音效）
function celebration(prevPoints, snapshot, newly) {
  const out = {
    newlyUnlocked: newly.map((a) => ({
      id: a.id, name: a.name, medal: a.medal, desc: a.desc, points: a.points,
      tier: a.tier, tierColor: (TIERS[a.tier] || {}).color, category: a.category,
      requirement: requirementText(a.goal),
    })),
  };
  const prevIdx = cultivation.levelForPoints(prevPoints).index;
  const nl = snapshot.cultivation;
  if (nl.index > prevIdx) {
    out.breakthrough = {
      fromName: cultivation.LEVELS[prevIdx].fullName,
      toName: nl.fullName, color: nl.color, isMax: nl.isMax,
    };
  }
  out.sound = (out.newlyUnlocked.length || out.breakthrough) ? 'achievement' : 'checkin';
  return out;
}

function tierLabelFor(tierKey, gender) {
  if (tierKey === 'daozu') return cultivation.DAOZU_TITLE[gender === 'girl' ? 'girl' : 'boy'];
  return (TIERS[tierKey] || {}).label || tierKey;
}

function decorateAchievements(child, result) {
  const unlocked = child.achievements.unlocked;
  return result.achievements.map((a) => ({
    id: a.id, name: a.name, medal: a.medal, tier: a.tier,
    tierLabel: tierLabelFor(a.tier, child.gender),
    tierColor: (TIERS[a.tier] || {}).color || '#999',
    category: a.category, points: a.points, desc: a.desc,
    requirement: requirementText(a.goal),
    unlocked: a.unlocked, unlockedAt: unlocked[a.id] || null, progress: a.progress,
  }));
}

// 孩子切换器用的简要列表
function childrenSummary(data) {
  return data.children.map((c) => {
    const pts = (c.achievements && c.achievements.points) || 0;
    const lvl = cultivation.levelForPoints(pts, c.gender);
    return { id: c.id, name: c.name, gender: c.gender, theme: c.theme, points: pts, realmName: lvl.fullName };
  });
}

function buildSnapshot() {
  const data = store.get();
  const child = store.getActiveChild();

  // 没有任何孩子档案：返回引导态
  if (!child) {
    return {
      profile: null, settings: data.settings,
      children: childrenSummary(data), activeChildId: null, canAddChild: data.children.length < store.MAX_CHILDREN,
      points: 0, pendingCount: 0,
    };
  }

  const { result } = applyEvaluation();
  const today = engine.todayStr();
  const age = ageFromBirthdate(child.birthdate);
  const exemptions = child.exemptions || {};
  const todayExempt = !!exemptions[today];

  // 今天若被豁免（请假），不展示待打卡任务
  const dueTasks = todayExempt ? [] : engine.dueActivities(child.activities, today).map((a) => {
    const rec = (child.checkins[today] || {})[a.id] || {};
    return {
      ...a,
      done: engine.isDone(child.checkins, today, a.id),
      pending: rec.status === 'pending',
      time: rec.time || null,
      locked: !!rec.locked,
    };
  });
  const allDone = dueTasks.length > 0 && dueTasks.every((t) => t.done);

  const exemptionList = Object.entries(exemptions)
    .map(([date, v]) => ({ date, reason: (v && v.reason) || '' }))
    .sort((x, y) => y.date.localeCompare(x.date));

  // 待确认队列（含历史未确认）
  const pending = [];
  for (const [date, day] of Object.entries(child.checkins)) {
    for (const [id, rec] of Object.entries(day)) {
      if (rec.status !== 'pending') continue;
      const act = child.activities.find((x) => x.id === id);
      pending.push({
        date, activityId: id, time: rec.time || null,
        name: act ? act.name : '(已删除项目)', emoji: act ? act.emoji : '❓',
      });
    }
  }
  pending.sort((x, y) => x.date.localeCompare(y.date) || (x.time || '').localeCompare(y.time || ''));

  const achievements = decorateAchievements(child, result);
  const unlockedList = achievements.filter((a) => a.unlocked)
    .sort((x, y) => (y.unlockedAt || '').localeCompare(x.unlockedAt || ''));

  return {
    profile: { childName: child.name, gender: child.gender, theme: child.theme, birthdate: child.birthdate },
    settings: data.settings,
    age,
    children: childrenSummary(data),
    activeChildId: child.id,
    canAddChild: data.children.length < store.MAX_CHILDREN,
    today: {
      dateStr: today,
      dueTasks,
      allDone,
      exempt: todayExempt,
      exemptReason: todayExempt ? (exemptions[today].reason || '') : '',
      tomorrowPlan: scheduler.buildTomorrowPlan(),
    },
    exemptions: exemptionList,
    points: result.points,
    cultivation: cultivation.levelForPoints(result.points, child.gender),
    realms: cultivation.realmSummary(result.points, child.gender),
    stats: result.stats,
    activities: child.activities,
    pending,
    pendingCount: pending.length,
    achievements: {
      total: achievements.length,
      unlockedCount: unlockedList.length,
      recent: unlockedList.slice(0, 6),
      near: engine.nearAchievements(child, result),
      all: achievements,
      tiers: Object.keys(TIERS).map((k) => ({ key: k, label: tierLabelFor(k, child.gender), color: TIERS[k].color })),
    },
  };
}

function register({ send, onSettingsChange }) {
  if (typeof send === 'function') sendToRenderer = send;

  ipcMain.handle('app:snapshot', () => buildSnapshot());

  // 创建第一个孩子（引导页）。家长 PIN 仅在尚未设置时写入
  ipcMain.handle('profile:setup', (_e, payload) => {
    store.update((db) => {
      if (!db.parentPin) db.parentPin = String(payload.parentPin || '1234');
      const c = store.newChild(payload);
      db.children.push(c);
      db.activeChildId = c.id;
    });
    return buildSnapshot();
  });

  ipcMain.handle('profile:verifyPin', (_e, pin) => {
    const data = store.get();
    return !!data.parentPin && String(pin) === String(data.parentPin);
  });

  ipcMain.handle('profile:update', (_e, patch) => {
    store.update((db) => {
      const c = db.children.find((x) => x.id === db.activeChildId);
      if (c) {
        if (patch.childName != null) c.name = String(patch.childName).trim() || c.name;
        if (patch.gender) { c.gender = patch.gender; c.theme = patch.gender; }
        if (patch.theme) c.theme = patch.theme;
        if (patch.birthdate != null) c.birthdate = patch.birthdate;
      }
      if (patch.parentPin) db.parentPin = String(patch.parentPin);
    });
    return buildSnapshot();
  });

  // —— 多孩子账号 ——
  ipcMain.handle('child:add', (_e, payload) => {
    const data = store.get();
    if (data.children.length >= store.MAX_CHILDREN) {
      return { ok: false, reason: 'max', snapshot: buildSnapshot() };
    }
    store.update((db) => {
      const c = store.newChild(payload);
      db.children.push(c);
      db.activeChildId = c.id; // 新增后切到该孩子，方便设置
    });
    scheduler.refreshAll({ greet: false });
    return { ok: true, snapshot: buildSnapshot() };
  });

  ipcMain.handle('child:delete', (_e, id) => {
    store.update((db) => {
      db.children = db.children.filter((c) => c.id !== id);
      if (db.activeChildId === id) db.activeChildId = db.children[0] ? db.children[0].id : null;
    });
    scheduler.refreshAll({ greet: false });
    return { ok: true, snapshot: buildSnapshot() };
  });

  ipcMain.handle('child:select', (_e, id) => {
    store.update((db) => { if (db.children.some((c) => c.id === id)) db.activeChildId = id; });
    scheduler.refreshAll({ greet: false });
    return buildSnapshot();
  });

  // —— 活动项目（针对当前孩子）——
  ipcMain.handle('activities:add', (_e, a) => {
    updateChild((c) => {
      c.activities.push({
        id: crypto.randomUUID(),
        name: String(a.name || '新项目').trim(),
        emoji: a.emoji || '⭐',
        repeat: a.repeat || { type: 'daily' },
        durationMin: Number(a.durationMin) || null,
        timeStart: a.timeStart || null,
        timeEnd: a.timeEnd || null,
        skipRestDays: !!a.skipRestDays,
        active: true,
        createdDate: engine.todayStr(),
      });
    });
    return buildSnapshot();
  });

  ipcMain.handle('activities:update', (_e, id, patch) => {
    updateChild((c) => {
      const act = c.activities.find((x) => x.id === id);
      if (!act) return;
      Object.assign(act, {
        name: patch.name != null ? String(patch.name).trim() : act.name,
        emoji: patch.emoji || act.emoji,
        repeat: patch.repeat || act.repeat,
        durationMin: patch.durationMin !== undefined ? (Number(patch.durationMin) || null) : act.durationMin,
        timeStart: patch.timeStart !== undefined ? patch.timeStart : act.timeStart,
        timeEnd: patch.timeEnd !== undefined ? patch.timeEnd : act.timeEnd,
        skipRestDays: patch.skipRestDays !== undefined ? !!patch.skipRestDays : act.skipRestDays,
        active: patch.active !== undefined ? !!patch.active : act.active,
      });
    });
    scheduler.runReminderCheck();
    return buildSnapshot();
  });

  ipcMain.handle('activities:delete', (_e, id) => {
    updateChild((c) => { c.activities = c.activities.filter((x) => x.id !== id); });
    return buildSnapshot();
  });

  // —— 打卡 ——
  ipcMain.handle('checkin:do', (_e, activityId) => {
    const data = store.get();
    const child = store.getActiveChild();
    if (!child) return { ok: false, reason: 'no_child' };
    const today = engine.todayStr();
    const act = child.activities.find((x) => x.id === activityId);
    if (!act) return { ok: false, reason: 'not_found' };
    if (!engine.isDue(act, today)) return { ok: false, reason: 'not_due' };
    const existing = (child.checkins[today] || {})[activityId];
    if (existing && existing.locked) return { ok: false, reason: 'locked' };

    const requireConfirm = data.settings.requireConfirm !== false;
    const prevPoints = child.achievements.points;

    updateChild((c) => {
      c.checkins[today] = c.checkins[today] || {};
      c.checkins[today][activityId] = requireConfirm
        ? { status: 'pending', time: nowHM(), locked: false }
        : { status: 'confirmed', time: nowHM(), confirmedAt: new Date().toISOString(), locked: false };
    });

    // 待确认模式：不立即计入修为
    if (requireConfirm) {
      applyEvaluation();
      return { ok: true, pending: true, sound: 'checkin', snapshot: buildSnapshot() };
    }

    const { newly } = applyEvaluation();
    const snapshot = buildSnapshot();
    const result = {
      ok: true, pending: false,
      encouragement: enc.encourage({ age: snapshot.age, gender: child.gender }),
      near: snapshot.achievements.near.map((h) => enc.nearAchievementHint(h.name, h.remaining,
        h.type.includes('streak') ? '天' : '次')),
      points: snapshot.points,
      allDone: snapshot.today.allDone,
      snapshot,
      ...celebration(prevPoints, snapshot, newly),
    };
    if (result.allDone) {
      result.tomorrowMsg = enc.allDoneTomorrow(snapshot.today.tomorrowPlan);
      scheduler.notify('今天全部完成啦 🎉', result.tomorrowMsg);
    }
    return result;
  });

  ipcMain.handle('checkin:undo', (_e, activityId) => {
    const today = engine.todayStr();
    const child = store.getActiveChild();
    if (!child) return { ok: false };
    const existing = (child.checkins[today] || {})[activityId];
    if (existing && existing.locked) return { ok: false, reason: 'locked' };
    updateChild((c) => { if (c.checkins[today]) delete c.checkins[today][activityId]; });
    applyEvaluation();
    return { ok: true, snapshot: buildSnapshot() };
  });

  // 家长确认一条打卡 -> 计入修为并庆祝
  ipcMain.handle('confirm:do', (_e, date, activityId) => {
    const child = store.getActiveChild();
    if (!child) return { ok: false };
    const rec = (child.checkins[date] || {})[activityId];
    if (!rec || rec.status !== 'pending') return { ok: false, reason: 'not_pending' };
    const prevPoints = child.achievements.points;
    updateChild((c) => {
      c.checkins[date][activityId] = { ...c.checkins[date][activityId], status: 'confirmed', confirmedAt: new Date().toISOString() };
    });
    const { newly } = applyEvaluation();
    const snapshot = buildSnapshot();
    const result = { ok: true, points: snapshot.points, snapshot, ...celebration(prevPoints, snapshot, newly) };
    if (result.breakthrough) {
      scheduler.notify('境界突破！☯', `恭喜突破到「${result.breakthrough.toName}」，修为更进一步！`);
    }
    if (newly.length) {
      scheduler.notify('解锁新成就！' + newly[0].medal, `「${newly[0].name}」${newly[0].desc}`);
    }
    return result;
  });

  ipcMain.handle('confirm:reject', (_e, date, activityId) => {
    const today = engine.todayStr();
    updateChild((c) => {
      if (!c.checkins[date]) return;
      const rec = c.checkins[date][activityId];
      if (!rec || rec.status !== 'pending') return;
      if (date < today) c.checkins[date][activityId] = { status: 'missed', done: false, locked: true, missed: true };
      else delete c.checkins[date][activityId];
    });
    applyEvaluation();
    return { ok: true, snapshot: buildSnapshot() };
  });

  ipcMain.handle('confirm:all', () => {
    const child = store.getActiveChild();
    if (!child) return { ok: false };
    const prevPoints = child.achievements.points;
    let count = 0;
    updateChild((c) => {
      const now = new Date().toISOString();
      for (const day of Object.values(c.checkins)) {
        for (const rec of Object.values(day)) {
          if (rec.status === 'pending') { rec.status = 'confirmed'; rec.confirmedAt = now; count += 1; }
        }
      }
    });
    const { newly } = applyEvaluation();
    const snapshot = buildSnapshot();
    return { ok: true, count, points: snapshot.points, snapshot, ...celebration(prevPoints, snapshot, newly) };
  });

  // 家长豁免（请假）：标记 from~to（to 可空=单天）为豁免日
  ipcMain.handle('exemption:add', (_e, from, to, reason) => {
    if (!from) return { ok: false };
    const end = to && to >= from ? to : from;
    updateChild((c) => {
      let d = from; let guard = 0;
      while (d <= end && guard < 400) {
        c.exemptions[d] = { reason: String(reason || '').trim() };
        d = engine.addDays(d, 1); guard += 1;
      }
    });
    applyEvaluation();
    return { ok: true, snapshot: buildSnapshot() };
  });

  ipcMain.handle('exemption:remove', (_e, date) => {
    updateChild((c) => { if (c.exemptions) delete c.exemptions[date]; });
    applyEvaluation();
    return { ok: true, snapshot: buildSnapshot() };
  });

  ipcMain.handle('calendar:get', (_e, year, month) => {
    const child = store.getActiveChild();
    const acts = child ? child.activities : [];
    const checkins = child ? child.checkins : {};
    const exemptions = (child && child.exemptions) || {};
    const first = new Date(year, month - 1, 1);
    const firstWeekday = first.getDay();
    const daysInMonth = new Date(year, month, 0).getDate();
    const { dayInfo, hasHolidayData } = require('./holidays');
    const days = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = engine.toDateStr(new Date(year, month - 1, d));
      const due = engine.dueActivities(acts, ds);
      const doneCount = due.filter((a) => engine.isDone(checkins, ds, a.id)).length;
      const pendingCount = due.filter((a) => engine.isPending(checkins, ds, a.id)).length;
      const info = dayInfo(ds);
      let status = 'none';
      if (exemptions[ds]) {
        status = 'exempt';
      } else if (due.length > 0) {
        if (doneCount === due.length) status = 'perfect';
        else if (doneCount > 0) status = 'partial';
        else if (pendingCount > 0) status = 'pending';
        else if (ds < engine.todayStr()) status = 'missed';
        else status = 'todo';
      }
      days.push({
        date: ds, day: d, dueCount: due.length, doneCount, pendingCount, status,
        exempt: !!exemptions[ds], exemptReason: exemptions[ds] ? (exemptions[ds].reason || '') : '',
        isToday: ds === engine.todayStr(),
        holidayName: info.holidayName, isRestDay: info.isRestDay, isMakeupWorkday: info.isMakeupWorkday,
      });
    }
    return { year, month, firstWeekday, days, holidayDataAvailable: hasHolidayData(year) };
  });

  ipcMain.handle('activity:stats', (_e, id, days) => {
    const child = store.getActiveChild();
    return child ? engine.activityStats(child, id, days || 30) : null;
  });

  ipcMain.handle('report:export', async () => {
    const child = store.getActiveChild();
    if (!child) return { ok: false };
    const snapshot = buildSnapshot();
    const html = report.buildReportHTML(child, snapshot, 30);

    const { canceled, filePath } = await dialog.showSaveDialog({
      title: '导出成长报告',
      defaultPath: `${child.name}-成长报告-${engine.todayStr()}.pdf`,
      filters: [{ name: 'PDF 文档', extensions: ['pdf'] }],
    });
    if (canceled || !filePath) return { ok: false, canceled: true };

    const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
    try {
      await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
      const pdf = await win.webContents.printToPDF({
        printBackground: true, pageSize: 'A4',
        margins: { marginType: 'custom', top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 },
      });
      fs.writeFileSync(filePath, pdf);
    } finally {
      win.destroy();
    }
    return { ok: true, filePath };
  });

  ipcMain.handle('settings:set', (_e, patch) => {
    store.update((db) => { db.settings = { ...db.settings, ...patch }; });
    if (patch.openAtLogin !== undefined && typeof onSettingsChange === 'function') {
      onSettingsChange(store.get().settings);
    }
    return buildSnapshot();
  });

  // 仅用于开发/演示：给当前孩子填充示例活动
  ipcMain.handle('dev:seed', () => {
    updateChild((c) => {
      if (c.activities.length) return;
      const mk = (name, emoji, timeStart, timeEnd, repeat) => ({
        id: crypto.randomUUID(), name, emoji, repeat: repeat || { type: 'daily' },
        durationMin: 30, timeStart, timeEnd, skipRestDays: false, active: true,
        createdDate: engine.todayStr(),
      });
      c.activities.push(
        mk('家庭作业', '📚', '17:00', '19:00', { type: 'weekdays' }),
        mk('打架子鼓', '🥁', '19:30', '20:30'),
        mk('踢足球', '⚽', '16:00', '17:00', { type: 'weekend' }),
        mk('阅读 20 分钟', '📖', '20:30', '21:30'),
      );
    });
    return buildSnapshot();
  });
}

module.exports = { register, buildSnapshot, ageFromBirthdate };
