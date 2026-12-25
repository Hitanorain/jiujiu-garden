// 题目生成与智能干扰项引擎（支持 4 种题型 + 薄弱口诀加权抽题）
import { ALL_FACTS_45, CLASSIC_TRICKY_KEYS, canonicalKey, getChant } from './data.js';
import { getFactLevel } from './storage.js';

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 为数值结果生成高质量、贴近真实易错点的干扰项
export function buildNumberChoices(correct, a, b, isFactor = false) {
  const set = new Set([correct]);

  if (isFactor) {
    const candidates = [correct - 1, correct + 1, correct - 2, correct + 2, 1, 2, 3, 4, 5, 6, 7, 8, 9]
      .filter((n) => n >= 1 && n <= 9 && n !== correct);
    for (const c of shuffle(candidates)) {
      if (set.size >= 4) break;
      set.add(c);
    }
    return shuffle([...set]);
  }

  // 乘法结果干扰项：优先邻近倍数、差一个乘数、十位/个位常见混淆
  const nearby = [
    a * (b + 1),
    a * (b - 1),
    (a + 1) * b,
    (a - 1) * b,
    correct + a,
    correct - a,
    correct + b,
    correct - b,
    correct + 2,
    correct - 2,
    correct + 10,
    correct - 10,
  ].filter((n) => n >= 1 && n <= 81 && n !== correct);

  for (const c of shuffle(nearby)) {
    if (set.size >= 4) break;
    set.add(c);
  }

  // 兜底补足 4 个合法九九积
  const validProducts = shuffle([...new Set(ALL_FACTS_45.map((f) => f.product))]);
  for (const p of validProducts) {
    if (set.size >= 4) break;
    if (p !== correct) set.add(p);
  }

  return shuffle([...set]);
}

// 为补全口诀题生成后半句中文选项
export function buildChantSuffixChoices(fact) {
  const correct = fact.suffix;
  const set = new Set([correct]);

  // 找积最接近的口诀后半句作为干扰项
  const sorted = ALL_FACTS_45
    .filter((f) => f.suffix !== correct)
    .sort((x, y) => Math.abs(x.product - fact.product) - Math.abs(y.product - fact.product));

  const pool = shuffle(sorted.slice(0, 10));
  for (const f of pool) {
    if (set.size >= 4) break;
    set.add(f.suffix);
  }
  return shuffle([...set]);
}

// 根据范围和学习状态构建加权题库
export function getCandidatePool(state, { scopeType = 'all', selectedRows = [], customKeys = null }) {
  if (customKeys && customKeys.length > 0) {
    const keySet = new Set(customKeys);
    const list = ALL_FACTS_45.filter((f) => keySet.has(f.key));
    if (list.length > 0) return list;
  }

  if (scopeType === 'weak') {
    const weak = ALL_FACTS_45.filter((f) => {
      const s = state.facts[f.key];
      const lv = getFactLevel(s);
      return lv === 'weak' || (s && s.wrong > 0 && s.streak < 2);
    });
    if (weak.length >= 4) return weak;
    // 不足 4 道时补充经典高频易错口诀
    const merged = new Map(weak.map((f) => [f.key, f]));
    for (const k of CLASSIC_TRICKY_KEYS) {
      const found = ALL_FACTS_45.find((f) => f.key === k);
      if (found) merged.set(found.key, found);
    }
    return [...merged.values()];
  }

  if (scopeType === 'rows' && selectedRows.length > 0) {
    const rowSet = new Set(selectedRows);
    return ALL_FACTS_45.filter((f) => rowSet.has(f.a) || rowSet.has(f.b));
  }

  if (scopeType === 'hard') {
    return ALL_FACTS_45.filter((f) => f.b >= 6 && f.a >= 3);
  }

  return ALL_FACTS_45.slice();
}

// 加权抽取一道事实（薄弱项与未掌握项更高权重）
export function pickWeightedFact(pool, state, recentKeys = []) {
  const recentSet = new Set(recentKeys.slice(-3));
  const candidates = pool.filter((f) => !recentSet.has(f.key));
  const activePool = candidates.length > 0 ? candidates : pool;

  let totalWeight = 0;
  const weighted = activePool.map((f) => {
    const stat = state.facts[f.key];
    const lv = getFactLevel(stat);
    let w = 2;
    if (lv === 'weak') w = 6;
    else if (lv === 'unseen') w = 4;
    else if (lv === 'learning') w = 3;
    else w = 1;
    totalWeight += w;
    return { f, w };
  });

  let r = Math.random() * totalWeight;
  for (const item of weighted) {
    r -= item.w;
    if (r <= 0) return item.f;
  }
  return activePool[0];
}

// 生成单道结构化题目
export function createQuestion(fact, mode = 'mixed') {
  const modes = ['product', 'chant', 'factor', 'visual'];
  const actualType = mode === 'mixed' ? modes[Math.floor(Math.random() * modes.length)] : mode;

  // 随机决定是否交换显示顺序（例如 3×7 或 7×3），口诀题保持标准小在前大在后
  const swap = actualType !== 'chant' && fact.a !== fact.b && Math.random() < 0.5;
  const left = swap ? fact.b : fact.a;
  const right = swap ? fact.a : fact.b;
  const product = fact.product;
  const chant = getChant(fact.a, fact.b);

  if (actualType === 'chant') {
    return {
      type: 'chant',
      typeLabel: '补全口诀',
      fact,
      a: fact.a,
      b: fact.b,
      product,
      chant,
      promptMain: `${fact.prefix}（  ?  ）`,
      promptSub: `${fact.a} × ${fact.b} = ?`,
      answer: fact.suffix,
      answerDisplay: fact.suffix,
      inputAllowed: false, // 口诀补全用中文选项作答更自然
      choices: buildChantSuffixChoices(fact),
    };
  }

  if (actualType === 'factor') {
    const hideLeft = Math.random() < 0.5;
    const answer = hideLeft ? left : right;
    return {
      type: 'factor',
      typeLabel: '找因数',
      fact,
      a: left,
      b: right,
      product,
      chant,
      promptMain: hideLeft ? `? × ${right} = ${product}` : `${left} × ? = ${product}`,
      promptSub: '想一想哪句乘法口诀？',
      answer: String(answer),
      answerDisplay: String(answer),
      inputAllowed: true,
      choices: buildNumberChoices(answer, left, right, true).map(String),
    };
  }

  if (actualType === 'visual') {
    // 展示 left 行 × right 列的积木点阵，猜正确算式或总数
    const eqAnswer = `${left} × ${right} = ${product}`;
    const choiceSet = new Set([eqAnswer]);
    const distractors = [
      `${left} × ${Math.min(9, right + 1)} = ${left * Math.min(9, right + 1)}`,
      `${Math.max(1, left - 1)} × ${right} = ${Math.max(1, left - 1) * right}`,
      `${left} × ${Math.max(1, right - 1)} = ${left * Math.max(1, right - 1)}`,
      `${Math.min(9, left + 1)} × ${right} = ${Math.min(9, left + 1) * right}`,
      `${left} × ${right} = ${product + left}`,
      `${left} × ${right} = ${Math.max(1, product - right)}`,
    ];
    for (const d of shuffle(distractors)) {
      if (choiceSet.size >= 4) break;
      if (d !== eqAnswer) choiceSet.add(d);
    }
    return {
      type: 'visual',
      typeLabel: '看点阵猜算式',
      fact,
      a: left,
      b: right,
      product,
      chant,
      promptMain: `数一数：${left} 行，每行 ${right} 个`,
      promptSub: '下面哪个算式和积木点阵对应？',
      answer: eqAnswer,
      answerDisplay: eqAnswer,
      inputAllowed: false,
      choices: shuffle([...choiceSet]),
      showVisualArray: true,
    };
  }

  // 默认：看算式填得数
  return {
    type: 'product',
    typeLabel: '算式填得数',
    fact,
    a: left,
    b: right,
    product,
    chant,
    promptMain: `${left} × ${right} = ?`,
    promptSub: '默念口诀，算出得数',
    answer: String(product),
    answerDisplay: String(product),
    inputAllowed: true,
    choices: buildNumberChoices(product, left, right, false).map(String),
  };
}

export function createPracticeRound(state, options, count = 10) {
  const pool = getCandidatePool(state, options);
  const questions = [];
  const recentKeys = [];
  for (let i = 0; i < count; i++) {
    const fact = pickWeightedFact(pool, state, recentKeys);
    recentKeys.push(fact.key);
    questions.push(createQuestion(fact, options.mode || 'mixed'));
  }
  return questions;
}
