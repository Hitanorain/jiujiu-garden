// 本地学习进度持久化（掌握度、错题权重、连击与极速挑战最高分）
import { ALL_FACTS_45, canonicalKey } from './data.js';

const STORAGE_KEY = 'jiujiu_garden_v1';

function createDefaultState() {
  const facts = {};
  for (const f of ALL_FACTS_45) {
    facts[f.key] = {
      correct: 0,
      wrong: 0,
      streak: 0,
      lastSeen: 0,
    };
  }
  return {
    facts,
    totalAnswered: 0,
    totalCorrect: 0,
    bestStreak: 0,
    sprintBest: {
      30: { score: 0, accuracy: 0 },
      60: { score: 0, accuracy: 0 },
      90: { score: 0, accuracy: 0 },
    },
    settings: {
      voiceEnabled: true,
      sfxEnabled: true,
      tableMode: 'triangle', // 'triangle' | 'full'
      chantSpeed: 1, // 0.85 | 1 | 1.25
    },
  };
}

export function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    const def = createDefaultState();
    return {
      ...def,
      ...parsed,
      facts: { ...def.facts, ...(parsed.facts || {}) },
      sprintBest: { ...def.sprintBest, ...(parsed.sprintBest || {}) },
      settings: { ...def.settings, ...(parsed.settings || {}) },
    };
  } catch {
    return createDefaultState();
  }
}

export function saveProgress(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function resetProgress() {
  const fresh = createDefaultState();
  saveProgress(fresh);
  return fresh;
}

// 掌握等级：'unseen' | 'weak' | 'learning' | 'mastered'
export function getFactLevel(stat) {
  if (!stat || (stat.correct === 0 && stat.wrong === 0)) return 'unseen';
  const total = stat.correct + stat.wrong;
  const acc = stat.correct / total;
  if (stat.streak >= 3 && acc >= 0.8) return 'mastered';
  if (stat.wrong > 0 && (stat.streak === 0 || acc < 0.65)) return 'weak';
  return 'learning';
}

export function recordAttempt(state, a, b, isCorrect, currentStreak = 0) {
  const key = canonicalKey(a, b);
  if (!state.facts[key]) {
    state.facts[key] = { correct: 0, wrong: 0, streak: 0, lastSeen: 0 };
  }
  const s = state.facts[key];
  s.lastSeen = Date.now();
  state.totalAnswered += 1;
  if (isCorrect) {
    s.correct += 1;
    s.streak += 1;
    state.totalCorrect += 1;
    if (currentStreak > state.bestStreak) {
      state.bestStreak = currentStreak;
    }
  } else {
    s.wrong += 1;
    s.streak = 0;
  }
  saveProgress(state);
}

// 统计某一段（1~9）的掌握率（该段涉及的所有标准口诀）
export function getRowMastery(state, rowNum) {
  const keys = ALL_FACTS_45.filter((f) => f.a === rowNum || f.b === rowNum);
  let mastered = 0;
  let practiced = 0;
  for (const f of keys) {
    const lv = getFactLevel(state.facts[f.key]);
    if (lv === 'mastered') mastered += 1;
    if (lv !== 'unseen') practiced += 1;
  }
  return {
    total: keys.length,
    mastered,
    practiced,
    percent: Math.round((mastered / keys.length) * 100),
  };
}

// 获取薄弱口诀列表（按薄弱程度排序）
export function getWeakFacts(state) {
  const list = [];
  for (const f of ALL_FACTS_45) {
    const stat = state.facts[f.key] || { correct: 0, wrong: 0, streak: 0 };
    const lv = getFactLevel(stat);
    if (lv === 'weak' || stat.wrong > 0) {
      const total = stat.correct + stat.wrong;
      const acc = total > 0 ? stat.correct / total : 0;
      const score = stat.wrong * 3 - stat.streak * 2 + (1 - acc) * 5;
      if (lv === 'weak' || acc < 0.85) {
        list.push({ ...f, stat, acc, score });
      }
    }
  }
  list.sort((x, y) => y.score - x.score);
  return list;
}

export function getOverallStats(state) {
  let mastered = 0;
  let learning = 0;
  let weak = 0;
  let unseen = 0;
  for (const f of ALL_FACTS_45) {
    const lv = getFactLevel(state.facts[f.key]);
    if (lv === 'mastered') mastered += 1;
    else if (lv === 'learning') learning += 1;
    else if (lv === 'weak') weak += 1;
    else unseen += 1;
  }
  const accuracy =
    state.totalAnswered > 0
      ? Math.round((state.totalCorrect / state.totalAnswered) * 100)
      : 0;
  return {
    totalFacts: ALL_FACTS_45.length,
    mastered,
    learning,
    weak,
    unseen,
    masteredPercent: Math.round((mastered / ALL_FACTS_45.length) * 100),
    accuracy,
  };
}
