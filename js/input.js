/* 입력 처리. 리스너는 시작할 때 한 번만 등록한다.
   전투 클릭은 pointerdown 하나만 쓰고 click/touch를 함께 듣지 않아 중복 처리가 생기지 않는다. */
(function () {
  'use strict';
  const ZB = window.ZB;
  const K = ZB.config.skills;
  const SKILL_BY_CODE = {};
  Object.entries(K).forEach(([id, k]) => { SKILL_BY_CODE[k.code] = id; });
  const ARROWS = { ArrowLeft: ['around', -1], ArrowRight: ['around', 1], ArrowUp: ['depth', -1], ArrowDown: ['depth', 1] };

  const input = {
    pointer: null,
    /* app: { machine, game, actions, unlock() } */
    init(app) {
      const canvas = document.getElementById('arena'), stage = document.getElementById('stage');
      const m = app.machine, game = app.game;

      canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        app.unlock();
        if (!m.combat) return;
        e.preventDefault();
        canvas.focus({ preventScroll: true });
        this.pointer = ZB.renderer.toWorld(e.clientX, e.clientY);
        game.s.selectedId = null;
        game.attackAt(this.pointer.x, this.pointer.y);
      });
      canvas.addEventListener('pointermove', (e) => { this.pointer = ZB.renderer.toWorld(e.clientX, e.clientY); });
      canvas.addEventListener('pointerleave', () => { this.pointer = null; });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      /* 버튼은 전부 이 위임 리스너 하나로 처리한다 */
      stage.addEventListener('click', (e) => {
        const b = e.target.closest('[data-action]');
        if (!b || b.disabled) return;
        app.unlock();
        const fn = app.actions[b.dataset.action];
        if (b.dataset.action !== 'skill') app.bus.emit('ui');
        if (fn) fn(b.dataset.arg, b);
      });
      /* HUD 버튼을 마우스로 눌러도 포커스를 가져가지 않게 해 다음 Space가 전투 입력으로 남는다 */
      stage.addEventListener('pointerdown', (e) => { if (e.target.closest('#hud')) e.preventDefault(); });
      stage.addEventListener('mousedown', (e) => { if (e.target.closest('#hud')) e.preventDefault(); });
      stage.addEventListener('input', (e) => { if (e.target.id === 'vol') app.actions.volume(+e.target.value, e.target); });
      stage.addEventListener('change', (e) => {
        if (e.target.id === 'vol') app.bus.emit('ui');
        if (e.target.id === 'pname') app.actions.saveName();      // 저장을 누르지 않고 다른 버튼으로 가도 남긴다
      });

      window.addEventListener('keydown', (e) => {
        app.unlock();
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.code === 'Escape') {
          e.preventDefault();
          if (!e.repeat) app.actions.escape();
          return;
        }
        const ctl = e.target.closest && e.target.closest('button, input, a, [tabindex="0"]');
        if (e.target.id === 'pname') {
          /* 한글 조합을 끝내는 Enter는 저장으로 보지 않는다 */
          if (e.key === 'Enter' && !e.isComposing && !e.repeat) { e.preventDefault(); app.actions.saveName(); }
          return;
        }
        if (m.combat) {
          /* 버튼에 포커스가 있으면 Space와 Enter는 그 버튼만 누른다 */
          if (ctl && (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter')) return;
          const skill = SKILL_BY_CODE[e.code], arrow = ARROWS[e.code], enter = e.code === 'Enter' || e.code === 'NumpadEnter';
          if (!skill && !arrow && !enter) return;
          e.preventDefault();
          if (e.repeat) return;
          if (skill) game.useSkill(skill);
          else if (arrow) game.select(...arrow);
          else game.attackSelected();
          return;
        }
        /* 룰북과 탭은 방향키로 넘긴다 */
        const tab = e.target.closest && e.target.closest('[role="tab"]');
        if (m.overlay === 'RULEBOOK' && ctl && e.code in ARROWS) {
          e.preventDefault();
          const d = e.code === 'ArrowLeft' || e.code === 'ArrowUp' ? -1 : 1;
          const to = ZB.rulebook.page + d;
          if (to >= 0 && to < ZB.rulebook.count) app.actions.rbPage(to);
        } else if (tab && e.code in ARROWS) {
          e.preventDefault();
          const all = [...tab.parentElement.children], d = e.code === 'ArrowLeft' || e.code === 'ArrowUp' ? -1 : 1;
          const to = all[(all.indexOf(tab) + d + all.length) % all.length];
          app.actions.recTab(to.dataset.arg);
        }
      });
    }
  };
  ZB.input = input;
})();
