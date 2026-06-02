'use strict';

// 修仙境界体系（取材《凡人修仙传》）。
// 孩子的累计"修为"（即内部积分）决定其总境界，从「炼气一层」一路突破到「道祖」。
// 共 13 大境界、57 个小境界。早期（炼气）升级飞快给即时正反馈，越往后台阶越大，
// 让以"年"为跨度的坚持始终有更高的目标可追。

// 每个大境界：key、名称、小境界名列表、enter(进入首个小境界所需累计修为)、step(每个小境界递增)、color
const REALMS = [
  { key: 'lianqi',   name: '炼气', color: '#5bbf6a', subs: ['一层', '二层', '三层', '四层', '五层', '六层', '七层', '八层', '九层', '十层', '十一层', '十二层'], enter: 0,     step: 15 },
  { key: 'zhuji',    name: '筑基', color: '#8a98a8', subs: ['初期', '中期', '后期', '圆满'], enter: 220,   step: 60 },
  { key: 'jiedan',   name: '结丹', color: '#e0a73a', subs: ['初期', '中期', '后期', '圆满'], enter: 520,   step: 110 },
  { key: 'yuanying', name: '元婴', color: '#3fc6b6', subs: ['初期', '中期', '后期', '圆满'], enter: 1050,  step: 180 },
  { key: 'huashen',  name: '化神', color: '#5b9bff', subs: ['初期', '中期', '后期', '圆满'], enter: 1900,  step: 280 },
  { key: 'lianxu',   name: '炼虚', color: '#7a8cff', subs: ['初期', '中期', '后期', '圆满'], enter: 3200,  step: 420 },
  { key: 'heti',     name: '合体', color: '#b06bd6', subs: ['初期', '中期', '后期', '圆满'], enter: 5100,  step: 620 },
  { key: 'dacheng',  name: '大乘', color: '#d24b8f', subs: ['初期', '中期', '后期', '圆满'], enter: 7800,  step: 880 },
  { key: 'zhenxian', name: '真仙', color: '#ff9f43', subs: ['初期', '中期', '后期', '圆满'], enter: 11800, step: 1300 },
  { key: 'jinxian',  name: '金仙', color: '#f4c430', subs: ['初期', '中期', '后期', '圆满'], enter: 17500, step: 1900 },
  { key: 'yuxian',   name: '玉仙', color: '#48c9c2', subs: ['初期', '中期', '后期', '圆满'], enter: 26000, step: 2700 },
  { key: 'daluo',    name: '大罗', color: '#b388ff', subs: ['初期', '中期', '后期', '圆满'], enter: 38000, step: 3900 },
  { key: 'daozu',    name: '时间道祖', color: '#ffd24d', subs: [''], enter: 60000, step: 0 },
];

// 展开成扁平的 57 级阶梯
const LEVELS = [];
for (const r of REALMS) {
  r.subs.forEach((sub, j) => {
    const fullName = sub ? `${r.name}${sub}` : r.name;
    LEVELS.push({
      index: LEVELS.length,
      realmKey: r.key,
      realmName: r.name,
      subName: sub,
      fullName,
      threshold: r.enter + j * r.step,
      color: r.color,
    });
  });
}

// 根据累计修为，返回当前境界及到下一境界的进度
function levelForPoints(points) {
  let idx = 0;
  for (let i = 0; i < LEVELS.length; i++) {
    if (points >= LEVELS[i].threshold) idx = i;
    else break;
  }
  const level = LEVELS[idx];
  const next = LEVELS[idx + 1] || null;
  const prevThreshold = level.threshold;
  const nextThreshold = next ? next.threshold : level.threshold;
  const span = Math.max(1, nextThreshold - prevThreshold);
  const toNext = next ? Math.max(0, nextThreshold - points) : 0;
  const progressPct = next ? Math.min(100, Math.round(((points - prevThreshold) / span) * 100)) : 100;
  return {
    index: idx,
    realmKey: level.realmKey,
    realmName: level.realmName,
    subName: level.subName,
    fullName: level.fullName,
    color: level.color,
    threshold: level.threshold,
    next,
    prevThreshold,
    nextThreshold,
    toNext,
    progressPct,
    isMax: !next,
    totalLevels: LEVELS.length,
  };
}

// 13 个大境界的概览（用于"境界阶梯"展示）
function realmSummary(points) {
  const cur = levelForPoints(points);
  return REALMS.map((r) => ({
    name: r.name,
    color: r.color,
    enter: r.enter,
    reached: points >= r.enter,
    current: r.key === cur.realmKey,
  }));
}

module.exports = { REALMS, LEVELS, levelForPoints, realmSummary };
