/* Web Audio 합성 효과음. 음원 파일을 쓰지 않는다. 이벤트 하나에 play 한 번. */
(function () {
  'use strict';
  const ZB = window.ZB;

  /* [파형, 시작 주파수, 끝 주파수, 지연, 길이, 음량] 또는 noise: [지연, 길이, 음량, 필터 주파수] */
  const SOUNDS = {
    ui: { tones: [['triangle', 620, 880, 0, 0.06, 0.25]] },
    block: { tones: [['square', 720, 180, 0, 0.09, 0.16], ['triangle', 1240, 620, 0, 0.07, 0.3]], noise: [0, 0.05, 0.22, 3200] },
    ddos: { tones: [['sawtooth', 380, 60, 0, 0.22, 0.26], ['triangle', 1500, 400, 0, 0.12, 0.3]], noise: [0, 0.18, 0.4, 1600] },
    pass: { tones: [['sine', 660, 990, 0, 0.12, 0.2]] },
    mistake: { tones: [['square', 220, 200, 0, 0.1, 0.2], ['square', 165, 150, 0.12, 0.16, 0.2]] },
    damage: { tones: [['sawtooth', 130, 42, 0, 0.32, 0.42]], noise: [0, 0.22, 0.45, 700] },
    shielded: { tones: [['sine', 980, 520, 0, 0.18, 0.3]], noise: [0, 0.06, 0.15, 4200] },
    scan: { tones: [['sine', 300, 1300, 0, 0.5, 0.28], ['triangle', 600, 2600, 0.04, 0.42, 0.1]] },
    firewall: { tones: [['triangle', 180, 420, 0, 0.35, 0.34], ['sine', 840, 840, 0.1, 0.3, 0.14]] },
    emp: { tones: [['sawtooth', 70, 900, 0, 0.24, 0.28], ['sine', 900, 34, 0.22, 0.85, 0.6]], noise: [0.2, 0.7, 0.5, 1100] },
    ultReady: { tones: [['triangle', 523, 523, 0, 0.12, 0.3], ['triangle', 784, 784, 0.11, 0.12, 0.3], ['triangle', 1047, 1047, 0.22, 0.28, 0.32]] },
    combo: { tones: [['triangle', 880, 880, 0, 0.07, 0.22], ['triangle', 1320, 1320, 0.07, 0.12, 0.22]] },
    wave: { tones: [['square', 330, 330, 0, 0.14, 0.15], ['square', 330, 330, 0.2, 0.14, 0.15], ['sawtooth', 110, 165, 0, 0.45, 0.16]] },
    tick: { tones: [['triangle', 520, 520, 0, 0.1, 0.35]] },
    go: { tones: [['triangle', 780, 1040, 0, 0.35, 0.4], ['square', 390, 520, 0, 0.3, 0.1]] },
    victory: { tones: [['triangle', 523, 523, 0, 0.2, 0.34], ['triangle', 659, 659, 0.15, 0.2, 0.34], ['triangle', 784, 784, 0.3, 0.2, 0.34], ['triangle', 1047, 1047, 0.45, 0.8, 0.38], ['sine', 262, 262, 0.45, 0.9, 0.3]] },
    defeat: { tones: [['sawtooth', 330, 311, 0, 0.3, 0.2], ['sawtooth', 247, 233, 0.28, 0.3, 0.2], ['sawtooth', 165, 78, 0.56, 1.0, 0.28]] }
  };

  const audio = {
    ctx: null, master: null, muted: false, volume: 0.5, played: {},

    /* 최초 사용자 조작 뒤에만 호출된다 */
    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try { this.ctx = new AC(); } catch (e) { return; }
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
        this.apply();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    },
    /* 재생 중인 소리도 같은 master를 지나므로 즉시 0이 된다 */
    apply() {
      if (!this.master) return;
      const g = this.master.gain;
      g.cancelScheduledValues(0);
      g.value = this.muted ? 0 : this.volume;
    },
    set({ muted, volume }) {
      if (muted !== undefined) this.muted = muted;
      if (volume !== undefined) this.volume = volume;
      this.apply();
    },
    play(name) {
      if (this.muted) return;
      this.played[name] = (this.played[name] || 0) + 1;
      if (!this.ctx || this.ctx.state !== 'running') return;
      const def = SOUNDS[name], t0 = this.ctx.currentTime;
      const envelope = (at, len, vol) => {
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(vol, at + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, at + len);
        g.connect(this.master);
        return g;
      };
      const start = (node, out, at, len) => {
        node.start(at);
        node.stop(at + len + 0.02);
        node.onended = () => { node.disconnect(); out.disconnect(); };
      };
      def.tones.forEach(([type, f0, f1, delay, len, vol]) => {
        const o = this.ctx.createOscillator(), g = envelope(t0 + delay, len, vol);
        o.type = type;
        o.frequency.setValueAtTime(f0, t0 + delay);
        o.frequency.exponentialRampToValueAtTime(f1, t0 + delay + len);
        o.connect(g);
        start(o, g, t0 + delay, len);
      });
      if (def.noise) {
        const [delay, len, vol, freq] = def.noise;
        if (!this.noise) {
          this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
          const d = this.noise.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        const n = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = envelope(t0 + delay, len, vol);
        n.buffer = this.noise;
        f.type = 'lowpass';
        f.frequency.value = freq;
        n.connect(f);
        f.connect(g);
        start(n, g, t0 + delay, len);
      }
    }
  };

  /* 어떤 이벤트에서 어떤 소리가 나는지 선언한 표. 여기에 없는 이벤트는 소리가 없다. */
  audio.bind = function (bus) {
    const map = {
      block: (e) => (e.packet.type === 'ddos' ? 'ddos' : 'block'),
      pass: () => 'pass', mistake: () => 'mistake', breach: () => 'damage', shielded: () => 'shielded',
      skill: (e) => e.id, ultReady: () => 'ultReady', combo: () => 'combo', wave: () => 'wave',
      tick: (e) => (e.go ? 'go' : 'tick'), end: (e) => (e.result.success ? 'victory' : 'defeat'), ui: () => 'ui'
    };
    Object.entries(map).forEach(([type, pick]) => bus.on(type, (e) => audio.play(pick(e))));
  };
  ZB.audio = audio;
})();
