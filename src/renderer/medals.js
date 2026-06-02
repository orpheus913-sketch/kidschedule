'use strict';

// 程序化生成"专业美术稿"风格的勋章（纯 SVG，矢量、可无限缩放、可主题化）。
// 一枚勋章 = 等级金属边框（青铜~传说）+ 该成就分类的定制图形 + 等级绶带。
// 用法：medalSVG(achievement, { size, unlocked })

let uid = 0;

// 勋章稀有度配色（修仙 13 境界）：[亮, 中, 暗]，绶带色，以及高级特效开关。
// 特效随境界递进：结丹起有光芒，化神起有宝石，真仙起有皇冠，道祖再加光环。
const TIER_STYLE = {
  lianqi:   { metal: ['#bdeeb6', '#5bbf6a', '#2f7d3c'], ribbon: '#3f9a4c', gems: false, rays: false, crown: false },
  zhuji:    { metal: ['#e6edf4', '#9aa8b8', '#5f6e7e'], ribbon: '#76838f', gems: false, rays: false, crown: false },
  jiedan:   { metal: ['#fff0c2', '#e0a73a', '#9a6e0a'], ribbon: '#c2941c', gems: false, rays: true,  crown: false },
  yuanying: { metal: ['#d4fbf4', '#3fc6b6', '#1f8c80'], ribbon: '#2fa093', gems: false, rays: true,  crown: false },
  huashen:  { metal: ['#dcebff', '#5b9bff', '#2f5fd0'], ribbon: '#3f6fd6', gems: true,  rays: true,  crown: false },
  lianxu:   { metal: ['#e2e6ff', '#7a8cff', '#4a55c8'], ribbon: '#5a66d8', gems: true,  rays: true,  crown: false },
  heti:     { metal: ['#efdcff', '#b06bd6', '#7e3aa0'], ribbon: '#8e4ab0', gems: true,  rays: true,  crown: false },
  dacheng:  { metal: ['#ffd9ec', '#d24b8f', '#9a2e63'], ribbon: '#b03a75', gems: true,  rays: true,  crown: false },
  zhenxian: { metal: ['#ffe4c2', '#ff9f43', '#c46a10'], ribbon: '#e0802a', gems: true,  rays: true,  crown: true  },
  jinxian:  { metal: ['#fff3b0', '#f4c430', '#b08a00'], ribbon: '#d4a818', gems: true,  rays: true,  crown: true  },
  yuxian:   { metal: ['#cdf3f0', '#48c9c2', '#1f8a84'], ribbon: '#2fa39c', gems: true,  rays: true,  crown: true  },
  daluo:    { metal: ['#ece0ff', '#b388ff', '#7a4fd0'], ribbon: '#8a5fe0', gems: true,  rays: true,  crown: true  },
  daozu:    { metal: ['#fff4cc', '#ffd24d', '#c79a10'], ribbon: '#e0b020', gems: true,  rays: true,  crown: true  },
};
const GREY = { metal: ['#f1f1f5', '#d0ced9', '#a4a1b2'], ribbon: '#a4a1b2', gems: false, rays: false, crown: false };

// 各分类的中心图形（围绕 cx=60, cy=50 绘制），c 为线条/填充色
function glyph(category, c) {
  const stroke = (d, w = 5) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const fill = (d) => `<path d="${d}" fill="${c}"/>`;
  switch (category) {
    case '里程碑':
      return `<rect x="57" y="35" width="3.4" height="30" rx="1.7" fill="${c}"/>${fill('M60.4,37 L75,42.5 L60.4,48 Z')}`;
    case '累计':
      return `<rect x="46" y="52" width="6.5" height="11" rx="2" fill="${c}"/>`
        + `<rect x="55.5" y="45" width="6.5" height="18" rx="2" fill="${c}"/>`
        + `<rect x="65" y="38" width="6.5" height="25" rx="2" fill="${c}"/>`;
    case '连续':
      return fill('M60,33 C69,44 71,53 60,65 C49,53 51,44 60,33 Z');
    case '完美':
      return stroke('M46,51 L56,61 L74,39', 6);
    case '专精':
      return fill(starPath(60, 50, 16, 7.2, 5));
    case '习惯': // 日出
      return stroke('M47,58 A13,13 0 0 1 73,58', 4.5)
        + stroke('M43,58 L77,58', 4.5)
        + stroke('M60,33 L60,39', 3.5) + stroke('M48,38 L51,43', 3.5) + stroke('M72,38 L69,43', 3.5);
    case '韧性': // 向上的双折线
      return stroke('M49,55 L60,44 L71,55', 5) + stroke('M49,64 L60,53 L71,64', 5);
    case '修为':
      return `<circle cx="60" cy="50" r="14" fill="none" stroke="${c}" stroke-width="4"/>${fill(starPath(60, 50, 7.5, 3.4, 5))}`;
    default:
      return fill(starPath(60, 50, 15, 6.8, 5));
  }
}

// 生成 N 角星的路径
function starPath(cx, cy, outer, inner, points) {
  let d = '';
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const ang = (Math.PI / points) * i - Math.PI / 2;
    const x = cx + r * Math.cos(ang);
    const y = cy + r * Math.sin(ang);
    d += (i === 0 ? 'M' : 'L') + x.toFixed(1) + ',' + y.toFixed(1) + ' ';
  }
  return d + 'Z';
}

function medalSVG(a, { size = 110, unlocked = true } = {}) {
  const st = unlocked ? (TIER_STYLE[a.tier] || TIER_STYLE.lianqi) : GREY;
  const [light, mid, dark] = st.metal;
  const id = 'm' + (uid++);
  const glyphColor = unlocked ? dark : '#bdbac9';

  // 绶带（金属圆牌后的两条飘带）
  const ribbon = `
    <path d="M47,66 L38,110 L52,101 L60,90 Z" fill="${st.ribbon}"/>
    <path d="M73,66 L82,110 L68,101 L60,90 Z" fill="${st.ribbon}" opacity="0.85"/>`;

  // 高等级的光芒
  const rays = st.rays ? `<g opacity="0.5">${Array.from({ length: 16 }, (_, i) => {
    const ang = (Math.PI / 8) * i;
    const x1 = 60 + 26 * Math.cos(ang), y1 = 50 + 26 * Math.sin(ang);
    const x2 = 60 + 36 * Math.cos(ang), y2 = 50 + 36 * Math.sin(ang);
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${light}" stroke-width="2"/>`;
  }).join('')}</g>` : '';

  // 宝石点缀
  const gems = st.gems ? [[60, 14], [33, 30], [87, 30]].map(([x, y]) =>
    `<circle cx="${x}" cy="${y}" r="4.4" fill="${light}" stroke="${dark}" stroke-width="1.2"/>`).join('') : '';

  // 传说级皇冠尖
  const crown = st.crown ? `${fill3(54, 16, dark)}${fill3(60, 12, dark)}${fill3(66, 16, dark)}` : '';

  // 锁（未解锁）
  const lock = unlocked ? '' : `
    <g transform="translate(60,50)">
      <rect x="-9" y="-3" width="18" height="14" rx="3" fill="#8c8a9c"/>
      <path d="M-5,-3 V-7 a5,5 0 0 1 10,0 V-3" fill="none" stroke="#8c8a9c" stroke-width="3"/>
    </g>`;

  const aura = (unlocked && a.tier === 'daozu')
    ? `<circle cx="60" cy="50" r="44" fill="url(#${id}a)"/>` : '';

  return `<svg class="medal" viewBox="0 0 120 118" width="${size}" height="${size * 118 / 120}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${a.name || ''}">
    <defs>
      <radialGradient id="${id}d" cx="40%" cy="35%" r="75%">
        <stop offset="0%" stop-color="${light}"/>
        <stop offset="65%" stop-color="${mid}"/>
        <stop offset="100%" stop-color="${dark}"/>
      </radialGradient>
      <linearGradient id="${id}r" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${light}"/>
        <stop offset="100%" stop-color="${mid}"/>
      </linearGradient>
      <radialGradient id="${id}a" cx="50%" cy="50%" r="50%">
        <stop offset="60%" stop-color="${mid}" stop-opacity="0.45"/>
        <stop offset="100%" stop-color="${mid}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    ${aura}
    ${ribbon}
    ${crown}
    <circle cx="60" cy="50" r="38" fill="url(#${id}d)" stroke="${dark}" stroke-width="2"/>
    ${rays}
    <circle cx="60" cy="50" r="31" fill="none" stroke="${light}" stroke-width="2.5" opacity="0.85"/>
    <circle cx="60" cy="50" r="28" fill="url(#${id}r)" opacity="0.55"/>
    ${gems}
    ${unlocked ? glyph(a.category, glyphColor) : ''}
    ${lock}
  </svg>`;
}

// 小三角（皇冠尖）
function fill3(x, topY, c) {
  return `<path d="M${x - 6},20 L${x},${topY} L${x + 6},20 Z" fill="${c}"/>`;
}

export { medalSVG };
