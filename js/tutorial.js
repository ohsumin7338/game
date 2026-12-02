/* 실전 훈련. 실제 게임 엔진을 그대로 쓰고, 단계마다 패킷 배치와 성공 조건만 정한다. */
(function () {
  'use strict';
  const ZB = window.ZB;
  const C = ZB.config, K = C.skills;
  const { btn, key } = ZB.ui.tpl;
  const SLOW = 0.8;              // 훈련에서만 쓰는 속도 배율

  /* on[이벤트] 반환값: 'ok' 성공, 문자열 = 실패 안내(단계 재시작), 없음 = 계속 */
  const STEPS = [
    { title: '정상 패킷 통과', text: '파란색 정상 패킷은 공격하지 마세요.', hint: '서버에 닿을 때까지 기다리면 됩니다.',
      setup: (g) => [g.spawn('normal', 2, 0.1)],
      on: { pass: () => 'ok', mistake: () => '정상 패킷을 클릭했습니다. 이번에는 그대로 두세요.' } },
    { title: '악성 패킷 차단', text: '서버에 도착하기 전에 빨간색 패킷을 클릭하세요.', hint: '흰 괄호로 표시된 패킷입니다.',
      setup: (g) => [g.spawn('malware', 7, 0.05)],
      on: { block: () => 'ok', breach: () => '위협이 서버에 닿았습니다. 조금 더 일찍 클릭하세요.' } },
    { title: '특수 공격 차단', text: '주황색 DDoS는 더 위험합니다. 우선적으로 제거하세요.', hint: '주황색을 먼저, 빨간색을 다음에 클릭하세요.',
      setup: (g) => { const d = g.spawn('ddos', 2, 0); g.spawn('malware', 7, 0); return [d]; },
      on: { block: (e, g) => (g.s.packets.length ? null : 'ok'), breach: (e) => (e.packet.type === 'ddos' ? 'DDoS가 먼저 도착했습니다. 주황색부터 클릭하세요.' : '빨간색 패킷을 놓쳤습니다. 다시 해 보세요.') } },
    { title: 'SCAN 사용', text: `${K.scan.key} 키를 눌러 패킷을 늦추세요.`, hint: '화면 아래 왼쪽 버튼을 클릭해도 됩니다.', skill: 'scan', hold: 2200,
      setup: (g) => { [1, 3, 6, 8, 15, 16].forEach((l, i) => g.spawn(i % 3 === 2 ? 'normal' : 'malware', l, 0.02 * i)); return []; },
      on: { skill: (e) => (e.id === 'scan' ? 'ok' : null), breach: () => `패킷이 서버에 닿았습니다. ${K.scan.key} 키를 먼저 눌러 보세요.` },
      empty: `패킷이 모두 사라졌습니다. ${K.scan.key} 키로 늦춰 보세요.` },
    { title: 'FIREWALL 사용', text: `${K.firewall.key} 키로 보호막을 켜고 공격을 막아 내세요.`, hint: '이번에는 클릭하지 말고 보호막이 막는 모습을 확인하세요.', skill: 'firewall',
      setup: (g) => { g.spawn('malware', 2, 0.02); g.spawn('ddos', 7, -0.3); return []; },
      on: { shielded: (e, g) => (g.s.packets.length ? null : 'ok'), breach: () => `보호막 없이 공격이 닿았습니다. ${K.firewall.key} 키를 먼저 누르세요.` },
      empty: `공격이 모두 사라졌습니다. 클릭하지 말고 ${K.firewall.key} 키를 눌러 보세요.` },
    { title: 'EMP 사용', text: `충전이 끝났습니다. ${K.emp.key} 키로 모든 위협을 제거하세요.`, hint: '파란색 정상 패킷은 남습니다.', skill: 'emp', hold: 1500,
      setup: (g) => { g.s.skills.charge = K.emp.maxCharge; [0, 2, 4, 5, 7, 9, 14, 15, 17].forEach((l, i) => g.spawn(i % 4 === 3 ? 'normal' : i % 3 === 0 ? 'ddos' : 'malware', l, i % 3 === 0 ? -0.15 : 0.06)); return []; },
      on: { skill: (e) => (e.id === 'emp' && e.kills.length ? 'ok' : null), breach: () => `위협이 서버에 닿았습니다. ${K.emp.key} 키를 눌러 보세요.` },
      empty: `위협이 모두 사라졌습니다. 클릭하지 말고 ${K.emp.key} 키를 눌러 보세요.` }
  ];

  const tutorial = {
    steps: STEPS, index: 0, phase: 'run', timer: 0, note: '',

    begin(game) {
      this.game = game;
      this.index = 0;
      game.start({ mode: 'tutorial', multiplier: SLOW, seed: 0 });
      this.enter('');
    },
    get active() { return !!(this.game && this.game.s && this.game.s.mode === 'tutorial'); },

    enter(note) {
      const s = this.game.s, step = STEPS[this.index];
      s.packets.length = 0;
      s.hp = C.game.maxHp;
      s.skills.reset();
      s.selectedId = null;
      ZB.effects.clear();
      this.phase = 'run';
      this.note = note;
      s.highlight = step.setup(this.game).map((p) => p.id);
      this.render();
    },
    handle(type, e) {
      if (!this.active || this.phase !== 'run') return;
      const step = STEPS[this.index], fn = step.on[type];
      const r = fn ? fn(e, this.game) : null;
      if (r === 'ok') { this.phase = 'done'; this.timer = step.hold || 1100; this.render(); }
      else if (r) this.fail(r);
    },
    fail(note) { this.phase = 'fail'; this.note = note; this.timer = 1500; this.render(); },

    /* 전투 시간으로만 진행하므로 일시정지하면 단계 전환도 멈춘다 */
    step(dt) {
      if (!this.active) return;
      if (this.phase === 'run') {
        const threats = this.game.s.packets.some((p) => C.packets[p.type].threat);
        if (STEPS[this.index].empty && !threats) this.fail(STEPS[this.index].empty);
        return;
      }
      this.timer -= dt;
      if (this.timer > 0) return;
      if (this.phase === 'fail') this.enter(this.note); else this.next();
    },
    next() {
      if (this.index + 1 >= STEPS.length) { this.game.bus.emit('trained'); return; }
      this.index++;
      this.enter('');
    },

    render() {
      const st = STEPS[this.index], done = this.phase === 'done', fail = this.phase === 'fail';
      ZB.ui.fill('coach', `<div class="coach-box ${done ? 'done' : fail ? 'fail' : ''}">
        <p class="coach-n num">${this.index + 1}<small>/${STEPS.length}</small></p>
        <div><h2>${done ? '성공' : fail ? '다시 해 봅시다' : st.title}</h2>
        <p class="coach-t">${done ? `${st.title} 단계를 마쳤습니다.` : fail ? this.note : st.text}</p>
        <p class="coach-h">${done || fail ? '' : st.hint}</p></div>
        <div class="coach-b">${btn('tutNext', '이 단계 건너뛰기', { cls: 'mini' })}${btn('tutExit', '훈련 종료', { cls: 'mini' })}</div></div>`);
      ['scan', 'firewall', 'emp'].forEach((id) => ZB.ui.h[id].classList.toggle('spot', this.phase === 'run' && st.skill === id));
      ZB.ui.say(done ? '성공' : fail ? this.note : `${st.title}. ${st.text} ${st.hint}`);
    },
    cleanup() { ['scan', 'firewall', 'emp'].forEach((id) => ZB.ui.h[id].classList.remove('spot')); },
    bind(bus) { ['pass', 'mistake', 'block', 'breach', 'shielded', 'skill'].forEach((t) => bus.on(t, (e) => this.handle(t, e))); }
  };
  ZB.tutorial = tutorial;
})();
