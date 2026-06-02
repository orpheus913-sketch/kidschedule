'use strict';

const { ACHIEVEMENTS, requirementText } = require('../shared/achievements');
const { dayInfo } = require('./holidays');

const BASE_POINTS_PER_CHECKIN = 5;
const PERFECT_DAY_BONUS = 10;

// —— 日期工具（全部使用本地时区）——
function toDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function todayStr() {
  return toDateStr(new Date());
}
function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}
function weekday(dateStr) {
  return new Date(dateStr + 'T00:00:00').getDay(); // 0=周日
}

// 某活动在某天是否"应做"
function isDue(activity, dateStr) {
  if (!activity.active) return false;
  if (activity.createdDate && dateStr < activity.createdDate) return false;
  const info = dayInfo(dateStr);
  if (activity.skipRestDays && info.isRestDay) return false;
  const r = activity.repeat || { type: 'daily' };
  const w = weekday(dateStr);
  switch (r.type) {
    case 'daily':
      return true;
    case 'weekdays':
      return w >= 1 && w <= 5;
    case 'weekend':
      return w === 0 || w === 6;
    case 'custom':
      return Array.isArray(r.weekdays) && r.weekdays.includes(w);
    default:
      return true;
  }
}

function dueActivities(activities, dateStr) {
  return activities.filter((a) => isDue(a, dateStr));
}

// 一条记录是否"已确认"（只有已确认才计入修为/成就/连续/完美日）
function isConfirmedRec(rec) {
  return !!rec && (rec.status === 'confirmed' || (rec.status === undefined && rec.done === true));
}

// 当天某活动是否已确认完成
function isDone(checkins, dateStr, activityId) {
  const day = checkins[dateStr];
  return isConfirmedRec(day && day[activityId]);
}

// 当天某活动是否处于"待家长确认"
function isPending(checkins, dateStr, activityId) {
  const day = checkins[dateStr];
  return !!(day && day[activityId] && day[activityId].status === 'pending');
}

// 某天是否被家长豁免（请假）
function isExempt(data, dateStr) {
  return !!(data.exemptions && data.exemptions[dateStr]);
}

// prev 与 cur 之间（不含两端）的日子是否"全部是豁免日"——用于把连续桥接过去
function gapAllExempt(prev, cur, exemptions) {
  if (!exemptions) return false;
  let g = addDays(prev, 1);
  let guard = 0;
  while (g < cur && guard < 1000) {
    if (!exemptions[g]) return false;
    g = addDays(g, 1);
    guard += 1;
  }
  return true;
}

// —— 统计 ——
function computeStats(data) {
  const { activities, checkins } = data;
  const exemptions = data.exemptions || {};

  // 所有已完成打卡的记录
  let totalCheckins = 0;
  const perActivityCount = {};
  let earlyBird = 0;
  let weekendCheckins = 0;
  let holidayCheckins = 0;
  const doneDatesSet = new Set();
  const monthsSet = new Set();

  const actById = Object.fromEntries(activities.map((a) => [a.id, a]));

  for (const [dateStr, day] of Object.entries(checkins)) {
    const info = dayInfo(dateStr);
    for (const [activityId, rec] of Object.entries(day)) {
      if (!isConfirmedRec(rec)) continue;
      totalCheckins += 1;
      perActivityCount[activityId] = (perActivityCount[activityId] || 0) + 1;
      doneDatesSet.add(dateStr);
      monthsSet.add(dateStr.slice(0, 7));
      if (info.isWeekend) weekendCheckins += 1;
      if (info.isHoliday) holidayCheckins += 1;
      const act = actById[activityId];
      if (act && act.timeStart && rec.time && rec.time < act.timeStart) earlyBird += 1;
    }
  }

  const doneDates = [...doneDatesSet].sort();

  // 连续天数（历史最长）
  let maxStreak = 0;
  let cur = 0;
  let prev = null;
  let comebackSegments = 0;
  for (const d of doneDates) {
    // 相邻，或中间隔的全是豁免日 -> 视为连续（豁免日本身不计入天数）
    if (prev && (addDays(prev, 1) === d || gapAllExempt(prev, d, exemptions))) {
      cur += 1;
    } else {
      if (cur >= 3) comebackSegments += 1; // 上一段达到 3 天
      cur = 1;
    }
    if (cur > maxStreak) maxStreak = cur;
    prev = d;
  }
  if (cur >= 3) comebackSegments += 1;
  const comebacks = Math.max(0, comebackSegments - 1); // 第一段不算"回归"

  // 当前连续（用于"临近成就"提示）；豁免日不打断、也不计入
  let currentStreak = 0;
  {
    let d = todayStr();
    // 今天没打卡（且非豁免）则从昨天算起
    if (!doneDatesSet.has(d) && !exemptions[d]) d = addDays(d, -1);
    let guard = 0;
    while (guard < 4000) {
      if (doneDatesSet.has(d)) { currentStreak += 1; d = addDays(d, -1); }
      else if (exemptions[d]) { d = addDays(d, -1); } // 桥接，不计数
      else break;
      guard += 1;
    }
  }

  // 完美日：遍历有"应做项目"的日子
  let perfectDays = 0;
  let maxPerfectStreak = 0;
  let curPerfect = 0;
  if (doneDates.length || activities.length) {
    const start = doneDates[0] || todayStr();
    let d = start;
    const end = todayStr();
    while (d <= end) {
      if (exemptions[d]) { d = addDays(d, 1); continue; } // 豁免日跳过，不算完美也不打断完美连续
      const due = dueActivities(activities, d);
      if (due.length > 0) {
        const allDone = due.every((a) => isDone(checkins, d, a.id));
        if (allDone) {
          perfectDays += 1;
          curPerfect += 1;
          if (curPerfect > maxPerfectStreak) maxPerfectStreak = curPerfect;
        } else {
          curPerfect = 0;
        }
      }
      d = addDays(d, 1);
    }
  }

  const maxSingleActivity = Object.values(perActivityCount).reduce((m, v) => Math.max(m, v), 0);

  return {
    totalCheckins,
    maxStreak,
    currentStreak,
    perfectDays,
    maxPerfectStreak,
    maxSingleActivity,
    earlyBird,
    weekendCheckins,
    holidayCheckins,
    comebacks,
    monthsActive: monthsSet.size,
  };
}

// 把某种 goal 类型映射到统计值
function progressValue(goal, stats, points) {
  switch (goal.type) {
    case 'total_checkins': return stats.totalCheckins;
    case 'streak_days': return stats.maxStreak;
    case 'perfect_days': return stats.perfectDays;
    case 'perfect_streak': return stats.maxPerfectStreak;
    case 'single_activity': return stats.maxSingleActivity;
    case 'early_bird': return stats.earlyBird;
    case 'weekend_checkins': return stats.weekendCheckins;
    case 'holiday_checkins': return stats.holidayCheckins;
    case 'comeback': return stats.comebacks;
    case 'months_active': return stats.monthsActive;
    case 'points_reached': return points;
    default: return 0;
  }
}

// 评估所有成就；返回积分与每个成就的进度/解锁状态
function evaluate(data) {
  const stats = computeStats(data);

  // 先用非积分类成就计算积分，再评估积分类成就
  const nonPointAchs = ACHIEVEMENTS.filter((a) => a.goal.type !== 'points_reached');
  let unlockedPoints = 0;
  const unlockedIds = new Set();
  for (const a of nonPointAchs) {
    if (progressValue(a.goal, stats, 0) >= a.goal.n) {
      unlockedIds.add(a.id);
      unlockedPoints += a.points;
    }
  }
  const points =
    stats.totalCheckins * BASE_POINTS_PER_CHECKIN +
    stats.perfectDays * PERFECT_DAY_BONUS +
    unlockedPoints;

  for (const a of ACHIEVEMENTS) {
    if (a.goal.type === 'points_reached' && progressValue(a.goal, stats, points) >= a.goal.n) {
      unlockedIds.add(a.id);
    }
  }

  const list = ACHIEVEMENTS.map((a) => {
    const value = progressValue(a.goal, stats, points);
    return {
      ...a,
      unlocked: unlockedIds.has(a.id),
      progress: { value: Math.min(value, a.goal.n), n: a.goal.n },
    };
  });

  return { stats, points, unlockedIds, achievements: list };
}

// 单个项目的趋势统计（最近 days 天）
function activityStats(data, activityId, days = 30) {
  const act = data.activities.find((a) => a.id === activityId);
  if (!act) return null;
  const today = todayStr();
  const exemptions = data.exemptions || {};

  let total = 0;
  for (const day of Object.values(data.checkins)) {
    if (isConfirmedRec(day[activityId])) total += 1;
  }

  const series = [];
  let dueDays = 0;
  let doneDays = 0;
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(today, -i);
    if (exemptions[d]) { series.push({ date: d, due: false, done: false, status: 'exempt' }); continue; }
    const due = isDue(act, d);
    const done = isDone(data.checkins, d, activityId);
    if (due) {
      dueDays += 1;
      if (done) doneDays += 1;
    }
    let status = 'off';
    if (due) status = done ? 'done' : (d < today ? 'missed' : 'todo');
    else if (done) status = 'extra';
    series.push({ date: d, due, done, status });
  }

  // 当前连续（只看"应做日"，今天还没做不算中断；豁免日桥接不打断）
  let currentStreak = 0;
  let d = today;
  if (isDue(act, d) && !isDone(data.checkins, d, activityId)) d = addDays(d, -1);
  for (let guard = 0; guard < 4000; guard++) {
    if (act.createdDate && d < act.createdDate) break;
    if (exemptions[d]) { d = addDays(d, -1); continue; }
    if (isDue(act, d)) {
      if (isDone(data.checkins, d, activityId)) currentStreak += 1;
      else break;
    }
    d = addDays(d, -1);
  }

  const completionRate = dueDays ? Math.round((doneDays / dueDays) * 100) : 0;
  return {
    id: activityId, name: act.name, emoji: act.emoji,
    total, days, dueDays, doneDays, completionRate, currentStreak, series,
  };
}

// 找出"临近解锁"的成就（剩余 <= 阈值），用于提示孩子
function nearAchievements(data, evalResult, maxHints = 2) {
  const { achievements } = evalResult || evaluate(data);
  const hints = [];
  for (const a of achievements) {
    if (a.unlocked) continue;
    const remaining = a.progress.n - a.progress.value;
    if (remaining <= 0) continue;
    // 阈值：小目标剩 1~3，连续类剩 1~5
    const threshold = a.goal.type.includes('streak') ? 5 : 3;
    if (remaining <= threshold && a.progress.value > 0) {
      hints.push({ name: a.name, remaining, type: a.goal.type, medal: a.medal, requirement: requirementText(a.goal) });
    }
  }
  hints.sort((x, y) => x.remaining - y.remaining);
  return hints.slice(0, maxHints);
}

module.exports = {
  toDateStr,
  todayStr,
  addDays,
  weekday,
  isDue,
  dueActivities,
  isDone,
  isPending,
  isConfirmedRec,
  computeStats,
  activityStats,
  evaluate,
  nearAchievements,
  BASE_POINTS_PER_CHECKIN,
  PERFECT_DAY_BONUS,
};
