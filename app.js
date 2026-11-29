// 画面の描画

const $ = sel => document.querySelector(sel);
const STAGES = ['はじめに', '第1段階　全体を診る', '第2段階　深掘り問診', '第3段階　舌を診る'];

let answers = {};
let history_ = [];

function show(id) {
  ['intro', 'quiz', 'result'].forEach(s => $('#' + s).hidden = s !== id);
  window.scrollTo(0, 0);
}

function start() {
  answers = {};
  history_ = [];
  show('quiz');
  renderQuestion();
}

function back() {
  const last = history_.pop();
  if (!last) return show('intro');
  delete answers[last];
  show('quiz');
  renderQuestion();
}

function choose(id, index) {
  answers[id] = index;
  history_.push(id);
  renderQuestion();
}

function tongueSvg(t) {
  const shape = 'M12 8 Q40 0 68 8 Q74 50 60 70 Q50 84 40 84 Q30 84 20 70 Q6 50 12 8Z';
  let s = `<svg viewBox="0 0 80 90" width="52" height="58" aria-hidden="true"><path d="${shape}" fill="${t.body}"/>`;
  if (t.edge) s += `<path d="M14 14 Q10 48 24 70 M66 14 Q70 48 56 70" stroke="#b8222f" stroke-width="6" fill="none" stroke-linecap="round"/>`;
  if (t.coat) s += `<ellipse cx="40" cy="36" rx="20" ry="28" fill="${t.coat}" opacity="${t.alpha}"/>`;
  if (t.teeth) s += `<path d="M12 22q8 5 0 11q9 5 2 11q9 5 3 12 M68 22q-8 5 0 11q-9 5-2 11q-9 5-3 12" stroke="#b96a70" stroke-width="2" fill="none"/>`;
  if (t.crack) s += `<path d="M40 14 L38 30 L42 44 L39 62 M38 30 L28 36 M42 44 L52 50" stroke="#7d2129" stroke-width="2" fill="none"/>`;
  if (t.dots) s += `<g fill="#4a2540"><circle cx="26" cy="38" r="3"/><circle cx="52" cy="30" r="2.5"/><circle cx="46" cy="60" r="3"/><circle cx="30" cy="62" r="2"/></g>`;
  return s + '</svg>';
}

// 回答中に変化していく「いまの見立て」
function renderLive() {
  const { pct } = scoreAnswers(answers);
  const top = Object.keys(pct).filter(k => pct[k] > 0).sort((a, b) => pct[b] - pct[a]).slice(0, 4);
  $('#live').innerHTML = '<h3>いまの見立て</h3>' + (top.length
    ? top.map(k => bar(TYPES[k].name, pct[k], TYPES[k].color)).join('')
    : '<p class="muted">回答すると、ここに傾向が現れます。</p>');
}

function bar(label, value, color) {
  return `<div class="bar"><span>${label}</span><div class="track"><div style="width:${value}%;background:${color}"></div></div><em>${value}</em></div>`;
}

function renderQuestion() {
  const next = nextQuestion(answers);
  if (!next) return renderResult();
  const { stage, item } = next;
  const done = history_.length;
  const total = Math.max(estimateTotal(answers), done + 1);

  $('#stage').textContent = STAGES[stage];
  $('#count').textContent = `${done + 1} / 約${total}問`;
  $('#progress').style.width = `${done / total * 100}%`;
  $('#why').textContent = stage === 2 ? `「${TYPES[item.type].name}」の可能性を詳しく確認しています` : '';
  $('#qtext').textContent = item.text;
  $('#hint').textContent = item.hint || (stage === 1 || stage === 2 ? 'ここ1か月ほどの様子で答えてください。' : '');

  const box = $('#options');
  box.innerHTML = '';
  box.className = stage === 3 ? 'options tongue' : 'options';
  item.options.forEach((o, i) => {
    const b = document.createElement('button');
    b.className = 'option';
    b.innerHTML = (o.tongue ? tongueSvg(o.tongue) : '') + `<span>${o.label}</span>`;
    b.onclick = () => choose(item.id, i);
    box.appendChild(b);
  });
  renderLive();
}

function axis(left, right, value) {
  return `<div class="axis"><span>${left}</span><div class="line"><i style="left:${(value + 100) / 2}%"></i></div><span>${right}</span></div>`;
}

const chips = list => `<ul class="chips">${list.map(x => `<li>${x}</li>`).join('')}</ul>`;
const bullets = list => `<ul>${list.map(x => `<li>${x}</li>`).join('')}</ul>`;

function currentSeason() {
  const m = new Date().getMonth() + 1;
  if (m >= 3 && m <= 5) return SEASONS.spring;
  if (m >= 6 && m <= 8) return SEASONS.summer;
  if (m >= 9 && m <= 10) return SEASONS.autumn;
  return SEASONS.winter;
}

function renderResult() {
  const d = diagnose(answers);
  const info = d.main ? TYPES[d.main.key] : BALANCED;
  const subs = d.subs.map(s => TYPES[s.key]);
  const season = currentSeason();
  const preg = d.care === 'preg';
  // 妊娠中・授乳中は注意が必要な食材を一覧から外し、レシピも出さない
  const safe = list => preg ? list.filter(x => !PREG_EXCLUDE.includes(x)) : list;

  const organs = Object.entries(d.organ);
  const organMax = Math.max(6, ...organs.map(([, v]) => v));

  let html = `
    <div class="card hero" style="border-top-color:${info.color}">
      <p class="muted">あなたの${d.main ? '主な' + d.strength : '体質'}は</p>
      <h2 style="color:${info.color}">${info.name}<small>（${info.yomi}）</small></h2>
      <p class="nick">${info.nick}</p>
      ${subs.length ? `<p>あわせ持つ傾向：<b>${subs.map(s => s.name).join('・')}</b></p>` : ''}
      <p class="left">${info.desc}</p>
      <p class="policy">養生の方針：${info.policy}</p>
    </div>

    <div class="card"><h3>体質バランス</h3>
      ${d.ranking.map(r => bar(TYPES[r.key].name, r.pct, TYPES[r.key].color)).join('')}
      <h3>寒熱・虚実の目安</h3>
      ${axis('寒', '熱', d.axes.kanNetsu)}
      ${axis('虚', '実', d.axes.kyoJitsu)}
      ${d.mixedHeatCold ? '<p class="muted">冷えと熱の両方のサインがあります（寒熱錯雑）。温めすぎ・冷やしすぎのどちらも避けましょう。</p>' : ''}
      <h3>五臓の負担サイン</h3>
      ${organs.map(([k, v]) => bar(k, Math.round(v / organMax * 100), '#8a7560')).join('')}
      <p class="muted">東洋医学の「五臓」は働きのまとまりを指し、西洋医学の臓器の異常を示すものではありません。</p>
    </div>

    <div class="card"><h3>薬膳：おすすめの食材</h3>${chips(safe(info.good))}
      <h3>控えめにしたいこと</h3>${chips(info.avoid)}
      ${preg ? '' : `<h3>一品：${info.recipe.name}</h3><p>${info.recipe.how}</p>`}
      ${preg ? '<p class="warn">妊娠中・授乳中の方は、薬膳素材や特定の食品の摂りすぎを避け、かかりつけ医に確認してください。</p>' : ''}
    </div>`;

  subs.forEach(s => {
    html += `<details class="card"><summary>あわせ持つ「${s.name}」の養生</summary>
      <p>${s.desc}</p><h3>食材</h3>${chips(safe(s.good))}<h3>暮らし</h3>${bullets(s.life)}</details>`;
  });

  html += `
    <div class="card"><h3>暮らしの養生</h3>${bullets(info.life)}
      <h3>ツボ</h3>${bullets(preg ? [] : info.tsubo)}
      ${preg ? '<p class="warn">妊娠中は刺激を避けたいツボがあるため、案内を控えています。</p>' : '<p class="muted">気持ちよい強さで、ゆっくり5秒を数回。</p>'}
    </div>

    <div class="card"><h3>いまの季節（${season.name}）の養生 ― ${season.organ}をいたわる</h3>
      <p>${season.text}</p>${chips(safe(season.foods))}
    </div>`;

  if (info.kampo.length) {
    html += `<div class="card"><h3>参考：この体質でよく検討される漢方薬</h3>` + (d.care === 'none'
      ? `${bullets(info.kampo)}<p class="warn">服用をすすめるものではありません。漢方は「証」によって合う処方が変わり、副作用もあります。必ず医師・薬剤師・登録販売者に相談してください。</p>`
      : `<p class="warn">妊娠中・授乳中、持病や服薬がある方には処方名の表示を控えています。漢方を検討する際は、医師・薬剤師に相談してください。</p>`) + `</div>`;
  }

  html += `<p class="muted">このチェックはセルフケアの目安で、医学的な診断ではありません。強い痛み、急な体調変化、不正出血、体重の急な増減、長引く不調があるときは医療機関を受診してください。</p>
    <div class="actions">
      <button class="primary" onclick="start()">もう一度診る</button>
      <button onclick="back()">回答を直す</button>
      <button onclick="window.print()">印刷・PDF保存</button>
    </div>`;

  $('#result').innerHTML = html;
  show('result');
}

$('#startBtn').onclick = start;
$('#backBtn').onclick = back;
