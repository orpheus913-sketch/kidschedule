'use strict';

// 鼓励语库：结合年龄段与性别差异。
// 设计依据（儿童心理学）：
//  - 6~8 岁：以即时、具体、夸张的正向反馈为主，多用拟声/形象词。
//  - 9~10 岁：开始在意"能力"与"进步"，强调成长与对比昨天的自己。
//  - 11~12 岁：在意自主与被尊重，语气更平等，强调选择与坚持的意义。
//  - 男孩：偏"力量/挑战/勇敢/突破"主题；女孩：偏"温柔/细心/坚持/闪耀"主题。
// 这些只是默认倾向，性别仅影响措辞色彩，不限制内容。

const COMMON = [
  '完成啦！你真棒！🎉',
  '又坚持了一次，了不起！',
  '今天的你比昨天更厉害了！',
  '一点一点积累，你正在变强！',
  '打卡成功，给你点个大大的赞！👍',
];

const BY_AGE = {
  young: [ // 6-8
    '哇！像小火箭一样完成啦！🚀',
    '叮咚～又收集到一颗小星星！⭐',
    '太厉害啦，给你一朵小红花！🌸',
    '咔嚓！这个任务被你打败了！',
  ],
  middle: [ // 9-10
    '看得出来你很认真，进步很明显！',
    '坚持的样子真好看，继续保持！',
    '你正在养成一个超棒的好习惯！',
    '今天的努力，未来的你会感谢的。',
  ],
  teen: [ // 11-12
    '自律的人最酷，你做到了。',
    '能管理好自己的时间，很了不起。',
    '每一次坚持，都是在投资更好的自己。',
    '你选择了坚持，这份决心很珍贵。',
  ],
};

const BY_GENDER = {
  boy: [
    '勇敢的小战士，又攻下一关！⚔️',
    '力量值 +1，你越来越强！💪',
    '挑战成功，真有冲劲！',
  ],
  girl: [
    '闪闪发光的你，真棒！✨',
    '细心又坚持，你做得真好！🌷',
    '像小太阳一样温暖又努力！☀️',
  ],
  any: [
    '你做到了，为自己骄傲一下吧！',
    '稳稳地完成，真可靠！',
  ],
};

function ageBand(age) {
  if (age == null) return 'middle';
  if (age <= 8) return 'young';
  if (age <= 10) return 'middle';
  return 'teen';
}

// 临近成就的提示语
function nearAchievementHint(name, remaining, unit = '天') {
  return `再坚持 ${remaining} ${unit}，你就能解锁「${name}」啦！加油！`;
}

// 完成当天全部任务后的提示语
function allDoneTomorrow(tomorrowTasks) {
  if (!tomorrowTasks || tomorrowTasks.length === 0) {
    return '今天的任务全部完成，太棒了！明天没有安排，好好休息～';
  }
  const list = tomorrowTasks
    .map((t) => `${t.emoji || '•'} ${t.name}${t.timeStart ? '（' + t.timeStart + '）' : ''}`)
    .join('、');
  return `今天全部完成，超厉害！明天的安排是：${list}。我们明天见！`;
}

// 超时未打卡 / 跨天未完成的温和提醒（不批评，强调"明天可以更好"）
function missedReminder(activityName) {
  return `「${activityName}」今天好像还没打卡哦，现在补上还来得及～`;
}
function lockedYesterdayNote() {
  return '昨天有几项没来得及完成，没关系，新的一天又是新的机会，今天我们一起加油！';
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

// 综合挑选一条鼓励语
function encourage({ age, gender } = {}) {
  const pool = [
    ...COMMON,
    ...(BY_AGE[ageBand(age)] || []),
    ...(BY_GENDER[gender] || BY_GENDER.any),
  ];
  return pickRandom(pool);
}

module.exports = {
  ageBand,
  encourage,
  nearAchievementHint,
  allDoneTomorrow,
  missedReminder,
  lockedYesterdayNote,
};
