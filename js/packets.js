/* 패킷 이동 경로, 시드 기반 생성 일정, 클릭 판정 */
(function () {
  'use strict';
  const ZB = window.ZB;
  const C = ZB.config;

  /* mulberry32: 생성 일정 전용 난수. 효과 렌더링의 Math.random과 완전히 분리된다. */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* 관문에서 서버 가장자리까지 완만한 곡선. 길이 기준으로 균등하게 이동하도록 표본화한다. */
  const SAMPLES = 48;
  const lanes = C.world.gates.map(([gx, gy], i) => {
    const { x: cx, y: cy, rx, ry } = C.world.core;
    const ang = Math.atan2((gy - cy) / ry, (gx - cx) / rx);
    const ex = cx + Math.cos(ang) * rx, ey = cy + Math.sin(ang) * ry;
    const dx = ex - gx, dy = ey - gy, len = Math.hypot(dx, dy);
    const bend = (i % 2 ? 1 : -1) * len * 0.07;
    const qx = (gx + ex) / 2 - (dy / len) * bend, qy = (gy + ey) / 2 + (dx / len) * bend;
    const pts = [];
    for (let k = 0; k <= SAMPLES; k++) {
      const t = k / SAMPLES, m = 1 - t;
      pts.push([m * m * gx + 2 * m * t * qx + t * t * ex, m * m * gy + 2 * m * t * qy + t * t * ey]);
    }
    const acc = [0];
    for (let k = 1; k < pts.length; k++) {
      acc.push(acc[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    }
    return { index: i, gate: [gx, gy], ctrl: [qx, qy], end: [ex, ey], pts, acc, length: acc[SAMPLES] };
  });

  function pointAt(laneIndex, progress) {
    const lane = lanes[laneIndex];
    const target = Math.max(0, Math.min(1, progress)) * lane.length;
    let lo = 0, hi = SAMPLES;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (lane.acc[mid] <= target) lo = mid; else hi = mid;
    }
    const f = (target - lane.acc[lo]) / (lane.acc[hi] - lane.acc[lo] || 1);
    const a = lane.pts[lo], b = lane.pts[hi];
    return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f };
  }

  /* 한 판의 생성 시각, 종류, 경로를 시작 전에 전부 확정한다. 플레이어 행동의 영향을 받지 않는다. */
  function buildSchedule(seed) {
    const rand = rng(seed);
    const list = [];
    const recent = [];
    let t = C.spawn.firstDelay;
    let bag = [], bagWave = null;
    while (t < C.game.duration) {
      const wave = waveAt(t);
      if (wave !== bagWave || !bag.length) {
        bagWave = wave;
        bag = [];
        Object.entries(wave.mix).forEach(([type, n]) => { for (let i = 0; i < n; i++) bag.push(type); });
        for (let i = bag.length - 1; i > 0; i--) {
          const j = Math.floor(rand() * (i + 1));
          [bag[i], bag[j]] = [bag[j], bag[i]];
        }
      }
      const free = lanes.map((l) => l.index).filter((i) => !recent.includes(i));
      const lane = free[Math.floor(rand() * free.length)];
      recent.push(lane);
      if (recent.length > C.spawn.recentLanes) recent.shift();
      list.push({ t, type: bag.pop(), lane });
      t += wave.interval * (1 + (rand() * 2 - 1) * C.spawn.jitter);
    }
    return list;
  }

  function waveAt(t) {
    return C.waves.find((w) => t >= w.start && t < w.end) || C.waves[C.waves.length - 1];
  }

  /* 표시 순서: 정상 → 악성 → DDoS, 같은 종류는 나중에 생긴 것이 위. 클릭 판정은 이 역순이다. */
  const LAYER = { normal: 0, malware: 1, ddos: 2 };
  function drawOrder(packets) {
    return packets.slice().sort((a, b) => LAYER[a.type] - LAYER[b.type] || a.id - b.id);
  }

  /* 눈에 보이는 도형을 직접 누른 경우를 먼저 보고, 그다음 위협의 여유 판정을 적용한다. */
  function hitTest(packets, x, y) {
    const top = drawOrder(packets).reverse();
    const within = (p, r) => Math.hypot(p.x - x, p.y - y) <= r;
    return top.find((p) => within(p, C.packets[p.type].radius)) ||
      top.find((p) => within(p, C.packets[p.type].hitRadius)) || null;
  }

  ZB.packets = { rng, lanes, pointAt, buildSchedule, waveAt, drawOrder, hitTest };
})();
