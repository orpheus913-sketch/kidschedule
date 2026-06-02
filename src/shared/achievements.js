'use strict';

// 成就体系（修为 + 勋章混合）。勋章稀有度 = 修仙境界（炼气~道祖，共 13 档，见文件末 TIERS）。
// 成就按【大境界顺序】排列，每个境界内难度递增；同一类目标（如连续天数）的境界随要求单调递增。
//
// 字段：id, name, medal(通知用emoji), tier(修仙境界key), category(分类), points(修为奖励), desc, goal{type,n}
// goal.type：total_checkins / streak_days / perfect_days / perfect_streak / single_activity /
//            early_bird / weekend_checkins / holiday_checkins / comeback / months_active / points_reached

// 13 档稀有度（修仙境界），顺序即大境界顺序，配色与 cultivation.js 一致
const TIERS = {
  lianqi:   { label: '炼气', color: '#5bbf6a' },
  zhuji:    { label: '筑基', color: '#8a98a8' },
  jiedan:   { label: '结丹', color: '#e0a73a' },
  yuanying: { label: '元婴', color: '#3fc6b6' },
  huashen:  { label: '化神', color: '#5b9bff' },
  lianxu:   { label: '炼虚', color: '#7a8cff' },
  heti:     { label: '合体', color: '#b06bd6' },
  dacheng:  { label: '大乘', color: '#d24b8f' },
  zhenxian: { label: '真仙', color: '#ff9f43' },
  jinxian:  { label: '金仙', color: '#f4c430' },
  yuxian:   { label: '玉仙', color: '#48c9c2' },
  daluo:    { label: '大罗', color: '#b388ff' },
  daozu:    { label: '时间道祖', color: '#ffd24d' },
};

const ACHIEVEMENTS = [
  // ===== 炼气 =====
  { id: 'first_step', name: '第一步', medal: '👣', tier: 'lianqi', category: '累计', points: 10,
    desc: '万里长征第一步！你完成了人生中第一次打卡，未来的每一天都从今天开始。', goal: { type: 'total_checkins', n: 1 } },
  { id: 'check_10', name: '小小坚持', medal: '🌱', tier: 'lianqi', category: '累计', points: 20,
    desc: '已经累计打卡 10 次啦！小树苗正在发芽，继续浇水它就会长大。', goal: { type: 'total_checkins', n: 10 } },
  { id: 'streak_3', name: '三日之约', medal: '🔥', tier: 'lianqi', category: '连续', points: 30,
    desc: '连续 3 天！火苗已经点燃，别让它熄灭哦。', goal: { type: 'streak_days', n: 3 } },
  { id: 'perfect_1', name: '完美一天', medal: '✅', tier: 'lianqi', category: '完美', points: 25,
    desc: '今天所有的任务都完成啦，一个都没落下，完美！', goal: { type: 'perfect_days', n: 1 } },
  { id: 'early_5', name: '早起鸟', medal: '🐦', tier: 'lianqi', category: '习惯', points: 40,
    desc: '5 次在计划时间前就完成任务！早起的鸟儿有虫吃。', goal: { type: 'early_bird', n: 5 } },

  // ===== 筑基 =====
  { id: 'check_50', name: '习惯萌芽', medal: '🌿', tier: 'zhuji', category: '累计', points: 50,
    desc: '50 次打卡！好习惯的种子已经发芽，你比一开始厉害太多了。', goal: { type: 'total_checkins', n: 50 } },
  { id: 'streak_7', name: '一周不断', medal: '🔥', tier: 'zhuji', category: '连续', points: 70,
    desc: '整整一周每天都打卡！你已经证明了自己的坚持力。', goal: { type: 'streak_days', n: 7 } },
  { id: 'perfect_10', name: '十全十美', medal: '🎯', tier: 'zhuji', category: '完美', points: 100,
    desc: '累计 10 个完美日！你做事越来越有条理了。', goal: { type: 'perfect_days', n: 10 } },
  { id: 'master_20', name: '小小专家', medal: '🥉', tier: 'zhuji', category: '专精', points: 60,
    desc: '同一件事坚持了 20 次！你在这件事上越来越专业了。', goal: { type: 'single_activity', n: 20 } },
  { id: 'comeback_1', name: '王者归来', medal: '💫', tier: 'zhuji', category: '韧性', points: 60,
    desc: '中断之后又重新坚持了 3 天！跌倒了再站起来，比从不跌倒更勇敢。', goal: { type: 'comeback', n: 1 } },

  // ===== 结丹 =====
  { id: 'check_100', name: '百次达人', medal: '💯', tier: 'jiedan', category: '累计', points: 120,
    desc: '一百次！这可不是随便就能做到的，你已经是打卡小达人了！', goal: { type: 'total_checkins', n: 100 } },
  { id: 'streak_21', name: '21天习惯', medal: '🧠', tier: 'jiedan', category: '连续', points: 210,
    desc: '科学说养成一个习惯大约需要 21 天——你做到了！这个习惯快变成你的一部分了。', goal: { type: 'streak_days', n: 21 } },
  { id: 'master_50', name: '熟能生巧', medal: '🥈', tier: 'jiedan', category: '专精', points: 150,
    desc: '一个项目打卡 50 次，熟能生巧，你已经是这方面的高手！', goal: { type: 'single_activity', n: 50 } },
  { id: 'weekend_10', name: '周末也努力', medal: '🛋️', tier: 'jiedan', category: '习惯', points: 80,
    desc: '周末本可以偷懒，你却坚持了 10 次！这份自觉很难得。', goal: { type: 'weekend_checkins', n: 10 } },
  { id: 'points_500', name: '初窥门径', medal: '⭐', tier: 'jiedan', category: '修为', points: 0,
    desc: '累计修为已达 500！灵气初成，你正在闪闪发光。', goal: { type: 'points_reached', n: 500 } },

  // ===== 元婴 =====
  { id: 'streak_30', name: '满月坚持', medal: '🌕', tier: 'yuanying', category: '连续', points: 300,
    desc: '连续 30 天，整整一个月！月亮都为你点赞。', goal: { type: 'streak_days', n: 30 } },
  { id: 'perfect_streak_7', name: '完美一周', medal: '🌈', tier: 'yuanying', category: '完美', points: 200,
    desc: '连续 7 天每件事都完成，简直像彩虹一样完整漂亮！', goal: { type: 'perfect_streak', n: 7 } },
  { id: 'holiday_5', name: '假期不松懈', medal: '🎏', tier: 'yuanying', category: '习惯', points: 120,
    desc: '节假日也打卡 5 次！放假也不忘记自己的小目标，太棒了。', goal: { type: 'holiday_checkins', n: 5 } },
  { id: 'months_3', name: '一季之功', medal: '🍂', tier: 'yuanying', category: '里程碑', points: 200,
    desc: '坚持活跃了 3 个月，一个季节都有你的努力！', goal: { type: 'months_active', n: 3 } },

  // ===== 化神 =====
  { id: 'streak_66', name: '钢铁意志', medal: '🛡️', tier: 'huashen', category: '连续', points: 660,
    desc: '连续 66 天，习惯彻底刻进了生活里。你的意志像钢铁一样坚硬！', goal: { type: 'streak_days', n: 66 } },
  { id: 'early_30', name: '晨光大师', medal: '🌅', tier: 'huashen', category: '习惯', points: 180,
    desc: '30 次提前完成！清晨的时光被你牢牢握在手里。', goal: { type: 'early_bird', n: 30 } },
  { id: 'months_6', name: '半年陪伴', medal: '🌻', tier: 'huashen', category: '里程碑', points: 500,
    desc: '半年了！这半年里你成长了好多，继续向前吧。', goal: { type: 'months_active', n: 6 } },

  // ===== 炼虚 =====
  { id: 'check_365', name: '不计其数', medal: '🏔️', tier: 'lianxu', category: '累计', points: 365,
    desc: '累计 365 次打卡，像翻过一座大山。回头看看，你走了好远！', goal: { type: 'total_checkins', n: 365 } },
  { id: 'perfect_50', name: '完美五十日', medal: '🎯', tier: 'lianxu', category: '完美', points: 300,
    desc: '累计 50 个完美日！做事滴水不漏，自律已成本能。', goal: { type: 'perfect_days', n: 50 } },
  { id: 'points_2000', name: '修为深厚', medal: '🌠', tier: 'lianxu', category: '修为', points: 0,
    desc: '2000 修为！你的努力都化作了实打实的底蕴。', goal: { type: 'points_reached', n: 2000 } },

  // ===== 合体 =====
  { id: 'streak_100', name: '百日之巅', medal: '🏆', tier: 'heti', category: '连续', points: 1000,
    desc: '连续 100 天！这是巅峰级的坚持，你应该为自己感到无比骄傲。', goal: { type: 'streak_days', n: 100 } },
  { id: 'master_100', name: '一技之长', medal: '🥇', tier: 'heti', category: '专精', points: 400,
    desc: '把一件事做到 100 次，这就是你的一技之长，了不起！', goal: { type: 'single_activity', n: 100 } },
  { id: 'early_100', name: '晨光圣手', medal: '🌄', tier: 'heti', category: '习惯', points: 500,
    desc: '100 次提前完成！你已是掌控清晨的高手，时间为你所用。', goal: { type: 'early_bird', n: 100 } },

  // ===== 大乘 =====
  { id: 'months_12', name: '岁月勋章', medal: '🎖️', tier: 'dacheng', category: '里程碑', points: 1200,
    desc: '整整一年都在坚持，这枚岁月勋章只属于最有毅力的人——你！', goal: { type: 'months_active', n: 12 } },
  { id: 'comeback_5', name: '百折不挠', medal: '🌠', tier: 'dacheng', category: '韧性', points: 400,
    desc: '五次跌倒、五次重新站起！百折不挠，这份韧性最为可贵。', goal: { type: 'comeback', n: 5 } },
  { id: 'perfect_streak_30', name: '完美一月', medal: '💎', tier: 'dacheng', category: '完美', points: 800,
    desc: '连续 30 个完美日！这份自律闪闪发光，像钻石一样珍贵。', goal: { type: 'perfect_streak', n: 30 } },

  // ===== 真仙 =====
  { id: 'master_200', name: '登峰造极', medal: '🏆', tier: 'zhenxian', category: '专精', points: 600,
    desc: '一件事坚持 200 次，登峰造极！你在这件事上已是真正的行家。', goal: { type: 'single_activity', n: 200 } },
  { id: 'points_10000', name: '修为通天', medal: '💠', tier: 'zhenxian', category: '修为', points: 0,
    desc: '10000 修为！这是惊人的积累，记录着你无数次的坚持。', goal: { type: 'points_reached', n: 10000 } },

  // ===== 金仙 =====
  { id: 'streak_200', name: '光阴守护者', medal: '🌟', tier: 'jinxian', category: '连续', points: 2000,
    desc: '连续 200 天，你守护着每一天的约定。这是传说级别的坚持！', goal: { type: 'streak_days', n: 200 } },
  { id: 'check_1000', name: '千锤百炼', medal: '⛰️', tier: 'jinxian', category: '累计', points: 1000,
    desc: '一千次打卡！这是真正的毅力勋章，没几个人能做到，你做到了！', goal: { type: 'total_checkins', n: 1000 } },

  // ===== 玉仙 =====
  { id: 'streak_300', name: '三百日不辍', medal: '🔥', tier: 'yuxian', category: '连续', points: 2400,
    desc: '连续 300 天！寒来暑往从不间断，你的坚持已成传说。', goal: { type: 'streak_days', n: 300 } },
  { id: 'check_2000', name: '两千淬炼', medal: '🏵️', tier: 'yuxian', category: '累计', points: 1500,
    desc: '累计打卡 2000 次！这是惊人的毅力结晶，已非常人能及。', goal: { type: 'total_checkins', n: 2000 } },
  { id: 'months_24', name: '两载春秋', medal: '🎍', tier: 'yuxian', category: '里程碑', points: 1500,
    desc: '活跃满 24 个月！两年的春秋寒暑，你都坚持了下来。', goal: { type: 'months_active', n: 24 } },

  // ===== 大罗 =====
  { id: 'streak_365', name: '一年之约', medal: '👑', tier: 'daluo', category: '连续', points: 3650,
    desc: '连续 365 天，整整一年！你完成了几乎不可能的事，你是真正的习惯之王！', goal: { type: 'streak_days', n: 365 } },
  { id: 'points_30000', name: '修为浩瀚', medal: '🔱', tier: 'daluo', category: '修为', points: 0,
    desc: '30000 修为！底蕴深不可测，一举一动皆有山河之重。', goal: { type: 'points_reached', n: 30000 } },

  // ===== 道祖 =====
  { id: 'streak_500', name: '五百日传奇', medal: '☀️', tier: 'daozu', category: '连续', points: 5000,
    desc: '连续 500 天！这是凡人难及的境界，你已立于群山之巅，俯瞰众生。', goal: { type: 'streak_days', n: 500 } },
  { id: 'months_36', name: '三载大道', medal: '🏛️', tier: 'daozu', category: '里程碑', points: 2400,
    desc: '活跃满 36 个月！三载坚持，岁月为证，你已踏上大道之巅。', goal: { type: 'months_active', n: 36 } },
];

// 把成就目标翻译成"怎么做才能达成"的说明，方便孩子知道该怎么做
function requirementText(goal) {
  const n = goal.n;
  switch (goal.type) {
    case 'total_checkins': return `累计完成 ${n} 次打卡`;
    case 'streak_days': return `连续 ${n} 天，每天都至少打卡一次`;
    case 'perfect_days': return `累计 ${n} 个「完美日」（当天所有任务都完成）`;
    case 'perfect_streak': return `连续 ${n} 天都做到「完美日」`;
    case 'single_activity': return `同一个项目累计打卡 ${n} 次`;
    case 'early_bird': return `${n} 次在计划开始时间前就完成`;
    case 'weekend_checkins': return `在周末累计打卡 ${n} 次`;
    case 'holiday_checkins': return `在节假日累计打卡 ${n} 次`;
    case 'comeback': return `中断后重新连续坚持 3 天，累计做到 ${n} 次`;
    case 'months_active': return `在 ${n} 个不同的月份里都有打卡`;
    case 'points_reached': return `累计修为达到 ${n}`;
    default: return '';
  }
}

module.exports = { ACHIEVEMENTS, TIERS, requirementText };
