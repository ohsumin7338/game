/* 타이틀 배경: 원형 보안관제센터를 간단한 3D 투영으로 그린다. 정지 레이어는 한 번만 그려 캐시한다. */
(function () {
  'use strict';
  const ZB = window.ZB;
  const PITCH = 0.17, COS = Math.cos(PITCH), SIN = Math.sin(PITCH), FOCAL = 900;
  const CAM = { y: 6.2, z: -17 }, MID = { x: 1080, y: 400 };
  const TAU = Math.PI * 2;

  function proj(x, y, z) {
    const Y = y - CAM.y, Z = z - CAM.z;
    const d = Math.max(0.6, Z * COS - Y * SIN);
    return [MID.x + (FOCAL * x) / d, MID.y - (FOCAL * (Y * COS + Z * SIN)) / d, d];
  }
  const polar = (r, a, y) => proj(r * Math.sin(a), y, r * Math.cos(a)); // a=0이 정면 안쪽
  function poly(c, pts) {
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.closePath();
  }
  function ringPath(c, r, y, a0, a1) {
    c.beginPath();
    const n = 90;
    for (let i = 0; i <= n; i++) {
      const p = polar(r, a0 + ((a1 - a0) * i) / n, y);
      i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]);
    }
  }

  /* 대륙을 타원 묶음으로 근사한 점 지도 (경도, 위도, 폭, 높이) */
  const LAND = [[-100, 48, 32, 18], [-92, 32, 16, 12], [-60, -10, 16, 16], [-64, -34, 8, 16], [-42, 72, 13, 9], [15, 50, 22, 12],
    [20, 8, 18, 24], [24, -20, 11, 14], [60, 55, 38, 15], [100, 50, 38, 18], [78, 22, 9, 13], [108, 28, 16, 14], [112, 0, 16, 5], [134, -25, 17, 10]];
  const isLand = (lon, lat) => LAND.some(([x, y, w, h]) => ((lon - x) / w) ** 2 + ((lat - y) / h) ** 2 < 1);

  function drawStatic(c, left, top, right, bottom) {
    const rand = ZB.packets.rng(77);
    const w = right - left, h = bottom - top;
    c.fillStyle = '#070C15';
    c.fillRect(left, top, w, h);

    /* 천장 */
    let g = c.createLinearGradient(0, top, 0, 330);
    g.addColorStop(0, '#0B1422');
    g.addColorStop(1, '#101F33');
    c.fillStyle = g;
    c.fillRect(left, top, w, 420 - top);
    c.strokeStyle = 'rgba(120,160,200,.10)';
    c.lineWidth = 1.5;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * TAU, p = polar(3, a, 11), q = polar(19, a, 10);
      c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke();
    }

    /* 바닥 */
    const mid = proj(0, 0, 0);
    g = c.createRadialGradient(mid[0], mid[1], 20, mid[0], mid[1], 1000);
    g.addColorStop(0, '#1D3A52');
    g.addColorStop(0.25, '#10233A');
    g.addColorStop(0.7, '#0A1422');
    g.addColorStop(1, '#070D17');
    ringPath(c, 19, 0, -Math.PI * 0.62, Math.PI * 0.62);
    c.lineTo(right + 900, bottom + 900);
    c.lineTo(left - 900, bottom + 900);
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = 'rgba(140,190,230,.07)';
    [4, 6.4, 9.2, 12.4, 16].forEach((r) => { ringPath(c, r, 0, -Math.PI, Math.PI); c.stroke(); });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU + 0.06, p = polar(3.2, a, 0), q = polar(16, a, 0);
      c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke();
    }

    /* 곡면 스크린 벽 */
    const SEG = 0.2, WALL = 19;
    for (let i = -11; i < 11; i++) {
      const a0 = i * SEG + 0.008, a1 = (i + 1) * SEG - 0.008;
      const at = (u, v) => polar(WALL, a0 + (a1 - a0) * u, 1.9 + v * 6.7);
      const warm = i === -5 || i === 4;
      const face = [at(0, 0), at(0, 1), at(1, 1), at(1, 0)];
      poly(c, face);
      g = c.createLinearGradient(0, face[1][1], 0, face[0][1]);
      g.addColorStop(0, '#143350');
      g.addColorStop(0.55, '#0E2740');
      g.addColorStop(1, '#0B1B2D');
      c.fillStyle = g;
      c.fill();
      c.strokeStyle = 'rgba(101,222,250,.34)';
      c.lineWidth = 1.4;
      c.stroke();
      const dot = (u, v, r, col) => { const p = at(u, v); c.fillStyle = col; c.beginPath(); c.arc(p[0], p[1], (r * 24) / p[2], 0, TAU); c.fill(); };
      const line = (pts, col, lw) => {
        c.strokeStyle = col; c.lineWidth = lw; c.beginPath();
        pts.forEach(([u, v], k) => { const p = at(u, v); k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); });
        c.stroke();
      };
      line([[0.06, 0.94], [0.4, 0.94]], warm ? '#FFAA32' : '#65DEFA', 3);
      if (i >= -2 && i <= 3) {
        /* 여섯 패널에 걸친 세계 지도 */
        for (let gx = 0; gx < 22; gx++) for (let gy = 0; gy < 26; gy++) {
          const u = (gx + 0.5) / 22, v = 0.1 + (gy / 26) * 0.76;
          const lon = -150 + ((i + 2 + u) / 6) * 310, lat = -48 + (gy / 26) * 130;
          if (isLand(lon, lat)) dot(u, v, 1.5, rand() < 0.04 ? '#FFAA32' : `rgba(101,222,250,${0.3 + rand() * 0.5})`);
        }
      } else if (Math.abs(i) % 3 === 0) {
        const pts = Array.from({ length: 11 }, () => [0.1 + rand() * 0.8, 0.14 + rand() * 0.68]);
        pts.forEach((p, k) => line([p, pts[(k * 3 + 1) % pts.length]], 'rgba(101,222,250,.32)', 1));
        pts.forEach((p, k) => dot(p[0], p[1], k % 5 === 0 ? 6 : 3.4, k % 5 === 0 ? '#FFAA32' : '#65DEFA'));
      } else if (Math.abs(i) % 3 === 1) {
        for (let r = 0; r < 17; r++) {
          const v = 0.84 - r * 0.045;
          let u = 0.08;
          while (u < 0.86) {
            const l = 0.04 + rand() * 0.16;
            line([[u, v], [Math.min(0.92, u + l), v]], rand() < 0.12 ? 'rgba(255,170,50,.85)' : `rgba(125,205,240,${0.25 + rand() * 0.4})`, 2);
            u += l + 0.04;
          }
        }
      } else {
        for (let b = 0; b < 12; b++) {
          const u = 0.1 + b * 0.068, v = 0.18 + rand() * 0.26;
          line([[u, 0.12], [u, v]], b % 4 === 2 ? '#FFAA32' : 'rgba(55,201,244,.75)', 4);
        }
        line(Array.from({ length: 24 }, (_, k) => [0.08 + k * 0.036, 0.62 + Math.sin(k * 0.8) * 0.07 + rand() * 0.07]), '#65DEFA', 1.8);
      }
    }
    /* 벽 아래 조명 띠 */
    c.save();
    c.filter = 'blur(7px)';
    ringPath(c, 18.8, 1.1, -2.2, 2.2);
    c.strokeStyle = 'rgba(255,160,50,.55)'; c.lineWidth = 9; c.stroke();
    c.restore();
    ringPath(c, 18.8, 1.1, -2.2, 2.2);
    c.strokeStyle = '#FFC46E'; c.lineWidth = 2; c.stroke();

    /* 천장 조명 링 */
    [[7.4, '#FFAA32', 6], [5.4, '#65DEFA', 4], [3, '#CFF5FF', 6]].forEach(([r, col, lw]) => {
      c.save();
      c.filter = 'blur(10px)'; c.globalAlpha = 0.75;
      ringPath(c, r, 10.2, 0, TAU); c.strokeStyle = col; c.lineWidth = lw * 2.4; c.stroke();
      c.restore();
      ringPath(c, r, 10.2, 0, TAU); c.strokeStyle = col; c.lineWidth = lw * 0.6; c.stroke();
    });

    /* 콘솔 링: 먼 것부터 */
    const desks = [];
    [[4.7, 0.95, 1.0, 40, 0.0], [7.6, 1.1, 1.25, 46, 0.30], [11.2, 1.2, 1.5, 56, 0.42]].forEach(([r, height, depth, n, open]) => {
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * TAU;
        if (Math.abs(Math.PI - a) < open) continue;           // 카메라 쪽 통로
        if (open && Math.abs(Math.sin(a)) < 0.13 && Math.cos(a) > 0) continue;
        const half = Math.PI / n - 0.012;
        desks.push({ r, height, depth, a0: a - half, a1: a + half, d: polar(r, a, 0)[2] });
      }
    });
    desks.sort((a, b) => b.d - a.d);
    c.save();
    c.filter = 'blur(12px)';
    desks.forEach((k) => {
      const near = Math.cos((k.a0 + k.a1) / 2) < 0 ? k.r + k.depth + 0.5 : k.r - 0.5;
      const p = polar(near, k.a0, 0), q = polar(near, k.a1, 0);
      c.strokeStyle = 'rgba(255,150,40,.34)'; c.lineWidth = 300 / k.d;
      c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke();
    });
    c.restore();
    desks.forEach((k) => {
      const far = Math.cos((k.a0 + k.a1) / 2) > 0;
      const face = far ? k.r : k.r + k.depth;
      const q = (r, u, y) => polar(r, k.a0 + (k.a1 - k.a0) * u, y);
      poly(c, [q(face, 0, 0), q(face, 1, 0), q(face, 1, k.height), q(face, 0, k.height)]);
      c.fillStyle = '#0B1523'; c.fill();
      poly(c, [q(k.r, 0, k.height), q(k.r, 1, k.height), q(k.r + k.depth, 1, k.height), q(k.r + k.depth, 0, k.height)]);
      c.fillStyle = '#1B2F45'; c.fill();
      for (let s = 0; s < 3; s++) {
        const u0 = 0.07 + s * 0.31, u1 = u0 + 0.25, r0 = k.r + k.depth * 0.18, r1 = k.r + k.depth * 0.82;
        poly(c, [q(r0, u0, k.height), q(r0, u1, k.height), q(r1, u1, k.height), q(r1, u0, k.height)]);
        c.fillStyle = rand() < 0.26 ? `rgba(255,170,50,${0.45 + rand() * 0.45})` : `rgba(90,200,240,${0.22 + rand() * 0.55})`;
        c.fill();
      }
      const l0 = q(face, 0.1, k.height * 0.3), l1 = q(face, 0.9, k.height * 0.3);
      c.strokeStyle = '#FFB44A'; c.lineWidth = Math.max(1, 62 / k.d);
      c.beginPath(); c.moveTo(l0[0], l0[1]); c.lineTo(l1[0], l1[1]); c.stroke();
    });

    /* 중앙 홀로그램 받침 */
    [[2.5, 0.25, '#16293E'], [2, 0.55, '#1E3A55'], [1.5, 0.85, '#2A5876']].forEach(([r, y, col]) => {
      ringPath(c, r, 0, 0, TAU); c.fillStyle = '#0A1320'; c.fill();
      ringPath(c, r, y, 0, TAU); c.fillStyle = col; c.fill();
      c.strokeStyle = y > 0.8 ? '#CFF5FF' : '#FFB44A'; c.lineWidth = 2; c.stroke();
    });

    /* 메뉴 글자가 놓이는 왼쪽과 아래를 어둡게 */
    g = c.createLinearGradient(left, 0, 1000, 0);
    g.addColorStop(0, 'rgba(8,13,22,.97)');
    g.addColorStop(0.5, 'rgba(8,13,22,.86)');
    g.addColorStop(1, 'rgba(8,13,22,0)');
    c.fillStyle = g;
    c.fillRect(left, top, 1000 - left, h);
    g = c.createLinearGradient(0, 690, 0, bottom);
    g.addColorStop(0, 'rgba(8,13,22,0)');
    g.addColorStop(0.75, 'rgba(8,13,22,.9)');
    c.fillStyle = g;
    c.fillRect(left, 690, w, bottom - 690);
  }

  const rnd = ZB.packets.rng(5);
  const nodes = Array.from({ length: 34 }, (_, i) => ({ r: 0.5 + rnd() * 1.9, a: rnd() * TAU, y: 1.6 + rnd() * 7.4, s: 0.12 + rnd() * 0.22, hot: i % 8 === 0 }));
  const drops = Array.from({ length: 46 }, () => ({ r: 0.2 + rnd() * 1.5, a: rnd() * TAU, o: rnd(), v: 0.05 + rnd() * 0.12, l: 0.4 + rnd() * 1.3 }));

  function drawDynamic(c, time) {
    const t = time / 1000;
    c.save();
    c.globalCompositeOperation = 'lighter';
    const top = proj(0, 10.2, 0), base = proj(0, 0.85, 0);
    const halfW = 100;
    let g = c.createLinearGradient(base[0] - halfW, 0, base[0] + halfW, 0);
    g.addColorStop(0, 'rgba(55,201,244,0)');
    g.addColorStop(0.5, 'rgba(101,222,250,.30)');
    g.addColorStop(1, 'rgba(55,201,244,0)');
    c.fillStyle = g;
    c.fillRect(base[0] - halfW, top[1], halfW * 2, base[1] - top[1]);
    g = c.createRadialGradient(base[0], base[1], 0, base[0], base[1], 190);
    g.addColorStop(0, 'rgba(160,235,255,.55)');
    g.addColorStop(1, 'rgba(55,201,244,0)');
    c.fillStyle = g;
    c.fillRect(base[0] - 190, base[1] - 190, 380, 380);

    drops.forEach((d) => {
      const y = 10 - ((d.o + t * d.v) % 1) * 9, p = polar(d.r, d.a, y), q = polar(d.r, d.a, Math.min(10.2, y + d.l));
      c.strokeStyle = 'rgba(150,235,255,.45)'; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke();
    });
    const pts = nodes.map((n) => polar(n.r, n.a + t * n.s, n.y + Math.sin(t * 0.7 + n.a) * 0.15));
    c.lineWidth = 1.3;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
      if (d < 92) {
        c.strokeStyle = `rgba(101,222,250,${0.5 * (1 - d / 92)})`;
        c.beginPath(); c.moveTo(pts[i][0], pts[i][1]); c.lineTo(pts[j][0], pts[j][1]); c.stroke();
      }
    }
    pts.forEach((p, i) => {
      const hot = nodes[i].hot, r = hot ? 8 : 4.6;
      c.fillStyle = hot ? '#FFAA32' : '#8FE8FF';
      c.beginPath();
      for (let k = 0; k < 6; k++) c.lineTo(p[0] + Math.cos((k * Math.PI) / 3 + 0.52) * r, p[1] + Math.sin((k * Math.PI) / 3 + 0.52) * r);
      c.closePath(); c.fill();
    });
    c.restore();
  }
  ZB.scene = { drawStatic, drawDynamic };
})();
