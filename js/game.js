/* 게임 규칙 시뮬레이션. DOM과 Canvas를 모른다. 결과는 이벤트 버스로만 알린다. */
(function () {
  'use strict';
  const ZB = window.ZB;
  const C = ZB.config;
  const P = ZB.packets;
  let sessionSeq = 0;

  function comboMultiplier(combo) {
    let m = 1;
    C.combo.tiers.forEach((t) => { if (combo >= t.min) m = t.mult; });
    return m;
  }
  function accuracyOf(st) {
    const good = st.passed + st.malwareBlocked + st.ddosBlocked;
    const all = good + st.misblocked + st.malwareBreached + st.ddosBreached + st.shielded;
    return all ? (good / all) * 100 : 0;
  }
  function rankOf(success, accuracy, hp) {
    if (!success) return C.failRank;
    return C.ranks.find((r) => accuracy >= r.accuracy && hp >= r.hp);
  }
  const FAIL_TEXT = {
    MALWARE: '일반 악성 패킷 침투', DDOS: 'DDoS 침투', MISBLOCK: '정상 패킷 오차단', NONE: '없음'
  };

  class Game {
    constructor(bus) { this.bus = bus; this.s = null; }

    /* mode: normal | experiment | tutorial. 현재 판의 모든 값이 여기서 새로 만들어진다. */
    start(opts) {
      const o = Object.assign({ mode: 'normal', multiplier: 1, seed: 1, condition: null, run: null }, opts);
      this.s = {
        id: ++sessionSeq, mode: o.mode, multiplier: o.multiplier, seed: o.seed, condition: o.condition, run: o.run,
        timed: o.mode === 'normal' || o.mode === 'experiment',
        active: true, ended: false, result: null,
        elapsed: 0, score: 0, hp: C.game.maxHp, combo: 0, maxCombo: 0, wave: null,
        packets: [], nextId: 1, schedule: [], cursor: 0, selectedId: null,
        skills: new ZB.Skills(),
        stats: { passed: 0, malwareBlocked: 0, ddosBlocked: 0, empKills: 0, misblocked: 0,
          malwareBreached: 0, ddosBreached: 0, shielded: 0 },
        damage: { MALWARE: 0, DDOS: 0, MISBLOCK: 0 }
      };
      if (this.s.timed) this.s.schedule = P.buildSchedule(o.seed);
      this.bus.emit('session', { session: this.s });
      return this.s;
    }
    abandon() { if (this.s) this.s.active = false; this.s = null; }

    get live() { return !!(this.s && this.s.active && !this.s.ended); }

    spawn(type, lane, progress) {
      const s = this.s;
      const p = { id: s.nextId++, type, lane, progress: progress || 0, age: 0, x: 0, y: 0 };
      Object.assign(p, P.pointAt(lane, p.progress));
      s.packets.push(p);
      this.bus.emit('spawn', { packet: p });
      return p;
    }

    /* 순서: 시간 → 웨이브 → 생성 → 이동 → 도달 처리 → 승패. 체력 0이 시간 종료보다 우선한다. */
    step(dt) {
      if (!this.live) return;
      const s = this.s;
      const factor = s.multiplier * s.skills.speedFactor(s.elapsed);
      s.elapsed += dt;
      if (s.timed) {
        s.elapsed = Math.min(s.elapsed, C.game.duration);
        const wave = P.waveAt(s.elapsed);
        if (wave !== s.wave) { s.wave = wave; this.bus.emit('wave', { wave }); }
        while (s.cursor < s.schedule.length && s.schedule[s.cursor].t <= s.elapsed) {
          const e = s.schedule[s.cursor++];
          this.spawn(e.type, e.lane);
        }
      }
      for (const p of s.packets) {
        p.age += dt;
        p.progress += (dt / C.packets[p.type].travel) * factor;
        Object.assign(p, P.pointAt(p.lane, p.progress));
      }
      for (const p of s.packets.filter((q) => q.progress >= 1)) {
        this.arrive(p);
        if (!this.live) return;
      }
      if (s.timed && s.elapsed >= C.game.duration) this.finish(true);
    }

    remove(p) {
      const s = this.s, i = s.packets.indexOf(p);
      if (i < 0) return false;
      s.packets.splice(i, 1);
      if (s.selectedId === p.id) s.selectedId = null;
      return true;
    }
    addScore(n) { this.s.score = Math.max(C.game.minScore, this.s.score + n); }
    breakCombo() {
      const lost = this.s.combo;
      this.s.combo = 0;
      if (lost >= C.combo.tiers[1].min) this.bus.emit('comboLost', { combo: lost });
    }
    hurt(amount, cause) {
      const s = this.s;
      s.damage[cause] += Math.min(amount, s.hp);
      s.hp = Math.max(0, s.hp - amount);
      if (s.hp <= 0 && s.timed) this.finish(false);
    }

    arrive(p) {
      const s = this.s, def = C.packets[p.type];
      if (!this.remove(p)) return;
      if (!def.threat) {
        s.stats.passed++;
        this.addScore(def.passScore);
        this.bus.emit('pass', { packet: p, score: def.passScore });
        return;
      }
      if (s.skills.activeLeft('firewall', s.elapsed) > 0) {
        s.stats.shielded++;
        this.bus.emit('shielded', { packet: p });
        return;
      }
      s.stats[p.type + 'Breached']++;
      this.breakCombo();
      this.bus.emit('breach', { packet: p, damage: def.breachDamage });
      this.hurt(def.breachDamage, p.type === 'ddos' ? 'DDOS' : 'MALWARE');
    }

    /* 직접 차단. 이미 제거된 패킷은 무시하므로 점수와 체력이 중복 반영되지 않는다. */
    attack(p) {
      if (!this.live || !p || !this.remove(p)) return false;
      const s = this.s, def = C.packets[p.type];
      if (!def.threat) {
        s.stats.misblocked++;
        this.addScore(def.blockScore);
        this.breakCombo();
        this.bus.emit('mistake', { packet: p, score: def.blockScore, damage: def.blockDamage });
        this.hurt(def.blockDamage, 'MISBLOCK');
        return true;
      }
      s.stats[p.type + 'Blocked']++;
      s.combo++;
      s.maxCombo = Math.max(s.maxCombo, s.combo);
      const mult = comboMultiplier(s.combo);
      const gained = Math.round(def.blockScore * mult);
      this.addScore(gained);
      this.bus.emit('block', { packet: p, score: gained, mult, combo: s.combo });
      if (C.combo.tiers.some((t) => t.min > 0 && t.min === s.combo)) this.bus.emit('combo', { combo: s.combo, mult });
      if (s.skills.addCharge(def.charge)) this.bus.emit('ultReady');
      return true;
    }
    attackAt(x, y) {
      if (!this.live) return false;
      const p = P.hitTest(this.s.packets, x, y);
      if (!p) { this.bus.emit('miss', { x, y }); return false; }
      return this.attack(p);
    }

    useSkill(id) {
      if (!this.live) return false;
      const s = this.s;
      if (!s.skills.use(id, s.elapsed)) { this.bus.emit('skillDenied', { id }); return false; }
      const kills = [];
      if (id === 'emp') {
        for (const p of s.packets.filter((q) => C.packets[q.type].threat)) {
          this.remove(p);
          s.stats[p.type + 'Blocked']++;
          s.stats.empKills++;
          this.addScore(C.packets[p.type].blockScore);
          kills.push(p);
        }
      }
      this.bus.emit('skill', { id, kills });
      return true;
    }

    /* 키보드 보조 조작: around = 서버 둘레 방향, depth = 서버와 가까운 순서 */
    select(axis, dir) {
      if (!this.live || !this.s.packets.length) return;
      const s = this.s, c = C.world.core;
      const list = s.packets.slice().sort(axis === 'around'
        ? (a, b) => Math.atan2(a.y - c.y, a.x - c.x) - Math.atan2(b.y - c.y, b.x - c.x)
        : (a, b) => b.progress - a.progress);
      const i = list.findIndex((p) => p.id === s.selectedId);
      const next = i < 0 ? list.reduce((m, p) => (p.progress > m.progress ? p : m)) : list[(i + dir + list.length) % list.length];
      s.selectedId = next.id;
    }
    attackSelected() {
      if (!this.live) return false;
      const p = this.s.packets.find((q) => q.id === this.s.selectedId);
      return p ? this.attack(p) : false;
    }

    /* 한 판에 정확히 한 번만 실행된다 */
    finish(success) {
      const s = this.s;
      if (s.ended) return;
      s.ended = true;
      s.active = false;
      const st = s.stats, accuracy = accuracyOf(st), rank = rankOf(success, accuracy, s.hp);
      const cause = success ? 'NONE' : Object.entries(s.damage).sort((a, b) => b[1] - a[1])[0][0];
      s.result = {
        mode: s.mode, condition: s.condition, run: s.run, seed: s.seed,
        configVersion: C.configVersion, configHash: ZB.configHash, multiplier: s.multiplier,
        score: s.score, playTime: Math.round(s.elapsed), hp: s.hp,
        passed: st.passed, malwareBlocked: st.malwareBlocked, ddosBlocked: st.ddosBlocked,
        misblocked: st.misblocked, breached: st.malwareBreached + st.ddosBreached, shielded: st.shielded,
        accuracy: Math.floor(accuracy * 10 + 1e-9) / 10, maxCombo: s.maxCombo,
        success, failCause: cause, rank: rank.id
      };
      this.bus.emit('end', { session: s, result: s.result, damage: s.damage });
    }
  }

  ZB.Game = Game;
  ZB.rules = { comboMultiplier, accuracyOf, rankOf, FAIL_TEXT };
})();
