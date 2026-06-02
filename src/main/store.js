'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// 极简本地存储：所有数据存在 userData 下的一个 JSON 文件里。
// 数据结构（v2，多孩子）：
// {
//   version: 2,
//   parentPin: '1234',                 // 家庭级家长 PIN（所有孩子共用）
//   settings: { soundOn, openAtLogin, runInTray, requireConfirm },
//   children: [                        // 最多 3 个孩子，各自独立
//     { id, name, gender, birthdate, theme,
//       activities:[], checkins:{}, achievements:{unlocked,points}, createdAt }
//   ],
//   activeChildId,                     // 当前选中的孩子
// }

const MAX_CHILDREN = 3;

let filePath = null;
let data = null;

function defaultData() {
  return {
    version: 2,
    parentPin: null,
    settings: { soundOn: true, openAtLogin: true, runInTray: true, requireConfirm: true },
    children: [],
    activeChildId: null,
  };
}

function newChild(payload = {}) {
  const gender = payload.gender === 'girl' ? 'girl' : 'boy';
  return {
    id: crypto.randomUUID(),
    name: String(payload.childName || payload.name || '小朋友').trim() || '小朋友',
    gender,
    birthdate: payload.birthdate || null,
    theme: payload.theme || gender,
    activities: [],
    checkins: {},
    achievements: { unlocked: {}, points: 0 },
    exemptions: {}, // { 'YYYY-MM-DD': { reason } } 家长豁免（请假）的日子
    createdAt: new Date().toISOString(),
  };
}

// 打卡记录状态迁移：老的 done:true/false -> status
function migrateCheckins(checkins) {
  for (const day of Object.values(checkins || {})) {
    for (const rec of Object.values(day)) {
      if (rec.status) continue;
      if (rec.done === true) rec.status = 'confirmed';
      else if (rec.done === false) rec.status = 'missed';
    }
  }
}

function migrate(d) {
  // 设置默认值补齐
  d.settings = { ...defaultData().settings, ...(d.settings || {}) };
  if (!Array.isArray(d.children)) d.children = [];

  // v1（单孩子）-> v2（多孩子）
  if (d.profile && d.children.length === 0) {
    const p = d.profile;
    d.children = [{
      id: crypto.randomUUID(),
      name: p.childName || '小朋友',
      gender: p.gender || 'boy',
      birthdate: p.birthdate || null,
      theme: p.theme || p.gender || 'boy',
      activities: d.activities || [],
      checkins: d.checkins || {},
      achievements: d.achievements || { unlocked: {}, points: 0 },
      createdAt: new Date().toISOString(),
    }];
    d.activeChildId = d.children[0].id;
    if (!d.parentPin) d.parentPin = p.parentPin || null;
  }
  // 清理旧的顶层字段
  delete d.profile; delete d.activities; delete d.checkins; delete d.achievements;

  // 规整每个孩子
  for (const c of d.children) {
    if (!Array.isArray(c.activities)) c.activities = [];
    if (!c.checkins) c.checkins = {};
    if (!c.achievements) c.achievements = { unlocked: {}, points: 0 };
    if (!c.exemptions) c.exemptions = {};
    if (!c.theme) c.theme = c.gender || 'boy';
    migrateCheckins(c.checkins);
  }
  if (!d.activeChildId && d.children.length) d.activeChildId = d.children[0].id;
  d.version = 2;
  return d;
}

function init(userDataDir) {
  filePath = path.join(userDataDir, 'kid-habits-data.json');
  let raw = null;
  try { raw = fs.readFileSync(filePath, 'utf8'); } catch (_) { /* not found */ }
  // 兼容旧产品名（成长打卡）的数据目录
  if (raw == null) {
    const legacy = path.join(path.dirname(userDataDir), '成长打卡', 'kid-habits-data.json');
    try { raw = fs.readFileSync(legacy, 'utf8'); } catch (_) { /* ignore */ }
  }
  if (raw != null) {
    try { data = migrate({ ...defaultData(), ...JSON.parse(raw) }); }
    catch (_) { data = defaultData(); }
  } else {
    data = defaultData();
  }
  save();
  return data;
}

function get() {
  return data;
}

function getActiveChild() {
  if (!data) return null;
  return data.children.find((c) => c.id === data.activeChildId) || data.children[0] || null;
}

function save() {
  if (!filePath) return;
  const tmp = filePath + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function update(mutator) {
  mutator(data);
  save();
  return data;
}

module.exports = { init, get, getActiveChild, newChild, save, update, defaultData, MAX_CHILDREN };
