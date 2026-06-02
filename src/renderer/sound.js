'use strict';

// 用 Web Audio 合成音效，无需任何音频文件（完全免费、跨芯片通用）。
// 暴露 window.sfx.play('checkin'|'achievement'|'tap')。

let ctx = null;
function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, start, dur, { type = 'sine', gain = 0.18 } = {}) {
  const c = ac();
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t0 = c.currentTime + start;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

const PLAYERS = {
  tap() {
    tone(660, 0, 0.08, { type: 'triangle', gain: 0.12 });
  },
  checkin() {
    // 上行琶音，明亮愉快
    tone(523.25, 0, 0.16, { type: 'triangle' }); // C5
    tone(659.25, 0.1, 0.16, { type: 'triangle' }); // E5
    tone(783.99, 0.2, 0.22, { type: 'triangle' }); // G5
  },
  achievement() {
    // 小号角般的胜利音
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => tone(f, i * 0.12, 0.3, { type: 'sawtooth', gain: 0.14 }));
    tone(1046.5, 0.55, 0.5, { type: 'triangle', gain: 0.16 });
  },
};

let enabled = true;
window.sfx = {
  setEnabled(v) { enabled = !!v; },
  play(name) {
    if (!enabled) return;
    try { (PLAYERS[name] || PLAYERS.tap)(); } catch (_) { /* ignore */ }
  },
};
