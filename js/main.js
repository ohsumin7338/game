/* 진입점. 상태 전이와 단일 게임 루프를 관리한다. */
(function () {
  'use strict';
  const ZB = window.ZB;
  const C = ZB.config, S = ZB.S;
  const bus = new ZB.Bus();
  const machine = new ZB.Machine(bus);
  const game = new ZB.Game(bus);
  const ui = ZB.ui, store = ZB.storage, fx = ZB.effects, audio = ZB.audio;

  let plan = null;          // 다음에 시작할 판의 조건 {mode, multiplier, seed, condition, run}
  let count = null;         // 카운트다운 진행 {t, label}
  let pending = null;       // 확인 창에서 '예'를 눌렀을 때 할 일
  let lastNewBest = false;
  let lastAt = null;        // 방금 끝난 판의 저장 시각. 닉네임을 붙일 기록을 찾는 데 쓴다
  let acc = 0, last = 0, clock = 0;

  /* ---------- 판 시작 ---------- */
  function normalPlan() {
    return { mode: 'normal', multiplier: store.multiplier, seed: Math.floor(Math.random() * 4294967295), condition: null, run: null };
  }
  function experimentPlan(cond) {
    const run = ZB.records.nextRun(cond);
    return run && { mode: 'experiment', condition: cond, run, multiplier: C.difficulty.conditions[cond], seed: C.experiment.seeds[run - 1] };
  }
  function brief(p) {
    plan = p;
    machine.closeAll();
    if (machine.current !== S.MENU && machine.current !== S.TRAINED) leave();
    ui.fill('briefing', ui.tpl.briefing(p));
    machine.to(S.BRIEFING);
  }
  function countdown() {
    game.start(plan);
    count = { t: 0, label: '' };
    machine.to(S.COUNTDOWN);
    tickCountdown(0);
  }
  function tickCountdown(dt) {
    const g = C.game;
    count.t += dt;
    const i = Math.floor(count.t / g.countdownStep);
    if (count.t >= g.countdownFrom * g.countdownStep + g.startLabelTime) { count = null; machine.to(S.PLAYING); return; }
    const label = i < g.countdownFrom ? String(g.countdownFrom - i) : 'MISSION START';
    if (label !== count.label) {
      count.label = label;
      ui.countdown(label);
      bus.emit('tick', { go: i >= g.countdownFrom });
    }
  }
  function training() {
    machine.closeAll();
    if (![S.MENU, S.TRAINED].includes(machine.current)) leave();
    machine.to(S.TUTORIAL);
    ZB.tutorial.begin(game);
  }
  /* 진행 중인 판을 정리하고 메뉴로. 완료되지 않은 판은 저장하지 않는다. */
  function leave() {
    const s = game.s;
    if (s && s.mode === 'experiment' && !s.ended) store.addAborted(s.condition);
    ZB.tutorial.cleanup();
    game.abandon();
    fx.clear();
    count = null;
    machine.closeAll();
    ui.fill('menu', ui.tpl.menu());
    machine.to(S.MENU);
  }
  const inSession = () => !!game.s && !game.s.ended && machine.current !== S.TRAINED;
  function pauseNow() { if ([S.PLAYING, S.COUNTDOWN, S.TUTORIAL].includes(machine.current)) machine.to(S.PAUSED); }
  function ask(o) {
    pending = o.run;
    ui.fill('ov-CONFIRM', ui.tpl.confirm(o));
    machine.open('CONFIRM');
  }

  /* ---------- 버튼 동작 ---------- */
  const actions = {
    start() {
      const d = store.profile;
      if (!d.tutorialDone && !d.totals.plays) { ui.fill('ov-FIRSTRUN', ui.tpl.firstrun()); machine.open('FIRSTRUN'); }
      else brief(normalPlan());
    },
    startNow() { brief(normalPlan()); },
    ready() { if (machine.current === S.BRIEFING) countdown(); },
    replay() { if (machine.current === S.SUCCESS || machine.current === S.FAILED) { plan = normalPlan(); countdown(); } },
    startExp(cond) { const p = experimentPlan(cond); if (p) brief(p); },
    training() { training(); },
    tutNext() { if (machine.current === S.TUTORIAL) ZB.tutorial.next(); },
    tutExit() { leave(); },
    skill(id) { if (machine.combat) game.useSkill(id); },
    pause() { pauseNow(); },
    resume() { if (machine.current === S.PAUSED && !machine.overlay) machine.to(machine.resumeTo); },
    restart() {
      const tut = game.s.mode === 'tutorial';
      if (tut) { training(); return; }
      ask({ title: '이 판을 포기하고 다시 시작할까요?', text: '지금까지의 점수는 저장되지 않습니다.', yes: '다시 시작',
        run() {
          if (game.s.mode === 'experiment') store.addAborted(game.s.condition);
          else plan = normalPlan();
          countdown();
        } });
    },
    quit() {
      if (game.s.mode === 'tutorial') { leave(); return; }
      ask({ title: '이 판을 포기하고 나갈까요?', text: '지금까지의 점수는 저장되지 않습니다.', yes: '메인 메뉴로', no: '계속하기', run: leave });
    },
    toMenu() { leave(); },
    confirmYes() { const run = pending; pending = null; machine.close('CONFIRM'); if (run) run(); },
    closeOverlay() { pending = null; machine.close(); },
    rulebook() { pauseNow(); machine.close('FIRSTRUN'); ZB.rulebook.open(inSession()); machine.open('RULEBOOK'); },
    rbPage(i) { ZB.rulebook.go(+i); },
    settings() { ui.fill('ov-SETTINGS', ui.tpl.settings({ inSession: inSession() })); machine.open('SETTINGS'); },
    records() { ZB.records.open('ranking'); machine.open('RECORDS'); },
    experiment() {
      machine.closeAll();
      if (machine.current !== S.MENU) leave();
      ZB.records.open('experiment');
      machine.open('RECORDS');
    },
    recTab(id) { ZB.records.go(id); },
    saveName() {
      const box = document.getElementById('pname');
      if (!box || ![S.SUCCESS, S.FAILED].includes(machine.current)) return;
      box.value = store.setName(lastAt, box.value);
      showName(true);
    },
    csv(which) { ZB.records.download(which); },
    volume(v, el) {
      store.updateSettings({ volume: v / 100 });
      audio.set({ volume: v / 100 });
      el.style.setProperty('--v', v + '%');
      el.nextElementSibling.textContent = v + '%';
    },
    toggle(id) {
      if (id === 'muted') { const muted = !store.profile.settings.muted; store.updateSettings({ muted }); audio.set({ muted }); }
      else { store.updateSettings({ reduceMotion: !fx.reduced }); applyMotion(); }
      refreshSettings(`[data-action="toggle"][data-arg="${id}"]`);
    },
    difficulty(m) {
      store.updateSettings({ multiplier: +m });
      const sel = `[data-action="difficulty"][data-arg="${m}"]`;
      if (machine.overlay === 'RECORDS') { ZB.records.render(); focusIn('ov-RECORDS', sel); } else refreshSettings(sel);
    },
    askReset(which) {
      const exp = which === 'experiment';
      ask({ title: exp ? '실험 기록을 모두 지울까요?' : '일반 기록을 모두 지울까요?',
        text: exp ? `수집한 ${store.experiment.records.length}판의 실험 데이터가 사라지며 되돌릴 수 없습니다. 먼저 CSV로 내보내 두세요.` : '최고 점수, 최고 등급, 닉네임, 랭킹, 플레이 기록이 사라지며 되돌릴 수 없습니다. 설정과 실험 기록은 남습니다.',
        yes: '지우기',
        run() {
          if (exp) store.clearExperiment(); else store.clearProfileRecords();
          if (machine.current === S.MENU) ui.fill('menu', ui.tpl.menu());
          ui.toast(exp ? '실험 기록을 지웠습니다.' : '일반 기록을 지웠습니다.');
        } });
    },
    escape() {
      if (machine.overlay) { actions.closeOverlay(); return; }
      if (machine.current === S.PAUSED) actions.resume();
      else pauseNow();
    }
  };
  function showName(saved) {
    const out = document.getElementById('pname-msg');
    if (!out) return;
    const i = store.ranking().findIndex((r) => r.at === lastAt), place = i < 0 ? '' : `랭킹 ${i + 1}위`;
    out.textContent = !saved ? place : [store.persistent ? '저장했습니다' : '새로고침하면 사라집니다', place].filter(Boolean).join(', ');
  }
  function focusIn(id, sel) { const b = ui.el(id).querySelector(sel); if (b) b.focus({ preventScroll: true }); }
  function refreshSettings(sel) { ui.fill('ov-SETTINGS', ui.tpl.settings({ inSession: inSession() })); focusIn('ov-SETTINGS', sel); }

  const osMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function applyMotion() {
    const pick = store.profile.settings.reduceMotion;
    const on = pick === null ? osMotion.matches : pick;
    fx.setReduced(on);
    document.documentElement.classList.toggle('reduce-motion', on);
  }
  osMotion.addEventListener('change', applyMotion);

  /* ---------- 이벤트 연결 (한 번만) ---------- */
  bus.on('state', ({ next }) => {
    if (next === S.PAUSED) { ui.fill('pause', ui.tpl.pause(game)); ui.say('일시정지'); }
    if (next === S.PLAYING) ui.say('전투 시작');
    acc = 0;
    ui.sync(machine);
    ui.focusMain(machine);
  });
  bus.on('overlay', () => { acc = 0; ui.sync(machine); ui.focusMain(machine); });
  bus.on('session', () => { ui.h.banner.hidden = true; });
  bus.on('wave', ({ wave }) => ui.banner(wave));
  bus.on('skillDenied', ({ id }) => ui.deny(id));
  bus.on('trained', () => {
    store.setTutorialDone();
    ZB.tutorial.cleanup();
    game.abandon();
    fx.clear();
    ui.fill('trained', ui.tpl.trained());
    machine.to(S.TRAINED);
    audio.play('victory');
  });
  bus.on('end', ({ result }) => {
    const saved = store.addResult(result);
    lastNewBest = saved.newBest;
    lastAt = saved.at;
    ui.fill('result', ui.tpl.result(result, lastNewBest));
    showName(false);
    machine.to(result.success ? S.SUCCESS : S.FAILED);
    /* 전투 중 누르던 Enter나 클릭이 결과 화면을 바로 넘기지 않게 잠깐 잠근다 */
    const buttons = ui.el('result').querySelectorAll('.btn');
    buttons.forEach((b) => { b.disabled = true; });
    setTimeout(() => {
      buttons.forEach((b) => { b.disabled = false; });
      if (!machine.overlay) ui.focusMain(machine);
    }, 600);
    ui.say(result.success ? `승리. ${result.rank} 등급, ${result.score}점` : `패배. ${ZB.rules.FAIL_TEXT[result.failCause]}`);
  });
  audio.bind(bus);
  fx.bind(bus);
  ZB.tutorial.bind(bus);

  /* ---------- 단일 루프 ---------- */
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(C.game.maxFrame, Math.max(0, now - last));
    last = now;
    if (machine.running) {
      if (machine.current === S.COUNTDOWN) tickCountdown(dt);
      else {
        acc += dt;
        while (acc >= C.game.step && machine.combat) {
          acc -= C.game.step;
          game.step(C.game.step);
          if (machine.current === S.TUTORIAL) ZB.tutorial.step(C.game.step);
        }
      }
      fx.update(dt);
    } else if (machine.current === S.SUCCESS || machine.current === S.FAILED) fx.update(dt);   // 마지막 효과가 결과 화면 뒤에서 사라지게
    const scene = document.body.dataset.backdrop === 'scene';
    if (!fx.reduced && (scene || machine.running)) clock += dt;
    if (scene) ZB.renderer.menu(clock);
    else ZB.renderer.arena(game.s, clock, machine.combat ? ZB.input.pointer : null);
    if (game.s) ui.hud(game.s, machine);
    if (machine.overlay === 'RULEBOOK') ZB.rulebook.tick(now);
  }

  /* 포커스를 잃으면 자동 일시정지. 돌아와도 사용자가 직접 재개한다. */
  window.addEventListener('blur', pauseNow);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseNow(); });
  window.addEventListener('resize', () => ZB.renderer.resize());

  /* ---------- 시작 ---------- */
  store.onWarn = () => ui.toast('저장 공간을 쓸 수 없습니다. 게임은 계속되지만 새로고침하면 기록이 사라집니다.');
  store.load();
  audio.set({ muted: store.profile.settings.muted, volume: store.profile.settings.volume });
  ZB.renderer.init(document.getElementById('arena'));
  ui.init();
  ui.fill('menu', ui.tpl.menu());
  ZB.input.init({ machine, game, bus, actions, unlock: () => audio.unlock() });
  applyMotion();
  ui.sync(machine);
  if (store.issues.length) ui.toast(`손상된 저장값을 기본값으로 복구했습니다. (${[...new Set(store.issues)].join(', ')})`);
  if (!store.persistent) store.onWarn();
  requestAnimationFrame((t) => { last = t; frame(t); });

  /* 테스트 페이지에서만 내부 객체를 연다. 공개 화면(index.html)에서는 ZB_ENV가 없다. */
  if (ZB.env.test) ZB.test = { bus, machine, game, actions, countdown, setPlan: (p) => { plan = p; }, frameClock: () => clock };
})();
