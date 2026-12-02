/* 전투 효과. 선언된 게임 이벤트에서만 생성되고, 전투가 멈추면 함께 멈춘다.
   생성 일정에 영향을 주지 않도록 시드 난수가 아닌 Math.random만 쓴다. */
(function () {
  'use strict';
  const ZB = window.ZB;
  const C = ZB.config;
  const CORE = C.world.core;
  const TAU = Math.PI * 2;
  const FONT = '"Bahnschrift","DIN Condensed","Roboto Condensed","Malgun Gothic","Apple SD Gothic Neo",sans-serif';

  const fx = {
    items: [], shake: 0, reduced: false, created: {},

    clear() { this.items.length = 0; this.shake = 0; },
    setReduced(on) {
      this.reduced = on;
      if (on) {
        this.shake = 0;
        this.items = this.items.filter((e) => e.kind === 'text' || e.kind === 'edge');
      }
    },
    add(kind, life, props) {
      this.created[kind] = (this.created[kind] || 0) + 1;
      this.items.push(Object.assign({ kind, life, age: 0 }, props));
      if (this.items.length > 260) this.items.shift();
    },
    burst(x, y, color, n, speed) {
      if (this.reduced) return;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, v = speed * (0.35 + Math.random() * 0.65);
        this.add('shard', 300 + Math.random() * 260, { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color,
          size: 5 + Math.random() * 9, rot: Math.random() * TAU, spin: (Math.random() - 0.5) * 0.02 });
      }
    },
    ring(x, y, color, to, life, width) {
      if (this.reduced) return;
      this.add('ring', life, { x, y, color, to, width });
    },
    text(x, y, text, color, size, sub) {
      this.add('text', 850, { x: Math.max(110, Math.min(1490, x)), y: Math.max(150, y), text, color, size, sub });
    },
    kick(n) { if (!this.reduced) this.shake = Math.min(14, this.shake + n); },

    update(dt) {
      this.shake = this.shake > 0.2 ? this.shake * Math.exp(-dt / 90) : 0;
      for (const e of this.items) {
        e.age += dt;
        if (e.kind === 'shard') {
          e.x += e.vx * dt; e.y += e.vy * dt;
          e.vx *= Math.exp(-dt / 220); e.vy *= Math.exp(-dt / 220);
          e.rot += e.spin * dt;
        }
      }
      this.items = this.items.filter((e) => e.age < e.life);
    },

    /* 바닥에 깔리는 효과(파동, 연결선)와 패킷 위에 뜨는 효과를 나눠 그린다 */
    draw(c, layer) {
      for (const e of this.items) {
        const k = e.age / e.life, out = 1 - (1 - k) * (1 - k);
        const floor = e.kind === 'sweep' || e.kind === 'link';
        if (floor !== (layer === 'floor')) continue;
        c.save();
        if (e.kind === 'shard') {
          c.globalAlpha = 1 - k;
          c.translate(e.x, e.y); c.rotate(e.rot);
          c.fillStyle = e.color;
          c.beginPath(); c.moveTo(-e.size, -e.size * 0.4); c.lineTo(e.size, 0); c.lineTo(-e.size * 0.5, e.size * 0.6); c.fill();
        } else if (e.kind === 'ring') {
          c.globalAlpha = 1 - k;
          c.strokeStyle = e.color; c.lineWidth = e.width * (1 - k) + 1;
          c.beginPath(); c.arc(e.x, e.y, e.to * out, 0, TAU); c.stroke();
        } else if (e.kind === 'sweep') {
          const r = e.to * (e.still ? 0.5 : out);
          c.globalAlpha = (1 - k) * (e.still ? 0.5 : 0.95);
          c.translate(CORE.x, CORE.y); c.scale(1, 0.62);
          c.strokeStyle = e.color; c.lineWidth = e.width;
          c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
          c.globalAlpha *= 0.28; c.lineWidth = e.width * 5;
          c.beginPath(); c.arc(0, 0, Math.max(1, r - e.width * 3), 0, TAU); c.stroke();
        } else if (e.kind === 'link') {
          c.globalAlpha = (1 - k) * 0.9;
          c.strokeStyle = e.color; c.lineWidth = 7 * (1 - k) + 1; c.lineCap = 'round';
          c.beginPath();
          ZB.packets.lanes[e.lane].pts.slice(26).forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
          c.stroke();
        } else if (e.kind === 'text') {
          const rise = this.reduced ? 0 : 46 * out;
          c.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
          c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
          c.font = `700 ${e.size}px ${FONT}`;
          c.strokeStyle = 'rgba(6,11,19,.9)'; c.lineWidth = 7;
          c.strokeText(e.text, e.x, e.y - rise); c.fillStyle = e.color; c.fillText(e.text, e.x, e.y - rise);
          if (e.sub) {
            c.font = `700 20px ${FONT}`; c.lineWidth = 5;
            c.strokeText(e.sub, e.x, e.y - rise + 30); c.fillStyle = C.colors.text; c.fillText(e.sub, e.x, e.y - rise + 30);
          }
        } else if (e.kind === 'edge') {
          const g = c.createRadialGradient(800, 450, 420, 800, 450, 1000);
          g.addColorStop(0, 'rgba(255,71,93,0)'); g.addColorStop(1, 'rgba(255,71,93,.5)');
          c.globalAlpha = (1 - k) * e.power; c.fillStyle = g;
          c.fillRect(-1200, -900, 4000, 2700);
        }
        c.restore();
      }
    },

    bind(bus) {
      const col = C.colors;
      const signed = (n) => (n > 0 ? '+' + n : String(n));
      bus.on('session', () => this.clear());
      bus.on('end', () => { this.items = this.items.filter((e) => e.kind !== 'text'); });
      bus.on('block', ({ packet: p, score, mult }) => {
        const d = p.type === 'ddos', color = C.packets[p.type].color;
        this.burst(p.x, p.y, color, d ? 20 : 11, d ? 0.62 : 0.42);
        this.ring(p.x, p.y, color, d ? 165 : 72, d ? 420 : 260, d ? 12 : 7);
        if (d) { this.ring(p.x, p.y, '#FFFFFF', 95, 260, 6); this.kick(4); }
        this.text(p.x, p.y - 30, signed(score), color, d ? 42 : 34, mult > 1 ? '×' + mult : '');
      });
      bus.on('pass', ({ packet: p, score }) => {
        this.add('link', 520, { lane: p.lane, color: col.ally });
        const e = ZB.packets.lanes[p.lane].end;
        this.text(e[0], e[1], signed(score), col.ally, 26);
      });
      bus.on('mistake', ({ packet: p, score, damage }) => {
        this.ring(p.x, p.y, col.danger, 90, 360, 8);
        this.burst(p.x, p.y, col.ally, 8, 0.3);
        this.add('edge', 420, { power: 0.6 });
        this.text(p.x, p.y - 34, '오차단 ' + signed(score), col.danger, 32, '체력 -' + damage);
      });
      bus.on('breach', ({ packet: p, damage }) => {
        const big = p.type === 'ddos';
        this.add('edge', big ? 720 : 520, { power: big ? 1 : 0.8 });
        this.ring(p.x, p.y, col.danger, big ? 190 : 130, 460, 14);
        this.burst(p.x, p.y, col.danger, big ? 18 : 10, 0.5);
        this.kick(big ? 12 : 8);
        this.text(p.x, p.y - 26, '체력 -' + damage, col.danger, big ? 40 : 34);
      });
      bus.on('shielded', ({ packet: p }) => {
        this.ring(p.x, p.y, col.holo, 80, 320, 9);
        this.text(p.x, p.y - 26, '방어', col.holo, 28);
      });
      bus.on('combo', ({ combo, mult }) => this.text(CORE.x, CORE.y - 160, 'COMBO ×' + combo, col.text, 44, '점수 ×' + mult));
      bus.on('comboLost', () => this.text(CORE.x, CORE.y - 160, '콤보 초기화', col.sub, 26));
      bus.on('ultReady', () => this.text(CORE.x, 700, '궁극기 준비 완료', col.action, 32, C.skills.emp.key + ' 키로 발동'));
      bus.on('skill', ({ id, kills }) => {
        if (id === 'scan') {
          this.add('sweep', 900, { color: col.holo, to: 1080, width: 9, still: this.reduced });
          if (!this.reduced) this.add('sweep', 1250, { color: col.ally, to: 1080, width: 5 });
        }
        if (id === 'emp') {
          this.add('sweep', 900, { color: col.action, to: 1250, width: 20, still: this.reduced });
          if (!this.reduced) this.add('sweep', 1150, { color: '#FFE2B0', to: 1250, width: 7 });
          kills.forEach((p) => {
            this.burst(p.x, p.y, C.packets[p.type].color, 7, 0.4);
            this.text(p.x, p.y - 20, signed(C.packets[p.type].blockScore), col.action, 30);
          });
          this.kick(8);
        }
      });
    }
  };
  fx.FONT = FONT;
  ZB.effects = fx;
})();
