'use strict';

const { app, BrowserWindow, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const store = require('./store');
const ipc = require('./ipc');
const scheduler = require('./scheduler');

let mainWindow = null;
let tray = null;
let isQuiting = false;

function send(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1040,
    height: 720,
    minWidth: 820,
    minHeight: 600,
    title: '凡人修仙',
    backgroundColor: '#fef6ff',
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  // 关闭窗口时若开启了后台运行，则隐藏到托盘而非退出（保证提醒持续）
  mainWindow.on('close', (e) => {
    const settings = store.get().settings;
    if (!isQuiting && settings.runInTray) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
}

function createTray() {
  // 用一个简单的圆点图标，避免依赖外部资源
  const img = nativeImage.createFromDataURL(
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAUklEQVR4nGNgGAWjYBSMglEwCkbBKBgFo2AUjIJRMApGwSgYBaNgFIyCUTAKRsEoGAWjYBSMglEwCkbBKBgFo2AUjIJRMApGwSgYBQDvA' +
    'A8AAfwGFnsAAAAASUVORK5CYII='
  );
  try {
    tray = new Tray(img);
    const menu = Menu.buildFromTemplate([
      { label: '打开凡人修仙', click: () => showWindow() },
      { type: 'separator' },
      { label: '退出', click: () => { isQuiting = true; app.quit(); } },
    ]);
    tray.setToolTip('凡人修仙');
    tray.setContextMenu(menu);
    tray.on('click', () => showWindow());
  } catch (_) { /* 托盘不可用时忽略 */ }
}

function showWindow() {
  if (!mainWindow) createWindow();
  mainWindow.show();
  mainWindow.focus();
}

function applyLoginItem(settings) {
  try {
    app.setLoginItemSettings({ openAtLogin: !!settings.openAtLogin, openAsHidden: true });
  } catch (_) { /* ignore */ }
}

app.whenReady().then(() => {
  store.init(app.getPath('userData'));

  ipc.register({
    send,
    onSettingsChange: (settings) => applyLoginItem(settings),
  });

  createWindow();
  createTray();
  applyLoginItem(store.get().settings);

  scheduler.init({
    send: (channel) => send(channel),
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else showWindow();
  });
});

// 后台运行：不在窗口全部关闭时退出
app.on('window-all-closed', () => {
  const settings = store.get().settings;
  if (!settings.runInTray && process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => { isQuiting = true; });
