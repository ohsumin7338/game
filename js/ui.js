/* 화면 템플릿과 HUD 갱신. 게임 상태를 읽어 표시하고, 버튼은 data-action 이름만 갖는다(처리는 main.js). */
(function () {
  'use strict';
  const ZB = window.ZB;
  const C = ZB.config, P = C.packets, K = C.skills, I = ZB.icons, S = ZB.S;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const sec = (ms) => +(ms / 1000).toFixed(1);
  const pts = (n) => (n > 0 ? '+' + n : String(n));
  const fmt = (n) => n.toLocaleString('ko-KR');
  const total = sec(C.game.duration);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

  /* 전투에서 쓰는 그리기 함수를 그대로 이미지로 만든다 */
  const imgCache = {};
  function packetImg(type) {
    if (!imgCache[type]) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 240;
      const c = cv.getContext('2d');
      c.translate(120, 124);
      ZB.renderer.packetShape(c, type, 94, false);
      imgCache[type] = cv.toDataURL();
    }
    return `<img class="pk" src="${imgCache[type]}" alt="${P[type].colorName} ${P[type].shapeName}" draggable="false">`;
  }
  const key = (k) => `<kbd>${k}</kbd>`;
  const btn = (action, label, o) => {
    o = o || {};
    return `<button type="button" class="btn ${o.cls || ''}" data-action="${action}" ${o.arg !== undefined ? `data-arg="${o.arg}"` : ''} ${o.focus ? 'data-autofocus' : ''} ${o.disabled ? 'disabled' : ''}>` +
      `${o.icon ? I[o.icon] : ''}<span class="btn-t">${label}${o.sub ? `<small>${o.sub}</small>` : ''}</span></button>`;
  };

  /* ---------- 화면 ---------- */
  function menu() {
    const d = ZB.storage.profile;
    return `
      <div class="menu-left">
        <p class="season">SEASON 01 — FIRST BREACH</p>
        <h1>${ZB.glyphs.logo()}</h1>
        <p class="slogan">DETECT. DEFEND. SURVIVE.</p>
        <p class="tagline">최후의 방어선은 바로 당신이다.</p>
        <nav class="menu-nav" aria-label="메인 메뉴">
          ${btn('start', '게임 시작', { cls: 'primary huge', icon: 'play', sub: 'GAME START', focus: true })}
          ${btn('rulebook', '게임 방법 / 룰북', { cls: 'manual', icon: 'book', sub: 'FIELD MANUAL — 처음 플레이하시나요?' })}
          <div class="menu-row">
            ${btn('training', '실전 훈련', { icon: 'training', sub: 'TRAINING' })}
            ${btn('records', '플레이 기록', { icon: 'records', sub: 'RECORDS' })}
            ${btn('settings', '환경 설정', { icon: 'settings', sub: 'SETTINGS' })}
          </div>
        </nav>
      </div>
      <div class="menu-best">
        <div><span class="lbl">최고 점수</span><b class="num">${d.totals.plays ? fmt(d.bestScore) : '0'}</b></div>
        ${d.bestRank ? ZB.emblem(d.bestRank) : '<div class="norank"><span class="lbl">최고 등급</span><b>기록 없음</b></div>'}
      </div>
      <section class="menu-rules" aria-label="게임 규칙 요약">
        <div class="rule ok">${packetImg('normal')}<p><b>통과</b>파란색은 그대로 두세요</p></div>
        <div class="rule bad">${packetImg('malware')}<p><b>클릭</b>서버에 닿기 전에 차단하세요</p></div>
        <div class="rule hot">${packetImg('ddos')}<p><b>먼저 클릭</b>가장 빠르고 위험합니다</p></div>
        <p class="rule-goal">목표는 <b>${total}초</b> 동안 서버 지키기. 스킬 ${key(K.scan.key)} ${key(K.firewall.key)} ${key(K.emp.key)}</p>
      </section>
      <p class="version">v${C.version}</p>`;
  }

  function briefing(plan) {
    const exp = plan.mode === 'experiment';
    return `
      <div class="brief">
        <p class="season">${exp ? `난이도 실험 · 조건 ${plan.condition} · ${plan.run}회차` : 'MISSION BRIEFING'}</p>
        <h2>${ZB.glyphs.svg('CORE SERVER', 'h-xl')}</h2>
        <p class="brief-lead">이 서버를 ${total}초 동안 지키세요.</p>
        <dl class="brief-facts">
          <div><dt>보호 대상</dt><dd>CORE SERVER</dd></div>
          <div><dt>방어 시간</dt><dd class="num">${total}초</dd></div>
          <div><dt>초기 체력</dt><dd class="num">${C.game.maxHp} HP</dd></div>
        </dl>
        <div class="brief-orders">
          <div class="order ok">${packetImg('normal')}<p><b>통과시키기</b>${P.normal.colorName} 패킷은 클릭하지 마세요.</p></div>
          <div class="order bad">${packetImg('malware')}${packetImg('ddos')}<p><b>클릭해서 차단하기</b>${P.malware.colorName}과 ${P.ddos.colorName} 패킷을 서버에 닿기 전에 제거하세요.</p></div>
        </div>
        <p class="brief-win">${total}초가 지났을 때 서버 체력이 남아 있으면 승리합니다.${exp ? ` 이동 속도 배율 ×${plan.multiplier.toFixed(1)}, 시드 ${plan.seed}.` : ''}</p>
        <div class="actions">
          ${btn('ready', '준비 완료', { cls: 'primary', icon: 'play', focus: true })}
          ${btn('toMenu', '메인 메뉴', { icon: 'home' })}
        </div>
      </div>`;
  }

  function hud() {
    const skill = (id) => `
      <button type="button" class="skill" id="sk-${id}" data-action="skill" data-arg="${id}" aria-label="${K[id].title} ${K[id].name}, 단축키 ${K[id].key}">
        <span class="sk-face">${I[id]}</span><span class="sk-num num"></span>
        <kbd>${K[id].key}</kbd><span class="sk-name">${K[id].short}</span>
      </button>`;
    return `
      <div class="hud-hp">
        <div class="hud-line"><span class="lbl">CORE SERVER</span><span class="hud-state" id="h-state"></span></div>
        <div class="hp-row"><div class="hpbar" role="meter" aria-label="서버 체력" aria-valuemin="0" aria-valuemax="${C.game.maxHp}" id="h-hpbar"><i></i></div><p class="hp-num"><b class="num" id="h-hp"></b> HP</p></div>
      </div>
      <div class="hud-time">
        <p class="lbl" id="h-timelbl">남은 시간</p>
        <p class="time num" id="h-time"></p>
        <p class="hud-wave"><span id="h-wave"></span><i></i><i></i><i></i></p>
      </div>
      <div class="hud-score">
        <div class="combo" id="h-combo"><span class="lbl">콤보</span><b class="num"></b><em class="num"></em></div>
        <div><span class="lbl">점수</span><b class="num score" id="h-score"></b></div>
        <button type="button" class="hud-btn" data-action="rulebook" aria-label="룰북 열기">${I.book}<span>룰북</span></button>
        <button type="button" class="hud-btn" data-action="pause" aria-label="일시정지">${I.pause}<span>정지</span></button>
      </div>
      <div class="wave-banner" id="h-banner" hidden></div>
      <div class="quick quick-l" aria-label="패킷 안내">
        <div>${packetImg('normal')}<p>${P.normal.colorName} ${P.normal.shapeName}<b class="ok">통과</b></p></div>
        <div>${packetImg('malware')}<p>${P.malware.colorName} ${P.malware.shapeName}<b class="bad">클릭</b></p></div>
        <div>${packetImg('ddos')}<p>${P.ddos.colorName} ${P.ddos.shapeName}<b class="hot">우선 차단</b></p></div>
      </div>
      <div class="skills">${skill('scan')}
        <button type="button" class="ult" id="sk-emp" data-action="skill" data-arg="emp" aria-label="${K.emp.title} ${K.emp.name}, 단축키 ${K.emp.key}">
          <span class="ult-ring"></span><span class="ult-face">${I.emp}<b class="num"></b></span><kbd>${K.emp.key}</kbd>
        </button>${skill('firewall')}
      </div>
      <div class="quick quick-r" aria-label="조작 안내">
        <p class="goal" id="h-goal"></p>
        <p>${key(K.scan.key)} ${K.scan.short} ${key(K.firewall.key)} ${K.firewall.short}</p>
        <p>${key(K.emp.key)} ${K.emp.short} ${key('ESC')} 일시정지</p>
      </div>`;
  }

  function pause(game) {
    const s = game.s, tut = s.mode === 'tutorial';
    return `
      <div class="side-menu">
        <h2>${ZB.glyphs.svg('PAUSED', 'h-xl', '일시정지')}</h2>
        <p class="side-info">${tut ? '훈련이 멈췄습니다.' : `전투가 멈췄습니다. 남은 시간 <b class="num">${(Math.ceil((C.game.duration - s.elapsed) / 100) / 10).toFixed(1)}초</b>, 체력 <b class="num">${s.hp}</b>, 점수 <b class="num">${fmt(s.score)}</b>`}</p>
        <nav class="stack" aria-label="일시정지 메뉴">
          ${btn('resume', '게임 계속하기', { cls: 'primary', icon: 'play', focus: true })}
          ${btn('rulebook', '룰북 확인', { icon: 'book' })}
          ${btn('settings', '환경 설정', { icon: 'settings' })}
          ${btn('restart', tut ? '훈련 다시 시작' : '다시 시작', { icon: 'restart' })}
          ${btn('quit', '메인 메뉴로 돌아가기', { icon: 'home' })}
        </nav>
      </div>`;
  }

  const CAUSE_TIP = {
    MALWARE: `빨간색 삼각형이 서버에 닿아 잃은 체력이 가장 큽니다. 서버에 가까운 것부터 클릭하세요.`,
    DDOS: `주황색 마름모가 서버에 닿아 잃은 체력이 가장 큽니다. 보이면 가장 먼저 클릭하세요.`,
    MISBLOCK: `파란색 정상 패킷을 클릭해 잃은 체력이 가장 큽니다. 육각형은 그대로 두세요.`
  };
  function rankTable(current) {
    return `<table class="rank-table"><caption class="sr-only">등급 기준</caption><tbody>${C.ranks.map((r, i) =>
      `<tr class="${r.id === current ? 'now' : ''}"><th>${r.id}</th><td>${r.title}</td><td>${i === C.ranks.length - 1 ? '그 외 미션 성공' : `정확도 ${r.accuracy}% 이상, 체력 ${r.hp} 이상`}</td></tr>`).join('')}
      <tr class="${current === C.failRank.id ? 'now' : ''}"><th>${C.failRank.id}</th><td>${C.failRank.title}</td><td>미션 실패</td></tr></tbody></table>`;
  }
  /* 실험 판에는 닉네임을 받지 않는다 */
  function nameForm() {
    return `<div class="res-name"><label for="pname">닉네임</label><output id="pname-msg" for="pname"></output>
      <div><input type="text" id="pname" maxlength="${C.storage.nameMax}" value="${esc(ZB.storage.profile.playerName)}" placeholder="최대 ${C.storage.nameMax}자" autocomplete="off" spellcheck="false">
      ${btn('saveName', '저장')}</div>
      <p>실명 대신 닉네임을 쓰세요. 이 브라우저에만 저장됩니다.</p></div>`;
  }
  function result(r, newBest) {
    const win = r.success, rank = C.ranks.concat(C.failRank).find((x) => x.id === r.rank);
    const stat = (label, value, cls) => `<div class="${cls || ''}"><dt>${label}</dt><dd class="num">${value}</dd></div>`;
    const exp = r.mode === 'experiment';
    return `
      <div class="result ${win ? 'win' : 'lose'}">
        <div class="res-band"></div>
        <h2 class="res-title">${ZB.glyphs.svg(win ? 'VICTORY' : 'DEFEAT', '', win ? 'VICTORY 승리' : 'DEFEAT 패배')}</h2>
        <p class="res-sub">${win ? `${total}초 방어에 성공했습니다.` : '서버가 파괴되었습니다.'}</p>
        <div class="res-rank">${ZB.emblem(r.rank)}<p><span class="lbl">최종 등급</span><b>${r.rank}</b>${rank.title}</p></div>
        ${exp ? '' : nameForm()}
        <div class="res-main">
          <div class="res-score"><span class="lbl">최종 점수</span><b class="num">${fmt(r.score)}</b>
            ${exp ? `<em class="tag">실험 조건 ${r.condition} · ${r.run}회차 저장됨</em>` : newBest ? '<em class="tag best">최고 기록 갱신</em>' : `<em class="tag dim">최고 점수 ${fmt(ZB.storage.profile.bestScore)}</em>`}</div>
          <dl class="res-stats">
            ${stat('방어 정확도', r.accuracy + '%')}${stat('서버 잔여 체력', r.hp + ' / ' + C.game.maxHp)}${stat('최대 콤보', r.maxCombo)}
            ${stat('위협 차단', r.malwareBlocked + r.ddosBlocked + '회')}${stat('정상 패킷 통과', r.passed + '회')}${stat('플레이 시간', sec(r.playTime).toFixed(1) + '초')}
            ${stat('정상 패킷 오차단', r.misblocked + '회', r.misblocked ? 'neg' : '')}${stat('위협 침투', r.breached + '회', r.breached ? 'neg' : '')}${stat('보호막 방어', r.shielded + '회')}
          </dl>
          <p class="res-cause"><span class="lbl">실패 원인</span><b>${ZB.rules.FAIL_TEXT[r.failCause]}</b>${win ? '' : `<span>${CAUSE_TIP[r.failCause]}</span>`}</p>
          ${rankTable(r.rank)}
        </div>
        <div class="actions">
          ${exp ? btn('experiment', '실험 화면으로', { cls: 'primary', icon: 'lab', focus: true }) : btn('replay', '다시 플레이', { cls: 'primary', icon: 'restart', focus: true })}
          ${btn('records', '플레이 기록 확인', { icon: 'records' })}
          ${btn('toMenu', '메인 메뉴', { icon: 'home' })}
        </div>
      </div>`;
  }

  function trained() {
    return `
      <div class="trained">
        <h2>${ZB.glyphs.svg('TRAINING COMPLETE', '', '훈련 완료')}</h2>
        <p>패킷 구분과 스킬 사용을 모두 익혔습니다. 이제 실제 ${total}초 방어에 도전하세요.</p>
        <div class="actions center">
          ${btn('startNow', '실제 게임 시작', { cls: 'primary', icon: 'play', focus: true })}
          ${btn('toMenu', '메인 메뉴', { icon: 'home' })}
        </div>
      </div>`;
  }

  /* ---------- 오버레이 ---------- */
  const head = (glyph, title, sub) => `<header class="ov-head"><h2>${ZB.glyphs.svg(glyph, '', title)}</h2><p>${sub || title}</p></header>`;

  function settings(ctx) {
    const s = ZB.storage.profile.settings, mult = ZB.storage.multiplier;
    const toggle = (id, on, label, desc) => `
      <div class="set-row"><div><b id="l-${id}">${label}</b><span>${desc}</span></div>
      <button type="button" class="switch" role="switch" aria-checked="${on}" aria-labelledby="l-${id}" data-action="toggle" data-arg="${id}"><i></i><span>${on ? '켜짐' : '꺼짐'}</span></button></div>`;
    return `<div class="panel settings">
      ${head('SETTINGS', '환경 설정')}
      <div class="set-cols"><section>
        ${toggle('muted', s.muted, '전체 음소거', '재생 중인 소리까지 즉시 끕니다.')}
        <div class="set-row"><div><label for="vol"><b>효과음 볼륨</b></label><span>놓으면 확인음이 납니다.</span></div>
          <div class="vol"><input type="range" id="vol" min="0" max="100" step="5" value="${Math.round(s.volume * 100)}" style="--v:${Math.round(s.volume * 100)}%"><output class="num" for="vol">${Math.round(s.volume * 100)}%</output></div></div>
        ${toggle('reduceMotion', ZB.effects.reduced, '움직임 줄이기', '화면 흔들림, 파편, 확대 연출을 끕니다. 패킷 속도는 그대로입니다.')}
        <div class="set-row"><div><b>기본 난이도</b><span>다음 판부터 적용되는 패킷 이동 속도입니다.</span></div>
          <div class="seg" role="group" aria-label="기본 난이도">${Object.values(C.difficulty.conditions).map((m) =>
            `<button type="button" data-action="difficulty" data-arg="${m}" aria-pressed="${m === mult}">×${m.toFixed(1)}</button>`).join('')}</div></div>
      </section><section>
        <h3>조작 안내</h3>
        <ul class="keys">
          <li><kbd class="mouse">클릭</kbd>패킷 차단</li><li>${key(K.scan.key)}${K.scan.name}</li><li>${key(K.firewall.key)}${K.firewall.name}</li>
          <li>${key(K.emp.key)}${K.emp.name}</li><li>${key('ESC')}일시정지와 재개</li><li>${key('방향키')}${key('ENTER')}키보드로 선택하고 차단</li>
        </ul>
        ${ctx.inSession ? '' : `<h3>난이도 실험과 기록</h3>
        <div class="set-btns">${btn('experiment', '난이도 실험 열기', { icon: 'lab' })}
        ${btn('askReset', '일반 기록 초기화', { arg: 'profile', cls: 'danger' })}${btn('askReset', '실험 기록 초기화', { arg: 'experiment', cls: 'danger' })}</div>`}
        <p class="set-note">${ZB.storage.persistent ? '기록은 이 브라우저에만 저장됩니다. 서버로 전송하지 않습니다.' : '이 환경에서는 저장소를 쓸 수 없어 새로고침하면 기록이 사라집니다.'}</p>
      </section></div>
      <div class="actions">${btn('closeOverlay', '닫기', { cls: 'primary', icon: 'back', focus: true })}</div></div>`;
  }

  function firstrun() {
    return `<div class="panel dialog">
      <h2 class="dlg-t">처음이신가요? 훈련부터 추천합니다.</h2>
      <p>패킷 구분부터 궁극기까지 직접 해 보면서 익힙니다. 1분 정도 걸리고 언제든 건너뛸 수 있습니다.</p>
      <div class="stack">
        ${btn('training', '훈련 시작', { cls: 'primary', icon: 'training', sub: '추천', focus: true })}
        ${btn('startNow', '바로 게임 시작', { icon: 'play' })}
        ${btn('rulebook', '룰북 확인', { icon: 'book' })}
      </div></div>`;
  }
  function confirm(o) {
    return `<div class="panel dialog" role="alertdialog" aria-label="${o.title}">
      <h2 class="dlg-t">${o.title}</h2><p>${o.text}</p>
      <div class="actions">${btn('confirmYes', o.yes, { cls: 'danger' })}${btn('closeOverlay', o.no || '취소', { cls: 'primary', focus: true })}</div></div>`;
  }

  /* ---------- 화면 전환 ---------- */
  const screens = {};
  const ui = {
    init() {
      const stage = $('#stage');
      ['menu', 'briefing', 'hud', 'coach', 'countdown', 'pause', 'result', 'trained',
        'ov-FIRSTRUN', 'ov-RECORDS', 'ov-SETTINGS', 'ov-RULEBOOK', 'ov-CONFIRM'].forEach((id) => {
        const el = document.createElement('section');
        el.id = id;
        el.className = 'screen' + (id.startsWith('ov-') ? ' overlay' : '');
        if (id.startsWith('ov-')) { el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); }
        el.hidden = true;
        stage.appendChild(el);
        screens[id] = el;
      });
      const toasts = document.createElement('div');
      toasts.id = 'toasts';
      toasts.setAttribute('role', 'status');
      stage.appendChild(toasts);
      screens.hud.innerHTML = hud();
      this.cacheHud();
    },
    el: (id) => screens[id],
    fill(id, html) { screens[id].innerHTML = html; },

    /* 현재 상태와 오버레이에 맞는 화면만 보이고, 가려진 화면은 조작할 수 없게 한다 */
    sync(m) {
      const inGame = [S.COUNTDOWN, S.PLAYING, S.PAUSED, S.TUTORIAL].includes(m.current);
      const show = {
        menu: m.current === S.MENU, briefing: m.current === S.BRIEFING, hud: inGame,
        coach: m.current === S.TUTORIAL, countdown: m.current === S.COUNTDOWN,
        pause: m.current === S.PAUSED, result: m.current === S.SUCCESS || m.current === S.FAILED, trained: m.current === S.TRAINED
      };
      Object.entries(screens).forEach(([id, el]) => {
        const ov = id.startsWith('ov-') ? id.slice(3) : null;
        el.hidden = ov ? !m.overlays.includes(ov) : !show[id];
        el.style.zIndex = ov ? 20 + m.overlays.indexOf(ov) : '';
        el.inert = ov ? m.overlay !== ov : m.overlays.length > 0 || ((id === 'hud' || id === 'coach') && ![S.PLAYING, S.TUTORIAL].includes(m.current));
      });
      document.body.dataset.state = m.current;
      document.body.dataset.running = String(m.running);
      document.body.dataset.backdrop = !inGame && !show.result && !show.trained ? 'scene' : 'arena';
    },
    focusMain(m) {
      if (m.combat || (m.current === S.COUNTDOWN && !m.overlay)) { $('#arena').focus({ preventScroll: true }); return; }
      const id = m.overlay ? 'ov-' + m.overlay : { MENU: 'menu', BRIEFING: 'briefing', PAUSED: 'pause', SUCCESS: 'result', FAILED: 'result', TRAINED: 'trained' }[m.current];
      const t = id && $('[data-autofocus]', screens[id]);
      if (t) t.focus({ preventScroll: true });
    },
    say(text) { $('#live').textContent = text; },
    toast(text) {
      const t = document.createElement('p');
      t.textContent = text;
      $('#toasts').appendChild(t);
      setTimeout(() => t.remove(), 7000);
    },

    countdown(label) {
      const n = /^\d$/.test(label);
      screens.countdown.innerHTML = `<div class="count ${n ? 'n' : 'go'}">${ZB.glyphs.svg(label)}</div>${n ? '<p>파란색은 통과, 빨간색과 주황색은 클릭</p>' : ''}`;
    },
    banner(wave) {
      const b = this.h.banner;
      b.innerHTML = `<p class="num">WAVE ${wave.id}</p>${ZB.glyphs.svg(wave.title)}<p>${wave.alert}</p>`;
      b.hidden = true;
      void b.offsetWidth;          // 같은 요소의 애니메이션을 처음부터 다시 시작
      b.hidden = false;
      this.say(`WAVE ${wave.id} ${wave.name}. ${wave.alert}`);
    },

    cacheHud() {
      const h = screens.hud;
      this.h = {
        state: $('#h-state', h), hp: $('#h-hp', h), bar: $('#h-hpbar', h), fill: $('#h-hpbar i', h), time: $('#h-time', h), timelbl: $('#h-timelbl', h),
        wave: $('#h-wave', h), pips: h.querySelectorAll('.hud-wave i'), score: $('#h-score', h), combo: $('#h-combo', h),
        comboN: $('#h-combo b', h), comboM: $('#h-combo em', h), banner: $('#h-banner', h), goal: $('#h-goal', h),
        scan: $('#sk-scan', h), firewall: $('#sk-firewall', h), emp: $('#sk-emp', h)
      };
      this.prev = {};
    },
    /* 값이 바뀐 항목만 DOM에 쓴다 */
    put(name, value, write) { if (this.prev[name] !== value) { this.prev[name] = value; write(value); } },
    hud(s, m) {
      if (!s) return;
      const h = this.h, tut = s.mode === 'tutorial', left = C.game.duration - s.elapsed;
      const ratio = s.hp / C.game.maxHp;
      const stateText = m.current === S.PAUSED || m.overlay ? '일시정지' : m.current === S.COUNTDOWN ? '전투 준비' :
        s.skills.activeLeft('firewall', s.elapsed) > 0 ? '보호막 가동' : tut ? '훈련 중' : ratio <= 0.3 ? '서버 위험' : '방어 중';
      this.put('state', stateText, (v) => { h.state.textContent = v; h.state.dataset.tone = v === '서버 위험' ? 'bad' : v === '일시정지' ? 'hot' : 'ok'; });
      this.put('hp', s.hp, (v) => {
        h.hp.textContent = v;
        h.fill.style.width = ratio * 100 + '%';
        h.bar.setAttribute('aria-valuenow', v);
        h.bar.dataset.tone = ratio > 0.6 ? 'ok' : ratio > 0.3 ? 'hot' : 'bad';
      });
      const t = tut ? '훈련' : left <= 10000 ? (Math.ceil(left / 100) / 10).toFixed(1) : String(Math.ceil(left / 1000));
      this.put('time', t, (v) => { h.time.textContent = v; h.time.classList.toggle('last', !tut && left <= 10000); });
      this.put('mode', tut, (v) => {
        h.timelbl.textContent = v ? '' : '남은 시간';
        h.time.classList.toggle('word', v);
        h.goal.innerHTML = v ? '훈련은 점수와 기록에 남지 않습니다' : `목표 <b>${total}초</b> 동안 서버 보호`;
      });
      const w = tut ? null : s.wave || C.waves[0];
      this.put('wave', w ? w.id : 0, () => {
        h.wave.textContent = w ? `WAVE ${w.id} / ${C.waves.length}` : `${ZB.tutorial.index + 1}단계`;
        h.pips.forEach((p, i) => { p.className = w && i < w.id ? 'on' : ''; p.hidden = !w; });
      });
      if (tut) this.put('tut', ZB.tutorial.index, (v) => { h.wave.textContent = `${v + 1} / ${ZB.tutorial.steps.length}단계`; });
      else this.prev.tut = null;
      this.put('score', s.score, (v) => { h.score.textContent = fmt(v); });
      this.put('combo', s.combo, (v) => {
        const mult = ZB.rules.comboMultiplier(v);
        h.comboN.textContent = v;
        h.comboM.textContent = '×' + mult.toFixed(1);
        h.combo.dataset.tier = C.combo.tiers.filter((x) => v >= x.min).length;
      });
      ['scan', 'firewall'].forEach((id) => {
        const cd = s.skills.cooldownLeft(id, s.elapsed), act = s.skills.activeLeft(id, s.elapsed);
        const mode = act > 0 ? 'active' : cd > 0 ? 'cool' : 'ready';
        this.put(id + 'm', mode, (v) => { h[id].dataset.mode = v; h[id].setAttribute('aria-disabled', String(v !== 'ready')); });
        this.put(id + 'n', cd > 0 ? Math.ceil(cd / 1000) : '', (v) => { $('.sk-num', h[id]).textContent = v; });
        this.put(id + 'r', Math.round((cd / K[id].cooldown) * 100), (v) => h[id].style.setProperty('--cd', v + '%'));
      });
      this.put('charge', s.skills.charge, (v) => {
        const full = v >= K.emp.maxCharge;
        h.emp.dataset.mode = full ? 'ready' : 'cool';
        h.emp.setAttribute('aria-disabled', String(!full));
        h.emp.style.setProperty('--charge', v + '%');
        $('b', h.emp).textContent = v + '%';
      });
    },
    deny(id) {
      const b = this.h[id];
      b.classList.remove('deny');
      void b.offsetWidth;
      b.classList.add('deny');
    }
  };

  ui.tpl = { menu, briefing, pause, result, trained, settings, firstrun, confirm, head, btn, key, packetImg, rankTable };
  ui.util = { $, sec, pts, fmt, esc };
  ZB.ui = ui;
})();
