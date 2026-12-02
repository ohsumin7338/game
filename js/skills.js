/* 스킬 상태. 모든 시간은 세션의 전투 경과 시간(elapsed) 기준이라 일시정지 중에는 저절로 멈춘다. */
(function () {
  'use strict';
  const ZB = window.ZB;
  const K = ZB.config.skills;

  class Skills {
    constructor() { this.reset(); }
    reset() {
      this.scan = { until: 0, readyAt: 0 };
      this.firewall = { until: 0, readyAt: 0 };
      this.charge = 0;
    }
    activeLeft(id, now) { return Math.max(0, this[id].until - now); }
    cooldownLeft(id, now) { return Math.max(0, this[id].readyAt - now); }
    canUse(id, now) {
      return id === 'emp' ? this.charge >= K.emp.maxCharge : this.cooldownLeft(id, now) <= 0;
    }
    use(id, now) {
      if (!this.canUse(id, now)) return false;
      if (id === 'emp') this.charge = 0;
      else {
        this[id].until = now + K[id].duration;
        this[id].readyAt = now + K[id].cooldown;
      }
      return true;
    }
    /* 이번 충전으로 처음 100%가 되었으면 true */
    addCharge(n) {
      const before = this.charge;
      this.charge = Math.min(K.emp.maxCharge, before + n);
      return before < K.emp.maxCharge && this.charge >= K.emp.maxCharge;
    }
    speedFactor(now) { return this.activeLeft('scan', now) > 0 ? K.scan.speedFactor : 1; }
  }
  ZB.Skills = Skills;
})();
