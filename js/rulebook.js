/* FIELD MANUAL. 모든 숫자는 config.js에서 읽는다. */
(function () {
  'use strict';
  const ZB = window.ZB;
  const C = ZB.config, P = C.packets, K = C.skills, I = ZB.icons;
  const { btn, key, packetImg, rankTable } = ZB.ui.tpl;
  const { $, sec, pts } = ZB.ui.util;
  const n = (v) => `<b class="num hl">${v}</b>`;
  const gauge = (pct, tone) => `<div class="hpbar" data-tone="${tone}"><i style="width:${pct}%"></i></div>`;

  function mission() {
    return `<div class="rb-mission">
      <p class="rb-key"><span class="c-ok">파란색</span>은 통과시키고, <span class="c-bad">빨간색</span>과 <span class="c-hot">주황색</span>은 클릭하여 제거하세요.</p>
      <p>모든 도시와 기업이 하나의 네트워크로 연결된 미래. 당신은 그 중심인 CORE SERVER를 지키는 사이버 방어 요원입니다. 사방에서 들어오는 패킷 중 정상 데이터만 서버에 닿게 하세요.</p>
      <div class="rb-duo">
        <div><h4>방어 시간</h4><p class="big num">${sec(C.game.duration)}초</p><p>웨이브 ${C.waves.length}개를 버팁니다.</p></div>
        <div><h4>서버 체력</h4><p class="big num">${C.game.maxHp} HP</p>${gauge(100, 'ok')}</div>
      </div>
      <div class="rb-duo ends">
        <div class="win"><h4>승리</h4><p>${sec(C.game.duration)}초가 지났을 때 체력이 1 이상 남아 있으면 승리합니다.</p></div>
        <div class="lose"><h4>패배</h4><p>전투 중 체력이 0이 되면 즉시 패배합니다. 같은 순간에 시간이 끝나도 패배입니다.</p></div>
      </div></div>`;
  }

  function packets() {
    const card = (type, tone, act, good, bad) => {
      const p = P[type];
      return `<article class="rb-packet ${tone}">
        ${packetImg(type)}<h4>${p.name}<small>${p.code}</small></h4>
        <p class="rb-act">${act}</p>
        <dl><div><dt>색상</dt><dd>${p.colorName}</dd></div><div><dt>모양</dt><dd>${p.shapeName}</dd></div><div><dt>기호</dt><dd>${p.symbolName}</dd></div>
        <div><dt>도달 시간</dt><dd>약 ${sec(p.travel)}초</dd></div>
        <div class="good"><dt>${good[0]}</dt><dd>${good[1]}</dd></div><div class="pen"><dt>${bad[0]}</dt><dd>${bad[1]}</dd></div></dl></article>`;
    };
    const N = P.normal;
    return `<div class="rb-packets">
      ${card('normal', 'ok', '클릭하지 말고 통과', ['통과하면', `${pts(N.passScore)}점`], ['클릭하면', `${pts(N.blockScore)}점, 체력 -${N.blockDamage}`])}
      ${card('malware', 'bad', '닿기 전에 클릭', ['차단하면', `${pts(P.malware.blockScore)}점`], ['닿으면', `체력 -${P.malware.breachDamage}`])}
      ${card('ddos', 'hot', '가장 먼저 클릭', ['차단하면', `${pts(P.ddos.blockScore)}점`], ['닿으면', `체력 -${P.ddos.breachDamage}`])}
    </div><p class="rb-foot">도달 시간은 속도 배율 ×1.0 기준입니다. 빈 곳을 클릭해도 점수와 체력은 변하지 않습니다.</p>`;
  }

  function controls() {
    const row = (k, name, desc) => `<li><span class="k">${k}</span><div><b>${name}</b><span>${desc}</span></div></li>`;
    return `<div class="rb-controls"><div><h4>기본 조작</h4><ul>
      ${row('<kbd class="mouse">왼쪽 클릭</kbd>', '차단', '움직이는 패킷을 클릭합니다.')}
      ${row(key(K.scan.key), K.scan.title, K.scan.name)}${row(key(K.firewall.key), K.firewall.title, K.firewall.name)}
      ${row(key(K.emp.key), K.emp.title, K.emp.name)}${row(key('ESC'), '일시정지', '다시 누르면 이어서 진행합니다.')}</ul></div>
      <div><h4>키보드만으로 플레이</h4><ul>
      ${row(key('←') + key('→'), '패킷 선택', '서버 둘레를 따라 옆 패킷으로 옮깁니다.')}
      ${row(key('↑') + key('↓'), '패킷 선택', '서버에 가까운 쪽(↑), 먼 쪽(↓)으로 옮깁니다.')}
      ${row(key('ENTER'), '차단', '흰 괄호로 표시된 패킷을 차단합니다.')}</ul>
      <p class="rb-tip">스킬은 화면 아래 버튼을 마우스로 클릭해도 발동합니다. 한글 입력 상태에서도 단축키가 작동합니다.</p></div></div>`;
  }

  function abilities() {
    const card = (id, effect, facts) => `<article class="rb-skill ${id}">
      <canvas data-demo="${id}" width="640" height="260" role="img" aria-label="${K[id].name} 예시"></canvas>
      <header><span class="ic">${I[id]}</span><h4>${K[id].title}<small>${K[id].name}</small></h4>${key(K[id].key)}</header>
      <p>${effect}</p><dl>${facts.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>
      <p class="rb-when"><b>추천 상황</b>${K[id].tip}</p></article>`;
    return `<div class="rb-skills">
      ${card('scan', `모든 패킷의 속도를 원래의 ${Math.round(K.scan.speedFactor * 100)}%로 늦춥니다.`, [['지속시간', `${sec(K.scan.duration)}초`], ['쿨타임', `${sec(K.scan.cooldown)}초`]])}
      ${card('firewall', '위협이 서버에 닿아도 체력이 줄지 않습니다. 정상 패킷 오차단은 막아 주지 않습니다.', [['지속시간', `${sec(K.firewall.duration)}초`], ['쿨타임', `${sec(K.firewall.cooldown)}초`]])}
      ${card('emp', '화면의 모든 위협을 한 번에 제거합니다. 정상 패킷은 그대로 둡니다.', [['사용 조건', `충전 ${K.emp.maxCharge}%`], ['사용 후', '충전 0%']])}
    </div>`;
  }

  function scoring() {
    const pct = (w, t) => Math.round((w.mix[t] / Object.values(w.mix).reduce((a, b) => a + b, 0)) * 100);
    const rows = [['정상 패킷 통과', P.normal.passScore, 0], ['일반 위협 차단', P.malware.blockScore, 0], ['DDoS 차단', P.ddos.blockScore, 0],
      ['정상 패킷 오차단', P.normal.blockScore, P.normal.blockDamage], ['일반 위협 침투', 0, P.malware.breachDamage], ['DDoS 침투', 0, P.ddos.breachDamage]];
    const tiers = C.combo.tiers;
    return `<div class="rb-score"><div>
      <table><thead><tr><th>이벤트</th><th>점수</th><th>체력</th></tr></thead><tbody>
      ${rows.map(([a, b, c]) => `<tr><td>${a}</td><td class="num ${b > 0 ? 'c-ok' : b < 0 ? 'c-bad' : ''}">${pts(b)}</td><td class="num ${c ? 'c-bad' : ''}">${c ? '-' + c : '0'}</td></tr>`).join('')}</tbody></table>
      <p class="rb-tip">점수는 ${C.game.minScore}점 아래로 내려가지 않습니다.</p></div>
      <div><h4>콤보 배율</h4>
      <div class="rb-combo">${tiers.map((t, i) => `<div data-tier="${i + 1}"><b class="num">×${t.mult.toFixed(1)}</b><span>${tiers[i + 1] ? `${t.min}~${tiers[i + 1].min - 1}` : `${t.min} 이상`}</span></div>`).join('')}</div>
      <p>위협을 직접 차단할 때마다 1씩 오릅니다. 오차단하거나 위협이 침투하면 0으로 돌아갑니다. 보호막이 막은 위협은 콤보를 끊지 않습니다.</p>
      <h4>궁극기 충전</h4><div class="chargebar"><i style="width:${P.malware.charge + P.ddos.charge}%"></i></div>
      <p>일반 위협 직접 차단 ${n('+' + P.malware.charge + '%')} DDoS 직접 차단 ${n('+' + P.ddos.charge + '%')}. 궁극기로 제거한 위협은 기본 점수만 주고 콤보와 충전은 오르지 않습니다.</p></div>
      <div class="rb-waves">${C.waves.map((w) => `<article><p class="num">WAVE ${w.id}</p><h4>${w.name}</h4><p>${sec(w.start)}~${sec(w.end)}초, 평균 ${w.interval / 1000}초마다 등장</p>
        <div class="mix" aria-hidden="true">${['normal', 'malware', 'ddos'].map((t) => `<i class="${t}" style="flex:${w.mix[t]}"></i>`).join('')}</div>
        <p>정상 ${pct(w, 'normal')}%, 일반 위협 ${pct(w, 'malware')}%${w.mix.ddos ? `, DDoS ${pct(w, 'ddos')}%` : ''}</p></article>`).join('')}</div></div>`;
  }

  function rank() {
    return `<div class="rb-rank"><div class="rb-emblems">${C.ranks.concat(C.failRank).map((r) => `<div>${ZB.emblem(r.id)}<span>${r.title}</span></div>`).join('')}</div>
      <div class="rb-duo"><div><h4>등급 기준</h4>${rankTable('')}<p>높은 등급부터 확인하며, 두 조건을 모두 채워야 합니다.</p></div>
      <div><h4>방어 정확도</h4><p class="formula">올바르게 처리한 패킷 ÷ 처리가 끝난 전체 패킷 × 100</p>
      <p><b class="c-ok">올바른 처리</b> 정상 패킷 통과, 위협 직접 차단, 궁극기 제거</p>
      <p><b class="c-bad">잘못된 처리</b> 정상 패킷 오차단, 위협 침투, 보호막으로만 막은 위협</p>
      <h4>기록 저장</h4><p>끝까지 진행한 판만 이 브라우저에 저장합니다. 최고 점수와 최고 등급은 메인 화면에 표시됩니다. 훈련과 중도 포기한 판은 저장하지 않습니다.</p></div></div></div>`;
  }

  const PAGES = [['MISSION', '게임 목표', mission], ['PACKETS', '패킷 종류', packets], ['CONTROLS', '조작 방법', controls],
    ['ABILITIES', '스킬', abilities], ['SCORING', '점수와 웨이브', scoring], ['RANK', '결과와 등급', rank]];

  /* 스킬 예시 애니메이션. 실제 전투와 같은 그리기 함수를 쓴다 */
  function demo(cv, id, time) {
    const c = cv.getContext('2d'), CORE = C.world.core, T = 4200, t = time % T, fire = 1300;
    const on = t > fire, TAU = Math.PI * 2, r = ZB.renderer;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = C.colors.arena; c.fillRect(0, 0, 640, 260);
    c.strokeStyle = 'rgba(101,180,220,.28)'; c.lineWidth = 2;
    [70, 130, 190].forEach((y) => { c.beginPath(); c.moveTo(0, y); c.lineTo(470, 130 + (y - 130) * 0.5); c.stroke(); });
    c.save(); c.translate(530 - CORE.x * 0.82, 140 - CORE.y * 0.82); c.scale(0.82, 0.82);
    r.drawCore(c, 1, time / 1000, id === 'firewall' && on ? Math.max(0.02, 1 - (t - fire) / (T - fire)) : 0); c.restore();
    if (on && id !== 'firewall') {
      const k = Math.min(1, (t - fire) / 800);
      c.globalAlpha = 1 - k; c.strokeStyle = id === 'scan' ? C.colors.holo : C.colors.action; c.lineWidth = id === 'scan' ? 8 : 16;
      c.beginPath(); c.ellipse(530, 140, 560 * k, 350 * k, 0, 0, TAU); c.stroke(); c.globalAlpha = 1;
    }
    const list = [['malware', 70, 0.02], ['normal', 130, 0.1], ['ddos', 190, 0]];
    list.forEach(([type, y, start]) => {
      const before = Math.min(t, fire), after = Math.max(0, t - fire);
      const v = type === 'ddos' ? 0.00021 : type === 'normal' ? 0.00014 : 0.00018;
      const pr = start + v * (before + after * (id === 'scan' ? K.scan.speedFactor * 0.8 : 1));
      if (id === 'emp' && P[type].threat && after > 180) {
        const k = Math.min(1, (after - 180) / 420), x0 = (start + v * (fire + 180)) * 470;
        c.globalAlpha = 1 - k; c.strokeStyle = P[type].color; c.lineWidth = 6;
        c.beginPath(); c.arc(x0, y + (130 - y) * 0.5 * (x0 / 470), 20 + 46 * k, 0, TAU); c.stroke(); c.globalAlpha = 1;
        return;
      }
      const stop = id === 'firewall' ? 0.87 : 1;
      if (pr >= stop) {
        const k = Math.min(1, (pr - stop) / 0.09);
        if (k < 1) { c.globalAlpha = 1 - k; c.strokeStyle = C.colors.holo; c.lineWidth = 6; c.beginPath(); c.arc(stop * 470, y + (130 - y) * 0.45, 18 + 34 * k, 0, TAU); c.stroke(); c.globalAlpha = 1; }
        return;
      }
      const x = pr * 470;
      c.save(); c.translate(x, y + (130 - y) * 0.5 * pr); r.packetShape(c, type, 25, true); c.restore();
      if (id === 'scan' && on) { c.strokeStyle = C.colors.holo; c.lineWidth = 2; c.beginPath(); c.arc(x, y + (130 - y) * 0.5 * pr, 35, 0, TAU); c.stroke(); }
    });
  }

  const rulebook = {
    page: 0, inBattle: false,
    open(inBattle) {
      this.inBattle = inBattle;
      this.page = 0;
      this.render();
    },
    go(i) {
      this.page = Math.max(0, Math.min(PAGES.length - 1, i));
      this.render();
      const tab = $(`#rb-tab-${this.page}`);
      if (tab) tab.focus({ preventScroll: true });
    },
    render() {
      const [code, title, body] = PAGES[this.page];
      ZB.ui.fill('ov-RULEBOOK', `<div class="panel manual-panel">
        <aside><p class="rb-brand">FIELD<br>MANUAL</p><div role="tablist" aria-label="룰북 목차" aria-orientation="vertical">
          ${PAGES.map(([c, t], i) => `<button type="button" role="tab" id="rb-tab-${i}" aria-selected="${i === this.page}" tabindex="${i === this.page ? 0 : -1}" aria-controls="rb-body" data-action="rbPage" data-arg="${i}" ${i === this.page ? 'data-autofocus' : ''}><i class="num">0${i + 1}</i><span>${t}<small>${c}</small></span></button>`).join('')}
        </div></aside>
        <div class="rb-main"><header><h2>${ZB.glyphs.svg(code, '', title)}</h2><p>${title}</p></header>
          <div class="rb-body" id="rb-body" role="tabpanel" aria-labelledby="rb-tab-${this.page}" tabindex="-1">${body()}</div>
          <footer>
            ${btn('rbPage', '이전', { icon: 'back', arg: this.page - 1, disabled: this.page === 0 })}
            <p class="num" aria-label="현재 페이지">${this.page + 1} / ${PAGES.length}</p>
            ${btn('rbPage', '다음', { icon: 'next', cls: 'rev', arg: this.page + 1, disabled: this.page === PAGES.length - 1 })}
            <span class="sp"></span>
            ${this.inBattle ? btn('closeOverlay', '일시정지 화면으로', { cls: 'primary', icon: 'pause' })
              : btn('closeOverlay', '메인 메뉴', { icon: 'home' }) + btn('training', '훈련 시작', { cls: 'primary', icon: 'training' })}
          </footer></div></div>`);
      this.still = true;
    },
    tick(time) {
      const list = ZB.ui.el('ov-RULEBOOK').querySelectorAll('canvas[data-demo]');
      if (!list.length) return;
      if (ZB.effects.reduced) {
        if (this.still) list.forEach((cv) => demo(cv, cv.dataset.demo, 1650));
        this.still = false;
        return;
      }
      list.forEach((cv) => demo(cv, cv.dataset.demo, time));
    },
    count: PAGES.length
  };
  ZB.rulebook = rulebook;
})();
