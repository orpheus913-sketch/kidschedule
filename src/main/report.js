'use strict';

const engine = require('./engine');
const cultivation = require('../shared/cultivation');
const { TIERS } = require('../shared/achievements');

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const REPEAT_LABEL = { daily: '每天', weekdays: '工作日', weekend: '周末', custom: '自定义' };
function repeatText(r) {
  if (!r) return '每天';
  if (r.type === 'custom') {
    const WK = ['日', '一', '二', '三', '四', '五', '六'];
    return '每' + (r.weekdays || []).map((w) => '周' + WK[w]).join('、');
  }
  return REPEAT_LABEL[r.type] || '每天';
}

// 生成一份可打印的成长报告 HTML（内联样式，自包含）
function buildReportHTML(child, snapshot, days = 30) {
  const p = { childName: child.name };
  const s = snapshot.stats;
  const today = engine.todayStr();
  const from = engine.addDays(today, -(days - 1));

  const perActivity = child.activities.map((a) => engine.activityStats(child, a.id, days));

  const lvl = cultivation.levelForPoints(snapshot.points, child.gender);
  const statCards = [
    ['当前境界', lvl.fullName],
    ['累计修为', snapshot.points],
    ['累计打卡', s.totalCheckins + ' 次'],
    ['当前连续', s.currentStreak + ' 天'],
    ['最长连续', s.maxStreak + ' 天'],
    ['完美日', s.perfectDays + ' 天'],
    ['已得成就', `${snapshot.achievements.unlockedCount} / ${snapshot.achievements.total}`],
  ];

  const unlocked = snapshot.achievements.all
    .filter((a) => a.unlocked)
    .sort((x, y) => (y.unlockedAt || '').localeCompare(x.unlockedAt || ''));

  const activityRows = perActivity.map((st) => `
    <tr>
      <td>${esc(st.emoji)} ${esc(st.name)}</td>
      <td>${esc(repeatText((child.activities.find((a) => a.id === st.id) || {}).repeat))}</td>
      <td class="num">${st.completionRate}%</td>
      <td class="num">${st.doneDays}/${st.dueDays}</td>
      <td class="num">${st.currentStreak} 天</td>
      <td class="num">${st.total} 次</td>
      <td>${miniHeat(st.series)}</td>
    </tr>`).join('');

  const achItems = unlocked.map((a) => `
    <span class="ach-pill" style="border-color:${a.tierColor}">
      <b>${esc(a.name)}</b> <small>${esc(a.tierLabel)}</small>
    </span>`).join('');

  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"/>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, "PingFang SC", sans-serif; color: #2f2b40; margin: 0; padding: 36px 40px; }
  h1 { font-size: 24px; margin: 0; }
  .meta { color: #8a85a3; font-size: 13px; margin: 6px 0 22px; }
  h2 { font-size: 16px; margin: 26px 0 12px; padding-bottom: 6px; border-bottom: 2px solid #efedf6; }
  .cards { display: flex; flex-wrap: wrap; gap: 10px; }
  .card { flex: 1 1 140px; background: #f6f5fb; border-radius: 12px; padding: 14px 16px; }
  .card .v { font-size: 22px; font-weight: 800; }
  .card .l { color: #8a85a3; font-size: 12px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 9px 8px; border-bottom: 1px solid #efedf6; }
  th { color: #8a85a3; font-weight: 700; }
  td.num, th.num { text-align: center; }
  .heat { display: inline-flex; gap: 2px; }
  .heat i { width: 9px; height: 9px; border-radius: 2px; display: inline-block; }
  .ach-pill { display: inline-block; border: 2px solid #ccc; border-radius: 999px; padding: 4px 12px; margin: 0 6px 8px 0; font-size: 12px; }
  .ach-pill small { color: #8a85a3; }
  .legend { color: #8a85a3; font-size: 11px; margin-top: 8px; }
  .foot { margin-top: 30px; color: #b7b3c8; font-size: 11px; text-align: center; }
</style></head><body>
  <h1>🌟 ${esc(p.childName || '小朋友')} 的成长报告</h1>
  <div class="meta">统计区间：${from} ~ ${today}（近 ${days} 天） · 生成时间：${new Date().toLocaleString('zh-CN')}</div>

  <h2>整体概览</h2>
  <div class="cards">${statCards.map(([l, v]) =>
    `<div class="card"><div class="v">${esc(v)}</div><div class="l">${esc(l)}</div></div>`).join('')}</div>

  <h2>各项目表现（近 ${days} 天）</h2>
  ${perActivity.length ? `<table>
    <thead><tr><th>项目</th><th>周期</th><th class="num">完成率</th><th class="num">完成/应做</th><th class="num">当前连续</th><th class="num">累计</th><th>近况</th></tr></thead>
    <tbody>${activityRows}</tbody></table>
    <div class="legend">近况方块（左旧右新）：绿=完成，红=未完成，灰=非计划日</div>`
    : '<div class="legend">还没有项目。</div>'}

  <h2>已获成就（${unlocked.length}）</h2>
  <div>${achItems || '<span class="legend">还没有解锁成就，继续加油！</span>'}</div>

  <div class="foot">由「凡人修仙」生成 · 坚持的每一天都值得被记录</div>
</body></html>`;
}

function miniHeat(series) {
  const color = { done: '#3cc486', missed: '#ff8a8a', todo: '#d9d6e6', off: '#eeecf4', extra: '#9ad6ff' };
  return `<span class="heat">${series.map((d) =>
    `<i style="background:${color[d.status] || '#eee'}"></i>`).join('')}</span>`;
}

module.exports = { buildReportHTML };
