// 九九乘法花园 主交互逻辑
import {
  ALL_FACTS_45,
  CLASSIC_TRICKY_KEYS,
  ROW_THEMES,
  canonicalKey,
  getChant,
  getMemoryTip,
} from './data.js';
import {
  getFactLevel,
  getOverallStats,
  getRowMastery,
  getWeakFacts,
  loadProgress,
  recordAttempt,
  resetProgress,
  saveProgress,
} from './storage.js';
import {
  createPracticeRound,
  createQuestion,
  getCandidatePool,
  pickWeightedFact,
} from './practice.js';
import { sound } from './sound.js';

// ==================== 全局状态 ====================
let progress = loadProgress();
let activeTab = 'explore';

// 探索模式状态
const exploreState = {
  tableMode: progress.settings.tableMode || 'triangle',
  selectedA: 3,
  selectedB: 7,
  flipped: false,
  filterRow: null, // null | 1..9
  hideAnswers: false,
  showHeatmap: false,
  reciting: false,
  reciteToken: 0,
  skipTimer: null,
  speedIndex: 1, // 0: 0.82, 1: 1.0, 2: 1.22
};

const SPEEDS = [
  { label: '慢', rate: 0.85, pauseMs: 650 },
  { label: '中', rate: 1.0, pauseMs: 420 },
  { label: '快', rate: 1.22, pauseMs: 240 },
];

// 闯关练习状态
const practiceState = {
  scopeType: 'all', // 'all' | 'weak' | 'hard' | 'rows'
  selectedRows: [6, 7, 8, 9],
  customKeys: null,
  mode: 'mixed', // 'mixed' | 'product' | 'chant' | 'factor' | 'visual'
  inputMode: 'choice', // 'choice' | 'keypad'
  questions: [],
  index: 0,
  answered: false,
  keypadBuffer: '',
  hintUsed: false,
  roundCorrect: 0,
  roundStreak: 0,
  roundBestStreak: 0,
  mistakes: [],
};

// 极速挑战状态
const sprintState = {
  duration: 60,
  scopeType: 'all',
  inputMode: 'choice',
  running: false,
  endTime: 0,
  rafId: null,
  score: 0,
  correctCount: 0,
  totalCount: 0,
  combo: 0,
  maxCombo: 0,
  recentKeys: [],
  currentQ: null,
  keypadBuffer: '',
  mistakes: [],
  lastTickSec: -1,
};

// ==================== DOM 引用 ====================
const $ = (id) => document.getElementById(id);

const els = {
  navTabs: document.querySelectorAll('.nav-tab'),
  views: {
    explore: $('view-explore'),
    practice: $('view-practice'),
    sprint: $('view-sprint'),
    progress: $('view-progress'),
  },
  headerMasteryBtn: $('headerMasteryBtn'),
  headerMasteryText: $('headerMasteryText'),
  voiceToggleBtn: $('voiceToggleBtn'),
  voiceToggleIcon: $('voiceToggleIcon'),
  sfxToggleBtn: $('sfxToggleBtn'),
  sfxToggleIcon: $('sfxToggleIcon'),

  // Explore
  modeTriangleBtn: $('modeTriangleBtn'),
  modeFullBtn: $('modeFullBtn'),
  hideAnswersBtn: $('hideAnswersBtn'),
  heatmapBtn: $('heatmapBtn'),
  rowFilterChips: $('rowFilterChips'),
  autoReciteBtn: $('autoReciteBtn'),
  speedBtn: $('speedBtn'),
  multiplicationTable: $('multiplicationTable'),
  heatLegend: $('heatLegend'),

  // Inspector
  inspectorCard: $('inspectorCard'),
  sheetBackdrop: $('sheetBackdrop'),
  sheetCloseBtn: $('sheetCloseBtn'),
  portraitMiniBar: $('portraitMiniBar'),
  miniBarOpenArea: $('miniBarOpenArea'),
  miniBarChant: $('miniBarChant'),
  miniBarEq: $('miniBarEq'),
  miniBarSpeakBtn: $('miniBarSpeakBtn'),
  miniBarExpandBtn: $('miniBarExpandBtn'),
  inspectorHero: $('inspectorHero'),
  inspFamilyPill: $('inspFamilyPill'),
  inspMasteryPill: $('inspMasteryPill'),
  inspChant: $('inspChant'),
  inspEqMain: $('inspEqMain'),
  inspEqTwin: $('inspEqTwin'),
  inspSpeakBtn: $('inspSpeakBtn'),
  inspFlipBtn: $('inspFlipBtn'),
  inspSkipBtn: $('inspSkipBtn'),
  inspArrayMeta: $('inspArrayMeta'),
  inspArrayStage: $('inspArrayStage'),
  inspSkipStrip: $('inspSkipStrip'),
  inspAddition: $('inspAddition'),
  inspDivision: $('inspDivision'),
  inspTip: $('inspTip'),
  inspPracticeRowBtn: $('inspPracticeRowBtn'),

  // Practice
  practiceScopeGroup: $('practiceScopeGroup'),
  practiceRowsPicker: $('practiceRowsPicker'),
  practiceRowChips: $('practiceRowChips'),
  practiceModeGroup: $('practiceModeGroup'),
  practiceInputGroup: $('practiceInputGroup'),
  startPracticeBtn: $('startPracticeBtn'),
  practiceStage: $('practiceStage'),
  practiceSummary: $('practiceSummary'),
  pCounter: $('pCounter'),
  pProgressBar: $('pProgressBar'),
  pTypePill: $('pTypePill'),
  pStreakPill: $('pStreakPill'),
  pPromptMain: $('pPromptMain'),
  pPromptSub: $('pPromptSub'),
  pVisualBox: $('pVisualBox'),
  pChoicesGrid: $('pChoicesGrid'),
  pKeypadWrap: $('pKeypadWrap'),
  pKeypadDisplay: $('pKeypadDisplay'),
  pKeypadGrid: $('pKeypadGrid'),
  pFeedback: $('pFeedback'),
  pHintBtn: $('pHintBtn'),
  pNextBtn: $('pNextBtn'),
  pSummaryStars: $('pSummaryStars'),
  pSummaryTitle: $('pSummaryTitle'),
  pSummarySub: $('pSummarySub'),
  pSumCorrect: $('pSumCorrect'),
  pSumAcc: $('pSumAcc'),
  pSumStreak: $('pSumStreak'),
  pSummaryMistakes: $('pSummaryMistakes'),
  pMistakeList: $('pMistakeList'),
  pRetryMistakesBtn: $('pRetryMistakesBtn'),
  pNewRoundBtn: $('pNewRoundBtn'),
  pBackTableBtn: $('pBackTableBtn'),

  // Sprint
  sprintLobby: $('sprintLobby'),
  sprintPlay: $('sprintPlay'),
  sprintResult: $('sprintResult'),
  sprintDurationGroup: $('sprintDurationGroup'),
  sprintScopeGroup: $('sprintScopeGroup'),
  sprintInputGroup: $('sprintInputGroup'),
  sprintBestBar: $('sprintBestBar'),
  sprintBestVal: $('sprintBestVal'),
  startSprintBtn: $('startSprintBtn'),
  stopSprintBtn: $('stopSprintBtn'),
  sTimerVal: $('sTimerVal'),
  sScoreVal: $('sScoreVal'),
  sComboVal: $('sComboVal'),
  sTimerBar: $('sTimerBar'),
  sQuestionEq: $('sQuestionEq'),
  sFlashMsg: $('sFlashMsg'),
  sChoicesGrid: $('sChoicesGrid'),
  sKeypadWrap: $('sKeypadWrap'),
  sKeypadDisplay: $('sKeypadDisplay'),
  sKeypadGrid: $('sKeypadGrid'),
  sNewRecordTag: $('sNewRecordTag'),
  sResultScore: $('sResultScore'),
  sResultSub: $('sResultSub'),
  sResRight: $('sResRight'),
  sResAcc: $('sResAcc'),
  sResCombo: $('sResCombo'),
  sResultMistakes: $('sResultMistakes'),
  sMistakeList: $('sMistakeList'),
  sAgainBtn: $('sAgainBtn'),
  sLobbyBtn: $('sLobbyBtn'),

  // Progress
  statMastered: $('statMastered'),
  statTotal: $('statTotal'),
  statAccuracy: $('statAccuracy'),
  statStreak: $('statStreak'),
  badgesGrid: $('badgesGrid'),
  weakSubtitle: $('weakSubtitle'),
  weakGrid: $('weakGrid'),
  practiceWeakBtn: $('practiceWeakBtn'),
  resetInitBtn: $('resetInitBtn'),
  resetConfirmWrap: $('resetConfirmWrap'),
  resetConfirmBtn: $('resetConfirmBtn'),
  resetCancelBtn: $('resetCancelBtn'),

  confettiCanvas: $('confettiCanvas'),
};

let confettiRafId = null;

function clearConfetti() {
  if (confettiRafId) {
    cancelAnimationFrame(confettiRafId);
    confettiRafId = null;
  }
  const ctx = els.confettiCanvas.getContext('2d');
  if (ctx) ctx.clearRect(0, 0, els.confettiCanvas.width, els.confettiCanvas.height);
}

// ==================== 礼花庆祝粒子 ====================
function launchConfetti(count = 42) {
  clearConfetti();
  const canvas = els.confettiCanvas;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ['#E86A50', '#F0AB2C', '#2F9E8F', '#6974C9', '#D15B88', '#5EA35E'];
  const particles = Array.from({ length: count }, () => ({
    x: canvas.width * (0.25 + Math.random() * 0.5),
    y: canvas.height * 0.32,
    vx: (Math.random() - 0.5) * 11,
    vy: -Math.random() * 9 - 3,
    size: 6 + Math.random() * 6,
    color: colors[Math.floor(Math.random() * colors.length)],
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.22,
    life: 1,
  }));

  function frame() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.28;
      p.rot += p.vrot;
      p.life -= 0.016;
      if (p.life > 0) {
        alive = true;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.62);
        ctx.restore();
      }
    }
    if (alive) {
      confettiRafId = requestAnimationFrame(frame);
    } else {
      confettiRafId = null;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }
  confettiRafId = requestAnimationFrame(frame);
}

// ==================== 通用工具：渲染积木点阵 ====================
function renderDotArrayInto(container, rows, cols, color, litRowIndex = -1) {
  container.innerHTML = '';
  container.classList.toggle('dense', rows >= 7 || cols >= 7);

  for (let r = 0; r < rows; r++) {
    const rowEl = document.createElement('div');
    rowEl.className = 'array-row';
    if (litRowIndex >= 0) {
      if (r === litRowIndex) rowEl.classList.add('row-lit');
      else if (r > litRowIndex) rowEl.classList.add('row-dim');
    }

    const idxEl = document.createElement('span');
    idxEl.className = 'array-row-idx';
    idxEl.textContent = `${r + 1}`;
    rowEl.appendChild(idxEl);

    for (let c = 0; c < cols; c++) {
      const dot = document.createElement('span');
      dot.className = 'array-dot';
      dot.style.setProperty('--dot-color', color);
      rowEl.appendChild(dot);
    }
    container.appendChild(rowEl);
  }
}

// ==================== 顶部栏 & 标签切换 ====================
function syncHeaderUI() {
  const stats = getOverallStats(progress);
  els.headerMasteryText.textContent = `${stats.mastered} / ${stats.totalFacts}`;

  const vOn = progress.settings.voiceEnabled;
  const sOn = progress.settings.sfxEnabled;
  sound.setOptions({ voiceEnabled: vOn, sfxEnabled: sOn });

  els.voiceToggleBtn.classList.toggle('active', vOn);
  els.voiceToggleIcon.textContent = vOn ? '🔊' : '🔇';
  els.sfxToggleBtn.classList.toggle('active', sOn);
  els.sfxToggleIcon.textContent = sOn ? '🎵' : '🔕';
}

function isPortraitSheetMode() {
  return window.matchMedia('(max-width: 939px)').matches;
}

function openInspectorSheet() {
  if (!isPortraitSheetMode()) return;
  els.inspectorCard.classList.add('sheet-open');
  els.sheetBackdrop.hidden = false;
  els.portraitMiniBar.hidden = true;
}

function closeInspectorSheet() {
  els.inspectorCard.classList.remove('sheet-open');
  els.sheetBackdrop.hidden = true;
  if (activeTab === 'explore') {
    els.portraitMiniBar.hidden = false;
  }
}

function switchTab(tabName) {
  if (activeTab === tabName) return;
  stopAutoRecite();
  stopSkipAnim();
  clearConfetti();
  closeInspectorSheet();
  if (sprintState.running) {
    finishSprint(false);
  }

  activeTab = tabName;
  els.navTabs.forEach((btn) => {
    const isAct = btn.dataset.tab === tabName;
    btn.classList.toggle('active', isAct);
    btn.setAttribute('aria-selected', String(isAct));
  });

  Object.entries(els.views).forEach(([name, panel]) => {
    const show = name === tabName;
    panel.hidden = !show;
    panel.classList.toggle('active', show);
  });

  if (tabName === 'explore') {
    renderTable();
    renderInspector();
  } else if (tabName === 'practice') {
    if (practiceState.questions.length === 0) {
      startPracticeRound();
    }
  } else if (tabName === 'sprint') {
    updateSprintBestDisplay();
  } else if (tabName === 'progress') {
    renderProgressView();
  }
}

// ==================== 1. 口诀表探索 & 实验室 ====================
function renderRowFilterChips() {
  els.rowFilterChips.innerHTML = '';

  const allChip = document.createElement('button');
  allChip.className = `row-chip ${exploreState.filterRow === null ? 'active' : ''}`;
  allChip.textContent = '全部';
  if (exploreState.filterRow === null) {
    allChip.style.background = '#2c2833';
  }
  allChip.addEventListener('click', () => {
    stopAutoRecite();
    exploreState.filterRow = null;
    sound.playPop(0);
    renderRowFilterChips();
    renderTable();
  });
  els.rowFilterChips.appendChild(allChip);

  for (let n = 1; n <= 9; n++) {
    const theme = ROW_THEMES[n];
    const chip = document.createElement('button');
    const isAct = exploreState.filterRow === n;
    chip.className = `row-chip ${isAct ? 'active' : ''}`;
    chip.textContent = `${n}段`;
    if (isAct) {
      chip.style.background = theme.color;
    } else {
      chip.style.borderColor = theme.border;
      chip.style.color = theme.color;
    }
    chip.addEventListener('click', () => {
      stopAutoRecite();
      exploreState.filterRow = exploreState.filterRow === n ? null : n;
      sound.playPop(n - 1);
      if (exploreState.filterRow !== null) {
        selectFact(1, n, false);
      }
      renderRowFilterChips();
      renderTable();
    });
    els.rowFilterChips.appendChild(chip);
  }
}

function getHeatBadgeHTML(a, b) {
  if (!exploreState.showHeatmap) return '';
  const lv = getFactLevel(progress.facts[canonicalKey(a, b)]);
  if (lv === 'unseen') return '';
  return `<span class="heat-dot heat-${lv}" title="${lv}"></span>`;
}

function renderTable() {
  const container = els.multiplicationTable;
  container.innerHTML = '';
  els.heatLegend.hidden = !exploreState.showHeatmap;

  const selKey = canonicalKey(exploreState.selectedA, exploreState.selectedB);

  if (exploreState.tableMode === 'triangle') {
    const grid = document.createElement('div');
    grid.className = 'triangle-grid';

    for (let row = 1; row <= 9; row++) {
      const rowEl = document.createElement('div');
      rowEl.className = 'tri-row';
      const theme = ROW_THEMES[row];

      for (let col = 1; col <= row; col++) {
        const key = `${col}x${row}`;
        const chant = getChant(col, row);
        const prefix = chant.slice(0, 2);
        const suffix = chant.slice(2);
        const isSelected = key === selKey;
        const isDimmed =
          exploreState.filterRow !== null &&
          col !== exploreState.filterRow &&
          row !== exploreState.filterRow;

        const btn = document.createElement('button');
        btn.className = 'fact-cell';
        if (isSelected) btn.classList.add('selected');
        if (isSelected && exploreState.reciting) btn.classList.add('reciting');
        if (isDimmed) btn.classList.add('dimmed');
        if (exploreState.hideAnswers) btn.classList.add('masked');

        btn.style.setProperty('--cell-color', theme.color);
        btn.style.setProperty('--cell-soft', theme.soft);
        btn.style.setProperty('--cell-border', theme.border);
        btn.dataset.a = col;
        btn.dataset.b = row;
        btn.innerHTML = `
          ${getHeatBadgeHTML(col, row)}
          <span class="cell-eq">${col}×${row}=<span class="cell-ans">${col * row}</span></span>
          <span class="cell-chant">${prefix}<span class="cell-chant-ans">${suffix}</span></span>
        `;

        btn.addEventListener('click', () => {
          stopAutoRecite();
          selectFact(col, row, true, true);
        });
        rowEl.appendChild(btn);
      }
      grid.appendChild(rowEl);
    }
    container.appendChild(grid);
  } else {
    // 完整 9×9 矩阵
    const mat = document.createElement('div');
    mat.className = 'full-matrix';

    // 左上角符号
    const corner = document.createElement('div');
    corner.className = 'matrix-head matrix-corner';
    corner.textContent = '×';
    mat.appendChild(corner);

    // 顶行列头 1..9
    for (let c = 1; c <= 9; c++) {
      const h = document.createElement('div');
      h.className = `matrix-head ${c === exploreState.selectedB ? 'axis-active' : ''}`;
      h.textContent = c;
      mat.appendChild(h);
    }

    for (let r = 1; r <= 9; r++) {
      const rh = document.createElement('div');
      rh.className = `matrix-head ${r === exploreState.selectedA ? 'axis-active' : ''}`;
      rh.textContent = r;
      mat.appendChild(rh);

      const theme = ROW_THEMES[r];
      for (let c = 1; c <= 9; c++) {
        const isExact = r === exploreState.selectedA && c === exploreState.selectedB;
        const isTwin =
          !isExact &&
          r === exploreState.selectedB &&
          c === exploreState.selectedA;
        const isCross =
          !isExact &&
          (r === exploreState.selectedA || c === exploreState.selectedB);
        const isDimmed =
          exploreState.filterRow !== null &&
          r !== exploreState.filterRow &&
          c !== exploreState.filterRow;

        const btn = document.createElement('button');
        btn.className = 'fact-cell';
        if (isExact) btn.classList.add('selected');
        if (isExact && exploreState.reciting) btn.classList.add('reciting');
        if (isTwin) btn.classList.add('twin-highlight');
        if (isCross) btn.classList.add('axis-cross');
        if (isDimmed) btn.classList.add('dimmed');
        if (exploreState.hideAnswers) btn.classList.add('masked');

        btn.style.setProperty('--cell-color', theme.color);
        btn.style.setProperty('--cell-soft', theme.soft);
        btn.style.setProperty('--cell-border', theme.border);
        btn.innerHTML = `
          ${getHeatBadgeHTML(r, c)}
          <span class="cell-prod"><span class="cell-ans">${r * c}</span></span>
          <span class="cell-sub">${r}×${c}</span>
        `;

        btn.addEventListener('click', () => {
          stopAutoRecite();
          selectFact(r, c, true, true);
        });
        mat.appendChild(btn);
      }
    }
    container.appendChild(mat);
  }
}

function selectFact(a, b, speak = true, openSheetIfPortrait = false) {
  stopSkipAnim();
  exploreState.selectedA = a;
  exploreState.selectedB = b;
  exploreState.flipped = false;
  renderTable();
  renderInspector();
  sound.playPop(Math.max(a, b) - 1);
  if (speak) {
    sound.playChant(a, b, SPEEDS[exploreState.speedIndex].rate);
  }
  if (openSheetIfPortrait && isPortraitSheetMode()) {
    openInspectorSheet();
  }
}

function renderInspector(litRow = -1) {
  const baseA = exploreState.selectedA;
  const baseB = exploreState.selectedB;
  const rows = exploreState.flipped ? baseB : baseA;
  const cols = exploreState.flipped ? baseA : baseB;
  const product = rows * cols;
  const hi = Math.max(baseA, baseB);
  const theme = ROW_THEMES[hi];
  const chant = getChant(baseA, baseB);
  const key = canonicalKey(baseA, baseB);
  const lv = getFactLevel(progress.facts[key]);

  els.inspectorHero.style.setProperty('--hero-color', theme.color);
  els.inspectorHero.style.setProperty('--hero-soft', theme.soft);
  els.inspectorHero.style.setProperty('--hero-border', theme.border);

  els.inspFamilyPill.textContent = `${hi}的口诀`;

  const lvLabels = {
    unseen: '尚未练习',
    learning: '学习中',
    weak: '待巩固',
    mastered: '★ 已掌握',
  };
  els.inspMasteryPill.textContent = lvLabels[lv];
  els.inspMasteryPill.className = `mastery-pill lv-${lv}`;

  els.inspChant.textContent = chant;
  els.inspEqMain.textContent = `${rows} × ${cols} = ${product}`;
  els.miniBarChant.textContent = chant;
  els.miniBarEq.textContent = `${rows} × ${cols} = ${product}`;
  els.inspEqTwin.textContent =
    rows === cols ? '正方形双胞胎' : `交换律：${cols} × ${rows} = ${product}`;

  els.inspArrayMeta.textContent = `${rows} 行 × 每行 ${cols} 个 = ${product} 个`;
  renderDotArrayInto(els.inspArrayStage, rows, cols, theme.color, litRow);

  // 跳数序列
  els.inspSkipStrip.innerHTML = '';
  for (let r = 1; r <= rows; r++) {
    const b = document.createElement('span');
    b.className = `skip-badge ${litRow === r - 1 ? 'active' : ''}`;
    b.textContent = r * cols;
    els.inspSkipStrip.appendChild(b);
  }

  // 连加展开
  const addTerms = Array.from({ length: rows }, () => cols).join(' + ');
  els.inspAddition.textContent = `${addTerms} = ${product}`;

  // 除法小伙伴
  if (rows === cols) {
    els.inspDivision.innerHTML = `${product} ÷ ${rows} = ${cols}`;
  } else {
    els.inspDivision.innerHTML = `${product} ÷ ${rows} = ${cols}<br/>${product} ÷ ${cols} = ${rows}`;
  }

  els.inspTip.textContent = getMemoryTip(baseA, baseB);
  els.inspPracticeRowBtn.textContent = `🎯 去练习「${hi}的口诀」闯关`;
}

function stopSkipAnim() {
  if (exploreState.skipTimer) {
    clearInterval(exploreState.skipTimer);
    exploreState.skipTimer = null;
  }
}

function runSkipCountAnimation() {
  stopSkipAnim();
  const rows = exploreState.flipped ? exploreState.selectedB : exploreState.selectedA;
  let step = 0;

  const tick = () => {
    if (step >= rows) {
      stopSkipAnim();
      setTimeout(() => renderInspector(-1), 450);
      return;
    }
    renderInspector(step);
    sound.playPop(step);
    step += 1;
  };

  tick();
  exploreState.skipTimer = setInterval(tick, 420);
}

// 按顺序自动领读
function stopAutoRecite() {
  exploreState.reciting = false;
  exploreState.reciteToken += 1;
  sound.stopVoice();
  els.autoReciteBtn.textContent = '▶ 按顺序领读';
  renderTable();
}

async function startAutoRecite() {
  if (exploreState.reciting) {
    stopAutoRecite();
    return;
  }

  exploreState.reciting = true;
  const token = ++exploreState.reciteToken;
  els.autoReciteBtn.textContent = '⏹ 停止领读';

  // 构建领读序列：如果筛选了某一段，就读该段 1×n..n×n（或完整 1..9）；否则按 45 句小九九顺序读
  let list = [];
  if (exploreState.filterRow !== null) {
    const r = exploreState.filterRow;
    if (exploreState.tableMode === 'triangle') {
      list = ALL_FACTS_45.filter((f) => f.b === r).map((f) => ({ a: f.a, b: f.b }));
    } else {
      for (let c = 1; c <= 9; c++) list.push({ a: r, b: c });
    }
  } else {
    list = ALL_FACTS_45.map((f) => ({ a: f.a, b: f.b }));
  }

  for (const item of list) {
    if (!exploreState.reciting || token !== exploreState.reciteToken) break;
    exploreState.selectedA = item.a;
    exploreState.selectedB = item.b;
    exploreState.flipped = false;
    renderTable();
    renderInspector();

    const sp = SPEEDS[exploreState.speedIndex];
    if (progress.settings.voiceEnabled) {
      await sound.playChant(item.a, item.b, sp.rate);
    } else {
      sound.playPop(item.b - 1);
      await new Promise((r) => setTimeout(r, 650));
    }

    if (!exploreState.reciting || token !== exploreState.reciteToken) break;
    await new Promise((r) => setTimeout(r, sp.pauseMs));
  }

  if (token === exploreState.reciteToken) {
    stopAutoRecite();
  }
}

// ==================== 2. 闯关练习 ====================
function renderPracticeRowPicker() {
  els.practiceRowChips.innerHTML = '';
  for (let n = 1; n <= 9; n++) {
    const btn = document.createElement('button');
    const isAct = practiceState.selectedRows.includes(n);
    btn.className = `choice-chip ${isAct ? 'active' : ''}`;
    btn.textContent = `${n}段`;
    btn.addEventListener('click', () => {
      if (practiceState.selectedRows.includes(n)) {
        if (practiceState.selectedRows.length > 1) {
          practiceState.selectedRows = practiceState.selectedRows.filter((x) => x !== n);
        }
      } else {
        practiceState.selectedRows.push(n);
        practiceState.selectedRows.sort((a, b) => a - b);
      }
      renderPracticeRowPicker();
    });
    els.practiceRowChips.appendChild(btn);
  }
}

function startPracticeRound(customKeys = null) {
  practiceState.customKeys = customKeys;
  practiceState.questions = createPracticeRound(
    progress,
    {
      scopeType: practiceState.scopeType,
      selectedRows: practiceState.selectedRows,
      customKeys,
      mode: practiceState.mode,
    },
    customKeys ? Math.min(10, Math.max(5, customKeys.length * 2)) : 10
  );
  practiceState.index = 0;
  practiceState.roundCorrect = 0;
  practiceState.roundStreak = 0;
  practiceState.roundBestStreak = 0;
  practiceState.mistakes = [];

  els.practiceStage.hidden = false;
  els.practiceSummary.hidden = true;
  renderPracticeQuestion();
}

function renderPracticeQuestion() {
  const q = practiceState.questions[practiceState.index];
  if (!q) return;

  practiceState.answered = false;
  practiceState.keypadBuffer = '';
  practiceState.hintUsed = false;

  const total = practiceState.questions.length;
  els.pCounter.textContent = `第 ${practiceState.index + 1} / ${total} 题`;
  els.pProgressBar.style.width = `${((practiceState.index + 1) / total) * 100}%`;
  els.pTypePill.textContent = q.typeLabel;
  els.pStreakPill.textContent = `🔥 连对 ${practiceState.roundStreak}`;

  els.pPromptMain.textContent = q.promptMain;
  els.pPromptSub.textContent = q.promptSub;
  els.pFeedback.hidden = true;
  els.pNextBtn.hidden = true;
  els.pHintBtn.disabled = false;
  els.pHintBtn.textContent = '💡 给我一点提示';

  // 看点阵猜算式题：直接展示积木点阵
  if (q.showVisualArray) {
    els.pVisualBox.hidden = false;
    const theme = ROW_THEMES[Math.max(q.a, q.b)];
    renderDotArrayInto(els.pVisualBox, q.a, q.b, theme.color);
  } else {
    els.pVisualBox.hidden = true;
    els.pVisualBox.innerHTML = '';
  }

  // 根据题型和设置决定用选项卡片还是数字键盘
  const useKeypad = practiceState.inputMode === 'keypad' && q.inputAllowed;
  els.pChoicesGrid.hidden = useKeypad;
  els.pKeypadWrap.hidden = !useKeypad;

  if (useKeypad) {
    els.pKeypadDisplay.textContent = '?';
  } else {
    els.pChoicesGrid.innerHTML = '';
    q.choices.forEach((choice, idx) => {
      const btn = document.createElement('button');
      btn.className = 'choice-btn';
      btn.innerHTML = `<span class="key-badge">${idx + 1}</span>${choice}`;
      btn.addEventListener('click', () => submitPracticeAnswer(choice, btn));
      els.pChoicesGrid.appendChild(btn);
    });
  }
}

function showPracticeHint() {
  const q = practiceState.questions[practiceState.index];
  if (!q || practiceState.answered) return;

  practiceState.hintUsed = true;
  els.pHintBtn.disabled = true;
  els.pHintBtn.textContent = '💡 已展开积木提示';
  sound.playFlip();

  const theme = ROW_THEMES[Math.max(q.a, q.b)];
  els.pVisualBox.hidden = false;
  const holder = document.createElement('div');
  renderDotArrayInto(holder, q.a, q.b, theme.color);

  const skips = Array.from({ length: q.a }, (_, i) => (i + 1) * q.b).join(' → ');
  els.pVisualBox.innerHTML = '';
  els.pVisualBox.appendChild(holder);

  const caption = document.createElement('div');
  caption.style.marginTop = '8px';
  caption.style.fontSize = '0.82rem';
  caption.style.fontWeight = '800';
  caption.style.color = '#6c6475';
  const skipPrefix = skips.split(' → ').slice(0, -1).join(' → ');
  caption.textContent =
    q.type === 'product'
      ? `一共 ${q.a} 行，每行 ${q.b} 个，可以试着跳过数一数哦！`
      : q.a === 1
        ? `提示：一共 1 行，每行 ${q.b} 个（1 乘任何数都等于它自己！）`
        : `提示：${q.a} 行 × ${q.b} 列（跳数：${skipPrefix} → ?）`;
  els.pVisualBox.appendChild(caption);
}

function submitPracticeAnswer(userVal, clickedBtn = null) {
  if (practiceState.answered) return;
  const q = practiceState.questions[practiceState.index];
  if (!q) return;

  const isCorrect = String(userVal).trim() === String(q.answer).trim();
  practiceState.answered = true;

  if (isCorrect) {
    practiceState.roundCorrect += 1;
    practiceState.roundStreak += 1;
    if (practiceState.roundStreak > practiceState.roundBestStreak) {
      practiceState.roundBestStreak = practiceState.roundStreak;
    }
    recordAttempt(progress, q.fact.a, q.fact.b, true, practiceState.roundStreak);
    sound.playCorrect(practiceState.roundStreak);
    if (practiceState.roundStreak > 0 && practiceState.roundStreak % 5 === 0) {
      launchConfetti(28);
    }
  } else {
    practiceState.roundStreak = 0;
    recordAttempt(progress, q.fact.a, q.fact.b, false, 0);
    if (!practiceState.mistakes.some((m) => m.key === q.fact.key)) {
      practiceState.mistakes.push(q.fact);
    }
    sound.playWrong();
  }

  syncHeaderUI();
  els.pStreakPill.textContent = `🔥 连对 ${practiceState.roundStreak}`;

  // 高亮选项按钮
  if (!els.pChoicesGrid.hidden) {
    const btns = els.pChoicesGrid.querySelectorAll('.choice-btn');
    btns.forEach((b) => {
      b.disabled = true;
      const text = b.textContent.replace(/^\d/, '').trim();
      if (text === q.answer) b.classList.add('is-correct');
    });
    if (clickedBtn && !isCorrect) {
      clickedBtn.classList.add('is-wrong');
    }
  }

  // 反馈区 + 朗读标准口诀巩固听觉记忆
  els.pFeedback.hidden = false;
  els.pFeedback.className = `quiz-feedback ${isCorrect ? 'ok' : 'err'}`;
  if (isCorrect) {
    els.pFeedback.innerHTML = `✨ 太棒啦！口诀：<strong>${q.chant}</strong>（${q.a} × ${q.b} = ${q.product}）`;
    sound.playChant(q.fact.a, q.fact.b, 1.05);
  } else {
    els.pFeedback.innerHTML = `🌱 没关系！正确答案是 <strong>${q.answerDisplay}</strong>。记住口诀：<strong>${q.chant}</strong>（${q.fact.a} × ${q.fact.b} = ${q.product}）`;
    // 展示点阵图辅助理解
    els.pVisualBox.hidden = false;
    const theme = ROW_THEMES[Math.max(q.a, q.b)];
    renderDotArrayInto(els.pVisualBox, q.a, q.b, theme.color);
    sound.playChant(q.fact.a, q.fact.b, 0.95);
  }

  els.pNextBtn.hidden = false;
  els.pNextBtn.textContent =
    practiceState.index + 1 >= practiceState.questions.length ? '查看本轮成绩 →' : '下一题 →';
}

function nextPracticeStep() {
  if (practiceState.index + 1 >= practiceState.questions.length) {
    showPracticeSummary();
  } else {
    practiceState.index += 1;
    renderPracticeQuestion();
  }
}

function showPracticeSummary() {
  els.practiceStage.hidden = true;
  els.practiceSummary.hidden = false;

  const total = practiceState.questions.length;
  const right = practiceState.roundCorrect;
  const acc = Math.round((right / total) * 100);

  let stars = '⭐';
  let title = '继续加油，越练越熟！';
  if (acc === 100) {
    stars = '⭐⭐⭐';
    title = '完美通关！口诀小大师！';
    sound.playCelebrate();
    launchConfetti(60);
  } else if (acc >= 80) {
    stars = '⭐⭐⭐';
    title = '表现非常出色！';
    sound.playCelebrate();
    launchConfetti(36);
  } else if (acc >= 60) {
    stars = '⭐⭐';
    title = '进步很大，再巩固一下错题吧！';
    sound.playCorrect(2);
  }

  els.pSummaryStars.textContent = stars;
  els.pSummaryTitle.textContent = title;
  els.pSummarySub.textContent =
    practiceState.mistakes.length === 0
      ? '本轮一道题都没错，每一句口诀都稳稳掌握！'
      : `本轮答对 ${right} 题，有 ${practiceState.mistakes.length} 句口诀已加入薄弱巩固清单。`;

  els.pSumCorrect.textContent = `${right} / ${total}`;
  els.pSumAcc.textContent = `${acc}%`;
  els.pSumStreak.textContent = `${practiceState.roundBestStreak}`;

  if (practiceState.mistakes.length > 0) {
    els.pSummaryMistakes.hidden = false;
    els.pRetryMistakesBtn.hidden = false;
    els.pMistakeList.innerHTML = '';
    practiceState.mistakes.forEach((f) => {
      const pill = document.createElement('button');
      pill.className = 'mistake-pill';
      pill.innerHTML = `🔊 ${f.a}×${f.b}=${f.product} · ${f.chant}`;
      pill.addEventListener('click', () => sound.playChant(f.a, f.b));
      els.pMistakeList.appendChild(pill);
    });
  } else {
    els.pSummaryMistakes.hidden = true;
    els.pRetryMistakesBtn.hidden = true;
  }
}

function handlePracticeKeypad(key) {
  if (practiceState.answered) {
    if (key === 'enter') nextPracticeStep();
    return;
  }
  if (key === 'clear') {
    practiceState.keypadBuffer = '';
  } else if (key === 'backspace') {
    practiceState.keypadBuffer = practiceState.keypadBuffer.slice(0, -1);
  } else if (key === 'enter') {
    if (practiceState.keypadBuffer.length > 0) {
      submitPracticeAnswer(practiceState.keypadBuffer);
    }
    return;
  } else if (/^\d$/.test(key)) {
    if (practiceState.keypadBuffer.length < 2) {
      practiceState.keypadBuffer += key;
      sound.playPop(Number(key));
    }
  }
  els.pKeypadDisplay.textContent = practiceState.keypadBuffer || '?';
}

// ==================== 3. 极速挑战 ====================
function updateSprintBestDisplay() {
  const rec = progress.sprintBest[sprintState.duration] || { score: 0, accuracy: 0 };
  els.sprintBestBar.innerHTML = `🏅 ${sprintState.duration} 秒历史最高：<strong>${rec.score} 分</strong>${
    rec.score > 0 ? `（正确率 ${rec.accuracy}%）` : ''
  }`;
}

function startSprint() {
  sprintState.running = true;
  sprintState.score = 0;
  sprintState.correctCount = 0;
  sprintState.totalCount = 0;
  sprintState.combo = 0;
  sprintState.maxCombo = 0;
  sprintState.recentKeys = [];
  sprintState.mistakes = [];
  sprintState.keypadBuffer = '';
  sprintState.lastTickSec = -1;
  sprintState.endTime = performance.now() + sprintState.duration * 1000;

  els.sprintLobby.hidden = true;
  els.sprintResult.hidden = true;
  els.sprintPlay.hidden = false;
  els.sScoreVal.textContent = '0';
  els.sComboVal.textContent = '×1';
  els.sFlashMsg.textContent = '';

  sound.playFlip();
  loadNextSprintQuestion();
  tickSprintTimer();
}

function loadNextSprintQuestion() {
  const pool = getCandidatePool(progress, { scopeType: sprintState.scopeType });
  const fact = pickWeightedFact(pool, progress, sprintState.recentKeys);
  sprintState.recentKeys.push(fact.key);

  const q = createQuestion(fact, 'product');
  sprintState.currentQ = q;
  sprintState.keypadBuffer = '';

  els.sQuestionEq.textContent = q.promptMain;

  const useKeypad = sprintState.inputMode === 'keypad';
  els.sChoicesGrid.hidden = useKeypad;
  els.sKeypadWrap.hidden = !useKeypad;

  if (useKeypad) {
    els.sKeypadDisplay.textContent = '?';
  } else {
    els.sChoicesGrid.innerHTML = '';
    q.choices.forEach((choice, idx) => {
      const btn = document.createElement('button');
      btn.className = 'choice-btn';
      btn.innerHTML = `<span class="key-badge">${idx + 1}</span>${choice}`;
      btn.addEventListener('click', () => submitSprintAnswer(choice));
      els.sChoicesGrid.appendChild(btn);
    });
  }
}

function submitSprintAnswer(val) {
  if (!sprintState.running || !sprintState.currentQ) return;
  const q = sprintState.currentQ;
  const isCorrect = String(val).trim() === String(q.answer).trim();
  sprintState.totalCount += 1;

  if (isCorrect) {
    sprintState.correctCount += 1;
    sprintState.combo += 1;
    if (sprintState.combo > sprintState.maxCombo) sprintState.maxCombo = sprintState.combo;
    const mult = sprintState.combo >= 10 ? 3 : sprintState.combo >= 5 ? 2 : 1;
    const pts = 10 * mult;
    sprintState.score += pts;

    recordAttempt(progress, q.fact.a, q.fact.b, true, sprintState.combo);
    sound.playCorrect(sprintState.combo);
    els.sFlashMsg.className = 'sprint-flash ok';
    els.sFlashMsg.textContent = `+${pts} 分 · ${q.chant}`;
  } else {
    sprintState.combo = 0;
    recordAttempt(progress, q.fact.a, q.fact.b, false, 0);
    if (!sprintState.mistakes.some((m) => m.key === q.fact.key)) {
      sprintState.mistakes.push(q.fact);
    }
    sound.playWrong();
    els.sFlashMsg.className = 'sprint-flash err';
    els.sFlashMsg.textContent = `答案是 ${q.product}（${q.chant}）`;
  }

  const multNow = sprintState.combo >= 10 ? 3 : sprintState.combo >= 5 ? 2 : 1;
  els.sScoreVal.textContent = String(sprintState.score);
  els.sComboVal.textContent = `×${multNow}${sprintState.combo >= 3 ? ` (🔥${sprintState.combo})` : ''}`;
  syncHeaderUI();

  loadNextSprintQuestion();
}

function handleSprintKeypad(key) {
  if (!sprintState.running) return;
  if (key === 'clear') {
    sprintState.keypadBuffer = '';
  } else if (key === 'backspace') {
    sprintState.keypadBuffer = sprintState.keypadBuffer.slice(0, -1);
  } else if (key === 'enter') {
    if (sprintState.keypadBuffer.length > 0) {
      submitSprintAnswer(sprintState.keypadBuffer);
    }
    return;
  } else if (/^\d$/.test(key)) {
    if (sprintState.keypadBuffer.length < 2) {
      sprintState.keypadBuffer += key;
      sound.playPop(Number(key));
      // 如果位数已达到正确答案位数且精确匹配，自动提交超爽快！
      if (sprintState.currentQ && sprintState.keypadBuffer === sprintState.currentQ.answer) {
        els.sKeypadDisplay.textContent = sprintState.keypadBuffer;
        setTimeout(() => submitSprintAnswer(sprintState.keypadBuffer), 70);
        return;
      }
    }
  }
  els.sKeypadDisplay.textContent = sprintState.keypadBuffer || '?';
}

function tickSprintTimer() {
  if (!sprintState.running) return;
  const remainMs = Math.max(0, sprintState.endTime - performance.now());
  const remainSec = remainMs / 1000;
  const pct = (remainSec / sprintState.duration) * 100;

  els.sTimerVal.textContent = `${remainSec.toFixed(1)}s`;
  els.sTimerBar.style.width = `${pct}%`;

  const wholeSec = Math.ceil(remainSec);
  if (wholeSec <= 5 && wholeSec > 0 && wholeSec !== sprintState.lastTickSec) {
    sprintState.lastTickSec = wholeSec;
    sound.playTick();
  }

  if (remainMs <= 0) {
    finishSprint(true);
    return;
  }
  sprintState.rafId = requestAnimationFrame(tickSprintTimer);
}

function finishSprint(showResult = true) {
  sprintState.running = false;
  if (sprintState.rafId) {
    cancelAnimationFrame(sprintState.rafId);
    sprintState.rafId = null;
  }
  if (!showResult) {
    els.sprintPlay.hidden = true;
    els.sprintLobby.hidden = false;
    return;
  }

  els.sprintPlay.hidden = true;
  els.sprintResult.hidden = false;

  const acc =
    sprintState.totalCount > 0
      ? Math.round((sprintState.correctCount / sprintState.totalCount) * 100)
      : 0;
  const prev = progress.sprintBest[sprintState.duration] || { score: 0, accuracy: 0 };
  let isNewBest = false;
  if (sprintState.score > prev.score) {
    progress.sprintBest[sprintState.duration] = { score: sprintState.score, accuracy: acc };
    saveProgress(progress);
    isNewBest = sprintState.score > 0;
  }

  els.sNewRecordTag.hidden = !isNewBest;
  els.sResultScore.textContent = `${sprintState.score} 分`;
  els.sResultSub.textContent = `${sprintState.duration} 秒内共作答 ${sprintState.totalCount} 题，手速与准确度都在提升！`;
  els.sResRight.textContent = String(sprintState.correctCount);
  els.sResAcc.textContent = `${acc}%`;
  els.sResCombo.textContent = String(sprintState.maxCombo);

  if (isNewBest || sprintState.score >= 100) {
    sound.playCelebrate();
    launchConfetti(55);
  } else {
    sound.playCorrect(2);
  }

  if (sprintState.mistakes.length > 0) {
    els.sResultMistakes.hidden = false;
    els.sMistakeList.innerHTML = '';
    sprintState.mistakes.forEach((f) => {
      const pill = document.createElement('button');
      pill.className = 'mistake-pill';
      pill.innerHTML = `🔊 ${f.a}×${f.b}=${f.product} · ${f.chant}`;
      pill.addEventListener('click', () => sound.playChant(f.a, f.b));
      els.sMistakeList.appendChild(pill);
    });
  } else {
    els.sResultMistakes.hidden = true;
  }
}

// ==================== 4. 成长星图 ====================
function renderProgressView() {
  const stats = getOverallStats(progress);
  els.statMastered.textContent = `${stats.mastered} / ${stats.totalFacts}`;
  els.statTotal.textContent = String(progress.totalAnswered);
  els.statAccuracy.textContent = `${stats.accuracy}%`;
  els.statStreak.textContent = String(progress.bestStreak);

  // 1~9段勋章墙
  els.badgesGrid.innerHTML = '';
  for (let row = 1; row <= 9; row++) {
    const theme = ROW_THEMES[row];
    const m = getRowMastery(progress, row);
    const earned = m.mastered === m.total;

    const tile = document.createElement('div');
    tile.className = `badge-tile ${earned ? 'earned' : ''}`;
    tile.style.setProperty('--tile-color', theme.color);
    tile.style.setProperty('--tile-soft', theme.soft);
    tile.style.setProperty('--tile-border', theme.border);
    tile.innerHTML = `
      <div class="badge-top">
        <span class="badge-name">${theme.badge} · ${row}段</span>
        <span class="badge-status">${earned ? '已点亮' : `${m.percent}%`}</span>
      </div>
      <div class="badge-bar-track">
        <div class="badge-bar-fill" style="width: ${m.percent}%"></div>
      </div>
      <div class="badge-bottom">
        <span>已掌握 ${m.mastered} / ${m.total} 句</span>
        <button class="btn-ghost btn-sm" data-practice-row="${row}">练这一段 →</button>
      </div>
    `;
    tile.querySelector('[data-practice-row]').addEventListener('click', () => {
      jumpToPracticeRow(row);
    });
    els.badgesGrid.appendChild(tile);
  }

  // 薄弱口诀清单
  const weakList = getWeakFacts(progress);
  els.weakGrid.innerHTML = '';

  if (weakList.length === 0) {
    els.weakSubtitle.textContent = '目前还没有薄弱错题记录！可以先挑战下面高频易错口诀。';
    els.practiceWeakBtn.textContent = '🔥 挑战高频易错题';
    CLASSIC_TRICKY_KEYS.slice(0, 6).forEach((key) => {
      const f = ALL_FACTS_45.find((x) => x.key === key);
      if (!f) return;
      const tile = document.createElement('button');
      tile.className = 'weak-tile';
      tile.innerHTML = `
        <span class="weak-eq">${f.a} × ${f.b} = ${f.product}</span>
        <span class="weak-chant">🔊 ${f.chant}</span>
        <span class="weak-meta">小学高频易错推荐</span>
      `;
      tile.addEventListener('click', () => sound.playChant(f.a, f.b));
      els.weakGrid.appendChild(tile);
    });
  } else {
    els.weakSubtitle.textContent = `当前共有 ${weakList.length} 句口诀需要重点巩固，点击卡片即可听读音。`;
    els.practiceWeakBtn.textContent = `🎯 专攻这 ${weakList.length} 句口诀`;
    weakList.forEach((item) => {
      const pct = Math.round(item.acc * 100);
      const tile = document.createElement('button');
      tile.className = 'weak-tile';
      tile.innerHTML = `
        <span class="weak-eq">${item.a} × ${item.b} = ${item.product}</span>
        <span class="weak-chant">🔊 ${item.chant}</span>
        <span class="weak-meta">错 ${item.stat.wrong} 次 · 正确率 ${pct}%</span>
      `;
      tile.addEventListener('click', () => sound.playChant(item.a, item.b));
      els.weakGrid.appendChild(tile);
    });
  }
}

function jumpToPracticeRow(rowNum) {
  practiceState.scopeType = 'rows';
  practiceState.selectedRows = [rowNum];
  els.practiceScopeGroup.querySelectorAll('.choice-chip').forEach((b) => {
    b.classList.toggle('active', b.dataset.scope === 'rows');
  });
  els.practiceRowsPicker.hidden = false;
  renderPracticeRowPicker();
  switchTab('practice');
  startPracticeRound();
}

// ==================== 事件绑定 ====================
function bindEvents() {
  // 顶栏导航
  els.navTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playPop(2);
      switchTab(btn.dataset.tab);
    });
  });

  els.headerMasteryBtn.addEventListener('click', () => switchTab('progress'));

  els.voiceToggleBtn.addEventListener('click', () => {
    progress.settings.voiceEnabled = !progress.settings.voiceEnabled;
    saveProgress(progress);
    syncHeaderUI();
  });

  els.sfxToggleBtn.addEventListener('click', () => {
    progress.settings.sfxEnabled = !progress.settings.sfxEnabled;
    saveProgress(progress);
    syncHeaderUI();
    if (progress.settings.sfxEnabled) sound.playPop(4);
  });

  // 探索页工具栏
  els.modeTriangleBtn.addEventListener('click', () => {
    stopAutoRecite();
    exploreState.tableMode = 'triangle';
    progress.settings.tableMode = 'triangle';
    saveProgress(progress);
    els.modeTriangleBtn.classList.add('active');
    els.modeFullBtn.classList.remove('active');
    sound.playPop(1);
    renderTable();
  });

  els.modeFullBtn.addEventListener('click', () => {
    stopAutoRecite();
    exploreState.tableMode = 'full';
    progress.settings.tableMode = 'full';
    saveProgress(progress);
    els.modeFullBtn.classList.add('active');
    els.modeTriangleBtn.classList.remove('active');
    sound.playPop(3);
    renderTable();
  });

  els.hideAnswersBtn.addEventListener('click', () => {
    exploreState.hideAnswers = !exploreState.hideAnswers;
    els.hideAnswersBtn.classList.toggle('active', exploreState.hideAnswers);
    els.hideAnswersBtn.textContent = exploreState.hideAnswers ? '👀 显示全部得数' : '👀 遮住得数';
    sound.playFlip();
    renderTable();
  });

  els.heatmapBtn.addEventListener('click', () => {
    exploreState.showHeatmap = !exploreState.showHeatmap;
    els.heatmapBtn.classList.toggle('active', exploreState.showHeatmap);
    sound.playPop(5);
    renderTable();
  });

  els.autoReciteBtn.addEventListener('click', startAutoRecite);

  els.speedBtn.addEventListener('click', () => {
    exploreState.speedIndex = (exploreState.speedIndex + 1) % SPEEDS.length;
    els.speedBtn.textContent = `语速：${SPEEDS[exploreState.speedIndex].label}`;
    sound.playPop(exploreState.speedIndex);
  });

  // 右侧实验室按钮
  els.inspSpeakBtn.addEventListener('click', () => {
    sound.playChant(
      exploreState.selectedA,
      exploreState.selectedB,
      SPEEDS[exploreState.speedIndex].rate
    );
  });

  els.inspFlipBtn.addEventListener('click', () => {
    stopSkipAnim();
    exploreState.flipped = !exploreState.flipped;
    sound.playFlip();
    renderInspector();
  });

  els.inspSkipBtn.addEventListener('click', runSkipCountAnimation);

  els.inspPracticeRowBtn.addEventListener('click', () => {
    closeInspectorSheet();
    const row = Math.max(exploreState.selectedA, exploreState.selectedB);
    jumpToPracticeRow(row);
  });

  // 竖屏底部抽屉与迷你预览条交互
  els.sheetCloseBtn.addEventListener('click', () => {
    sound.playPop(1);
    closeInspectorSheet();
  });
  els.sheetBackdrop.addEventListener('click', closeInspectorSheet);
  els.miniBarExpandBtn.addEventListener('click', () => {
    sound.playFlip();
    openInspectorSheet();
  });
  els.miniBarOpenArea.addEventListener('click', () => {
    sound.playFlip();
    openInspectorSheet();
  });
  els.miniBarSpeakBtn.addEventListener('click', () => {
    sound.playChant(
      exploreState.selectedA,
      exploreState.selectedB,
      SPEEDS[exploreState.speedIndex].rate
    );
  });

  // 旋转横竖屏时自动同步抽屉状态
  window.addEventListener('resize', () => {
    if (!isPortraitSheetMode()) {
      els.inspectorCard.classList.remove('sheet-open');
      els.sheetBackdrop.hidden = true;
    }
  });

  // 闯关练习设置
  els.practiceScopeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.choice-chip');
    if (!btn) return;
    practiceState.scopeType = btn.dataset.scope;
    els.practiceScopeGroup.querySelectorAll('.choice-chip').forEach((b) =>
      b.classList.toggle('active', b === btn)
    );
    els.practiceRowsPicker.hidden = practiceState.scopeType !== 'rows';
    sound.playPop(1);
    startPracticeRound();
  });

  els.practiceModeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.choice-chip');
    if (!btn) return;
    practiceState.mode = btn.dataset.mode;
    els.practiceModeGroup.querySelectorAll('.choice-chip').forEach((b) =>
      b.classList.toggle('active', b === btn)
    );
    sound.playPop(2);
    startPracticeRound();
  });

  els.practiceInputGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.choice-chip');
    if (!btn) return;
    practiceState.inputMode = btn.dataset.input;
    els.practiceInputGroup.querySelectorAll('.choice-chip').forEach((b) =>
      b.classList.toggle('active', b === btn)
    );
    sound.playPop(3);
    if (!practiceState.answered) {
      renderPracticeQuestion();
    }
  });

  els.startPracticeBtn.addEventListener('click', () => {
    sound.playFlip();
    startPracticeRound();
  });

  els.pHintBtn.addEventListener('click', showPracticeHint);
  els.pNextBtn.addEventListener('click', nextPracticeStep);

  els.pKeypadGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.kp-btn');
    if (!btn) return;
    handlePracticeKeypad(btn.dataset.key);
  });

  els.pRetryMistakesBtn.addEventListener('click', () => {
    const keys = practiceState.mistakes.map((f) => f.key);
    startPracticeRound(keys);
  });

  els.pNewRoundBtn.addEventListener('click', () => startPracticeRound());
  els.pBackTableBtn.addEventListener('click', () => switchTab('explore'));

  // 极速挑战设置
  els.sprintDurationGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.choice-chip');
    if (!btn) return;
    sprintState.duration = Number(btn.dataset.dur);
    els.sprintDurationGroup.querySelectorAll('.choice-chip').forEach((b) =>
      b.classList.toggle('active', b === btn)
    );
    updateSprintBestDisplay();
    sound.playPop(2);
  });

  els.sprintScopeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.choice-chip');
    if (!btn) return;
    sprintState.scopeType = btn.dataset.scope;
    els.sprintScopeGroup.querySelectorAll('.choice-chip').forEach((b) =>
      b.classList.toggle('active', b === btn)
    );
    sound.playPop(3);
  });

  els.sprintInputGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.choice-chip');
    if (!btn) return;
    sprintState.inputMode = btn.dataset.input;
    els.sprintInputGroup.querySelectorAll('.choice-chip').forEach((b) =>
      b.classList.toggle('active', b === btn)
    );
    sound.playPop(4);
  });

  els.startSprintBtn.addEventListener('click', startSprint);
  els.stopSprintBtn.addEventListener('click', () => finishSprint(true));
  els.sAgainBtn.addEventListener('click', startSprint);
  els.sLobbyBtn.addEventListener('click', () => {
    els.sprintResult.hidden = true;
    els.sprintLobby.hidden = false;
    updateSprintBestDisplay();
  });

  els.sKeypadGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.kp-btn');
    if (!btn) return;
    handleSprintKeypad(btn.dataset.key);
  });

  // 成长星图
  els.practiceWeakBtn.addEventListener('click', () => {
    const weakList = getWeakFacts(progress);
    const keys =
      weakList.length > 0 ? weakList.map((w) => w.key) : CLASSIC_TRICKY_KEYS.slice(0, 8);
    practiceState.scopeType = 'weak';
    els.practiceScopeGroup.querySelectorAll('.choice-chip').forEach((b) =>
      b.classList.toggle('active', b.dataset.scope === 'weak')
    );
    els.practiceRowsPicker.hidden = true;
    switchTab('practice');
    startPracticeRound(keys);
  });

  els.resetInitBtn.addEventListener('click', () => {
    els.resetInitBtn.hidden = true;
    els.resetConfirmWrap.hidden = false;
  });

  els.resetCancelBtn.addEventListener('click', () => {
    els.resetConfirmWrap.hidden = true;
    els.resetInitBtn.hidden = false;
  });

  els.resetConfirmBtn.addEventListener('click', () => {
    progress = resetProgress();
    els.resetConfirmWrap.hidden = true;
    els.resetInitBtn.hidden = false;
    syncHeaderUI();
    renderProgressView();
    sound.playFlip();
  });

  // 键盘快捷支持（练习 & 极速挑战）
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    if (activeTab === 'practice' && !els.practiceStage.hidden) {
      const q = practiceState.questions[practiceState.index];
      if (!q) return;
      const useKeypad = practiceState.inputMode === 'keypad' && q.inputAllowed;

      if (useKeypad) {
        if (/^\d$/.test(e.key)) handlePracticeKeypad(e.key);
        else if (e.key === 'Backspace') handlePracticeKeypad('backspace');
        else if (e.key === 'Enter') handlePracticeKeypad('enter');
      } else {
        if (practiceState.answered && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          nextPracticeStep();
        } else if (!practiceState.answered && ['1', '2', '3', '4'].includes(e.key)) {
          const idx = Number(e.key) - 1;
          const btn = els.pChoicesGrid.children[idx];
          if (btn) btn.click();
        }
      }
    } else if (activeTab === 'sprint' && sprintState.running) {
      if (sprintState.inputMode === 'keypad') {
        if (/^\d$/.test(e.key)) handleSprintKeypad(e.key);
        else if (e.key === 'Backspace') handleSprintKeypad('backspace');
        else if (e.key === 'Enter') handleSprintKeypad('enter');
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const btn = els.sChoicesGrid.children[idx];
        if (btn) btn.click();
      }
    }
  });
}

// ==================== 初始化 ====================
function init() {
  syncHeaderUI();
  els.modeTriangleBtn.classList.toggle('active', exploreState.tableMode === 'triangle');
  els.modeFullBtn.classList.toggle('active', exploreState.tableMode === 'full');
  renderRowFilterChips();
  renderPracticeRowPicker();
  renderTable();
  renderInspector();
  updateSprintBestDisplay();
  bindEvents();
}

init();
