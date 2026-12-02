/* 플레이 기록, 난이도 실험, 비교 분석 화면과 CSV 내보내기. 저장된 실제 기록만 계산한다. */
(function () {
  'use strict';
  const ZB = window.ZB;
  const C = ZB.config, E = C.experiment, CONDS = Object.keys(C.difficulty.conditions);
  const { btn, head } = ZB.ui.tpl;
  const { $, fmt, esc } = ZB.ui.util;
  const FAIL = ZB.rules.FAIL_TEXT;

  /* ---------- 통계 ---------- */
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  function median(a) {
    const s = a.slice().sort((x, y) => x - y), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  function summarize(list) {
    if (!list.length) return null;
    const pick = (k) => list.map((r) => r[k]);
    const causes = {};
    list.filter((r) => !r.success).forEach((r) => { causes[r.failCause] = (causes[r.failCause] || 0) + 1; });
    return {
      n: list.length, min: Math.min(...pick('score')), max: Math.max(...pick('score')), median: median(pick('score')), mean: mean(pick('score')),
      time: median(pick('playTime')), accuracy: mean(pick('accuracy')), hp: mean(pick('hp')),
      winRate: (list.filter((r) => r.success).length / list.length) * 100,
      causes: Object.entries(causes).sort((a, b) => b[1] - a[1])
    };
  }
  const byCond = (c) => ZB.storage.experiment.records.filter((r) => r.condition === c).sort((a, b) => a.run - b.run);
  function nextRun(c) {
    const done = new Set(byCond(c).map((r) => r.run));
    for (let i = 1; i <= E.runs; i++) if (!done.has(i)) return i;
    return null;
  }
  /* 순서 효과를 줄이기 위해 홀수 회차는 A 먼저, 짝수 회차는 B 먼저 권장한다 */
  function recommended() {
    const a = nextRun('A'), b = nextRun('B');
    if (a === null) return b === null ? null : 'B';
    if (b === null) return 'A';
    if (a !== b) return a < b ? 'A' : 'B';
    return a % 2 ? 'A' : 'B';
  }

  /* ---------- CSV ---------- */
  const COLS = [['condition', '실험조건'], ['run', '플레이회차'], ['seed', '난수시드'], ['configVersion', '설정버전'], ['configHash', '고정설정지문'],
    ['multiplier', '이동속도배율'], ['score', '최종점수'], ['playTimeSec', '플레이시간(초)'], ['hp', '최종체력'], ['passed', '정상통과'],
    ['malwareBlocked', '일반위협차단'], ['ddosBlocked', 'DDoS차단'], ['misblocked', '정상오차단'], ['breached', '위협침투'], ['shielded', '보호막방어'],
    ['accuracy', '방어정확도(%)'], ['maxCombo', '최대콤보'], ['result', '결과'], ['fail', '실패원인'], ['rank', '등급'], ['at', '완료시각(UTC)']];
  /* 닉네임은 일반 기록에만 있다. 실험 CSV의 열은 tests/playtest.csv 양식과 같아야 한다 */
  function toCSV(list, named) {
    const cols = named ? [['name', '닉네임']].concat(COLS) : COLS;
    const cell = (r, k) => {
      const v = k === 'playTimeSec' ? (r.playTime / 1000).toFixed(1) : k === 'result' ? (r.success ? '성공' : '실패') : k === 'fail' ? FAIL[r.failCause]
        : k === 'multiplier' ? r.multiplier.toFixed(1) : r[k] === null || r[k] === undefined ? '' : r[k];
      /* 수식으로 해석되는 값과 구분 문자를 막는다 */
      const s = String(v).replace(/^([=+\-@])/, "'$1");
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return '﻿' + [cols.map((c) => c[1]).join(',')].concat(list.map((r) => cols.map((c) => cell(r, c[0])).join(','))).join('\r\n') + '\r\n';
  }
  function download(which) {
    const exp = which === 'experiment';
    const list = exp ? CONDS.flatMap(byCond) : ZB.storage.profile.history;
    if (!list.length) { ZB.ui.toast('내보낼 기록이 없습니다.'); return; }
    const url = URL.createObjectURL(new Blob([toCSV(list, !exp)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = exp ? 'zero-breach-experiment.csv' : 'zero-breach-records.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    ZB.ui.toast(`${list.length}판의 기록을 CSV로 저장했습니다.`);
  }

  /* ---------- 화면 ---------- */
  const when = (iso) => { const d = new Date(iso), p = (x) => String(x).padStart(2, '0'); return `${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  const table = (heads, rows, empty) => rows.length
    ? `<div class="tbl" tabindex="0" role="region" aria-label="기록 표"><table><thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
    : `<p class="empty">${empty}</p>`;
  const row = (r) => [`<b class="rk rk-${r.rank}">${r.rank}</b>`, r.success ? '<span class="c-win">승리</span>' : '<span class="c-bad">패배</span>', `<span class="num">${fmt(r.score)}</span>`,
    `<span class="num">${r.accuracy}%</span>`, `<span class="num">${r.hp}</span>`, `<span class="num">${r.maxCombo}</span>`, `<span class="num">${(r.playTime / 1000).toFixed(1)}초</span>`, `<span class="num">×${r.multiplier.toFixed(1)}</span>`];
  const HEADS = ['등급', '결과', '점수', '정확도', '체력', '최대 콤보', '시간', '속도'];

  const who = (r) => r.name ? esc(r.name) : '<span class="dimt">이름 없음</span>';
  function ranking() {
    const list = ZB.storage.ranking();
    return `${table(['순위', '닉네임', '점수', '등급', '결과', '정확도', '최대 콤보', '속도', '일시'], list.map((r, i) =>
      [`<b class="num place">${i + 1}</b>`, who(r), `<b class="num">${fmt(r.score)}</b>`, `<b class="rk rk-${r.rank}">${r.rank}</b>`, r.success ? '<span class="c-win">승리</span>' : '<span class="c-bad">패배</span>',
        `<span class="num">${r.accuracy}%</span>`, `<span class="num">${r.maxCombo}</span>`, `<span class="num">×${r.multiplier.toFixed(1)}</span>`, `<span class="num">${when(r.at)}</span>`]),
    '아직 랭킹이 없습니다. 한 판을 끝내고 결과 화면에서 닉네임을 저장해 보세요.')}
      <div class="rec-foot"><p>이 브라우저에서 지금 규칙으로 플레이한 판 중 점수가 높은 ${C.storage.rankingSize}판입니다. 난이도 실험은 넣지 않습니다.</p></div>`;
  }

  function general() {
    const d = ZB.storage.profile, t = d.totals, none = '기록 없음';
    const stat = (l, v) => `<div><dt>${l}</dt><dd class="num">${v}</dd></div>`;
    return `<dl class="rec-sum">${stat('최고 점수', fmt(d.bestScore))}${stat('최고 등급', d.bestRank || none)}${stat('완료한 판', fmt(t.plays))}${stat('승리', fmt(t.wins))}
      ${stat('평균 정확도', t.plays ? (t.accuracySum / t.plays).toFixed(1) + '%' : none)}</dl>
      ${table(['닉네임'].concat(HEADS, '실패 원인', '일시'), d.history.map((r) => [who(r)].concat(row(r), r.success ? '' : FAIL[r.failCause], `<span class="num">${when(r.at)}</span>`)),
        '아직 완료한 판이 없습니다. 한 판을 끝까지 플레이하면 여기에 기록됩니다.')}
      <div class="rec-foot">${btn('csv', 'CSV 내보내기', { arg: 'profile', icon: 'download', disabled: !d.history.length })}<p>최근 ${C.storage.historyLimit}판까지 보관합니다.</p></div>`;
  }

  function experiment() {
    const rec = recommended(), done = byCond('A').length + byCond('B').length, all = E.runs * CONDS.length;
    const card = (c) => {
      const list = byCond(c), run = nextRun(c);
      return `<article class="cond ${rec === c ? 'rec' : ''}"><header><h3>조건 ${c}</h3><p class="num">×${C.difficulty.conditions[c].toFixed(1)}</p></header>
        <p class="pips" aria-label="${E.runs}회 중 ${list.length}회 완료">${Array.from({ length: E.runs }, (_, i) => `<i class="${list.some((r) => r.run === i + 1) ? 'on' : ''}"></i>`).join('')}</p>
        <p><b class="num">${list.length} / ${E.runs}</b>회 완료${run ? `. 다음은 ${run}회차, 시드 ${E.seeds[run - 1]}` : ''}</p>
        ${run ? btn('startExp', `${run}회차 시작`, { arg: c, cls: rec === c ? 'primary' : '', icon: 'play', focus: rec === c }) : '<p class="tag best">수집 완료</p>'}
        ${ZB.storage.experiment.aborted[c] ? `<p class="dimt">중도 포기 ${ZB.storage.experiment.aborted[c]}회 (기록에 넣지 않음)</p>` : ''}</article>`;
    };
    return `<div class="exp"><div class="exp-l">
        <p>패킷 이동 속도만 바꿔 조건마다 ${E.runs}판씩 플레이합니다. 같은 회차는 두 조건에서 같은 시드를 써서 등장 순서와 위치가 똑같습니다.</p>
        <div class="conds">${CONDS.map(card).join('')}</div>
        <p class="dimt">${rec ? `지금은 조건 ${rec}를 권장합니다. 홀수 회차는 A부터, 짝수 회차는 B부터 해야 손이 익어 생기는 차이가 줄어듭니다.` : '모든 판을 수집했습니다. 비교 분석에서 결과를 확인하세요.'}</p></div>
      <div class="exp-r"><h3>실험 기록 <span class="num">${done} / ${all}</span></h3>
        ${table(['조건', '회차', '시드'].concat(HEADS.slice(0, 5)), CONDS.flatMap(byCond).map((r) => [r.condition, `<span class="num">${r.run}</span>`, `<span class="num">${r.seed}</span>`].concat(row(r).slice(0, 5))), '아직 실험 기록이 없습니다.')}
        <div class="rec-foot">${btn('csv', 'CSV 내보내기', { arg: 'experiment', icon: 'download', disabled: !done })}</div></div></div>`;
  }

  /* 점수 분포: 한 축 위에 판마다 점 하나, 중앙값은 세로선 */
  function strip(A, B) {
    const all = A.concat(B).map((r) => r.score);
    if (!all.length) return '';
    const max = Math.max(...all), min = Math.min(...all), pad = Math.max(200, (max - min) * 0.08);
    const lo = Math.max(0, min - pad), hi = max + pad, x = (v) => 70 + ((v - lo) / (hi - lo)) * 560;
    const line = (list, y, c, color) => !list.length ? `<text x="70" y="${y + 5}" fill="#A8B9CE">기록 없음</text>` :
      list.map((r) => `<circle cx="${x(r.score).toFixed(1)}" cy="${y}" r="7" fill="${color}" fill-opacity=".7" stroke="#0B111C" stroke-width="2"><title>${c} ${r.run}회차 ${fmt(r.score)}점</title></circle>`).join('') +
      `<path d="M${x(median(list.map((r) => r.score))).toFixed(1)} ${y - 19}V${y + 19}" stroke="#F4F7FB" stroke-width="4"/>`;
    return `<figure class="strip"><figcaption>판별 점수 분포. 흰 선은 중앙값입니다.</figcaption><svg viewBox="0 0 660 132" role="img" aria-label="조건별 점수 분포">
      <path d="M70 34H630M70 82H630" stroke="#35506B" stroke-width="2"/><g font-size="17" font-weight="700" fill="#F4F7FB"><text x="10" y="40">A ×${C.difficulty.conditions.A.toFixed(1)}</text><text x="10" y="88">B ×${C.difficulty.conditions.B.toFixed(1)}</text></g>
      <g font-size="15">${line(A, 34, 'A', '#37C9F4')}${line(B, 82, 'B', '#FFAA32')}</g>
      <g font-size="15" fill="#A8B9CE"><text x="70" y="124">${fmt(Math.round(lo))}점</text><text x="630" y="124" text-anchor="end">${fmt(Math.round(hi))}점</text></g></svg></figure>`;
  }

  /* 조건 사이에서 배율만 달랐는지 저장된 기록으로 확인한다 */
  function integrity(A, B) {
    const all = A.concat(B), uniq = (k, l) => [...new Set(l.map((r) => r[k]))];
    if (!all.length) return { ok: null, items: [] };
    const items = [
      [`고정 설정 지문 ${uniq('configHash', all).join(', ')}`, uniq('configHash', all).length === 1 && all[0].configHash === ZB.configHash],
      [`조건별 속도 배율`, CONDS.every((c) => byCond(c).every((r) => r.multiplier === C.difficulty.conditions[c]))],
      [`회차별 시드`, all.every((r) => r.seed === E.seeds[r.run - 1])]
    ];
    return { ok: items.every((i) => i[1]), items };
  }

  function analysis() {
    const A = byCond('A'), B = byCond('B'), a = summarize(A), b = summarize(B);
    const complete = A.length === E.runs && B.length === E.runs, chk = integrity(A, B);
    const f = (s, fn) => `<td class="num">${s ? fn(s) : '-'}</td>`;
    const tr = (label, fn) => `<tr><th>${label}</th>${f(a, fn)}${f(b, fn)}</tr>`;
    const cause = (s) => (s.causes.length ? s.causes.map(([k, v]) => `${FAIL[k]} ${v}회`).join('<br>') : '실패 없음');
    const current = ZB.storage.multiplier;
    return `<div class="ana"><div>
        <p class="status ${complete ? 'done' : ''}">${complete ? `완료. 조건별 ${E.runs}판을 모두 수집했습니다.` : `미완료. A ${A.length}/${E.runs}, B ${B.length}/${E.runs}판을 수집했습니다. 아래 값은 중간 집계입니다.`}</p>
        <table class="cmp"><thead><tr><th></th><th>A ×${C.difficulty.conditions.A.toFixed(1)}</th><th>B ×${C.difficulty.conditions.B.toFixed(1)}</th></tr></thead><tbody>
        ${tr('점수 최솟값', (s) => fmt(s.min))}${tr('점수 최댓값', (s) => fmt(s.max))}${tr('점수 중앙값', (s) => fmt(s.median))}${tr('점수 평균', (s) => fmt(Math.round(s.mean)))}
        ${tr('플레이 시간 중앙값', (s) => (s.time / 1000).toFixed(1) + '초')}${tr('평균 방어 정확도', (s) => s.accuracy.toFixed(1) + '%')}${tr('평균 잔여 체력', (s) => s.hp.toFixed(1))}${tr('성공률', (s) => s.winRate.toFixed(0) + '%')}
        <tr><th>실패 원인</th><td>${a ? cause(a) : '-'}</td><td>${b ? cause(b) : '-'}</td></tr></tbody></table></div>
      <div>${strip(A, B)}
        <h3>고정 조건 확인</h3>
        ${chk.items.length ? `<ul class="chk">${chk.items.map(([t, ok]) => `<li class="${ok ? 'ok' : 'bad'}">${ok ? ZB.icons.check : ZB.icons.cross}${t} ${ok ? '일치' : '불일치'}</li>`).join('')}</ul>` : '<p class="dimt">기록이 생기면 두 조건의 설정이 같은지 확인합니다.</p>'}
        <h3>최종 기본 난이도</h3>
        <div class="final"><div class="seg" role="group" aria-label="최종 기본 난이도">${CONDS.map((c) => { const m = C.difficulty.conditions[c]; return `<button type="button" data-action="difficulty" data-arg="${m}" aria-pressed="${m === current}">${c} ×${m.toFixed(1)}</button>`; }).join('')}</div>
        <p>이 브라우저의 기본 난이도에 바로 적용됩니다.${complete ? '' : ' 최종 결정은 수집을 끝낸 뒤에 하세요.'}</p></div>
        <p class="dimt">같은 사람이 반복해서 플레이하면 실력이 늘어 뒤쪽 회차 점수가 높아질 수 있습니다. 해석할 때 이 한계를 함께 적으세요.</p></div></div>`;
  }

  const TABS = { ranking: ['랭킹', ranking], general: ['전투 기록', general], experiment: ['난이도 실험', experiment], analysis: ['비교 분석', analysis] };
  const records = {
    tab: 'general',
    open(tab) { this.tab = tab || 'general'; this.render(); },
    go(tab) { this.tab = tab; this.render(); const t = $('#ov-RECORDS [aria-selected="true"]'); if (t) t.focus({ preventScroll: true }); },
    render() {
      ZB.ui.fill('ov-RECORDS', `<div class="panel records">${head('RECORDS', '플레이 기록')}
        <div class="tabs" role="tablist" aria-label="기록 종류">${Object.entries(TABS).map(([id, [label]]) => `<button type="button" role="tab" aria-selected="${id === this.tab}" data-action="recTab" data-arg="${id}" ${id === this.tab && id !== 'experiment' ? 'data-autofocus' : ''}>${label}</button>`).join('')}</div>
        <div class="rec-body" role="tabpanel">${TABS[this.tab][1]()}</div>
        <div class="rec-close">${btn('closeOverlay', '닫기', { icon: 'back' })}</div></div>`);
    },
    nextRun, recommended, summarize, median, toCSV, download, byCond, integrity
  };
  ZB.records = records;
})();
