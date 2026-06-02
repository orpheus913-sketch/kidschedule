'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// 暴露给渲染进程的安全 API。渲染层不直接接触 Node。
contextBridge.exposeInMainWorld('api', {
  snapshot: () => ipcRenderer.invoke('app:snapshot'),

  setupProfile: (payload) => ipcRenderer.invoke('profile:setup', payload),
  verifyPin: (pin) => ipcRenderer.invoke('profile:verifyPin', pin),
  updateProfile: (patch) => ipcRenderer.invoke('profile:update', patch),

  selectChild: (id) => ipcRenderer.invoke('child:select', id),
  addChild: (payload) => ipcRenderer.invoke('child:add', payload),
  deleteChild: (id) => ipcRenderer.invoke('child:delete', id),

  addActivity: (a) => ipcRenderer.invoke('activities:add', a),
  updateActivity: (id, patch) => ipcRenderer.invoke('activities:update', id, patch),
  deleteActivity: (id) => ipcRenderer.invoke('activities:delete', id),

  checkin: (activityId) => ipcRenderer.invoke('checkin:do', activityId),
  undoCheckin: (activityId) => ipcRenderer.invoke('checkin:undo', activityId),
  confirmCheckin: (date, activityId) => ipcRenderer.invoke('confirm:do', date, activityId),
  rejectCheckin: (date, activityId) => ipcRenderer.invoke('confirm:reject', date, activityId),
  confirmAll: () => ipcRenderer.invoke('confirm:all'),

  getCalendar: (year, month) => ipcRenderer.invoke('calendar:get', year, month),
  addExemption: (from, to, reason) => ipcRenderer.invoke('exemption:add', from, to, reason),
  removeExemption: (date) => ipcRenderer.invoke('exemption:remove', date),
  activityStats: (id, days) => ipcRenderer.invoke('activity:stats', id, days),
  exportReport: () => ipcRenderer.invoke('report:export'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  seed: () => ipcRenderer.invoke('dev:seed'),

  // 主进程 -> 渲染层事件（提醒、刷新、聚焦）
  onMessage: (cb) => {
    const handler = (_e, channel) => cb(channel);
    ['refresh', 'focus-window'].forEach((ch) => ipcRenderer.on(ch, (_e) => cb(ch)));
  },
});
