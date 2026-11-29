// 問診の進行と判定。回答の一覧だけから毎回計算し直すので「戻る」も安全。

const FULL_SCORE = 8;      // 1体質あたり 4問 × 2点
const MAX_DEEP_TYPES = 4;  // 深掘りする体質の上限
const DEEP_PER_TYPE = 3;
const STRONG = 50;         // この％以上を「体質」と判定
const MILD = 35;           // この％以上は「傾向」

const KEYS = Object.keys(TYPES);

function deepList(type, answers) {
  const mens = answers.p_mens === 0;
  return DEEP[type].filter(x => x.mens === undefined || x.mens === mens).slice(0, DEEP_PER_TYPE);
}

function allQuestions() {
  return [].concat(SCREENING, ...Object.values(DEEP));
}

// answers: { 質問id: 選んだ選択肢の番号 }
function scoreAnswers(answers) {
  const raw = {}, organ = { 肝: 0, 心: 0, 脾: 0, 肺: 0, 腎: 0 };
  KEYS.forEach(k => raw[k] = 0);

  allQuestions().forEach(item => {
    if (answers[item.id] === undefined) return;
    const v = item.options[answers[item.id]].value;
    raw[item.type] += v;
    if (item.also) Object.entries(item.also).forEach(([k, w]) => raw[k] += w * v);
    if (item.organ) organ[item.organ] += v;
  });

  TONGUE.forEach(item => {
    if (answers[item.id] === undefined) return;
    const bonus = item.options[answers[item.id]].bonus || {};
    Object.entries(bonus).forEach(([k, w]) => raw[k] += w);
  });

  const pct = {};
  KEYS.forEach(k => pct[k] = Math.min(100, Math.round(raw[k] / FULL_SCORE * 100)));
  return { raw, pct, organ };
}

// 次の質問を決める。終わりなら null。
function nextQuestion(answers) {
  for (const p of PROFILE) {
    if (answers[p.id] === undefined) return { stage: 0, item: p };
  }
  for (const s of SCREENING) {
    if (answers[s.id] === undefined) return { stage: 1, item: s };
  }

  // 深掘り：最初の確認で反応した体質を、点の高い順に最大4つ
  const targets = SCREENING
    .map((s, order) => ({ type: s.type, first: s.options[answers[s.id]].value, order }))
    .filter(t => t.first > 0)
    .sort((a, b) => b.first - a.first || a.order - b.order)
    .slice(0, MAX_DEEP_TYPES);

  for (const t of targets) {
    const rest = deepList(t.type, answers).find(x => answers[x.id] === undefined);
    if (rest) return { stage: 2, item: rest };
  }

  for (const t of TONGUE) {
    if (answers[t.id] === undefined) return { stage: 3, item: t };
  }
  return null;
}

// 残りの質問数の見込み
function estimateTotal(answers) {
  const screened = SCREENING.filter(s => answers[s.id] !== undefined);
  const positive = screened.filter(s => s.options[answers[s.id]].value > 0).length;
  const deepTypes = screened.length === SCREENING.length ? Math.min(positive, MAX_DEEP_TYPES) : 3;
  return PROFILE.length + SCREENING.length + deepTypes * DEEP_PER_TYPE + TONGUE.length;
}

function diagnose(answers) {
  const { pct, organ } = scoreAnswers(answers);
  const ranking = KEYS.map(k => ({ key: k, pct: pct[k] })).sort((a, b) => b.pct - a.pct);
  const hits = ranking.filter(r => r.pct >= MILD);

  const main = hits.length ? hits[0] : null;
  const subs = hits.slice(1, 3);

  // 八綱の目安：-100〜+100
  const clamp = n => Math.max(-100, Math.min(100, Math.round(n)));
  const cold = pct.yokyo;
  const heat = Math.max(pct.inkyo, pct.shitsunetsu);
  const kyo = Math.max(pct.kikyo, pct.kekkyo, pct.inkyo, pct.yokyo);
  const jitsu = Math.max(pct.kitai, pct.oketsu, pct.tanshitsu, pct.shitsunetsu);

  return {
    main, subs, ranking, organ, pct,
    strength: main ? (main.pct >= STRONG ? '体質' : '傾向') : '',
    axes: { kanNetsu: clamp(heat - cold), kyoJitsu: clamp(jitsu - kyo) },
    mixedHeatCold: cold >= STRONG && heat >= STRONG,
    care: ['none', 'preg', 'med'][answers.p_care] || 'none'
  };
}
