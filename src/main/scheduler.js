'use strict';

const { Notification, powerMonitor } = require('electron');
const store = require('./store');
const engine = require('./engine');
const enc = require('../shared/encouragements');

// 提醒 / 历史锁定 / 休眠唤醒处理。
//
// 关于需求里的"难点"（电脑关机/休眠）的设计取舍：
//  1) 电脑整天关机/休眠：桌面应用无法在关机时运行。因此我们不依赖"实时定时器"作为唯一手段，
//     而是在【每次启动】和【每次唤醒/解锁】时执行 reconcile()：把所有"已经过去的日子"定稿
//     （已完成保持已完成，未完成则锁定为未完成且不可修改）。这样即使孩子一整天没开电脑，
//     第二天打开时历史也会被正确结算，且给出温和的鼓励而非指责。
//  2) 考勤时段电脑在睡眠、稍后（仍在当天）打开：监听 powerMonitor 的 resume/unlock 事件，
//     唤醒后立即重新检查当天待办：若某项已超过考勤时段仍未完成则提醒补卡；若全部完成则提示明天安排。
//  3) 时间类定时器只是"锦上添花"：在应用运行期间，到达考勤时段结束点时主动提醒。

let sendToRenderer = () => {};
let timers = [];

function clearTimers() {
  timers.forEach((t) => clearTimeout(t));
  timers = [];
}

function notify(title, body, { silent = false } = {}) {
  try {
    if (Notification.isSupported()) {
      const n = new Notification({ title, body, silent });
      n.on('click', () => sendToRenderer('focus-window'));
      n.show();
    }
  } catch (_) { /* 通知不可用时静默忽略 */ }
}

// 把所有过去的日子定稿：未完成的应做项目锁定为未完成。
// 返回是否存在"昨天有漏打卡"，用于给孩子一句温和的提示。
// 把每个孩子过去的日子定稿：未完成的应做项目锁定为未完成。
// 返回当前孩子"昨天是否有漏打卡"，用于温和提示。
function reconcile() {
  const today = engine.todayStr();
  const yesterday = engine.addDays(today, -1);
  let lockedMissedYesterday = false;

  store.update((db) => {
    for (const child of db.children) {
      if (!child.activities.length) continue;
      const dates = Object.keys(child.checkins).sort();
      const earliestCreated = child.activities.map((a) => a.createdDate).filter(Boolean).sort()[0];
      let d = dates[0] || earliestCreated || today;
      while (d < today) {
        if (child.exemptions && child.exemptions[d]) { d = engine.addDays(d, 1); continue; } // 豁免日不锁为未完成
        const due = engine.dueActivities(child.activities, d);
        if (due.length) {
          child.checkins[d] = child.checkins[d] || {};
          for (const a of due) {
            const rec = child.checkins[d][a.id];
            if (rec && engine.isConfirmedRec(rec)) {
              rec.locked = true;
            } else if (rec && rec.status === 'pending') {
              rec.locked = true; // 保留 pending，家长仍可确认
            } else {
              child.checkins[d][a.id] = { status: 'missed', done: false, time: null, locked: true, missed: true };
              if (d === yesterday && child.id === db.activeChildId) lockedMissedYesterday = true;
            }
          }
        }
        d = engine.addDays(d, 1);
      }
    }
  });

  return { lockedMissedYesterday };
}

function buildTomorrowPlan() {
  const child = store.getActiveChild();
  if (!child) return [];
  const tomorrow = engine.addDays(engine.todayStr(), 1);
  const due = engine.dueActivities(child.activities, tomorrow);
  return due
    .map((a) => ({ name: a.name, emoji: a.emoji, timeStart: a.timeStart }))
    .sort((x, y) => (x.timeStart || '99:99').localeCompare(y.timeStart || '99:99'));
}

// 当前孩子的当天待办状态
function todayStatus() {
  const child = store.getActiveChild();
  if (!child) return { due: [], pending: [], allDone: false };
  const today = engine.todayStr();
  const due = engine.dueActivities(child.activities, today);
  const pending = due.filter((a) => !engine.isDone(child.checkins, today, a.id));
  return { due, pending, allDone: due.length > 0 && pending.length === 0 };
}

// 检查当天：超时未完成 -> 提醒；并为接下来的时段安排定时器。
function runReminderCheck() {
  clearTimers();
  if (!store.getActiveChild()) return;
  const now = new Date();
  const nowHM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const { pending, allDone } = todayStatus();

  if (allDone) {
    return; // 全部完成的提醒由打卡流程即时给出，这里不重复
  }

  for (const a of pending) {
    const end = a.timeEnd || a.timeStart;
    if (end && end < nowHM) {
      // 已超过考勤时段仍未完成
      notify('该打卡啦 ⏰', enc.missedReminder(a.name));
    } else if (end) {
      // 安排到时段结束时提醒
      const target = new Date();
      const [h, m] = end.split(':').map(Number);
      target.setHours(h, m, 0, 0);
      const delay = target - now;
      if (delay > 0 && delay < 24 * 3600 * 1000) {
        timers.push(setTimeout(() => {
          const st = todayStatus();
          if (st.pending.some((p) => p.id === a.id)) {
            notify('该打卡啦 ⏰', enc.missedReminder(a.name));
            sendToRenderer('refresh');
          }
        }, delay));
      }
    }
  }
}

// 安排每天 0 点过后的结算
function scheduleMidnight() {
  const now = new Date();
  const next = new Date();
  next.setHours(24, 0, 30, 0); // 第二天 00:00:30
  const delay = next - now;
  timers.push(setTimeout(() => {
    onDayBoundary();
  }, delay));
}

function onDayBoundary() {
  const { lockedMissedYesterday } = reconcile();
  if (lockedMissedYesterday) {
    notify('新的一天 🌅', enc.lockedYesterdayNote());
  }
  sendToRenderer('refresh');
  runReminderCheck();
  scheduleMidnight();
}

// 应用启动 / 唤醒时统一入口
function refreshAll({ greet = false } = {}) {
  const { lockedMissedYesterday } = reconcile();
  if (greet && lockedMissedYesterday) {
    notify('新的一天 🌅', enc.lockedYesterdayNote());
  }
  runReminderCheck();
  sendToRenderer('refresh');
}

function init({ send }) {
  if (typeof send === 'function') sendToRenderer = send;

  powerMonitor.on('resume', () => refreshAll({ greet: true }));
  powerMonitor.on('unlock-screen', () => refreshAll({ greet: false }));

  refreshAll({ greet: true });
  scheduleMidnight();
}

module.exports = {
  init,
  reconcile,
  refreshAll,
  runReminderCheck,
  buildTomorrowPlan,
  todayStatus,
  notify,
  clearTimers,
};
