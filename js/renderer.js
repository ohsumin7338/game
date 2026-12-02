/* Canvas 렌더러. 게임 상태를 읽기만 하고 바꾸지 않는다.
   1600×900 논리 좌표를 화면에 맞춰 확대하며, 같은 변환을 클릭 좌표 계산에도 쓴다. */
(function () {
  'use strict';
  const ZB = window.ZB;
  const C = ZB.config, CORE = C.world.core, col = C.colors;
  const TAU = Math.PI * 2, TILT = 0.62;
  const view = { w: 0, h: 0, dpr: 1, u: 1, ox: 0, oy: 0 };
  let canvas, ctx, arenaLayer, sceneLayer, sprites = {};

  const hex = (c, r, rot) => {
    c.beginPath();
    for (let i = 0; i < 6; i++) c.lineTo(Math.cos((i * Math.PI) / 3 + rot) * r, Math.sin((i * Math.PI) / 3 + rot) * r);
    c.closePath();
  };
  const SHAPE = {
    normal: (c, r) => hex(c, r, Math.PI / 6),
    malware: (c, r) => { c.beginPath(); c.moveTo(0, -r * 1.14); c.lineTo(r * 1.08, r * 0.76); c.lineTo(-r * 1.08, r * 0.76); c.closePath(); },
    ddos: (c, r) => { c.beginPath(); c.moveTo(0, -r * 1.12); c.lineTo(r * 1.02, 0); c.lineTo(0, r * 1.12); c.lineTo(-r * 1.02, 0); c.closePath(); }
  };
  const INK = { normal: '#05202E', malware: '#2B040B', ddos: '#331B00' };

  /* 전투, 룰북, 메뉴가 모두 이 함수로 패킷을 그린다 */
  function packetShape(c, type, r, glow) {
    const color = C.packets[type].color;
    if (glow) {
      const g = c.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 1.9);
      g.addColorStop(0, color + '66'); g.addColorStop(1, color + '00');
      c.fillStyle = g; c.fillRect(-r * 2, -r * 2, r * 4, r * 4);
    }
    c.lineJoin = 'miter';
    SHAPE[type](c, r); c.fillStyle = INK[type]; c.fill();
    c.strokeStyle = color; c.lineWidth = r * 0.1; c.stroke();
    SHAPE[type](c, r * 0.78); c.fillStyle = color; c.fill();
    c.save();
    SHAPE[type](c, r * 0.78); c.clip();
    c.fillStyle = 'rgba(255,255,255,.26)';
    c.beginPath(); c.moveTo(-r, -r * 1.2); c.lineTo(r, -r * 1.2); c.lineTo(r, -r * 0.3); c.lineTo(-r, r * 0.12); c.fill();
    c.restore();
    c.strokeStyle = c.fillStyle = INK[type];
    if (type === 'normal') {
      c.lineWidth = r * 0.2;
      c.beginPath(); c.moveTo(-r * 0.36, 0.02 * r); c.lineTo(-r * 0.08, r * 0.28); c.lineTo(r * 0.38, -r * 0.28); c.stroke();
    } else if (type === 'malware') {
      c.beginPath(); c.moveTo(-r * 0.13, -r * 0.48); c.lineTo(r * 0.13, -r * 0.48); c.lineTo(r * 0.08, r * 0.16); c.lineTo(-r * 0.08, r * 0.16); c.fill();
      c.fillRect(-r * 0.1, r * 0.26, r * 0.2, r * 0.2);
    } else {
      c.beginPath(); c.moveTo(r * 0.14, -r * 0.6); c.lineTo(-r * 0.32, r * 0.1); c.lineTo(-r * 0.04, r * 0.1);
      c.lineTo(-r * 0.14, r * 0.6); c.lineTo(r * 0.32, -r * 0.14); c.lineTo(r * 0.05, -r * 0.14); c.closePath(); c.fill();
    }
  }

  function layer(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
  }
  function worldTransform(c) { const k = view.u * view.dpr; c.setTransform(k, 0, 0, k, view.ox * view.dpr, view.oy * view.dpr); }
  function bounds() { return [-view.ox / view.u, -view.oy / view.u, (view.w - view.ox) / view.u, (view.h - view.oy) / view.u]; }

  function buildArena() {
    arenaLayer = layer(canvas.width, canvas.height);
    const c = arenaLayer.getContext('2d');
    worldTransform(c);
    const [l, t, r, b] = bounds();
    const rand = ZB.packets.rng(31);
    c.fillStyle = col.arena; c.fillRect(l, t, r - l, b - t);

    /* 방사형 바닥 판 */
    const rings = [150, 235, 330, 440, 565, 705, 860, 1035, 1240];
    const at = (rr, a) => [CORE.x + Math.cos(a) * rr, CORE.y + Math.sin(a) * rr * TILT];
    for (let i = 0; i < rings.length - 1; i++) {
      const n = 18 + i * 6, r0 = rings[i] + 3, r1 = rings[i + 1] - 3;
      const fade = 1 - i / rings.length;
      for (let k = 0; k < n; k++) {
        const a0 = (k / n) * TAU + i * 0.11 + 0.006, a1 = ((k + 1) / n) * TAU + i * 0.11 - 0.006;
        const v = rand();
        c.beginPath();
        for (let q = 0; q <= 4; q++) c.lineTo(...at(r0, a0 + ((a1 - a0) * q) / 4));
        for (let q = 4; q >= 0; q--) c.lineTo(...at(r1, a0 + ((a1 - a0) * q) / 4));
        c.closePath();
        c.fillStyle = `rgba(${26 + v * 14},${46 + v * 18},${70 + v * 22},${0.3 + fade * 0.55})`;
        c.fill();
        if (v > 0.86) {
          c.strokeStyle = 'rgba(255,170,50,.65)'; c.lineWidth = 3;
          c.beginPath(); for (let q = 1; q <= 3; q++) c.lineTo(...at(r0 + 8, a0 + ((a1 - a0) * q) / 4)); c.stroke();
        }
      }
    }
    let g = c.createRadialGradient(CORE.x, CORE.y, 60, CORE.x, CORE.y, 900);
    g.addColorStop(0, 'rgba(70,170,220,.26)'); g.addColorStop(0.45, 'rgba(8,15,26,.10)'); g.addColorStop(1, 'rgba(5,9,16,.82)');
    c.fillStyle = g; c.fillRect(l, t, r - l, b - t);

    /* 네트워크 연결선과 관문 */
    const lane = (ln) => { c.beginPath(); c.moveTo(...ln.gate); c.quadraticCurveTo(...ln.ctrl, ...ln.end); };
    ZB.packets.lanes.forEach((ln) => {
      lane(ln); c.strokeStyle = 'rgba(5,10,18,.72)'; c.lineWidth = 22; c.stroke();
      lane(ln); c.strokeStyle = 'rgba(101,180,220,.30)'; c.lineWidth = 2; c.stroke();
    });
    ZB.packets.lanes.forEach((ln) => {
      c.save();
      c.translate(...ln.gate);
      c.rotate(Math.atan2(ln.pts[4][1] - ln.gate[1], ln.pts[4][0] - ln.gate[0]));
      c.fillStyle = '#0B1725'; c.strokeStyle = '#45627F'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(-26, -34); c.lineTo(8, -34); c.lineTo(26, -18); c.lineTo(26, 18); c.lineTo(8, 34); c.lineTo(-26, 34); c.closePath(); c.fill(); c.stroke();
      c.strokeStyle = '#6C8CAB'; c.lineWidth = 4;
      [-8, 6].forEach((x) => { c.beginPath(); c.moveTo(x - 6, -10); c.lineTo(x + 4, 0); c.lineTo(x - 6, 10); c.stroke(); });
      c.restore();
    });
    /* HUD가 놓이는 위아래를 어둡게 */
    g = c.createLinearGradient(0, t, 0, 150);
    g.addColorStop(0, 'rgba(5,9,16,.94)'); g.addColorStop(1, 'rgba(5,9,16,0)');
    c.fillStyle = g; c.fillRect(l, t, r - l, 150 - t);
    g = c.createLinearGradient(0, 735, 0, b);
    g.addColorStop(0, 'rgba(5,9,16,0)'); g.addColorStop(1, 'rgba(5,9,16,.94)');
    c.fillStyle = g; c.fillRect(l, 735, r - l, b - 735);
  }
  function buildScene() {
    sceneLayer = layer(canvas.width, canvas.height);
    const c = sceneLayer.getContext('2d');
    worldTransform(c);
    ZB.scene.drawStatic(c, ...bounds());
  }
  function buildSprites() {
    sprites = {};
    Object.keys(C.packets).forEach((type) => {
      const k = view.u * view.dpr, r = C.packets[type].radius, size = r * 4;
      const cv = layer(size * k, size * k), c = cv.getContext('2d');
      c.setTransform(cv.width / size, 0, 0, cv.height / size, cv.width / 2, cv.height / 2);
      packetShape(c, type, r, true);
      sprites[type] = { cv, size };
    });
  }

  /* 서버 본체. 체력 비율에 따라 조명 색이 바뀐다 */
  function drawCore(c, hpRatio, t, shield) {
    const tint = hpRatio > 0.6 ? col.ally : hpRatio > 0.3 ? col.action : col.danger;
    c.save();
    c.translate(CORE.x, CORE.y + 34);
    const plate = (r, h, top, side) => {
      c.beginPath(); c.ellipse(0, 0, r, r * TILT, 0, 0, Math.PI); c.lineTo(-r, -h); c.ellipse(0, -h, r, r * TILT, 0, Math.PI, 0, true); c.closePath();
      c.fillStyle = side; c.fill();
      c.beginPath(); c.ellipse(0, -h, r, r * TILT, 0, 0, TAU); c.fillStyle = top; c.fill();
    };
    plate(124, 14, '#1A2F47', '#0A1422');
    /* 체력 링 */
    c.lineWidth = 8; c.strokeStyle = '#0A1422';
    c.beginPath(); c.ellipse(0, -14, 111, 111 * TILT, 0, 0, TAU); c.stroke();
    c.strokeStyle = tint;
    if (hpRatio > 0) { c.beginPath(); c.ellipse(0, -14, 111, 111 * TILT, 0, -Math.PI / 2, -Math.PI / 2 + TAU * hpRatio); c.stroke(); }
    c.translate(0, -14);
    plate(92, 16, '#24425F', '#0D1B2C');
    c.save();
    c.translate(0, -16); c.scale(1, TILT); c.rotate(t * 0.25);
    c.strokeStyle = '#FFB44A'; c.lineWidth = 5;
    for (let i = 0; i < 8; i++) { c.beginPath(); c.arc(0, 0, 80, (i * TAU) / 8, (i * TAU) / 8 + 0.42); c.stroke(); }
    c.restore();
    c.translate(0, -16);

    /* 육각 서버 타워 */
    const R = 58, H = 96, v = [];
    for (let i = 0; i < 6; i++) v.push([Math.cos((i * Math.PI) / 3) * R, Math.sin((i * Math.PI) / 3) * R * TILT]);
    [[0, 1, '#16304A'], [1, 2, '#1F4362'], [2, 3, '#122840']].forEach(([a, b, fill], f) => {
      const A = v[a], B = v[b];
      c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.lineTo(B[0], B[1] - H); c.lineTo(A[0], A[1] - H); c.closePath();
      c.fillStyle = fill; c.fill(); c.strokeStyle = '#08111D'; c.lineWidth = 2; c.stroke();
      for (let s = 0; s < 6; s++) {
        const y = -10 - s * 14.5, p = (k) => [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k + y];
        c.strokeStyle = '#060D16'; c.lineWidth = 8; c.beginPath(); c.moveTo(...p(0.1)); c.lineTo(...p(0.9)); c.stroke();
        const lit = 0.3 + 0.3 * (1 + Math.sin(t * 1.6 + s * 1.9 + f * 2.4));
        c.strokeStyle = tint; c.lineWidth = 3.4; c.beginPath(); c.moveTo(...p(0.16)); c.lineTo(...p(0.16 + 0.62 * lit)); c.stroke();
        if (hpRatio > 0 && (s + f) % 3 === 0) { c.fillStyle = '#FFAA32'; const d = p(0.84); c.fillRect(d[0] - 2, d[1] - 2, 4, 4); }
      }
    });
    c.beginPath(); v.forEach((p) => c.lineTo(p[0], p[1] - H)); c.closePath();
    c.fillStyle = '#34658A'; c.fill(); c.strokeStyle = tint; c.lineWidth = 3.5; c.stroke();
    c.beginPath(); v.forEach((p) => c.lineTo(p[0] * 0.56, p[1] * 0.56 - H)); c.closePath();
    c.fillStyle = hpRatio > 0 ? tint : '#26374B'; c.fill();

    /* 상단 홀로그램 */
    if (hpRatio > 0) {
      const g = c.createLinearGradient(0, -H, 0, -H - 95);
      g.addColorStop(0, tint + '88'); g.addColorStop(1, tint + '00');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(-30, -H); c.lineTo(30, -H); c.lineTo(48, -H - 95); c.lineTo(-48, -H - 95); c.closePath(); c.fill();
      c.save(); c.translate(0, -H - 44); c.scale(Math.cos(t * 0.8) * 0.3 + 0.7, 1);
      hex(c, 19, Math.PI / 6); c.strokeStyle = '#E8FAFF'; c.lineWidth = 3; c.stroke();
      hex(c, 9, Math.PI / 6); c.fillStyle = '#E8FAFF'; c.fill(); c.restore();
    }
    c.restore();

    if (shield > 0) {
      c.save(); c.translate(CORE.x, CORE.y - 10);
      const rx = 138, ry = 124, g = c.createRadialGradient(0, 0, 40, 0, 0, rx);
      g.addColorStop(0, 'rgba(101,222,250,.04)'); g.addColorStop(0.8, 'rgba(101,222,250,.20)'); g.addColorStop(1, 'rgba(101,222,250,.46)');
      c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, TAU); c.fillStyle = g; c.fill();
      c.save(); c.clip(); c.strokeStyle = 'rgba(190,243,255,.34)'; c.lineWidth = 1.6;
      for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) {
        c.save(); c.translate(x * 41.5 + (y % 2 ? 20.7 : 0), y * 36); hex(c, 24, Math.PI / 6); c.stroke(); c.restore();
      }
      c.restore();
      c.strokeStyle = '#BFF3FF'; c.lineWidth = 6;
      c.beginPath(); c.ellipse(0, 0, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + TAU * shield); c.stroke();
      c.restore();
    }
  }

  function drawTrail(c, p, slowed) {
    const len = C.packets[p.type].threat ? 0.15 : 0.1, n = 7;
    c.strokeStyle = slowed ? col.holo : C.packets[p.type].color;
    c.lineCap = 'butt';
    for (let i = 0; i < n; i++) {
      const a = p.progress - (len * (i + 1)) / n, b = p.progress - (len * i) / n;
      if (b <= 0) break;
      const A = ZB.packets.pointAt(p.lane, a), B = ZB.packets.pointAt(p.lane, b);
      c.globalAlpha = 0.5 * (1 - i / n); c.lineWidth = 15 * (1 - i / n);
      c.beginPath(); c.moveTo(A.x, A.y); c.lineTo(B.x, B.y); c.stroke();
    }
    c.globalAlpha = 1;
  }
  function brackets(c, x, y, r, color, lw) {
    c.strokeStyle = color; c.lineWidth = lw;
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sy]) => {
      c.beginPath(); c.moveTo(x + sx * r, y + sy * r * 0.5); c.lineTo(x + sx * r, y + sy * r); c.lineTo(x + sx * r * 0.5, y + sy * r); c.stroke();
    });
  }

  function drawPackets(c, s, pointer) {
    const list = ZB.packets.drawOrder(s.packets);
    const slowed = s.skills.activeLeft('scan', s.elapsed) > 0;
    list.forEach((p) => drawTrail(c, p, slowed));
    list.forEach((p) => {
      const sp = sprites[p.type];
      const grow = ZB.effects.reduced ? 1 : Math.min(1, 0.75 + p.age / 600);
      const size = sp.size * grow;
      c.drawImage(sp.cv, p.x - size / 2, p.y - size / 2, size, size);
      if (p.type === 'ddos') {
        /* 우선 차단 대상 표시 */
        const r = C.packets.ddos.radius + 12;
        c.save(); c.translate(p.x, p.y); if (!ZB.effects.reduced) c.rotate(p.age / 420);
        c.strokeStyle = '#FFD08A'; c.lineWidth = 4;
        c.beginPath(); c.arc(0, 0, r, 0, 1); c.stroke(); c.beginPath(); c.arc(0, 0, r, Math.PI, Math.PI + 1); c.stroke();
        c.restore();
      }
      if (slowed) { c.globalAlpha = 0.8; c.strokeStyle = col.holo; c.lineWidth = 2; c.beginPath(); c.arc(p.x, p.y, 45, 0, TAU); c.stroke(); c.globalAlpha = 1; }
      if (s.highlight && s.highlight.includes(p.id)) brackets(c, p.x, p.y, 58, '#FFFFFF', 5);
    });
    const hover = pointer && ZB.packets.hitTest(s.packets, pointer.x, pointer.y);
    if (hover) brackets(c, hover.x, hover.y, 50, col.text, 3);
    const sel = s.packets.find((p) => p.id === s.selectedId);
    if (sel) {
      brackets(c, sel.x, sel.y, 54, '#FFFFFF', 6);
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.moveTo(sel.x - 10, sel.y - 78); c.lineTo(sel.x + 10, sel.y - 78); c.lineTo(sel.x, sel.y - 64); c.fill();
    }
  }

  function drawLaneFlow(c, t) {
    c.save(); c.strokeStyle = 'rgba(101,222,250,.34)'; c.lineWidth = 3; c.setLineDash([10, 62]); c.lineDashOffset = -t * 46;
    ZB.packets.lanes.forEach((ln) => { c.beginPath(); c.moveTo(...ln.gate); c.quadraticCurveTo(...ln.ctrl, ...ln.end); c.stroke(); });
    c.restore();
  }

  const renderer = {
    view,
    init(el) { canvas = el; ctx = canvas.getContext('2d', { alpha: false }); this.resize(); },
    resize() {
      const w = document.documentElement.clientWidth, h = window.innerHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (w === view.w && h === view.h && dpr === view.dpr) return;
      Object.assign(view, { w, h, dpr });
      view.u = Math.min(w / C.world.w, h / C.world.h);
      view.ox = (w - C.world.w * view.u) / 2;
      view.oy = (h - C.world.h * view.u) / 2;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      document.documentElement.style.fontSize = 100 * view.u + 'px';   // 1rem = 논리 좌표 100
      buildSprites();
      arenaLayer = sceneLayer = null;                                   // 다음 그리기에서 필요한 것만 다시 만든다
    },
    toWorld(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      return { x: (clientX - r.left - view.ox) / view.u, y: (clientY - r.top - view.oy) / view.u };
    },
    toClient(x, y) {
      const r = canvas.getBoundingClientRect();
      return { x: r.left + view.ox + x * view.u, y: r.top + view.oy + y * view.u };
    },
    menu(time) {
      if (!sceneLayer) buildScene();
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(sceneLayer, 0, 0);
      worldTransform(ctx); ZB.scene.drawDynamic(ctx, time);
    },
    arena(s, time, pointer) {
      if (!arenaLayer) buildArena();
      const t = time / 1000, fx = ZB.effects;
      const k = view.u * view.dpr, sx = (Math.random() - 0.5) * fx.shake, sy = (Math.random() - 0.5) * fx.shake;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (fx.shake) { ctx.fillStyle = '#050910'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
      ctx.drawImage(arenaLayer, sx * k, sy * k);
      worldTransform(ctx);
      ctx.translate(sx, sy);
      drawLaneFlow(ctx, t);
      fx.draw(ctx, 'floor');
      const hp = s ? s.hp / C.game.maxHp : 1;
      const shield = s ? s.skills.activeLeft('firewall', s.elapsed) / C.skills.firewall.duration : 0;
      drawCore(ctx, hp, t, shield);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `700 19px ${fx.FONT}`;
      ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(6,11,19,.9)'; ctx.fillStyle = col.text;
      ctx.strokeText('CORE SERVER', CORE.x, CORE.y + 136); ctx.fillText('CORE SERVER', CORE.x, CORE.y + 136);
      if (s) drawPackets(ctx, s, pointer);
      fx.draw(ctx, 'top');
    },
    packetShape, drawCore
  };
  ZB.renderer = renderer;
})();
