/* 이벤트 버스와 상태 기계. 핵심 상태와 오버레이(룰북/설정/기록)를 분리해 관리한다. */
(function () {
  'use strict';
  const ZB = window.ZB;

  class Bus {
    constructor() { this.map = new Map(); }
    on(type, fn) {
      if (!this.map.has(type)) this.map.set(type, []);
      this.map.get(type).push(fn);
    }
    emit(type, data) { (this.map.get(type) || []).forEach((fn) => fn(data || {})); }
  }

  const S = Object.freeze({
    MENU: 'MENU', BRIEFING: 'BRIEFING', COUNTDOWN: 'COUNTDOWN', PLAYING: 'PLAYING', PAUSED: 'PAUSED',
    TUTORIAL: 'TUTORIAL', TRAINED: 'TRAINED', SUCCESS: 'SUCCESS', FAILED: 'FAILED'
  });

  const NEXT = {
    MENU: [S.BRIEFING, S.TUTORIAL],
    BRIEFING: [S.COUNTDOWN, S.MENU],
    COUNTDOWN: [S.PLAYING, S.PAUSED, S.MENU],
    PLAYING: [S.PAUSED, S.SUCCESS, S.FAILED],
    PAUSED: [S.PLAYING, S.COUNTDOWN, S.TUTORIAL, S.MENU],
    TUTORIAL: [S.PAUSED, S.TRAINED, S.MENU],
    TRAINED: [S.BRIEFING, S.TUTORIAL, S.MENU],
    SUCCESS: [S.COUNTDOWN, S.MENU],
    FAILED: [S.COUNTDOWN, S.MENU]
  };

  class Machine {
    constructor(bus) {
      this.bus = bus;
      this.current = S.MENU;
      this.resumeTo = null;   // PAUSED에서 돌아갈 상태
      this.overlays = [];     // 'RULEBOOK' | 'SETTINGS' | 'RECORDS' | 'CONFIRM' | 'FIRSTRUN'
    }
    to(next) {
      const prev = this.current;
      if (!NEXT[prev].includes(next)) return false;
      if (next === S.PAUSED) this.resumeTo = prev;
      this.current = next;
      this.bus.emit('state', { prev, next });
      return true;
    }
    get overlay() { return this.overlays[this.overlays.length - 1] || null; }
    open(name) {
      if (this.overlays.includes(name)) return;
      this.overlays.push(name);
      this.bus.emit('overlay', { open: name });
    }
    close(name) {
      const i = name ? this.overlays.indexOf(name) : this.overlays.length - 1;
      if (i < 0) return;
      const [closed] = this.overlays.splice(i, 1);
      this.bus.emit('overlay', { closed });
    }
    closeAll() { while (this.overlays.length) this.close(); }
    /* 시뮬레이션이 진행되는 유일한 조건 */
    get running() {
      return !this.overlays.length && [S.COUNTDOWN, S.PLAYING, S.TUTORIAL].includes(this.current);
    }
    /* 전투 입력을 받는 유일한 조건 */
    get combat() {
      return !this.overlays.length && (this.current === S.PLAYING || this.current === S.TUTORIAL);
    }
  }

  ZB.Bus = Bus;
  ZB.Machine = Machine;
  ZB.S = S;
})();
