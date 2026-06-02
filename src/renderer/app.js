'use strict';

import { medalSVG } from './medals.js';

const api = window.api;

const state = {
  snapshot: null,
  view: 'today',
  cal: { year: new Date().getFullYear(), month: new Date().getMonth() + 1 },
  obGender: 'boy',
};

// —— 小工具 ——
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const REPEAT_LABEL = { daily: '每天', weekdays: '工作日', weekend: '周末', custom: '自定义' };

function repeatText(repeat) {
  if (!repeat) return '每天';
  if (repeat.type === 'custom') {
    return '每' + (repeat.weekdays || []).map((w) => '周' + WEEK[w]).join('、');
  }
  return REPEAT_LABEL[repeat.type] || '每天';
}

// —— Toast / Modal ——
function toast(msg, emoji = '🎉') {
  const layer = $('#toast-layer');
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span class="t-emoji">${esc(emoji)}</span><span>${esc(msg)}</span>`;
  layer.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 400);
  }, 3200);
}

function modal(html) {
  const layer = $('#modal-layer');
  layer.innerHTML = `<div class="modal-backdrop"></div><div class="modal-box">${html}</div>`;
  layer.classList.remove('hidden');
  layer.querySelector('.modal-backdrop').onclick = closeModal;
}
function closeModal() {
  const layer = $('#modal-layer');
  layer.classList.add('hidden');
  layer.innerHTML = '';
}

// —— 启动 ——
async function boot() {
  state.snapshot = await api.snapshot();
  if (!state.snapshot.profile) {
    showOnboarding();
  } else {
    showApp();
  }
  api.onMessage(async (channel) => {
    if (channel === 'refresh') {
      state.snapshot = await api.snapshot();
      if (state.snapshot.profile) renderView();
    }
  });
}

// —— 引导 ——
function showOnboarding() {
  $('#onboarding').classList.remove('hidden');
  $('#app').classList.add('hidden');
  $$('.gender-btn').forEach((b) => {
    b.onclick = () => {
      $$('.gender-btn').forEach((x) => x.classList.remove('selected'));
      b.classList.add('selected');
      state.obGender = b.dataset.gender;
    };
  });
  $('#ob-submit').onclick = async () => {
    const name = $('#ob-name').value.trim() || '小朋友';
    const birthdate = $('#ob-birth').value || null;
    const pin = $('#ob-pin').value.trim() || '1234';
    state.snapshot = await api.setupProfile({ childName: name, gender: state.obGender, birthdate, parentPin: pin });
    window.sfx.play('achievement');
    showApp();
  };
}

function applyTheme() {
  const theme = (state.snapshot.profile && state.snapshot.profile.theme) || 'boy';
  document.body.className = theme === 'girl' ? 'theme-girl' : 'theme-boy';
  window.sfx.setEnabled(state.snapshot.settings.soundOn);
}

function showApp() {
  $('#onboarding').classList.add('hidden');
  $('#app').classList.remove('hidden');
  applyTheme();

  $$('#child-tabs .tab').forEach((t) => {
    t.onclick = () => {
      state.view = t.dataset.view;
      $$('#child-tabs .tab').forEach((x) => x.classList.toggle('active', x === t));
      window.sfx.play('tap');
      renderView();
    };
  });
  $('#parent-entry').onclick = openParentGate;
  $('#child-switch').onclick = openChildSwitch;

  renderView();
}

function renderView() {
  const cv = state.snapshot.cultivation;
  $('#points-badge').innerHTML =
    `<span class="realm-chip" style="background:${cv.color}">☯ ${esc(cv.fullName)}</span>` +
    `<span class="xiuwei">修为 ${state.snapshot.points}</span>`;
  const pc = state.snapshot.pendingCount || 0;
  $('#parent-entry').innerHTML = '家长后台' + (pc ? ` <span class="pdot">${pc}</span>` : '');
  // 孩子切换器（多于 1 个孩子时高亮可点）
  const me = state.snapshot.profile;
  const sw = $('#child-switch');
  const multi = (state.snapshot.children || []).length > 1;
  sw.innerHTML = `${me.gender === 'girl' ? '👧' : '👦'} ${esc(me.childName)}${multi ? ' ▾' : ''}`;
  sw.classList.toggle('switchable', multi);
  const c = $('#content');
  switch (state.view) {
    case 'today': renderToday(c); break;
    case 'calendar': renderCalendar(c); break;
    case 'achievements': renderAchievements(c); break;
    case 'progress': renderProgress(c); break;
    case 'parent': renderParent(c); break;
  }
}

// —— 今天 ——
function renderToday(c) {
  const s = state.snapshot;
  const name = esc(s.profile.childName);
  const tasks = s.today.dueTasks;
  const doneCount = tasks.filter((t) => t.done).length;

  const hour = new Date().getHours();
  const greet = hour < 11 ? '早上好' : hour < 18 ? '下午好' : '晚上好';

  let body;
  if (s.today.exempt) {
    body = `<div class="banner exempt">🛡️ 今天请假休息${s.today.exemptReason ? '（' + esc(s.today.exemptReason) + '）' : ''}。
      好好养精蓄锐，今天不打卡也<b>不会打断你的连续</b>哦！🌿</div>`;
  } else if (tasks.length === 0) {
    body = `<div class="empty">今天没有安排的任务，去玩耍放松一下吧！🎈<br/>
      <span class="muted">（家长可以在「家长后台」添加每天的项目）</span></div>`;
  } else {
    body = `<div class="task-list">${tasks.map(taskCard).join('')}</div>`;
  }

  c.innerHTML = `
    <div class="hero">
      <div>
        <h2>${greet}，${name}！👋</h2>
        <p class="muted">今天完成了 <b>${doneCount}/${tasks.length}</b> 个任务${
          tasks.filter((t) => t.pending).length ? ` · <b>${tasks.filter((t) => t.pending).length}</b> 项待确认 ⏳` : ''}</p>
      </div>
      <div class="ring" style="--p:${tasks.length ? Math.round(doneCount / tasks.length * 100) : 0}">
        <span>${tasks.length ? Math.round(doneCount / tasks.length * 100) : 0}%</span>
      </div>
    </div>
    ${cultivationBar(s.cultivation, s.points)}
    ${s.today.allDone && tasks.length ? `<div class="banner success">🎉 今天全部完成！明天的安排：${
      s.today.tomorrowPlan.length
        ? s.today.tomorrowPlan.map((t) => `${t.emoji || ''}${esc(t.name)}${t.timeStart ? '(' + t.timeStart + ')' : ''}`).join('、')
        : '没有安排，好好休息～'}</div>` : ''}
    ${body}
    ${renderNearHints()}
  `;

  $$('.task-card .check-btn').forEach((btn) => {
    btn.onclick = () => doCheckin(btn.dataset.id);
  });
  $$('.task-card .undo-btn, .task-card .cancel-btn').forEach((btn) => {
    btn.onclick = () => undoCheckin(btn.dataset.id);
  });
}

function taskCard(t) {
  const requireConfirm = state.snapshot.settings.requireConfirm !== false;
  const time = t.timeStart ? `${t.timeStart}${t.timeEnd ? '–' + t.timeEnd : ''}` : '随时';
  const cls = t.done ? 'done' : (t.pending ? 'pending' : (t.locked ? 'locked' : ''));
  let action;
  if (t.done) {
    action = (!t.locked && !requireConfirm)
      ? `<button class="undo-btn" data-id="${t.id}">已完成 ✅</button>`
      : `<span class="done-tag">✅ 已确认${t.time ? ' ' + t.time : ''}</span>`;
  } else if (t.pending) {
    action = `<span class="pending-tag">⏳ 待家长确认</span><button class="cancel-btn" data-id="${t.id}">取消</button>`;
  } else if (t.locked) {
    action = `<span class="missed-tag">已锁定</span>`;
  } else {
    action = `<button class="check-btn" data-id="${t.id}">打卡</button>`;
  }
  return `
    <div class="task-card ${cls}">
      <div class="t-emoji-big">${esc(t.emoji)}</div>
      <div class="t-info">
        <div class="t-name">${esc(t.name)}</div>
        <div class="t-meta muted">⏰ ${time}${t.durationMin ? ' · ' + t.durationMin + '分钟' : ''}</div>
      </div>
      <div class="t-action">${action}</div>
    </div>`;
}

function cultivationBar(cv, points) {
  const tip = cv.isMax
    ? `已臻大道之巅 · ${esc(cv.fullName)}`
    : `再得 <b>${cv.toNext}</b> 修为，突破到「${esc(cv.next.fullName)}」`;
  return `
    <div class="cultivation" style="--cv:${cv.color}">
      <div class="cv-top">
        <span class="cv-realm">☯ 当前境界：<b>${esc(cv.fullName)}</b></span>
        <span class="cv-pts">修为 ${points}</span>
      </div>
      <div class="cv-bar"><i style="width:${cv.progressPct}%"></i></div>
      <div class="cv-tip muted">${tip}</div>
    </div>`;
}

function renderNearHints() {
  const near = state.snapshot.achievements.near;
  if (!near || !near.length) return '';
  return `<div class="hint-strip">${near.map((h) =>
    `<div class="hint">
       <div>${h.medal} 再坚持 ${h.remaining}${h.type && h.type.includes('streak') ? '天' : '次'}，解锁「${esc(h.name)}」！</div>
       ${h.requirement ? `<div class="hint-req muted">🎯 ${esc(h.requirement)}</div>` : ''}
     </div>`
  ).join('')}</div>`;
}

async function doCheckin(id) {
  const res = await api.checkin(id);
  if (!res.ok) {
    toast(res.reason === 'locked' ? '这天已经锁定，不能修改啦' : '现在不能打卡哦', '😊');
    return;
  }
  state.snapshot = res.snapshot;
  renderView();

  // 待家长确认模式：温和提示，不计修为、不庆祝
  if (res.pending) {
    window.sfx.play('checkin');
    toast('打卡成功！等爸爸妈妈确认后就正式记上啦 ⏳', '👍');
    return;
  }

  toast(res.encouragement, '🌟');
  celebrateFromResult(res);
}

function showCelebrations(queue) {
  if (!queue.length) return;
  const item = queue.shift();
  const next = () => showCelebrations(queue);
  if (item.type === 'breakthrough') showBreakthroughModal(item.data, next);
  else showAchievementModal(item.data, next);
}

function showBreakthroughModal(b, onClose) {
  window.sfx.play('achievement');
  modal(`
    <div class="bt-pop" style="--bt:${b.color}">
      <div class="bt-aura">☯</div>
      <div class="bt-tag">境界突破</div>
      <div class="bt-flow"><span>${esc(b.fromName)}</span><span class="bt-arrow">➜</span><b>${esc(b.toName)}</b></div>
      <p class="bt-desc">${b.isMax ? '已臻大道之巅，修为圆满，万古长存！' : '修为更进一步，离仙道又近了一步！'}</p>
      <button class="primary big" id="bt-ok">继续修炼 ✨</button>
    </div>`);
  $('#bt-ok').onclick = () => { closeModal(); onClose && onClose(); };
}

function showAchievementModal(a, onClose) {
  if (Array.isArray(a)) a = a[0];
  modal(`
    <div class="ach-pop">
      <div class="ach-medal">${medalSVG(a, { size: 150, unlocked: true })}</div>
      <h2>解锁新成就！</h2>
      <div class="ach-name">${esc(a.name)}</div>
      <p class="ach-desc">${esc(a.desc)}</p>
      ${a.requirement ? `<div class="ach-req">🎯 达成条件：${esc(a.requirement)}</div>` : ''}
      <div class="ach-points">+${a.points} 修为</div>
      <button class="primary" id="ach-ok">太棒啦！</button>
    </div>`);
  $('#ach-ok').onclick = () => { closeModal(); onClose && onClose(); };
}

async function undoCheckin(id) {
  const res = await api.undoCheckin(id);
  if (res.ok) {
    state.snapshot = res.snapshot;
    renderView();
  } else {
    toast('已锁定，不能取消', '😊');
  }
}

// —— 日历 ——
async function renderCalendar(c) {
  const { year, month } = state.cal;
  const cal = await api.getCalendar(year, month);
  const cells = [];
  for (let i = 0; i < cal.firstWeekday; i++) cells.push('<div class="cal-cell empty"></div>');
  for (const d of cal.days) {
    const marks = {
      perfect: '⭐', partial: '🔸', pending: '⏳', missed: '·', todo: '○', exempt: '🛡️', none: '',
    };
    const sub = d.exempt ? `<span class="cal-exempt">请假</span>`
      : (d.holidayName ? `<span class="cal-holiday">${esc(d.holidayName)}</span>`
      : (d.isMakeupWorkday ? `<span class="cal-makeup">班</span>` : ''));
    cells.push(`
      <div class="cal-cell ${d.status} ${d.isToday ? 'today' : ''} ${d.isRestDay ? 'rest' : ''}">
        <span class="cal-day">${d.day}</span>
        <span class="cal-mark">${marks[d.status] || ''}</span>
        ${d.dueCount ? `<span class="cal-count">${d.doneCount}/${d.dueCount}</span>` : ''}
        ${sub}
      </div>`);
  }
  c.innerHTML = `
    <div class="cal-head">
      <button class="ghost" id="cal-prev">◀</button>
      <h2>${year} 年 ${month} 月</h2>
      <button class="ghost" id="cal-next">▶</button>
    </div>
    <div class="cal-weekdays">${WEEK.map((w) => `<div>周${w}</div>`).join('')}</div>
    <div class="cal-grid">${cells.join('')}</div>
    ${cal.holidayDataAvailable ? '' :
      `<div class="banner tip">📅 ${year} 年的法定节假日数据尚未更新，周末仍会正常标注，但暂不显示具体节假日与调休安排。</div>`}
    <div class="cal-legend muted">⭐ 完美 &nbsp; 🔸 部分完成 &nbsp; ○ 待完成 &nbsp; · 未完成（已锁定）&nbsp; 🛡️ 请假</div>
  `;
  $('#cal-prev').onclick = () => { shiftMonth(-1); };
  $('#cal-next').onclick = () => { shiftMonth(1); };
}
function shiftMonth(delta) {
  let { year, month } = state.cal;
  month += delta;
  if (month < 1) { month = 12; year--; }
  if (month > 12) { month = 1; year++; }
  state.cal = { year, month };
  renderView();
}

// —— 成就墙（按大境界顺序分组：炼气 → 道祖）——
function renderAchievements(c) {
  const a = state.snapshot.achievements;
  const cur = state.snapshot.cultivation;
  const byTier = {};
  for (const item of a.all) (byTier[item.tier] = byTier[item.tier] || []).push(item);

  const sections = (a.tiers || []).map((t) => {
    const items = byTier[t.key] || [];
    if (!items.length) return '';
    const got = items.filter((i) => i.unlocked).length;
    const isCur = cur && cur.realmKey === t.key;
    return `
      <h3 class="cat-title" style="border-color:${t.color}">
        <span class="tier-dot" style="background:${t.color}"></span>${esc(t.label)}境
        <span class="muted">(${got}/${items.length})</span>
        ${isCur ? '<span class="cur-tag">当前境界</span>' : ''}
      </h3>
      <div class="ach-grid">${items.map(achCard).join('')}</div>`;
  }).join('');

  c.innerHTML = `
    <div class="ach-summary">
      <div class="ach-stat"><b>${a.unlockedCount}</b><span>已解锁</span></div>
      <div class="ach-stat"><b>${a.total}</b><span>总成就</span></div>
      <div class="ach-stat"><b>${state.snapshot.points}</b><span>修为</span></div>
    </div>
    ${sections}
  `;
}
function achCard(a) {
  const pct = Math.round(a.progress.value / a.progress.n * 100);
  return `
    <div class="ach-card ${a.unlocked ? 'unlocked' : 'locked'}" style="--tier:${a.tierColor}" title="${esc(a.desc)}">
      <div class="ac-medal">${medalSVG(a, { size: 96, unlocked: a.unlocked })}</div>
      <div class="ac-name">${esc(a.name)}</div>
      <div class="ac-tier muted">${esc(a.category)}</div>
      <div class="ac-howto">🎯 ${esc(a.requirement)}</div>
      ${a.unlocked
        ? `<div class="ac-desc">${esc(a.desc)}</div>`
        : `<div class="ac-progress"><div class="bar"><i style="width:${pct}%"></i></div><span>${a.progress.value}/${a.progress.n}</span></div>`}
    </div>`;
}

// —— 我的修炼 ——
function renderProgress(c) {
  const s = state.snapshot.stats;
  const cards = [
    ['🔥', '当前连续', s.currentStreak + ' 天'],
    ['🏅', '最长连续', s.maxStreak + ' 天'],
    ['✅', '累计打卡', s.totalCheckins + ' 次'],
    ['🎯', '完美日', s.perfectDays + ' 天'],
    ['🌅', '提前完成', s.earlyBird + ' 次'],
    ['📆', '活跃月份', s.monthsActive + ' 个月'],
  ];
  const suggestion = buildSuggestion(s);
  const cv = state.snapshot.cultivation;
  const realms = state.snapshot.realms || [];
  c.innerHTML = `
    <h2>我的修炼 📈</h2>

    <div class="cv-card" style="--cv:${cv.color}">
      <div class="cv-card-head">
        <div>
          <div class="cv-card-realm">☯ ${esc(cv.fullName)}</div>
          <div class="muted">修为 ${state.snapshot.points} · 第 ${cv.index + 1}/${cv.totalLevels} 级</div>
        </div>
        ${cv.isMax ? `<div class="cv-max">${esc(cv.fullName)}巅峰</div>`
          : `<div class="cv-next muted">距「${esc(cv.next.fullName)}」<br/><b>${cv.toNext}</b> 修为</div>`}
      </div>
      <div class="cv-bar big"><i style="width:${cv.progressPct}%"></i></div>
      <div class="cv-ladder">${realms.map((r) =>
        `<span class="cv-step ${r.reached ? 'reached' : ''} ${r.current ? 'current' : ''}"
          style="--c:${r.color}">${esc(r.name)}</span>`).join('<span class="cv-sep">›</span>')}</div>
    </div>

    <div class="stat-grid">${cards.map(([e, label, val]) =>
      `<div class="stat-card"><div class="se">${e}</div><div class="sv">${val}</div><div class="sl muted">${label}</div></div>`
    ).join('')}</div>
    <div class="banner tip">💡 ${esc(suggestion)}</div>
  `;
}
function buildSuggestion(s) {
  if (s.totalCheckins === 0) return '还没有开始打卡哦，从今天的第一个小任务开始吧！';
  if (s.currentStreak === 0) return '昨天断了没关系，今天重新开始，连续 3 天就能拿到「三日之约」勋章！';
  if (s.currentStreak < 3) return `已经连续 ${s.currentStreak} 天啦，再坚持就能点燃连续火苗 🔥`;
  if (s.currentStreak < 7) return `连续 ${s.currentStreak} 天，很棒！冲一周试试，奖励在等你！`;
  if (s.perfectDays < 5) return '试着把一天里的每个任务都完成，体验"完美日"的成就感吧！';
  return `太厉害了，连续 ${s.currentStreak} 天！你已经是坚持小高手，保持下去！`;
}

// —— 家长后台 ——
function openParentGate() {
  modal(`
    <div class="gate">
      <h2>家长后台 🔐</h2>
      <p class="muted">请输入家长 PIN</p>
      <input id="gate-pin" type="password" inputmode="numeric" maxlength="6" />
      <div class="gate-msg" id="gate-msg"></div>
      <div class="row">
        <button class="ghost" id="gate-cancel">取消</button>
        <button class="primary" id="gate-ok">进入</button>
      </div>
    </div>`);
  const submit = async () => {
    const ok = await api.verifyPin($('#gate-pin').value.trim());
    if (ok) {
      closeModal();
      state.view = 'parent';
      $$('#child-tabs .tab').forEach((x) => x.classList.remove('active'));
      renderView();
    } else {
      $('#gate-msg').textContent = 'PIN 不对，再试一次～';
    }
  };
  $('#gate-ok').onclick = submit;
  $('#gate-cancel').onclick = closeModal;
  $('#gate-pin').onkeydown = (e) => { if (e.key === 'Enter') submit(); };
  $('#gate-pin').focus();
}

// —— 多孩子账号 ——
function openChildSwitch() {
  const s = state.snapshot;
  if (!s.children || s.children.length <= 1) return;
  modal(`
    <div class="child-switch">
      <h2>选择小朋友 👨‍👩‍👧‍👦</h2>
      <div class="cs-list">${s.children.map((c) => `
        <button class="cs-item ${c.id === s.activeChildId ? 'active' : ''}" data-id="${c.id}">
          <span class="cs-avatar">${c.gender === 'girl' ? '👧' : '👦'}</span>
          <span class="cs-info"><b>${esc(c.name)}</b><span class="muted">☯ ${esc(c.realmName)} · 修为 ${c.points}</span></span>
          ${c.id === s.activeChildId ? '<span class="cur-tag">当前</span>' : ''}
        </button>`).join('')}</div>
      <p class="muted" style="text-align:center;margin-top:12px;">添加 / 删除账号请到「家长后台」</p>
    </div>`);
  $$('.cs-item').forEach((b) => b.onclick = async () => {
    if (b.dataset.id === s.activeChildId) { closeModal(); return; }
    state.snapshot = await api.selectChild(b.dataset.id);
    closeModal();
    applyTheme();
    state.view = 'today';
    $$('#child-tabs .tab').forEach((x, i) => x.classList.toggle('active', i === 0));
    renderView();
    window.sfx.play('tap');
  });
}

function exemptRow(e) {
  return `
    <div class="act-row">
      <span class="ar-emoji">🛡️</span>
      <span class="ar-name">${esc(dateLabel(e.date))}</span>
      <span class="ar-meta muted">${e.reason ? esc(e.reason) : '请假'}</span>
      <span class="ar-actions"><button class="ghost small del-exempt" data-date="${e.date}">取消请假</button></span>
    </div>`;
}

function childRow(c) {
  const isCur = c.id === state.snapshot.activeChildId;
  return `
    <div class="act-row">
      <span class="ar-emoji">${c.gender === 'girl' ? '👧' : '👦'}</span>
      <span class="ar-name">${esc(c.name)}${isCur ? ' <span class="cur-tag">当前</span>' : ''}</span>
      <span class="ar-meta muted">☯ ${esc(c.realmName)} · 修为 ${c.points}</span>
      <span class="ar-actions">
        ${isCur ? '' : `<button class="ghost small switch-child" data-id="${c.id}">切换</button>`}
        <button class="ghost small del-child" data-id="${c.id}">删除</button>
      </span>
    </div>`;
}

function openAddChild() {
  let gender = 'boy';
  modal(`
    <div class="form">
      <h2>添加小朋友</h2>
      <label>名字<input id="ac-name" type="text" maxlength="12" placeholder="比如：朵朵" /></label>
      <label>性别
        <div class="gender-pick">
          <button type="button" class="gender-btn selected" data-g="boy">👦 小男生</button>
          <button type="button" class="gender-btn" data-g="girl">👧 小女生</button>
        </div>
      </label>
      <label>生日<input id="ac-birth" type="date" /></label>
      <div class="row"><button class="ghost" id="ac-cancel">取消</button><button class="primary" id="ac-save">添加</button></div>
    </div>`);
  $$('.gender-btn').forEach((b) => b.onclick = () => {
    $$('.gender-btn').forEach((x) => x.classList.remove('selected'));
    b.classList.add('selected'); gender = b.dataset.g;
  });
  $('#ac-cancel').onclick = closeModal;
  $('#ac-save').onclick = async () => {
    const res = await api.addChild({ childName: $('#ac-name').value.trim() || '小朋友', gender, birthdate: $('#ac-birth').value || null });
    if (!res.ok) { toast('最多 3 个孩子账号', '😊'); return; }
    state.snapshot = res.snapshot;
    closeModal();
    applyTheme();
    state.view = 'parent';
    renderView();
    toast('已添加新账号 ✅', '✅');
  };
}

function delChild(id) {
  const c = state.snapshot.children.find((x) => x.id === id);
  modal(`<div class="confirm">
    <h2>删除「${esc(c ? c.name : '')}」？</h2>
    <p class="muted">这个孩子的所有打卡、修为、成就都会被永久删除，不可恢复。</p>
    <div class="row"><button class="ghost" id="dc">取消</button><button class="danger" id="dy">删除</button></div>
  </div>`);
  $('#dc').onclick = closeModal;
  $('#dy').onclick = async () => {
    const res = await api.deleteChild(id);
    state.snapshot = res.snapshot;
    closeModal();
    if (!state.snapshot.profile) { showOnboarding(); return; } // 删光了 -> 回引导页
    applyTheme();
    state.view = 'parent';
    renderView();
    toast('已删除该账号', '😊');
  };
}

function renderParent(c) {
  const s = state.snapshot;
  c.innerHTML = `
    <div class="parent-head">
      <h2>家长后台</h2>
      <button class="ghost" id="back-child">← 返回孩子界面</button>
    </div>

    ${(s.settings.requireConfirm !== false || s.pending.length) ? `
    <div class="panel confirm-panel">
      <div class="panel-title">⏳ 待确认打卡 <span class="muted">(${s.pending.length})</span>
        ${s.pending.length ? '<button class="primary small" id="confirm-all">✅ 全部确认</button>' : ''}</div>
      ${s.pending.length
        ? `<div id="confirm-list">${s.pending.map(confirmRow).join('')}</div>`
        : '<div class="empty" style="padding:18px;">暂无待确认的打卡。孩子打卡后会出现在这里，确认后才正式计入修为 ✅</div>'}
    </div>` : ''}

    <div class="panel">
      <div class="panel-title">孩子账号 <span class="muted">(${s.children.length}/3)</span>
        ${s.canAddChild ? '<button class="primary small" id="add-child">+ 添加孩子</button>' : ''}</div>
      <div id="child-list">${s.children.map(childRow).join('')}</div>
    </div>

    <div class="panel">
      <div class="panel-title">${esc(s.profile.childName)} 的活动项目 <button class="primary small" id="add-act">+ 新增项目</button></div>
      <div id="act-list">${
        s.activities.length
          ? ''
          : '<div class="empty">还没有项目，点击右上角「新增项目」开始吧。<br/><button class="ghost" id="seed-btn">一键填充示例</button></div>'
      }</div>
    </div>

    <div class="panel">
      <div class="panel-title">🛡️ 请假 / 豁免 <span class="muted">请假日不打断连续，也不计为未完成</span></div>
      <div class="exempt-form">
        <label>开始<input type="date" id="ex-from" /></label>
        <label>结束（可空）<input type="date" id="ex-to" /></label>
        <label>原因（可空）<input type="text" id="ex-reason" maxlength="20" placeholder="如：生病" /></label>
        <button class="primary small" id="ex-add">标记请假</button>
      </div>
      <div id="exempt-list">${
        s.exemptions && s.exemptions.length
          ? s.exemptions.map(exemptRow).join('')
          : '<div class="muted" style="padding:10px 0;">还没有请假记录。孩子生病或外出时，在这里标记请假即可保护连续。</div>'
      }</div>
    </div>

    <div class="panel">
      <div class="panel-title">整体进展 <button class="primary small" id="export-report">📄 导出成长报告(PDF)</button></div>
      <div class="stat-grid">
        <div class="stat-card"><div class="se">☯</div><div class="sv" style="color:${s.cultivation.color}">${esc(s.cultivation.fullName)}</div><div class="sl muted">当前境界 · 修为 ${s.points}</div></div>
        <div class="stat-card"><div class="se">✅</div><div class="sv">${s.stats.totalCheckins}</div><div class="sl muted">累计打卡</div></div>
        <div class="stat-card"><div class="se">🔥</div><div class="sv">${s.stats.currentStreak} 天</div><div class="sl muted">当前连续</div></div>
        <div class="stat-card"><div class="se">🎯</div><div class="sv">${s.stats.perfectDays}</div><div class="sl muted">完美日</div></div>
        <div class="stat-card"><div class="se">🏅</div><div class="sv">${s.achievements.unlockedCount}</div><div class="sl muted">已得成就</div></div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-title">设置</div>
      <label class="switch-row"><span>🛡️ 打卡需要家长确认（防止孩子未完成就打卡）</span>
        <input type="checkbox" id="set-confirm" ${s.settings.requireConfirm !== false ? 'checked' : ''} /></label>
      <label class="switch-row"><span>🔊 打卡音效</span>
        <input type="checkbox" id="set-sound" ${s.settings.soundOn ? 'checked' : ''} /></label>
      <label class="switch-row"><span>🚀 开机自动启动（保证按时提醒）</span>
        <input type="checkbox" id="set-login" ${s.settings.openAtLogin ? 'checked' : ''} /></label>
      <label class="switch-row"><span>📌 关闭窗口后在后台运行（保留提醒）</span>
        <input type="checkbox" id="set-tray" ${s.settings.runInTray ? 'checked' : ''} /></label>
      <label class="switch-row"><span>🎨 界面风格</span>
        <select id="set-theme">
          <option value="boy" ${s.profile.theme === 'boy' ? 'selected' : ''}>男孩风（蓝色·恐龙）</option>
          <option value="girl" ${s.profile.theme === 'girl' ? 'selected' : ''}>女孩风（粉色·独角兽）</option>
        </select></label>
    </div>
  `;

  // 渲染活动行（带编辑/删除）
  if (s.activities.length) {
    $('#act-list').innerHTML = s.activities.map(actRow).join('');
    $$('#act-list .stat-act').forEach((b) => b.onclick = () => openActivityStats(s.activities.find(a => a.id === b.dataset.id)));
    $$('#act-list .edit-act').forEach((b) => b.onclick = () => openActivityForm(s.activities.find(a => a.id === b.dataset.id)));
    $$('#act-list .del-act').forEach((b) => b.onclick = () => delActivity(b.dataset.id));
  } else {
    const seed = $('#seed-btn');
    if (seed) seed.onclick = async () => { state.snapshot = await api.seed(); renderView(); };
  }

  // 孩子账号管理
  const addC = $('#add-child');
  if (addC) addC.onclick = openAddChild;
  $$('#child-list .switch-child').forEach((b) => b.onclick = async () => {
    state.snapshot = await api.selectChild(b.dataset.id); applyTheme(); renderView();
  });
  $$('#child-list .del-child').forEach((b) => b.onclick = () => delChild(b.dataset.id));

  // 请假 / 豁免
  $('#ex-add').onclick = async () => {
    const from = $('#ex-from').value;
    if (!from) { toast('请先选开始日期', '😊'); return; }
    const to = $('#ex-to').value || null;
    if (to && to < from) { toast('结束日期不能早于开始', '😊'); return; }
    const res = await api.addExemption(from, to, $('#ex-reason').value.trim());
    if (res.ok) { state.snapshot = res.snapshot; renderView(); toast('已标记请假 🛡️', '✅'); }
  };
  $$('#exempt-list .del-exempt').forEach((b) => b.onclick = async () => {
    const res = await api.removeExemption(b.dataset.date);
    if (res.ok) { state.snapshot = res.snapshot; renderView(); }
  });

  $('#back-child').onclick = () => {
    state.view = 'today';
    $$('#child-tabs .tab').forEach((x, i) => x.classList.toggle('active', i === 0));
    renderView();
  };
  $('#add-act').onclick = () => openActivityForm(null);
  $('#export-report').onclick = async (e) => {
    const btn = e.target;
    btn.disabled = true; btn.textContent = '生成中…';
    const res = await api.exportReport();
    btn.disabled = false; btn.textContent = '📄 导出成长报告(PDF)';
    if (res.ok) toast('报告已导出 📄', '✅');
    else if (!res.canceled) toast('导出失败，请重试', '😊');
  };
  $('#set-confirm').onchange = async (e) => { state.snapshot = await api.setSettings({ requireConfirm: e.target.checked }); renderView(); };
  $('#set-sound').onchange = async (e) => { state.snapshot = await api.setSettings({ soundOn: e.target.checked }); window.sfx.setEnabled(e.target.checked); };
  $('#set-login').onchange = async (e) => { state.snapshot = await api.setSettings({ openAtLogin: e.target.checked }); };
  $('#set-tray').onchange = async (e) => { state.snapshot = await api.setSettings({ runInTray: e.target.checked }); };
  $('#set-theme').onchange = async (e) => { state.snapshot = await api.updateProfile({ theme: e.target.value, gender: e.target.value }); applyTheme(); renderView(); };

  // 待确认队列
  const cAll = $('#confirm-all');
  if (cAll) cAll.onclick = confirmAllPending;
  $$('#confirm-list .ok-confirm').forEach((b) => b.onclick = () => confirmOne(b.dataset.date, b.dataset.id));
  $$('#confirm-list .no-confirm').forEach((b) => b.onclick = () => rejectOne(b.dataset.date, b.dataset.id));
}

function confirmRow(p) {
  return `
    <div class="confirm-row">
      <span class="cr-emoji">${esc(p.emoji)}</span>
      <span class="cr-name">${esc(p.name)}</span>
      <span class="cr-meta muted">${dateLabel(p.date)}${p.time ? ' · ' + p.time + ' 打卡' : ''}</span>
      <span class="cr-actions">
        <button class="primary small ok-confirm" data-date="${p.date}" data-id="${p.activityId}">确认</button>
        <button class="ghost small no-confirm" data-date="${p.date}" data-id="${p.activityId}">驳回</button>
      </span>
    </div>`;
}

function dateLabel(ds) {
  const today = todayStr();
  if (ds === today) return '今天';
  const d = new Date(today + 'T00:00:00'); d.setDate(d.getDate() - 1);
  const y = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (ds === y) return '昨天';
  return ds.slice(5); // MM-DD
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function confirmOne(date, id) {
  const res = await api.confirmCheckin(date, id);
  if (!res.ok) { toast('该打卡已处理', '😊'); return; }
  state.snapshot = res.snapshot;
  renderView();
  celebrateFromResult(res);
}

async function rejectOne(date, id) {
  const res = await api.rejectCheckin(date, id);
  if (res.ok) { state.snapshot = res.snapshot; renderView(); toast('已驳回这次打卡', '😊'); }
}

async function confirmAllPending() {
  const res = await api.confirmAll();
  if (res.ok) {
    state.snapshot = res.snapshot;
    renderView();
    toast(`已确认 ${res.count} 项打卡 ✅`, '✅');
    celebrateFromResult(res);
  }
}

// 根据返回结果播放音效并依次弹出庆祝（突破 + 新成就）
function celebrateFromResult(res) {
  if (res.sound) window.sfx.play(res.sound);
  const queue = [];
  if (res.breakthrough) queue.push({ type: 'breakthrough', data: res.breakthrough });
  (res.newlyUnlocked || []).forEach((a) => queue.push({ type: 'ach', data: a }));
  showCelebrations(queue);
}

function actRow(a) {
  const time = a.timeStart ? `${a.timeStart}${a.timeEnd ? '–' + a.timeEnd : ''}` : '随时';
  return `
    <div class="act-row">
      <span class="ar-emoji">${esc(a.emoji)}</span>
      <span class="ar-name">${esc(a.name)}</span>
      <span class="ar-meta muted">${esc(repeatText(a.repeat))} · ⏰${time}${a.durationMin ? ' · ' + a.durationMin + '分' : ''}</span>
      <span class="ar-actions">
        <button class="ghost small stat-act" data-id="${a.id}">趋势</button>
        <button class="ghost small edit-act" data-id="${a.id}">编辑</button>
        <button class="ghost small del-act" data-id="${a.id}">删除</button>
      </span>
    </div>`;
}

const EMOJIS = ['📚', '🥁', '⚽', '📖', '🎹', '🏊', '🎨', '🧮', '🦷', '🛏️', '🧹', '🏃', '🎻', '✏️', '🌙', '🍎'];

function openActivityForm(act) {
  const isEdit = !!act;
  const a = act || { emoji: '⭐', repeat: { type: 'daily' } };
  const wk = (a.repeat && a.repeat.weekdays) || [];
  modal(`
    <div class="form">
      <h2>${isEdit ? '编辑项目' : '新增项目'}</h2>
      <label>名称<input id="f-name" type="text" maxlength="16" value="${esc(a.name || '')}" placeholder="如：家庭作业" /></label>
      <label>图标
        <div class="emoji-pick" id="f-emoji">${EMOJIS.map((e) =>
          `<button type="button" class="ep ${e === a.emoji ? 'sel' : ''}" data-e="${e}">${e}</button>`).join('')}</div>
      </label>
      <label>重复
        <select id="f-repeat">
          <option value="daily" ${a.repeat.type === 'daily' ? 'selected' : ''}>每天</option>
          <option value="weekdays" ${a.repeat.type === 'weekdays' ? 'selected' : ''}>工作日（周一~周五）</option>
          <option value="weekend" ${a.repeat.type === 'weekend' ? 'selected' : ''}>周末</option>
          <option value="custom" ${a.repeat.type === 'custom' ? 'selected' : ''}>自定义</option>
        </select>
      </label>
      <div id="f-weekdays" class="weekday-pick ${a.repeat.type === 'custom' ? '' : 'hidden'}">
        ${WEEK.map((w, i) => `<label class="wd"><input type="checkbox" value="${i}" ${wk.includes(i) ? 'checked' : ''}/>周${w}</label>`).join('')}
      </div>
      <div class="row2">
        <label>开始时间<input id="f-start" type="time" value="${esc(a.timeStart || '')}" /></label>
        <label>结束时间<input id="f-end" type="time" value="${esc(a.timeEnd || '')}" /></label>
      </div>
      <label>时长（分钟）<input id="f-dur" type="number" min="0" value="${a.durationMin || ''}" /></label>
      <label class="switch-row"><span>休息日/节假日不安排</span><input type="checkbox" id="f-skip" ${a.skipRestDays ? 'checked' : ''}/></label>
      <div class="row">
        <button class="ghost" id="f-cancel">取消</button>
        <button class="primary" id="f-save">保存</button>
      </div>
    </div>`);

  let emoji = a.emoji;
  $$('#f-emoji .ep').forEach((b) => b.onclick = () => {
    $$('#f-emoji .ep').forEach((x) => x.classList.remove('sel'));
    b.classList.add('sel'); emoji = b.dataset.e;
  });
  $('#f-repeat').onchange = (e) => {
    $('#f-weekdays').classList.toggle('hidden', e.target.value !== 'custom');
  };
  $('#f-cancel').onclick = closeModal;
  $('#f-save').onclick = async () => {
    const type = $('#f-repeat').value;
    const repeat = { type };
    if (type === 'custom') {
      repeat.weekdays = $$('#f-weekdays input:checked').map((i) => Number(i.value));
      if (!repeat.weekdays.length) { toast('请至少选一天', '😊'); return; }
    }
    const payload = {
      name: $('#f-name').value.trim() || '新项目',
      emoji,
      repeat,
      timeStart: $('#f-start').value || null,
      timeEnd: $('#f-end').value || null,
      durationMin: $('#f-dur').value || null,
      skipRestDays: $('#f-skip').checked,
    };
    state.snapshot = isEdit
      ? await api.updateActivity(act.id, payload)
      : await api.addActivity(payload);
    closeModal();
    renderView();
  };
}

async function openActivityStats(act) {
  const st = await api.activityStats(act.id, 30);
  if (!st) { toast('暂无数据', '😊'); return; }
  const heatColor = { done: '#3cc486', missed: '#ff8a8a', todo: '#d9d6e6', off: '#eeecf4', extra: '#9ad6ff' };
  const heat = st.series.map((d) =>
    `<i style="background:${heatColor[d.status] || '#eee'}" title="${d.date}"></i>`).join('');
  modal(`
    <div class="stats-modal">
      <h2>${esc(act.emoji)} ${esc(act.name)} · 近 30 天</h2>
      <div class="mini-stats">
        <div><b>${st.completionRate}%</b><span>完成率</span></div>
        <div><b>${st.currentStreak}</b><span>当前连续</span></div>
        <div><b>${st.doneDays}/${st.dueDays}</b><span>完成/应做</span></div>
        <div><b>${st.total}</b><span>累计打卡</span></div>
      </div>
      <div class="rate-bar"><i style="width:${st.completionRate}%"></i></div>
      <div class="heat-label muted">每日表现（左旧 → 右新）</div>
      <div class="heat-grid">${heat}</div>
      <div class="heat-legend muted">
        <span><i style="background:#3cc486"></i>完成</span>
        <span><i style="background:#ff8a8a"></i>未完成</span>
        <span><i style="background:#d9d6e6"></i>待完成</span>
        <span><i style="background:#eeecf4"></i>非计划日</span>
      </div>
      <div class="row"><button class="primary" id="st-close">关闭</button></div>
    </div>`);
  $('#st-close').onclick = closeModal;
}

async function delActivity(id) {
  modal(`<div class="confirm"><h2>删除项目？</h2><p class="muted">历史打卡记录会保留。</p>
    <div class="row"><button class="ghost" id="dc">取消</button><button class="danger" id="dy">删除</button></div></div>`);
  $('#dc').onclick = closeModal;
  $('#dy').onclick = async () => { state.snapshot = await api.deleteActivity(id); closeModal(); renderView(); };
}

boot();
