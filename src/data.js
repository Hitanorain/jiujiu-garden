// 九九乘法口诀标准教材数据（45句小九九 + 81格大九九映射 + 记忆妙招）

export const DIGITS_ZH = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

// 每个段（1~9）的专属温暖色系，强化色彩与空间记忆
export const ROW_THEMES = {
  1: { name: '1的口诀', color: '#E06D53', soft: '#FCEBE6', border: '#F3B8A9', badge: '🌱 萌芽起步' },
  2: { name: '2的口诀', color: '#E69138', soft: '#FDF1E3', border: '#F4C998', badge: '🦋 成双成对' },
  3: { name: '3的口诀', color: '#D4A82A', soft: '#FBF6DF', border: '#EDD587', badge: '🌼 三叶幸运' },
  4: { name: '4的口诀', color: '#5EA35E', soft: '#EAF6EA', border: '#AED6AE', badge: '🍀 四季开花' },
  5: { name: '5的口诀', color: '#2F9E8F', soft: '#E4F6F3', border: '#9AD7CE', badge: '⭐ 五星节奏' },
  6: { name: '6的口诀', color: '#3E8DC7', soft: '#E6F2FA', border: '#9CC8EA', badge: '❄️ 六角雪花' },
  7: { name: '7的口诀', color: '#6974C9', soft: '#ECEEFA', border: '#B4BBE8', badge: '🌈 七彩虹桥' },
  8: { name: '8的口诀', color: '#9B65B8', soft: '#F3EBF8', border: '#CFAFE0', badge: '🐙 八爪能手' },
  9: { name: '9的口诀', color: '#D15B88', soft: '#FAEAF0', border: '#EBB0C7', badge: '👑 九九至尊' },
};

// 标准小学语文/数学教材 45 句九九口诀
const CHANT_MAP = {
  '1x1': '一一得一',
  '1x2': '一二得二', '2x2': '二二得四',
  '1x3': '一三得三', '2x3': '二三得六', '3x3': '三三得九',
  '1x4': '一四得四', '2x4': '二四得八', '3x4': '三四十二', '4x4': '四四十六',
  '1x5': '一五得五', '2x5': '二五一十', '3x5': '三五十五', '4x5': '四五二十', '5x5': '五五二十五',
  '1x6': '一六得六', '2x6': '二六十二', '3x6': '三六十八', '4x6': '四六二十四', '5x6': '五六三十', '6x6': '六六三十六',
  '1x7': '一七得七', '2x7': '二七十四', '3x7': '三七二十一', '4x7': '四七二十八', '5x7': '五七三十五', '6x7': '六七四十二', '7x7': '七七四十九',
  '1x8': '一八得八', '2x8': '二八十六', '3x8': '三八二十四', '4x8': '四八三十二', '5x8': '五八四十', '6x8': '六八四十八', '7x8': '七八五十六', '8x8': '八八六十四',
  '1x9': '一九得九', '2x9': '二九十八', '3x9': '三九二十七', '4x9': '四九三十六', '5x9': '五九四十五', '6x9': '六九五十四', '7x9': '七九六十三', '8x9': '八九七十二', '9x9': '九九八十一',
};

// 将数字结果转成中文口诀后半句（用于补全口诀题）
export function productToZh(a, b) {
  const key = canonicalKey(a, b);
  const full = CHANT_MAP[key];
  // 前两个字一定是乘数（例如 "三七"），后面是 "得X" 或 "二十一"
  return full.slice(2);
}

export function canonicalKey(a, b) {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return `${lo}x${hi}`;
}

export function getChant(a, b) {
  return CHANT_MAP[canonicalKey(a, b)];
}

export function getAudioKey(a, b) {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return `m_${lo}_${hi}`;
}

// 贴心记忆小妙招，帮孩子建立数感而非死记硬背
export function getMemoryTip(a, b) {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const prod = a * b;

  if (lo === 1) {
    return `1 就像一面镜子，任何数乘 1 都还是它自己（1 个 ${hi} 就是 ${hi}）。`;
  }
  if (hi === 9) {
    const tens = Math.floor(prod / 10);
    const ones = prod % 10;
    return `9 的神奇规律：十位比 ${lo} 少 1（是 ${tens}），个位和十位加起来刚好等于 9（${tens} + ${ones} = 9）！也可以想成 ${lo}×10 − ${lo} = ${lo * 10} − ${lo} = ${prod}。`;
  }
  if (lo === 2) {
    return `乘 2 就是把数字「翻一倍」：${hi} + ${hi} = ${prod}，超好算！`;
  }
  if (lo === 5 || hi === 5) {
    const other = lo === 5 ? hi : lo;
    const parity = other % 2 === 0 ? '偶数乘 5，尾数一定是 0' : '奇数乘 5，尾数一定是 5';
    return `5 的口诀像时钟每格 5 分钟：${parity}（${other}×5 = ${prod}）。`;
  }
  if (lo === hi) {
    return `「正方形双胞胎」口诀！${lo} 行 × ${lo} 列刚好拼成一个方方正正的大正方形，一共 ${prod} 格。`;
  }
  if (lo === 4) {
    return `乘 4 可以连续「翻倍两次」：${hi} → ${hi * 2} → ${prod}！`;
  }
  if (lo === 3) {
    return `把 ${hi} 翻倍成 ${hi * 2}，再加一个 ${hi}：${hi * 2} + ${hi} = ${prod}。`;
  }
  if (lo === 6 && hi === 7) {
    return `高频易错明星题！记住顺序：6 × 7 = 42，可以先想「六六三十六」，再加一个 6 就是 42。`;
  }
  if (lo === 7 && hi === 8) {
    return `超好记的连续数字魔法！「5、6、7、8」连在一起：56 = 7 × 8！`;
  }
  if (lo === 6 && hi === 8) {
    return `「六八四十八」念起来超押韵！也可以想成 8×5=40，再加一个 8 就是 48。`;
  }
  return `拆开算更轻松：先算 ${lo} × ${hi - 1} = ${lo * (hi - 1)}，再加 1 个 ${lo}，就得到 ${prod}！`;
}

// 45 条去重标准口诀列表（按经典小九九阶梯顺序：row = 1..9, col = 1..row）
export const ALL_FACTS_45 = [];
for (let row = 1; row <= 9; row++) {
  for (let col = 1; col <= row; col++) {
    ALL_FACTS_45.push({
      key: `${col}x${row}`,
      a: col,
      b: row,
      product: col * row,
      chant: CHANT_MAP[`${col}x${row}`],
      prefix: CHANT_MAP[`${col}x${row}`].slice(0, 2),
      suffix: CHANT_MAP[`${col}x${row}`].slice(2),
      audioKey: `m_${col}_${row}`,
    });
  }
}

// 81 条完整 9×9 矩阵算式
export const ALL_FACTS_81 = [];
for (let row = 1; row <= 9; row++) {
  for (let col = 1; col <= 9; col++) {
    const key = canonicalKey(row, col);
    ALL_FACTS_81.push({
      id: `${row}x${col}`,
      key,
      a: row,
      b: col,
      product: row * col,
      chant: CHANT_MAP[key],
      audioKey: getAudioKey(row, col),
    });
  }
}

// 常见高阶易错口诀默认推荐
export const CLASSIC_TRICKY_KEYS = [
  '6x7', '7x8', '6x8', '7x9', '8x9', '6x9', '4x7', '3x8', '4x8', '4x9', '7x7', '8x8',
];
