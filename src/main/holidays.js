'use strict';

// 中国法定节假日 & 调休安排。
// 数据按年维护：holiday = 放假日，workday = 因调休而上班的周末。
// 说明：节假日安排由国务院每年底发布，以下 2025/2026 数据如有调整请更新本文件。
// 未收录的年份会自动回退为"按周末判断"，不影响打卡逻辑。

const HOLIDAYS = {
  2025: {
    holidays: {
      '2025-01-01': '元旦',
      '2025-01-28': '春节', '2025-01-29': '春节', '2025-01-30': '春节',
      '2025-01-31': '春节', '2025-02-01': '春节', '2025-02-02': '春节',
      '2025-02-03': '春节', '2025-02-04': '春节',
      '2025-04-04': '清明节', '2025-04-05': '清明节', '2025-04-06': '清明节',
      '2025-05-01': '劳动节', '2025-05-02': '劳动节', '2025-05-03': '劳动节',
      '2025-05-04': '劳动节', '2025-05-05': '劳动节',
      '2025-05-31': '端午节', '2025-06-01': '端午节', '2025-06-02': '端午节',
      '2025-10-01': '国庆节', '2025-10-02': '国庆节', '2025-10-03': '国庆节',
      '2025-10-04': '国庆节', '2025-10-05': '国庆节', '2025-10-06': '国庆节',
      '2025-10-07': '国庆节', '2025-10-08': '中秋节',
    },
    workdays: ['2025-01-26', '2025-02-08', '2025-04-27', '2025-09-28', '2025-10-11'],
  },
  2026: {
    // 2026 年安排（预估，待官方发布后校正）
    holidays: {
      '2026-01-01': '元旦',
      '2026-02-16': '春节', '2026-02-17': '春节', '2026-02-18': '春节',
      '2026-02-19': '春节', '2026-02-20': '春节', '2026-02-21': '春节',
      '2026-02-22': '春节',
      '2026-04-04': '清明节', '2026-04-05': '清明节', '2026-04-06': '清明节',
      '2026-05-01': '劳动节', '2026-05-02': '劳动节', '2026-05-03': '劳动节',
      '2026-06-19': '端午节', '2026-06-20': '端午节', '2026-06-21': '端午节',
      '2026-09-25': '中秋节', '2026-09-26': '中秋节', '2026-09-27': '中秋节',
      '2026-10-01': '国庆节', '2026-10-02': '国庆节', '2026-10-03': '国庆节',
      '2026-10-04': '国庆节', '2026-10-05': '国庆节', '2026-10-06': '国庆节',
      '2026-10-07': '国庆节',
    },
    workdays: ['2026-02-15', '2026-02-28'],
  },
};

function isWeekend(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  const w = d.getDay();
  return w === 0 || w === 6;
}

// 返回某天的信息：{ isWeekend, isHoliday, isMakeupWorkday, holidayName, isRestDay }
function dayInfo(dateStr) {
  const year = Number(dateStr.slice(0, 4));
  const data = HOLIDAYS[year];
  const weekend = isWeekend(dateStr);
  let isHoliday = false;
  let holidayName = null;
  let isMakeupWorkday = false;

  if (data) {
    if (data.holidays[dateStr]) {
      isHoliday = true;
      holidayName = data.holidays[dateStr];
    }
    if (data.workdays.includes(dateStr)) {
      isMakeupWorkday = true;
    }
  }

  // 休息日 = 节假日，或（周末且非调休上班日）
  const isRestDay = isHoliday || (weekend && !isMakeupWorkday);
  return { isWeekend: weekend, isHoliday, isMakeupWorkday, holidayName, isRestDay };
}

// 该年是否内置了法定节假日/调休数据
function hasHolidayData(year) {
  return Object.prototype.hasOwnProperty.call(HOLIDAYS, Number(year));
}

module.exports = { dayInfo, isWeekend, hasHolidayData };
