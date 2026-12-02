/* localStorage 저장과 손상 복구. 파싱과 스키마 검증을 나누고, 잘못된 항목만 기본값으로 되돌린다.
   일반 기록(profile)과 난이도 실험(experiment)은 서로 다른 키에 저장해 한쪽 손상이 번지지 않게 한다. */
(function () {
  'use strict';
  const ZB = window.ZB;
  const C = ZB.config;
  const KEYS = {
    profile: ZB.env.storagePrefix + ':profile',
    experiment: ZB.env.storagePrefix + ':experiment'
  };
  const RANK_IDS = C.ranks.map((r) => r.id).concat(C.failRank.id);
  const MULTS = Object.values(C.difficulty.conditions);

  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const num = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
  const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
  const bool = (v) => typeof v === 'boolean';
  const BIG = 1e7;
  /* 제어 문자를 빼고 공백을 정리한 닉네임. 쓸 수 없는 값이면 빈 문자열 */
  const cleanName = (v) => typeof v !== 'string' ? '' :
    Array.from(v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim()).slice(0, C.storage.nameMax).join('').trim();

  const defaults = () => ({
    schema: C.storage.schema,
    bestScore: 0,
    bestRank: null,
    playerName: '',    // 마지막으로 쓴 닉네임. 다음 판의 기록에 자동으로 붙는다
    totals: { plays: 0, wins: 0, accuracySum: 0 },
    history: [],
    settings: { muted: false, volume: C.storage.defaultVolume, reduceMotion: null, multiplier: null },
    tutorialDone: false
  });
  const emptyExperiment = () => ({ schema: C.storage.schema, records: [], aborted: { A: 0, B: 0 } });

  function validRecord(r) {
    return isObj(r) && ['normal', 'experiment'].includes(r.mode) &&
      int(r.score, 0, BIG) && num(r.playTime, 0, C.game.duration) && num(r.hp, 0, C.game.maxHp) &&
      ['passed', 'malwareBlocked', 'ddosBlocked', 'misblocked', 'breached', 'shielded', 'maxCombo'].every((k) => int(r[k], 0, 10000)) &&
      num(r.accuracy, 0, 100) && num(r.multiplier, 0.1, 10) && int(r.seed, 0, 4294967295) &&
      bool(r.success) && RANK_IDS.includes(r.rank) && Object.keys(ZB.rules.FAIL_TEXT).includes(r.failCause) &&
      typeof r.configHash === 'string' && typeof r.configVersion === 'string' &&
      typeof r.at === 'string' && !Number.isNaN(Date.parse(r.at));
  }
  function validExperimentRecord(r) {
    return validRecord(r) && r.mode === 'experiment' && Object.keys(C.difficulty.conditions).includes(r.condition) && int(r.run, 1, C.experiment.runs);
  }

  /* 각 항목을 검증하고, 실패한 항목의 이름을 issues에 남긴다 */
  function checkProfile(raw, issues) {
    const d = defaults();
    if (!isObj(raw)) { issues.push('기록 구조'); return d; }
    const take = (src, dst, key, ok, label) => {
      if (!(key in src)) return;
      if (ok(src[key])) dst[key] = src[key]; else issues.push(label);
    };
    take(raw, d, 'bestScore', (v) => int(v, 0, BIG), '최고 점수');
    take(raw, d, 'bestRank', (v) => v === null || RANK_IDS.includes(v), '최고 등급');
    take(raw, d, 'playerName', (v) => typeof v === 'string' && cleanName(v) === v, '닉네임');
    take(raw, d, 'tutorialDone', bool, '훈련 완료 여부');
    if ('totals' in raw) {
      const t = raw.totals;
      if (isObj(t) && int(t.plays, 0, BIG) && int(t.wins, 0, t.plays) && num(t.accuracySum, 0, t.plays * 100 + 1)) {
        d.totals = { plays: t.plays, wins: t.wins, accuracySum: t.accuracySum };
      } else issues.push('누적 통계');
    }
    if ('history' in raw) {
      if (Array.isArray(raw.history)) {
        d.history = raw.history.filter(validRecord).slice(0, C.storage.historyLimit);
        d.history.forEach((r) => { if ('name' in r) r.name = cleanName(r.name); });
        if (d.history.length < Math.min(raw.history.length, C.storage.historyLimit)) issues.push('플레이 기록 일부');
      } else issues.push('플레이 기록');
    }
    if ('settings' in raw) {
      const s = raw.settings;
      if (isObj(s)) {
        take(s, d.settings, 'muted', bool, '음소거');
        take(s, d.settings, 'volume', (v) => num(v, 0, 1), '볼륨');
        take(s, d.settings, 'reduceMotion', (v) => v === null || bool(v), '움직임 줄이기');
        take(s, d.settings, 'multiplier', (v) => v === null || MULTS.includes(v), '기본 난이도');
      } else issues.push('환경 설정');
    }
    return d;
  }
  function checkExperiment(raw, issues) {
    const d = emptyExperiment();
    if (!isObj(raw) || !Array.isArray(raw.records)) { issues.push('난이도 실험 구조'); return d; }
    const seen = new Set();
    raw.records.forEach((r) => {
      const key = isObj(r) ? r.condition + r.run : '';
      if (validExperimentRecord(r) && !seen.has(key)) { seen.add(key); d.records.push(r); }
      else issues.push('난이도 실험 기록 일부');
    });
    ['A', 'B'].forEach((k) => { if (isObj(raw.aborted) && int(raw.aborted[k], 0, BIG)) d.aborted[k] = raw.aborted[k]; });
    return d;
  }

  const store = {
    persistent: true,
    issues: [],        // 이번 접속에서 복구한 항목
    profile: defaults(),
    experiment: emptyExperiment(),
    onWarn: null,

    read(key) {
      try { return window.localStorage.getItem(key); }
      catch (e) { this.persistent = false; return null; }
    },
    parse(text, issues) {
      if (text === null) return { missing: true };
      if (text.trim() === '') { issues.push('빈 저장값'); return { missing: true }; }
      try { return { value: JSON.parse(text) }; }
      catch (e) { issues.push('읽을 수 없는 저장값'); return { missing: true, broken: true }; }
    },
    load() {
      this.issues = [];
      const one = (name, check, empty) => {
        const issues = [];
        const text = this.read(KEYS[name]);
        const parsed = this.parse(text, issues);
        const value = parsed.missing ? empty() : check(parsed.value, issues);
        if (issues.length && text) {
          /* 원본을 덮어쓰기 전에 한 벌 남긴다 */
          try { window.localStorage.setItem(KEYS[name] + ':damaged', text); } catch (e) { /* 남길 수 없으면 복구만 진행 */ }
        }
        this.issues.push(...issues);
        this[name] = value;
        if (issues.length) this.write(name);
      };
      one('profile', checkProfile, defaults);
      one('experiment', checkExperiment, emptyExperiment);
      this.probe();
    },
    probe() {
      const k = ZB.env.storagePrefix + ':probe';
      try { window.localStorage.setItem(k, '1'); window.localStorage.removeItem(k); this.persistent = true; }
      catch (e) { this.persistent = false; }
    },
    write(name) {
      const put = () => window.localStorage.setItem(KEYS[name], JSON.stringify(this[name]));
      try { put(); this.persistent = true; return true; }
      catch (e) {
        /* 용량 초과면 오래된 일반 기록부터 줄인다. 실험 기록은 줄이지 않는다. */
        if (this.profile.history.length > 10) {
          this.profile.history.length = 10;
          try {
            window.localStorage.setItem(KEYS.profile, JSON.stringify(this.profile));
            put();
            this.persistent = true;
            return true;
          } catch (e2) { /* 아래에서 메모리 저장으로 전환 */ }
        }
        const first = this.persistent;
        this.persistent = false;
        if (first && this.onWarn) this.onWarn();
        return false;
      }
    },

    updateSettings(patch) { Object.assign(this.profile.settings, patch); this.write('profile'); },
    setTutorialDone() { this.profile.tutorialDone = true; this.write('profile'); },
    get multiplier() { return this.profile.settings.multiplier || C.difficulty.defaultMultiplier; },

    /* 지금 규칙으로 플레이한 일반 기록의 점수 순위. 같은 점수는 먼저 세운 기록이 위 */
    ranking() {
      return this.profile.history.filter((r) => r.configHash === ZB.configHash)
        .sort((a, b) => b.score - a.score || Date.parse(a.at) - Date.parse(b.at)).slice(0, C.storage.rankingSize);
    },
    /* at으로 찾은 기록에 닉네임을 붙인다. 다른 탭이 저장소를 바꿔도 엉뚱한 판을 고치지 않는다 */
    setName(at, value) {
      const name = cleanName(value), rec = this.profile.history.find((r) => r.at === at);
      if (rec) rec.name = name;
      this.profile.playerName = name;
      this.write('profile');
      return name;
    },
    /* 완료된 한 판을 저장한다. 반환값: 최고 점수 갱신 여부와 저장 시각 */
    addResult(result) {
      const rec = Object.assign({}, result, { at: new Date().toISOString() });
      if (rec.mode === 'experiment') {
        if (!this.experiment.records.some((r) => r.condition === rec.condition && r.run === rec.run)) {
          this.experiment.records.push(rec);
          this.write('experiment');
        }
        return { newBest: false, at: rec.at };
      }
      const p = this.profile;
      const newBest = rec.score > p.bestScore;
      p.bestScore = Math.max(p.bestScore, rec.score);
      if (p.bestRank === null || RANK_IDS.indexOf(rec.rank) < RANK_IDS.indexOf(p.bestRank)) p.bestRank = rec.rank;
      p.totals.plays++;
      if (rec.success) p.totals.wins++;
      p.totals.accuracySum += rec.accuracy;
      rec.name = p.playerName;
      p.history.unshift(rec);
      /* 오래된 기록부터 지우되 랭킹에 있는 기록은 남긴다 */
      while (p.history.length > C.storage.historyLimit) {
        const keep = this.ranking();
        let i = p.history.length - 1;
        while (i > 0 && keep.includes(p.history[i])) i--;
        p.history.splice(i, 1);
      }
      this.write('profile');
      return { newBest, at: rec.at };
    },
    addAborted(cond) { this.experiment.aborted[cond]++; this.write('experiment'); },
    /* 설정과 훈련 완료 여부는 남기고 일반 기록만 지운다 */
    clearProfileRecords() {
      const d = defaults();
      Object.assign(this.profile, { bestScore: d.bestScore, bestRank: d.bestRank, playerName: d.playerName, totals: d.totals, history: d.history });
      this.write('profile');
    },
    clearExperiment() { this.experiment = emptyExperiment(); this.write('experiment'); }
  };

  /* 다른 탭에서 저장한 내용을 반영해 서로 덮어쓰지 않게 한다 */
  window.addEventListener('storage', (e) => {
    if (e.key === KEYS.profile || e.key === KEYS.experiment || e.key === null) store.load();
  });

  store.KEYS = KEYS;
  ZB.storage = store;
})();
