/* ZERO BREACH — 모든 게임 규칙과 수치의 단일 출처.
   룰북, 튜토리얼, HUD, 결과 계산이 전부 이 값을 읽는다. 밸런스를 바꿀 때는 이 파일만 고친다. */
(function () {
  'use strict';
  const ZB = (window.ZB = window.ZB || {});

  function deepFreeze(o) {
    Object.values(o).forEach((v) => v && typeof v === 'object' && deepFreeze(v));
    return Object.freeze(o);
  }

  const config = deepFreeze({
    version: '1.3.0',          // 화면에 표시되는 게임 버전
    configVersion: 'S01-r2',   // 규칙 수치를 바꾸면 함께 올린다 (실험 기록에 저장됨)

    game: {
      duration: 120000,        // 전투 시간(ms)
      maxHp: 100,
      minScore: 0,
      step: 1000 / 120,        // 고정 시뮬레이션 간격(ms)
      maxFrame: 100,           // 한 프레임에 반영하는 최대 경과 시간(ms)
      countdownFrom: 3,
      countdownStep: 800,      // 3, 2, 1 각각의 표시 시간(ms)
      startLabelTime: 800      // MISSION START 표시 시간(ms)
    },

    /* travel: 배율 1.0에서 서버까지 걸리는 시간(ms) / radius: 논리 좌표 반지름 */
    packets: {
      normal: {
        code: 'NORMAL PACKET', name: '정상 패킷', colorName: '파란색', shapeName: '육각형', symbolName: '체크 표시',
        color: '#37C9F4', threat: false, travel: 5000, radius: 30, hitRadius: 30,
        passScore: 20, blockScore: -50, blockDamage: 5, breachDamage: 0, charge: 0
      },
      malware: {
        code: 'MALWARE', name: '일반 악성 패킷', colorName: '빨간색', shapeName: '삼각형', symbolName: '느낌표',
        color: '#FF475D', threat: true, travel: 4000, radius: 32, hitRadius: 44,
        passScore: 0, blockScore: 100, blockDamage: 0, breachDamage: 10, charge: 10
      },
      ddos: {
        code: 'DDoS', name: '특수 공격 패킷', colorName: '주황색', shapeName: '마름모', symbolName: '번개',
        color: '#FFAA32', threat: true, travel: 2800, radius: 36, hitRadius: 48,
        passScore: 0, blockScore: 200, blockDamage: 0, breachDamage: 20, charge: 20
      }
    },

    /* mix: 패킷 20개 묶음 안의 개수. 비율 = 개수 / 20 */
    waves: [
      { id: 1, title: 'INITIAL CONTACT', name: '첫 접촉', start: 0, end: 30000, interval: 1100,
        mix: { normal: 11, malware: 9, ddos: 0 }, alert: '빨간색 삼각형을 클릭하세요' },
      { id: 2, title: 'THREAT ESCALATION', name: '위협 고조', start: 30000, end: 70000, interval: 780,
        mix: { normal: 9, malware: 9, ddos: 2 }, alert: '주황색 DDoS 등장. 먼저 차단하세요' },
      { id: 3, title: 'FINAL DEFENSE', name: '최종 방어', start: 70000, end: 120000, interval: 550,
        mix: { normal: 7, malware: 9, ddos: 4 }, alert: '공격이 집중됩니다. 스킬을 아끼지 마세요' }
    ],
    spawn: { firstDelay: 500, jitter: 0.12, recentLanes: 4 },

    skills: {
      scan: { key: 'Q', code: 'KeyQ', title: 'SCAN', name: '전술 스캔', short: '감속',
        duration: 3000, cooldown: 15000, speedFactor: 0.55,
        tip: '여러 위협이 한꺼번에 몰려 클릭이 밀릴 때' },
      firewall: { key: 'E', code: 'KeyE', title: 'FIREWALL', name: '방어막', short: '보호막',
        duration: 5000, cooldown: 20000,
        tip: '막지 못할 위협이 서버 바로 앞까지 왔을 때' },
      emp: { key: 'SPACE', code: 'Space', title: 'EMP OVERDRIVE', name: '궁극기', short: '궁극기',
        maxCharge: 100, tip: 'WAVE 3에서 화면에 위협이 가득 찼을 때' }
    },

    combo: {
      tiers: [{ min: 0, mult: 1 }, { min: 5, mult: 1.5 }, { min: 10, mult: 2 }, { min: 20, mult: 3 }]
    },

    /* 높은 등급부터 평가한다 */
    ranks: [
      { id: 'S', title: 'ELITE DEFENDER', accuracy: 95, hp: 80 },
      { id: 'A', title: 'MASTER ANALYST', accuracy: 85, hp: 60 },
      { id: 'B', title: 'SECURITY OPERATOR', accuracy: 70, hp: 30 },
      { id: 'C', title: 'ROOKIE', accuracy: 0, hp: 0 }
    ],
    failRank: { id: 'F', title: 'BREACH DETECTED' },

    /* 실험에서 바꾸는 유일한 변수. 실험 후 공개판 기본값은 defaultMultiplier 하나만 수정한다. */
    difficulty: {
      defaultMultiplier: 1.3,
      conditions: { A: 1.0, B: 1.3 }
    },
    experiment: { runs: 10, seeds: [1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008, 1009, 1010] },

    storage: { prefix: 'zero-breach', schema: 1, historyLimit: 100, nameMax: 10, rankingSize: 10, defaultVolume: 0.5 },

    /* 1600×900 논리 좌표. 어떤 해상도에서도 같은 좌표로 계산한다. */
    world: {
      w: 1600, h: 900,
      core: { x: 800, y: 446, rx: 122, ry: 100 },
      gates: [
        [75, 190], [60, 320], [60, 450], [60, 580], [75, 700],
        [1525, 190], [1540, 320], [1540, 450], [1540, 580], [1525, 700],
        [320, 168], [560, 168], [1040, 168], [1280, 168],
        [320, 716], [560, 716], [1040, 716], [1280, 716]
      ]
    },

    colors: {
      bg: '#0B111C', arena: '#080F1A', panel: '#23374D', ally: '#37C9F4', holo: '#65DEFA',
      action: '#FFAA32', danger: '#FF475D', success: '#61DFAC', text: '#F4F7FB', sub: '#A8B9CE'
    }
  });

  /* 난이도 배율을 제외한 모든 규칙의 지문. A/B 기록의 고정 조건이 같은지 검증하는 데 쓴다. */
  function fingerprint() {
    const { game, packets, waves, spawn, skills, combo, ranks, world } = config;
    const s = JSON.stringify({ game, packets, waves, spawn, skills, combo, ranks, world });
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  ZB.config = config;
  ZB.configHash = fingerprint();
  ZB.env = Object.freeze(Object.assign({ storagePrefix: config.storage.prefix }, window.ZB_ENV || {}));
})();
