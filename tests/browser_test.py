"""ZERO BREACH 브라우저 자동 검사.

설치:  pip install playwright     (설치된 Google Chrome을 사용한다)
실행:  python tests/browser_test.py            기능, 해상도, 입력, 저장, 효과 검사
       python tests/browser_test.py --soak     실제 10분 연속 실행 검사
       python tests/browser_test.py --shots D  화면 캡처를 D 폴더에 저장

공개 파일 index.html을 그대로 열되 테스트 전용 저장소 이름을 주입한다.
브라우저 프로필도 검사마다 새로 만들어 실제 사용자 기록과 섞이지 않는다.
"""
import json
import pathlib
import sys
import time
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

sys.stdout.reconfigure(encoding="utf-8")
ROOT = pathlib.Path(__file__).resolve().parent.parent
ENV = "window.ZB_ENV = { storagePrefix: 'zero-breach-test', test: true };"
results = []


URL = "http://localhost/index.html"


def serve(ctx):
    """로컬 서버 대신 디스크의 파일을 브라우저에 바로 넘긴다. 검사 컴퓨터의 소켓 상태에 영향을 받지 않는다."""
    def handle(route):
        f = ROOT / urlparse(route.request.url).path.lstrip("/")
        route.fulfill(path=str(f)) if f.is_file() else route.fulfill(status=404, body="")
    ctx.route("http://localhost/**", handle)


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("통과" if ok else "실패"), "|", name, "|", detail, flush=True)


class Page:
    """새 브라우저 컨텍스트 하나. 저장소가 항상 비어 있다."""

    def __init__(self, browser, url, w=1366, h=768, seed=None, **kw):
        self.ctx = browser.new_context(viewport={"width": w, "height": h}, accept_downloads=True, **kw)
        serve(self.ctx)
        self.ctx.add_init_script(ENV)
        if seed:
            self.ctx.add_init_script(seed)
        self.pg = self.ctx.new_page()
        self.errors = []
        self.pg.on("console", lambda m: self.errors.append(m.text) if m.type == "error" else None)
        self.pg.on("pageerror", lambda e: self.errors.append(str(e)))
        self.pg.goto(url)
        self.pg.wait_for_function("window.ZB && ZB.test")

    def js(self, code, arg=None):
        return self.pg.evaluate(code, arg)

    def click(self, action, arg=None, scope=""):
        sel = f"{scope} [data-action={action}]" + (f"[data-arg='{arg}']" if arg is not None else "")
        self.pg.locator(sel + ":visible").first.click()

    @property
    def state(self):
        return self.js("ZB.test.machine.current")

    def battle(self, plan=None, empty=False):
        """메뉴에서 실제 버튼으로 전투까지 들어간다."""
        self.js("() => { ZB.storage.profile.tutorialDone = true; }")
        self.click("start")
        # 공개판 기본 난이도가 바뀌어도 검사 기준은 배율 1.0으로 고정한다
        self.js("(p) => ZB.test.setPlan(p)", plan or {"mode": "normal", "multiplier": 1, "seed": 1234, "condition": None, "run": None})
        self.click("ready")
        self.pg.wait_for_function("ZB.test.machine.current === 'PLAYING'", timeout=8000)
        if empty:
            self.js("() => { const s = ZB.test.game.s; s.schedule = []; s.packets.length = 0; }")

    def spawn(self, kind, lane, progress=0.3):
        return self.js("([k,l,p]) => ZB.test.game.spawn(k,l,p).id", [kind, lane, progress])

    def where(self, pid):
        return self.js("(id) => { const p = ZB.test.game.s.packets.find(q => q.id === id); return p ? ZB.renderer.toClient(p.x, p.y) : null; }", pid)

    def hit(self, pid):
        c = self.where(pid)
        self.pg.mouse.click(c["x"], c["y"])

    def s(self):
        return self.js("""() => { const s = ZB.test.game.s; return s && { score: s.score, hp: s.hp, combo: s.combo, maxCombo: s.maxCombo, elapsed: s.elapsed,
          n: s.packets.length, stats: Object.assign({}, s.stats), charge: s.skills.charge, scan: Object.assign({}, s.skills.scan), fw: Object.assign({}, s.skills.firewall),
          wave: s.wave && s.wave.id, ended: s.ended, pos: s.packets.map(p => p.progress), seed: s.seed, mult: s.multiplier }; }""")

    def close(self):
        self.ctx.close()


FRESH = """() => { const s = ZB.test.game.s, k = s.skills; return s.score === 0 && s.hp === 100 && s.elapsed === 0 && s.combo === 0 && s.maxCombo === 0 &&
  s.packets.length === 0 && s.cursor === 0 && k.charge === 0 && k.scan.until === 0 && k.scan.readyAt === 0 && k.firewall.readyAt === 0 &&
  Object.values(s.stats).every(v => v === 0) && !s.ended && s.result === null && ZB.effects.items.length === 0; }"""

# 사람처럼 한 번에 하나씩 마우스를 옮겨 클릭하는 조작기. 성능 측정용이 아니라 기능 검사용이다.
NEXT_TARGET = """() => { const g = ZB.test.game; if (!g.live) return null;
  const t = g.s.packets.filter(p => p.type !== 'normal' && p.progress > 0.12).sort((a, b) => b.progress - a.progress)[0];
  return t ? ZB.renderer.toClient(t.x, t.y) : null; }"""


def play_round(p, skills=True, until=130):
    end = time.time() + until
    while time.time() < end and p.state == "PLAYING":
        c = p.js(NEXT_TARGET)
        if c:
            p.pg.mouse.click(c["x"], c["y"])
        if skills:
            s = p.s()
            if s and s["charge"] >= 100 and s["n"] >= 4:
                p.pg.keyboard.press("Space")
            elif s and s["elapsed"] > 72000 and s["scan"]["readyAt"] < s["elapsed"]:
                p.pg.keyboard.press("q")
        p.pg.wait_for_timeout(90)


def test_core(b, url):
    p = Page(b, url)
    check("처음 접속하면 메인 메뉴", p.state == "MENU")
    p.click("start")
    check("첫 게임 시작은 훈련을 권장", p.pg.locator("#ov-FIRSTRUN").is_visible())
    labels = p.pg.locator("#ov-FIRSTRUN .btn").all_inner_texts()
    check("훈련 시작, 바로 게임 시작, 룰북 확인 선택지", len(labels) == 3, " / ".join(x.replace("\n", " ") for x in labels))
    p.click("startNow")
    check("브리핑 표시", p.state == "BRIEFING")
    p.click("ready")
    seen = []
    t0 = time.time()
    while p.state == "COUNTDOWN" and time.time() - t0 < 6:
        lab = p.js("() => { const e = document.querySelector('#countdown svg'); return e && e.getAttribute('aria-label'); }")
        if lab and (not seen or seen[-1] != lab):
            seen.append(lab)
        # 상태와 경과 시간을 한 번에 읽는다. 따로 읽으면 그 사이 전투가 시작되어 오판한다
        if p.js("() => ZB.test.machine.current === 'COUNTDOWN' && (ZB.test.game.s.elapsed > 0 || ZB.test.game.s.packets.length > 0)"):
            seen.append("진행됨!")
        p.pg.wait_for_timeout(40)
    check("카운트다운 3, 2, 1, MISSION START", seen == ["3", "2", "1", "MISSION START"], " → ".join(seen))
    check("카운트다운 뒤 전투 시작", p.state == "PLAYING")
    p.js("() => { const s = ZB.test.game.s; s.schedule = []; s.packets.length = 0; }")

    a = p.spawn("malware", 2, 0.2)
    x0 = p.where(a)
    p.pg.wait_for_timeout(300)
    x1 = p.where(a)
    check("패킷이 서버 쪽으로 이동", x1["x"] > x0["x"] + 10, f"{x0['x']:.0f} → {x1['x']:.0f}px")
    p.hit(a)
    s = p.s()
    check("일반 위협 차단 +100, 충전 +10%, 콤보 1", (s["score"], s["charge"], s["combo"], s["n"]) == (100, 10, 1, 0), str((s["score"], s["charge"], s["combo"])))
    p.hit(p.spawn("ddos", 7, 0.2))
    s = p.s()
    check("DDoS 차단 +200, 충전 +20%", (s["score"], s["charge"], s["combo"]) == (300, 30, 2), str((s["score"], s["charge"], s["combo"])))
    p.pg.mouse.click(683, 250)
    s2 = p.s()
    check("빈 공간 클릭은 점수, 체력, 콤보 변화 없음", (s2["score"], s2["hp"], s2["combo"]) == (300, 100, 2))
    n = p.spawn("normal", 2, 0.95)
    p.pg.wait_for_timeout(500)
    s = p.s()
    check("정상 패킷 통과 +20, 콤보 유지", (s["score"], s["stats"]["passed"], s["combo"], s["charge"]) == (320, 1, 2, 30))
    n = p.spawn("normal", 7, 0.3)
    pos = p.where(n)
    p.pg.mouse.click(pos["x"], pos["y"])
    p.pg.mouse.click(pos["x"], pos["y"])
    s = p.s()
    check("정상 패킷 오차단 -50, 체력 -5, 콤보 초기화 (두 번 눌러도 한 번만)", (s["score"], s["hp"], s["combo"], s["stats"]["misblocked"]) == (270, 95, 0, 1), str((s["score"], s["hp"], s["combo"])))
    p.spawn("malware", 2, 0.97)
    p.spawn("ddos", 7, 0.97)
    p.pg.wait_for_timeout(400)
    s = p.s()
    check("침투 피해 일반 -10, DDoS -20", s["hp"] == 65 and s["stats"]["malwareBreached"] == 1 and s["stats"]["ddosBreached"] == 1, f"체력 {s['hp']}")

    p.js("() => { const s = ZB.test.game.s; s.score = 0; s.combo = 0; s.maxCombo = 0; s.skills.charge = 0; }")
    expect, total = [100] * 4 + [150] * 5 + [200] * 10 + [300] * 2, 0
    ok = True
    for i, e in enumerate(expect):
        p.hit(p.spawn("malware", i % 18, 0.25))
        total += e
        ok = ok and p.s()["score"] == total
    s = p.s()
    check("콤보 배율 ×1, ×1.5, ×2, ×3 경계", ok and s["combo"] == 21, f"21연속 {s['score']}점")
    check("충전은 최대 100%", s["charge"] == 100)
    p.js("() => { ZB.test.game.s.score = 20; }")
    p.hit(p.spawn("normal", 2, 0.3))
    check("점수는 0 아래로 내려가지 않음", p.s()["score"] == 0)
    check("콘솔 오류 없음 (핵심 규칙)", not p.errors, str(p.errors[:2]))
    p.close()


def test_skills(b, url):
    p = Page(b, url)
    p.battle(empty=True)
    a = p.spawn("malware", 2, 0.05)
    g = "(id) => { const s = ZB.test.game.s; return [s.elapsed, s.packets.find(q => q.id === id).progress]; }"
    def speed():
        t0, p0 = p.js(g, a)
        p.pg.wait_for_timeout(400)
        t1, p1 = p.js(g, a)
        return (p1 - p0) / (t1 - t0) * 4000
    v0 = speed()
    p.pg.keyboard.press("q")
    v1 = speed()
    check("SCAN 중 속도 55%", abs(v0 - 1) < 0.01 and abs(v1 - 0.55) < 0.01, f"{v0:.3f} → {v1:.3f}")
    s = p.s()
    p.pg.keyboard.press("q")
    check("쿨타임 중 재사용 불가", p.s()["scan"] == s["scan"])
    check("쿨타임 15초, 지속 3초", abs(s["scan"]["readyAt"] - s["scan"]["until"] - 12000) < 1)
    p.js("() => { ZB.test.game.s.packets.length = 0; }")
    p.pg.wait_for_function("ZB.test.game.s.elapsed > ZB.test.game.s.skills.scan.until")
    a = p.spawn("malware", 2, 0.05)
    v2 = speed()
    check("SCAN이 끝나면 원래 속도로 복귀", abs(v2 - 1) < 0.01, f"{v2:.3f}")
    p.js("() => { ZB.test.game.s.packets.length = 0; }")

    p.hit(p.spawn("malware", 3, 0.2))
    p.click("skill", "firewall")
    s = p.s()
    check("FIREWALL을 화면 버튼으로 발동, 지속 5초, 쿨타임 20초", s["fw"]["until"] > s["elapsed"] and abs(s["fw"]["readyAt"] - s["fw"]["until"] - 15000) < 1)
    check("스킬 버튼을 눌러도 포커스는 전투 화면", p.js("document.activeElement.id") == "arena", p.js("document.activeElement.id || document.activeElement.tagName"))
    p.spawn("ddos", 2, 0.97)
    p.pg.wait_for_timeout(300)
    s = p.s()
    check("보호막이 피해를 막고 차단으로 세지 않음", s["hp"] == 100 and s["stats"]["shielded"] == 1 and s["stats"]["ddosBlocked"] == 0 and s["combo"] == 1)
    p.hit(p.spawn("normal", 8, 0.3))
    check("보호막 중에도 오차단 페널티 적용", p.s()["hp"] == 95)

    p.pg.keyboard.press("Space")
    check("충전 100% 전에는 궁극기 불가", p.s()["stats"]["empKills"] == 0)
    p.js("() => { const s = ZB.test.game.s; s.skills.charge = 100; s.score = 0; s.combo = 12; }")
    for k, l in [("malware", 0), ("malware", 4), ("ddos", 6), ("normal", 9)]:
        p.spawn(k, l, 0.1)
    p.pg.keyboard.press("Space")
    s = p.s()
    check("EMP: 위협만 제거, 기본 점수 400, 콤보와 충전 증가 없음", (s["n"], s["score"], s["combo"], s["charge"], s["stats"]["empKills"]) == (1, 400, 12, 0, 3), str((s["n"], s["score"], s["combo"], s["charge"])))

    p.js("() => { ZB.test.game.s.packets.length = 0; }")
    for l in (2, 7):
        p.spawn("malware", l, 0.15)
    p.pg.keyboard.press("ArrowUp")
    sel = p.js("ZB.test.game.s.selectedId")
    p.pg.keyboard.press("ArrowRight")
    sel2 = p.js("ZB.test.game.s.selectedId")
    p.pg.keyboard.press("Enter")
    check("키보드만으로 선택하고 차단", sel and sel2 and sel != sel2 and p.s()["n"] == 1)
    before = p.s()
    p.js("() => { for (let i = 0; i < 8; i++) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', repeat: true, bubbles: true })); ZB.test.game.s.skills.charge = 100; }")
    p.pg.locator("#sk-scan").focus()
    p.pg.keyboard.press("Space")
    check("버튼에 포커스가 있을 때 Space는 궁극기를 함께 쓰지 않음", p.s()["charge"] == 100)
    check("콘솔 오류 없음 (스킬)", not p.errors, str(p.errors[:2]))
    p.close()


def test_rounds(b, url):
    """120초 한 판을 실제 시간으로 끝까지 진행한다."""
    p = Page(b, url)
    p.battle()
    waves = p.js("() => { window.__w = []; ZB.test.bus.on('wave', e => __w.push([e.wave.id, Math.round(ZB.test.game.s.elapsed)])); window.__end = 0; ZB.test.bus.on('end', () => __end++); }")
    play_round(p)
    s = p.s()
    check("120초 방어 시 승리", p.state == "SUCCESS" and s["elapsed"] == 120000 and s["hp"] > 0, f"{p.state}, {s['elapsed']:.0f}ms, 체력 {s['hp']}, 점수 {s['score']}")
    check("웨이브 2와 3이 30초, 70초에 시작", p.js("__w.map(x => x[0] + ':' + Math.round(x[1] / 100) / 10).join(' ')").endswith("2:30 3:70"), p.js("JSON.stringify(__w)"))
    check("VICTORY와 등급, 결과 항목 표시", p.pg.locator(".res-title svg").get_attribute("aria-label").startswith("VICTORY") and p.pg.locator(".res-stats > div").count() == 9)
    rec = p.js("ZB.storage.profile.history")
    p.pg.mouse.click(500, 400)
    p.pg.keyboard.press("Enter")
    p.pg.keyboard.press("Space")
    check("종료 순간 누른 키가 결과 화면을 넘기지 않음", p.state == "SUCCESS")
    p.pg.wait_for_timeout(300)
    check("종료는 한 번, 기록도 한 번", p.js("__end") == 1 and len(rec) == 1 and p.js("ZB.storage.profile.history.length") + p.js("ZB.storage.profile.totals.plays") == 2)
    r = rec[0]
    good = r["passed"] + r["malwareBlocked"] + r["ddosBlocked"]
    allp = good + r["misblocked"] + r["breached"] + r["shielded"]
    check("저장된 정확도가 정의와 일치", abs(r["accuracy"] - int(good / allp * 1000 + 1e-9) / 10) < 1e-6, f"{good}/{allp} = {r['accuracy']}%")
    if p.state != "SUCCESS":
        p.js("() => ZB.test.actions.replay()")
    else:
        p.click("replay")
    check("승리 뒤 다시 시작하면 현재 판 초기화", p.js(FRESH) and p.state == "COUNTDOWN")
    check("최고 점수는 유지", p.js("ZB.storage.profile.bestScore") == r["score"])
    p.pg.wait_for_function("ZB.test.machine.current === 'PLAYING'")
    p.pg.wait_for_function("ZB.test.machine.current !== 'PLAYING'", timeout=130000)
    s = p.s()
    check("조작하지 않으면 체력 0으로 패배", p.state == "FAILED" and s["hp"] == 0 and s["elapsed"] < 120000, f"{s['elapsed'] / 1000:.1f}초에 패배")
    check("DEFEAT와 실패 원인 표시", p.pg.locator(".res-title svg").get_attribute("aria-label").startswith("DEFEAT") and "침투" in p.pg.locator(".res-cause").inner_text(), p.pg.locator(".res-cause").inner_text().replace("\n", " "))
    p.click("replay")
    check("패배 뒤 다시 시작하면 현재 판 초기화", p.js(FRESH) and p.state == "COUNTDOWN")
    p.pg.wait_for_function("ZB.test.machine.current === 'PLAYING'")
    p.js("() => { const s = ZB.test.game.s; s.schedule = []; s.packets.length = 0; s.elapsed = 119999; s.hp = 10; ZB.test.game.spawn('malware', 2, 0.9999); }")
    p.pg.wait_for_timeout(200)
    check("체력 0과 시간 종료가 겹치면 패배 우선", p.state == "FAILED")
    p.pg.reload()
    p.pg.wait_for_function("window.ZB && ZB.test")
    check("새로고침 뒤 기록 유지", p.js("ZB.storage.profile.totals.plays") == 3 and p.js("ZB.storage.profile.bestScore") == r["score"])
    check("콘솔 오류 없음 (한 판 흐름)", not p.errors, str(p.errors[:2]))
    p.close()


OVER = """() => { const w = document.documentElement.clientWidth, h = window.innerHeight, bad = [];
  document.querySelectorAll('#stage .screen:not([hidden]) *').forEach(e => {
    if (e.closest('.tbl') || e.closest('.sr-only') || e.closest('svg') || e.matches('.res-band')) return;
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) return;
    const st = getComputedStyle(e); if (st.visibility === 'hidden') return;
    if (r.left < -1 || r.top < -1 || r.right > w + 1 || r.bottom > h + 1) bad.push(e.tagName + '.' + e.className + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round)); });
  const inner = [];
  document.querySelectorAll('.screen:not([hidden]) .panel, .screen:not([hidden]) .rb-body, .screen:not([hidden]) .rec-body, .screen:not([hidden]) .btn, .screen:not([hidden]) .coach-box').forEach(e => {
    if (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 2) inner.push(e.className + ' ' + e.scrollWidth + '>' + e.clientWidth + ' ' + e.scrollHeight + '>' + e.clientHeight); });
  const d = document.documentElement;
  return { bad, inner, hover: d.scrollWidth > d.clientWidth, vover: d.scrollHeight > d.clientHeight }; }"""


def test_layout(b, url, shots):
    for w, h in [(1366, 768), (1920, 1080), (1280, 600)]:
        p = Page(b, url, w, h)
        tag = f"{w}x{h}"
        issues = []
        def look(name, wait=500):
            p.pg.wait_for_timeout(wait)
            r = p.js(OVER)
            if r["bad"] or r["inner"] or r["hover"] or r["vover"]:
                issues.append((name, r))
            if shots:
                p.pg.screenshot(path=str(pathlib.Path(shots) / f"{tag}-{name}.png"))
        look("menu")
        p.click("start"); look("firstrun"); p.pg.keyboard.press("Escape")
        p.click("rulebook")
        for i in range(6):
            look(f"rule{i + 1}", 250 if i != 3 else 1800)
            if i < 5:
                p.click("rbPage", i + 1, "footer")
        p.pg.keyboard.press("Escape")
        p.click("settings"); look("settings"); p.pg.keyboard.press("Escape")
        p.click("records"); look("ranking"); p.click("recTab", "general"); look("records")
        p.click("recTab", "experiment"); look("experiment")
        p.click("recTab", "analysis"); look("analysis"); p.pg.keyboard.press("Escape")
        p.battle(plan={"mode": "normal", "multiplier": 1, "seed": 1003, "condition": None, "run": None})
        look("hud", 700)
        gates = p.js("""() => { const bad = []; ZB.packets.lanes.forEach(l => { const c = ZB.renderer.toClient(...l.gate); const e = document.elementFromPoint(c.x, c.y);
            if (!e || e.id !== 'arena') bad.push(l.index); }); return bad; }""")
        check(f"{tag}: 모든 생성 위치를 바로 클릭할 수 있음", not gates, str(gates))
        p.js("() => { const s = ZB.test.game.s; s.skills.charge = 100; s.score = 123450; s.combo = 24; s.hp = 100; for (let i = 0; i < 12; i++) ZB.test.game.spawn(['normal','malware','ddos'][i % 3], i, 0.2 + i * 0.04); }")
        p.pg.keyboard.press("e"); p.pg.keyboard.press("q"); look("battle", 250)
        p.js("() => { const s = ZB.test.game.s; s.packets.length = 0; }")
        p.js("() => { const s = ZB.test.game.s; s.schedule = []; s.packets.length = 0; s.hp = 100; s.elapsed = 119000; s.stats.passed = 40; s.stats.malwareBlocked = 30; }")
        p.pg.wait_for_timeout(300)
        p.pg.keyboard.press("Escape"); look("pause")
        p.click("quit"); look("confirm"); p.click("closeOverlay"); p.click("resume")
        p.pg.wait_for_function("ZB.test.machine.current === 'SUCCESS'"); look("victory", 1000)
        # 넓은 글자로 닉네임을 채우고 100판이 있는 기록 화면을 본다
        p.pg.fill("#pname", "가나다라마바사아자차"); p.click("saveName"); look("named", 200)
        p.js("() => { const h = ZB.storage.profile.history; for (let i = 0; i < 99; i++) h.push(Object.assign({}, h[0], { score: 1000 + i, success: false, rank: 'F', failCause: 'MISBLOCK', at: new Date(1e12 + i * 1e6).toISOString() })); }")
        p.click("records"); look("ranking-full"); p.click("recTab", "general"); look("records-full"); p.pg.keyboard.press("Escape")
        p.click("toMenu"); look("menu2")
        p.battle(empty=True)
        p.js("() => { const s = ZB.test.game.s; s.score = 4200; s.hp = 10; ZB.test.game.spawn('ddos', 2, 0.98); }")
        p.pg.wait_for_function("ZB.test.machine.current === 'FAILED'"); look("defeat", 1000)
        p.click("toMenu")
        p.click("training"); look("training", 900)
        check(f"{tag}: 잘린 요소와 오버플로 0건", not issues, json.dumps(issues, ensure_ascii=False)[:900] if issues else "모든 화면 확인")
        check(f"{tag}: 콘솔 오류 없음", not p.errors, str(p.errors[:2]))
        p.close()


def test_input(b, url):
    for w, h in [(1366, 768), (1920, 1080)]:
        p = Page(b, url, w, h)
        p.battle(empty=True)
        ids = p.js("() => { window.__t = []; ZB.test.bus.on('block', () => __t.push(performance.now())); return Array.from({ length: 10 }, (_, i) => ZB.test.game.spawn('malware', i, 0.05).id); }")
        for i in ids:
            p.hit(i)
        s = p.s()
        span = p.js("__t[__t.length - 1] - __t[0]")
        check(f"{w}x{h}: 1초 안에 마우스 입력 10건, 각각 한 번 처리", p.js("__t.length") == 10 and s["stats"]["malwareBlocked"] == 10 and s["combo"] == 10 and s["n"] == 0 and span <= 1000, f"{span:.0f}ms에 {p.js('__t.length')}건")
        p.close()
    p = Page(b, url)
    p.battle(empty=True)
    errs = []
    for i in range(18):
        for t in ("malware", "ddos", "normal"):
            for pr in (0.0, 0.5, 0.9):
                pid = p.spawn(t, i, pr)
                p.hit(pid)
                if p.where(pid):
                    errs.append((i, t, pr))
                p.js("() => { const s = ZB.test.game.s; s.packets.length = 0; s.hp = 100; s.elapsed = 5000; }")
    check("18개 경로의 시작, 중간, 끝에서 클릭 좌표 일치", not errs, f"162곳 중 실패 {len(errs)}")
    p.close()
    p = Page(b, url, device_scale_factor=1.5)
    p.battle(empty=True)
    p.hit(p.spawn("malware", 5, 0.1))
    check("배율 150% 화면에서 클릭 좌표 일치", p.s()["stats"]["malwareBlocked"] == 1)
    p.close()


def test_stability(b, url):
    p = Page(b, url)
    p.battle(plan={"mode": "normal", "multiplier": 1, "seed": 1001, "condition": None, "run": None})
    p.pg.wait_for_timeout(3000)
    p.pg.keyboard.press("q")
    p.pg.wait_for_timeout(300)
    p.pg.keyboard.press("Escape")
    a = p.s()
    fx = "JSON.stringify(ZB.effects.items.map(e => e.age))"
    f0 = p.js(fx)
    p.pg.mouse.click(400, 400)
    p.pg.wait_for_timeout(2500)
    c = p.s()
    check("일시정지 중 시간, 패킷, 쿨타임, 효과 정지", p.state == "PAUSED" and a == c and f0 == p.js(fx), f"{a['elapsed']:.0f}ms에서 정지")
    p.pg.keyboard.press("Escape")
    p.pg.wait_for_timeout(200)
    d = p.s()
    check("재개하면 멈춘 시점부터 진행", p.state == "PLAYING" and 50 < d["elapsed"] - a["elapsed"] < 600, f"+{d['elapsed'] - a['elapsed']:.0f}ms")

    p.click("rulebook")
    a = p.s()
    p.pg.wait_for_timeout(1200)
    p.pg.keyboard.press("q"); p.pg.keyboard.press("e"); p.pg.keyboard.press("Space")
    check("전투 중 룰북을 열면 정지하고 입력이 전달되지 않음", p.s() == a and p.pg.locator("#ov-RULEBOOK").is_visible())
    p.click("closeOverlay", scope="#ov-RULEBOOK footer")
    check("룰북을 닫으면 일시정지 화면 유지", p.state == "PAUSED" and p.pg.locator("#pause").is_visible() and p.s() == a)
    p.click("resume")

    p.js("() => { const s = ZB.test.game.s; s.schedule = []; s.packets.length = 0; }")
    m = p.spawn("malware", 1, 0.2)
    p.js("() => { ZB.test.game.s.score = 777; }")
    ok = True
    for w, h in [(1920, 1080), (1100, 900), (1366, 768)]:
        p.pg.set_viewport_size({"width": w, "height": h})
        p.pg.wait_for_timeout(120)
        s = p.s()
        ok = ok and s["score"] == 777 and s["n"] == 1 and p.state == "PLAYING"
    p.pg.set_viewport_size({"width": 1600, "height": 820})
    p.pg.wait_for_timeout(100)
    p.hit(m)
    check("창 크기를 바꿔도 판이 유지되고 새 위치에서 클릭됨", ok and p.s()["stats"]["malwareBlocked"] == 1)

    m = p.spawn("normal", 1, 0.1)
    other = p.ctx.new_page()
    other.goto("about:blank")
    other.bring_to_front()
    p.js("() => window.dispatchEvent(new Event('blur'))")   # 헤드리스 브라우저는 창 blur를 보내지 않으므로 같은 이벤트를 보낸다
    a = p.s()
    other.wait_for_timeout(2500)
    p.pg.bring_to_front()
    p.js("() => window.dispatchEvent(new Event('focus'))")
    p.pg.wait_for_timeout(500)
    c = p.s()
    check("포커스 이탈 시 자동 일시정지, 복귀해도 자동 재개 없음", p.state == "PAUSED" and a == c and p.pg.locator("#pause [data-action=resume]").is_visible())
    p.click("resume")
    p.pg.wait_for_timeout(150)
    d = p.s()
    check("재개 뒤 밀린 시간만큼 튀지 않음", d["elapsed"] - a["elapsed"] < 600 and d["n"] == 1, f"+{d['elapsed'] - a['elapsed']:.0f}ms")
    p.hit(p.spawn("malware", 3, 0.2))
    check("복귀 뒤 조작 유지", p.s()["stats"]["malwareBlocked"] == 2)
    check("콘솔 오류 없음 (안정성)", not p.errors, str(p.errors[:2]))
    p.close()

    p = Page(b, url)
    p.js("() => { ZB.storage.profile.tutorialDone = true; }")
    p.click("start"); p.click("ready")
    p.pg.wait_for_timeout(1000)
    p.pg.keyboard.press("Escape")
    lab = "document.querySelector('#countdown svg').getAttribute('aria-label')"
    l0 = p.js(lab)
    p.pg.wait_for_timeout(1500)
    ok = p.state == "PAUSED" and p.js(lab) == l0 and p.s()["elapsed"] == 0
    p.click("resume")
    check("카운트다운 중 일시정지하면 그 숫자부터 이어짐", ok and p.state == "COUNTDOWN" and p.js(lab) == l0, l0)
    p.pg.keyboard.press("Escape")
    p.click("settings")
    check("전투 중 설정에는 기록 초기화와 실험 메뉴가 없음", p.pg.locator("#ov-SETTINGS [data-action=askReset], #ov-SETTINGS [data-action=experiment]").count() == 0)
    p.close()


def test_tutorial(b, url):
    p = Page(b, url)
    p.click("start")
    p.click("training", scope="#ov-FIRSTRUN")
    idx = "ZB.tutorial.index"
    p.hit(p.js("ZB.test.game.s.packets[0].id"))
    p.pg.wait_for_timeout(200)
    check("훈련 1단계에서 정상 패킷을 누르면 실패 안내", p.js("ZB.tutorial.phase") == "fail", p.pg.locator(".coach-t").inner_text())
    p.pg.wait_for_function("ZB.tutorial.phase === 'run'")
    check("같은 단계 재도전", p.js(idx) == 0 and p.s()["n"] == 1)
    p.pg.wait_for_function("ZB.tutorial.index === 1", timeout=15000)
    check("정상 패킷 통과로 1단계 성공", True)
    p.pg.wait_for_timeout(200)
    p.pg.keyboard.press("Escape")
    a = p.s()
    p.pg.wait_for_timeout(600)
    check("훈련도 일시정지됨", p.state == "PAUSED" and p.s() == a)
    p.click("resume")
    p.hit(p.js("ZB.test.game.s.packets[0].id"))
    p.pg.wait_for_function("ZB.tutorial.index === 2", timeout=6000)
    for k in ("ddos", "malware"):
        p.hit(p.js("(k) => ZB.test.game.s.packets.find(q => q.type === k).id", k))
    p.pg.wait_for_function("ZB.tutorial.index === 3", timeout=6000)
    check("SCAN 단계에서 Q 버튼 강조", p.pg.locator("#sk-scan.spot").count() == 1)
    p.pg.keyboard.press("q")
    p.pg.wait_for_function("ZB.tutorial.index === 4", timeout=6000)
    p.pg.keyboard.press("e")
    p.pg.wait_for_function("ZB.tutorial.index === 5", timeout=9000)
    check("보호막으로 방어해 5단계 성공", True)
    check("훈련에서만 궁극기 100%", p.s()["charge"] == 100)
    p.pg.keyboard.press("Space")
    p.pg.wait_for_function("ZB.test.machine.current === 'TRAINED'", timeout=6000)
    check("TRAINING COMPLETE 화면과 완료 저장", p.pg.locator("#trained").is_visible() and p.js("ZB.storage.profile.tutorialDone"))
    check("훈련은 기록에 남지 않음", p.js("ZB.storage.profile.totals.plays") == 0 and p.js("ZB.storage.experiment.records.length") == 0)
    p.click("startNow")
    check("훈련 뒤 실제 게임으로 이동", p.state == "BRIEFING")
    p.click("toMenu")
    p.click("start")
    check("훈련을 마친 뒤에는 바로 브리핑", p.state == "BRIEFING")
    p.click("toMenu")
    p.click("training")
    p.click("tutNext")
    check("단계 건너뛰기", p.js(idx) == 1)
    p.click("tutExit")
    check("훈련 종료", p.state == "MENU")
    check("콘솔 오류 없음 (훈련)", not p.errors, str(p.errors[:2]))
    p.close()


def test_storage(b, url):
    key = "zero-breach-test:profile"
    cases = {
        "값 없음": None, "빈 문자열": "", "공백": "   ", "손상된 JSON": "{\"bestScore\": 12", "null": "null", "배열": "[1,2]", "문자열": "\"hello\"", "숫자": "42",
        "잘못된 타입": json.dumps({"bestScore": "9999", "bestRank": 7, "totals": [], "history": "x", "settings": 3, "tutorialDone": "yes"}),
        "범위 밖": json.dumps({"bestScore": -5, "bestRank": "Z", "totals": {"plays": 1, "wins": 9, "accuracySum": 0}, "settings": {"muted": 1, "volume": 99, "reduceMotion": "no", "multiplier": 50}}),
        "비정상 기록": json.dumps({"history": [None, 3, {}, {"score": "<img src=x onerror=alert(1)>"}]}),
    }
    for name, raw in cases.items():
        seed = "" if raw is None else f"if (!sessionStorage.s) {{ sessionStorage.s = 1; localStorage.setItem({json.dumps(key)}, {json.dumps(raw)}); }}"
        p = Page(b, url, seed=seed or None)
        d = p.js("""() => { const d = ZB.storage.profile; return [d.bestScore, d.bestRank, d.totals.plays, d.history.length, d.settings.muted, d.settings.volume, d.settings.reduceMotion, ZB.storage.multiplier, d.tutorialDone]; }""")
        p.battle(empty=True)
        base = p.js("ZB.config.difficulty.defaultMultiplier")
        check(f"저장값 {name}: 기본값으로 시작하고 플레이 가능", d == [0, None, 0, 0, False, 0.5, None, base, False] and p.state == "PLAYING" and not p.errors, str(d))
        p.close()
    rec = {"mode": "normal", "condition": None, "run": None, "seed": 5, "configVersion": "x", "configHash": "x", "multiplier": 1, "score": 900, "playTime": 60000, "hp": 80, "passed": 5,
           "malwareBlocked": 5, "ddosBlocked": 0, "misblocked": 0, "breached": 0, "shielded": 0, "accuracy": 100, "maxCombo": 5, "success": True, "failCause": "NONE", "rank": "S", "at": "2026-01-01T00:00:00.000Z"}
    good = {"schema": 1, "bestScore": 900, "bestRank": "S", "totals": {"plays": 1, "wins": 1, "accuracySum": 100}, "history": [rec, {"broken": True}],
            "settings": {"muted": True, "volume": 0.2, "reduceMotion": True, "multiplier": 1.3}, "tutorialDone": True}
    exp = {"schema": 1, "records": [dict(rec, mode="experiment", condition="A", run=1, seed=1001)], "aborted": {"A": 0, "B": 0}}
    seed = f"if (!sessionStorage.s) {{ sessionStorage.s = 1; localStorage.setItem({json.dumps(key)}, {json.dumps(json.dumps(good))}); localStorage.setItem('zero-breach-test:experiment', {json.dumps(json.dumps(exp))}); }}"
    p = Page(b, url, seed=seed)
    read = "() => { const d = ZB.storage.profile; return [d.bestScore, d.bestRank, d.history.length, d.settings.muted, d.settings.volume, d.settings.reduceMotion, ZB.storage.multiplier, d.tutorialDone, ZB.storage.experiment.records.length, ZB.audio.muted, ZB.effects.reduced]; }"
    want = [900, "S", 1, True, 0.2, True, 1.3, True, 1, True, True]
    d = p.js(read)
    check("정상 저장값은 그대로 읽고 손상된 기록만 제외", d == want, str(d))
    p.pg.reload()
    p.pg.wait_for_function("window.ZB && ZB.test")
    check("재접속 뒤 보존 항목 유지", p.js(read) == want)
    p.battle(empty=True)
    check("새 게임에서 현재 판만 초기화되고 보존 항목 유지", p.s()["score"] == 0 and p.s()["hp"] == 100 and p.js(read) == want)
    p.pg.keyboard.press("Escape")
    p.click("quit"); p.click("confirmYes")
    check("중도 포기한 판은 기록하지 않음", p.js("ZB.storage.profile.totals.plays") == 1)
    p.click("settings"); p.click("askReset", "profile"); p.click("closeOverlay", scope="#ov-CONFIRM")
    check("초기화 확인 창에서 취소하면 유지", p.js("ZB.storage.profile.bestScore") == 900)
    p.click("askReset", "profile"); p.click("confirmYes")
    check("일반 기록을 초기화해도 설정과 실험 기록 유지", p.js(read) == [0, None, 0, True, 0.2, True, 1.3, True, 1, True, True], str(p.js(read)))
    p.close()
    p = Page(b, url, seed="Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });")
    warn = p.pg.locator("#toasts").inner_text()
    p.battle(empty=True)
    p.js("() => { ZB.test.game.s.elapsed = 119990; }")
    p.pg.wait_for_function("ZB.test.machine.current === 'SUCCESS'")
    check("저장소 접근 차단: 안내를 표시하고 메모리로 계속 진행", "사라집니다" in warn and p.js("ZB.storage.profile.totals.plays") == 1 and not p.errors, warn)
    p.close()
    p = Page(b, url, seed="Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); };")
    p.battle(empty=True)
    p.js("() => { ZB.test.game.s.elapsed = 119990; }")
    p.pg.wait_for_function("ZB.test.machine.current === 'SUCCESS'")
    check("저장 용량 초과: 게임이 멈추지 않음", p.js("ZB.storage.persistent") is False and not p.errors)
    p.close()


def test_names(b, url):
    """결과 화면의 닉네임과 랭킹"""
    p = Page(b, url)

    def finish(score, replay=False):
        if replay:
            p.click("replay")
            p.pg.wait_for_function("ZB.test.machine.current === 'PLAYING'", timeout=8000)
            p.js("() => { const s = ZB.test.game.s; s.schedule = []; s.packets.length = 0; }")
        p.js("(n) => { const s = ZB.test.game.s; s.score = n; s.elapsed = 119990; }", score)
        p.pg.wait_for_function("ZB.test.machine.current === 'SUCCESS'")
        p.pg.wait_for_timeout(700)

    names = "ZB.storage.profile.history.map(r => [r.name, r.score])"
    msg = p.pg.locator("#pname-msg")
    p.battle(empty=True)
    finish(1000)
    check("닉네임 없이도 기록은 저장됨", p.js(names) == [["", 1000]] and p.pg.locator("#pname").input_value() == "")
    p.pg.click("#pname")
    p.pg.keyboard.type("q e 1")
    p.pg.keyboard.press("Enter")
    check("입력 중 Q, E, Space는 글자로 들어가고 Enter로 저장", p.js(names) == [["q e 1", 1000]] and p.state == "SUCCESS" and "저장했습니다" in msg.inner_text(), msg.inner_text())
    p.js("""() => { const i = document.getElementById('pname'); i.value = '조합중'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', isComposing: true, bubbles: true })); }""")
    check("한글 조합을 끝내는 Enter는 저장하지 않음", p.js(names) == [["q e 1", 1000]])
    p.pg.fill("#pname", "  방어왕   7 ")
    p.click("saveName")
    check("저장 버튼으로 이름을 고치고 공백을 정리", p.js(names) == [["방어왕 7", 1000]] and p.js("ZB.storage.profile.totals.plays") == 1)
    finish(3000, True)
    check("다음 판에는 마지막 닉네임이 자동으로 붙음", p.js(names)[0] == ["방어왕 7", 3000] and p.pg.locator("#pname").input_value() == "방어왕 7" and "랭킹 1위" in msg.inner_text())
    p.pg.fill("#pname", "<img src>&'")
    finish(2000, True)
    check("저장을 누르지 않고 다시 플레이해도 이름이 남음", p.js(names)[1] == ["<img src>&", 3000], str(p.js(names)))
    p.pg.fill("#pname", "=1+1")
    p.click("records")
    rows = p.pg.locator("#ov-RECORDS tbody tr")
    cells = [rows.nth(i).locator("td").all_inner_texts()[:3] for i in range(rows.count())]
    check("랭킹은 점수 순", [c[2] for c in cells] == ["3,000", "2,000", "1,000"] and cells[1][1] == "=1+1" and cells[2][1] == "방어왕 7", str(cells))
    check("닉네임의 HTML은 글자로만 표시", p.pg.locator("#ov-RECORDS td img").count() == 0 and cells[0][1].startswith("<img src>"))
    p.click("recTab", "general")
    with p.pg.expect_download() as d:
        p.click("csv", "profile")
    text = pathlib.Path(d.value.path()).read_text(encoding="utf-8-sig").splitlines()
    check("일반 기록 CSV에 닉네임, 수식은 무력화", text[0].startswith("닉네임,") and text[1].startswith("'=1+1,"), text[1][:40])
    p.pg.reload()
    p.pg.wait_for_function("window.ZB && ZB.test")
    check("새로고침 뒤 닉네임과 랭킹 유지", p.js("ZB.storage.ranking().map(r => r.score)") == [3000, 2000, 1000] and p.js("ZB.storage.profile.playerName") == "=1+1" and not p.js("ZB.storage.issues.length"))
    left = p.js("""() => { const st = ZB.storage, base = Object.assign({}, st.profile.history[0]); delete base.at;
        for (let i = 0; i < 120; i++) st.addResult(Object.assign({}, base, { score: 10 }));
        return [st.profile.history.length, st.ranking().slice(0, 3).map(r => r.score)]; }""")
    check("100판이 넘어도 랭킹 기록은 지우지 않음", left == [100, [3000, 2000, 1000]], str(left))
    p.js("() => { ZB.storage.profile.history[0].configHash = 'old'; ZB.storage.profile.history[0].score = 99999; }")
    check("규칙이 다른 예전 기록은 랭킹에서 제외", p.js("ZB.storage.ranking()[0].score") == 3000)
    p.click("settings"); p.click("askReset", "profile"); p.click("confirmYes")
    check("일반 기록을 초기화하면 닉네임과 랭킹도 삭제", p.js("ZB.storage.profile.playerName") == "" and p.js("ZB.storage.ranking().length") == 0)
    p.pg.keyboard.press("Escape")
    p.click("records"); p.click("recTab", "experiment"); p.click("startExp", "A"); p.click("ready")
    p.pg.wait_for_function("ZB.test.machine.current === 'PLAYING'", timeout=8000)
    p.js("() => { const s = ZB.test.game.s; s.schedule = []; s.packets.length = 0; s.elapsed = 119990; }")
    p.pg.wait_for_function("ZB.test.machine.current === 'SUCCESS'")
    check("실험 판은 닉네임을 받지 않음", p.pg.locator("#pname").count() == 0 and "name" not in p.js("ZB.storage.experiment.records[0]"))
    check("게임 규칙 지문은 그대로", p.js("ZB.configHash") == "07e82dae")
    check("콘솔 오류 없음 (닉네임)", not p.errors, str(p.errors[:2]))
    p.close()
    # 예전 버전이 저장한 기록(이름 없음)과 손상된 이름
    p = Page(b, url)
    r = p.js("""() => { const base = { mode: 'normal', condition: null, run: null, seed: 5, configVersion: 'x', configHash: ZB.configHash, multiplier: 1, score: 900, playTime: 60000, hp: 80, passed: 5,
        malwareBlocked: 5, ddosBlocked: 0, misblocked: 0, breached: 0, shielded: 0, accuracy: 100, maxCombo: 5, success: true, failCause: 'NONE', rank: 'S', at: '2026-01-01T00:00:00.000Z' };
      localStorage.setItem(ZB.storage.KEYS.profile, JSON.stringify({ schema: 1, bestScore: 900, playerName: 7, history: [base, Object.assign({ name: { a: 1 } }, base)] }));
      ZB.storage.load(); return [ZB.storage.profile.history.length, ZB.storage.profile.history[1].name, ZB.storage.profile.playerName, ZB.storage.profile.bestScore, ZB.storage.issues]; }""")
    check("이름이 없거나 손상돼도 기록은 유지", r == [2, "", "", 900, ["닉네임"]], str(r))
    p.close()


def test_effects(b, url):
    p = Page(b, url)
    p.battle(empty=True)
    p.pg.wait_for_timeout(200)
    p.js("() => { ZB.effects.clear(); ZB.effects.created = {}; ZB.audio.played = {}; }")
    p.pg.mouse.click(683, 250)
    p.pg.wait_for_timeout(1200)
    check("이벤트가 없으면 효과도 없음", p.js("JSON.stringify([ZB.effects.created, ZB.audio.played])") == "[{},{}]")
    p.hit(p.spawn("malware", 2, 0.3))
    check("차단 한 번에 효과음 한 번, 점수 표시 한 번", p.js("ZB.audio.played.block") == 1 and p.js("ZB.effects.created.text") == 1 and p.js("ZB.effects.created.shard") > 0)
    p.pg.keyboard.press("q")
    check("SCAN 파동과 효과음", p.js("ZB.effects.created.sweep") == 2 and p.js("ZB.audio.played.scan") == 1)
    check("AudioContext는 사용자 조작 뒤 활성화", p.js("ZB.audio.ctx && ZB.audio.ctx.state") == "running")
    p.js("() => ZB.audio.play('defeat')")
    p.pg.keyboard.press("Escape")
    p.click("settings")
    p.click("toggle", "muted")
    check("음소거를 켜면 재생 중인 소리까지 즉시 0", p.js("ZB.audio.master.gain.value") == 0 and p.js("ZB.storage.profile.settings.muted"))
    p.js("() => { ZB.effects.shake = 10; }")
    p.click("toggle", "reduceMotion")
    left = p.js("ZB.effects.items.filter(e => ['shard','ring','sweep'].includes(e.kind)).length")
    check("움직임 줄이기를 켜면 흔들림, 파편, 파동 즉시 제거", p.js("ZB.effects.shake") == 0 and left == 0 and p.js("document.documentElement.classList.contains('reduce-motion')"))
    p.pg.keyboard.press("Escape"); p.click("resume")
    p.js("() => { ZB.effects.created = {}; ZB.audio.played = {}; ZB.test.game.s.skills.reset(); ZB.test.game.s.packets.length = 0; }")
    pid = p.spawn("malware", 2, 0.1)
    g = "(id) => { const s = ZB.test.game.s; return [s.elapsed, s.packets.find(q => q.id === id).progress]; }"
    t0, p0 = p.js(g, pid)
    p.pg.wait_for_timeout(400)
    t1, p1 = p.js(g, pid)
    check("움직임 줄이기는 패킷 속도를 바꾸지 않음", abs((p1 - p0) / (t1 - t0) * 4000 - 1) < 0.01)
    p.hit(pid)
    p.spawn("ddos", 2, 0.98)
    p.pg.wait_for_timeout(250)
    c = p.js("ZB.effects.created")
    check("움직임 줄이기 중에는 파편, 고리, 흔들림 없음", "shard" not in c and "ring" not in c and p.js("ZB.effects.shake") == 0 and c.get("text"), str(c))
    check("음소거 중에는 효과음 재생 0회", p.js("JSON.stringify(ZB.audio.played)") == "{}")
    p.close()
    p = Page(b, url, reduced_motion="reduce")
    check("prefers-reduced-motion을 기본값으로 따름", p.js("ZB.effects.reduced") is True and p.js("ZB.storage.profile.settings.reduceMotion") is None)
    p.click("settings"); p.click("toggle", "reduceMotion")
    check("운영체제 설정보다 사용자의 선택이 우선", p.js("ZB.effects.reduced") is False)
    p.close()


def test_experiment(b, url):
    p = Page(b, url)
    same = p.js("""() => { const f = s => JSON.stringify(ZB.packets.buildSchedule(s)); const c = ZB.packets.buildSchedule(1001);
      const n = w => c.filter(e => ZB.packets.waveAt(e.t).id === w); const cnt = (w, t) => n(w).filter(e => e.type === t).length;
      return { same: f(1001) === f(1001), diff: f(1001) !== f(1002), total: c.length, w: [1, 2, 3].map(w => [n(w).length, cnt(w, 'normal'), cnt(w, 'malware'), cnt(w, 'ddos')]) }; }""")
    check("같은 시드는 같은 생성 일정", same["same"] and same["diff"], json.dumps(same))
    p.click("records"); p.click("recTab", "experiment")
    seeds = []
    for cond, mult in (("A", 1.0), ("B", 1.3)):
        p.click("startExp", cond)
        p.click("ready")
        p.pg.wait_for_function("ZB.test.machine.current === 'PLAYING'")
        s = p.s()
        seeds.append((s["seed"], s["mult"], p.js("JSON.stringify(ZB.test.game.s.schedule)")))
        p.js("() => { const s = ZB.test.game.s; s.packets.length = 0; s.schedule = []; s.elapsed = 119990; }")
        p.pg.wait_for_function("ZB.test.machine.current === 'SUCCESS'")
        p.click("experiment")
    check("A와 B 1회차: 시드와 생성 일정이 같고 배율만 다름", seeds[0][0] == seeds[1][0] == 1001 and seeds[0][2] == seeds[1][2] and (seeds[0][1], seeds[1][1]) == (1.0, 1.3))
    r = p.js("ZB.storage.experiment.records")
    check("실험 기록은 일반 기록과 분리, 설정 지문 저장", len(r) == 2 and p.js("ZB.storage.profile.totals.plays") == 0 and r[0]["configHash"] == r[1]["configHash"] == p.js("ZB.configHash"))
    p.click("recTab", "analysis")
    check("20판 전에는 미완료 표시", "미완료" in p.pg.locator(".status").inner_text())
    p.click("recTab", "experiment")
    with p.pg.expect_download() as d:
        p.click("csv", "experiment")
    text = pathlib.Path(d.value.path()).read_text(encoding="utf-8-sig").strip().splitlines()
    head = (ROOT / "tests" / "playtest.csv").read_text(encoding="utf-8-sig").strip().splitlines()[0]
    check("CSV 내보내기: 머리글이 playtest.csv 양식과 같고 2행", len(text) == 3 and text[0] == head, text[1])
    p.click("startExp", "A")
    check("다음 회차는 시드 1002", "1002" in p.pg.locator(".brief-win").inner_text())
    p.click("ready")
    p.pg.wait_for_function("ZB.test.machine.current === 'PLAYING'")
    p.pg.keyboard.press("Escape"); p.click("quit"); p.click("confirmYes")
    check("실험 중도 포기는 기록하지 않고 횟수만 남김", p.js("ZB.storage.experiment.records.length") == 2 and p.js("ZB.storage.experiment.aborted.A") == 1 and p.js("ZB.records.nextRun('A')") == 2)
    med = p.js("[ZB.records.median([3,1,2]), ZB.records.median([4,1,3,2])]")
    check("중앙값 계산", med == [2, 2.5])
    check("콘솔 오류 없음 (실험)", not p.errors, str(p.errors[:2]))
    p.close()


def test_rules_match(b, url):
    """룰북 숫자가 config를 따라 바뀌는지: 설정을 바꾼 사본을 주입해 확인한다."""
    p = Page(b, url)
    p.click("rulebook"); p.click("rbPage", 3, "aside")
    a = p.pg.locator("#rb-body").inner_text()
    p.click("rbPage", 4, "aside")
    a2 = p.pg.locator("#rb-body").inner_text()
    p.close()
    src = (ROOT / "js" / "config.js").read_text(encoding="utf-8").replace("cooldown: 15000", "cooldown: 17000").replace("blockScore: 200", "blockScore: 260")
    ctx = b.new_context(viewport={"width": 1366, "height": 768})
    serve(ctx)
    ctx.add_init_script(ENV)
    pg = ctx.new_page()
    pg.route("**/js/config.js", lambda r: r.fulfill(body=src, content_type="text/javascript; charset=utf-8"))
    pg.goto(url)
    pg.locator("#menu [data-action=rulebook]").click()
    pg.locator("aside [data-arg='3']").click()
    c = pg.locator("#rb-body").inner_text()
    pg.locator("aside [data-arg='4']").click()
    c2 = pg.locator("#rb-body").inner_text()
    check("config 값을 바꾸면 룰북도 함께 바뀜", "15초" in a and "17초" in c and "+200" in a2 and "+260" in c2 and "+200" not in c2)
    ctx.close()


def test_file(b):
    ctx = b.new_context(viewport={"width": 1366, "height": 768})
    pg = ctx.new_page()
    errs, reqs = [], []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("request", lambda r: reqs.append(r.url))
    pg.goto((ROOT / "index.html").as_uri())
    pg.locator("[data-action=start]").click()
    pg.locator("#ov-FIRSTRUN [data-action=startNow]").click()
    pg.locator("[data-action=ready]").click()
    pg.wait_for_timeout(4200)
    check("index.html을 더블클릭해 열어도 실행", pg.evaluate("document.body.dataset.state") == "PLAYING" and not errs, str(errs[:2]))
    check("외부 서버로 나가는 요청 0건", all(u.startswith("file:") or u.startswith("data:") for u in reqs), f"요청 {len(reqs)}건 모두 로컬")
    check("공개 화면에는 테스트 기능이 없음", pg.evaluate("typeof ZB.test") == "undefined")
    ctx.close()


def soak(b, url, minutes=10.2):
    """새로고침 없이 실제 시간으로 이어서 플레이한다. 승패와 관계없이 다시 플레이를 누른다."""
    p = Page(b, url)
    p.js("() => { window.__loads = performance.timeOrigin; }")
    # 공개판 기본 난이도로 실행한다
    p.battle({"mode": "normal", "multiplier": p.js("ZB.config.difficulty.defaultMultiplier"), "seed": 1234, "condition": None, "run": None})
    t0, rounds, log = time.time(), 0, []
    heap0 = p.js("performance.memory.usedJSHeapSize")
    print("시작", time.strftime("%Y-%m-%d %H:%M:%S"), flush=True)
    while time.time() - t0 < minutes * 60:
        # 세 판에 한 번은 손을 놓아 패배도 거치게 한다
        if rounds % 3 == 2:
            p.pg.wait_for_function("ZB.test.machine.current !== 'PLAYING'", timeout=130000)
        else:
            play_round(p)
        rounds += 1
        s = p.s()
        log.append((round(time.time() - t0), p.state, s["score"], s["hp"]))
        print(f"{log[-1][0]}초 경과, {rounds}번째 판 {p.state}, 점수 {s['score']}, 체력 {s['hp']}, 콘솔 오류 {len(p.errors)}", flush=True)
        p.click("replay")
        p.pg.wait_for_function("ZB.test.machine.current === 'PLAYING'")
    el = time.time() - t0
    p.js("() => { const s = ZB.test.game.s; s.schedule = []; s.packets.length = 0; }")
    before = p.s()["stats"]["malwareBlocked"]
    p.hit(p.spawn("malware", 2, 0.2))
    p.pg.keyboard.press("q")
    s = p.s()
    fps = p.js("() => new Promise(r => { let n = 0, t = performance.now(); (function f() { n++; performance.now() - t < 1000 ? requestAnimationFrame(f) : r(n); })(); })")
    print("종료", time.strftime("%Y-%m-%d %H:%M:%S"), flush=True)
    check("실제 10분 이상 연속 실행", el >= 600 and p.js("performance.timeOrigin === __loads"), f"{el:.0f}초, {rounds}판, 새로고침 없음")
    check("10분 뒤 클릭과 스킬 조작 가능", s["stats"]["malwareBlocked"] == before + 1 and s["scan"]["until"] > 0)
    check("10분 동안 콘솔 error 0건", not p.errors, str(p.errors[:3]))
    check("완료한 판 수와 저장된 기록 수 일치", p.js("ZB.storage.profile.totals.plays") == rounds, f"{rounds}판")
    check("10분 뒤 프레임 유지", fps >= 45, f"{fps}fps, JS 메모리 {heap0 // 1048576}MB → {p.js('performance.memory.usedJSHeapSize') // 1048576}MB")
    p.close()


def main():
    shots = None
    if "--shots" in sys.argv:
        shots = sys.argv[sys.argv.index("--shots") + 1]
        pathlib.Path(shots).mkdir(parents=True, exist_ok=True)
    only = sys.argv[sys.argv.index("--only") + 1].split(",") if "--only" in sys.argv else None
    url = URL
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel="chrome")
        print("Chrome", b.version)
        if "--soak" in sys.argv:
            soak(b, url)
        else:
            tests = {"core": lambda: test_core(b, url), "skills": lambda: test_skills(b, url), "layout": lambda: test_layout(b, url, shots), "input": lambda: test_input(b, url),
                     "stability": lambda: test_stability(b, url), "tutorial": lambda: test_tutorial(b, url), "storage": lambda: test_storage(b, url), "names": lambda: test_names(b, url), "effects": lambda: test_effects(b, url),
                     "experiment": lambda: test_experiment(b, url), "rules": lambda: test_rules_match(b, url), "file": lambda: test_file(b), "rounds": lambda: test_rounds(b, url)}
            for name, fn in tests.items():
                if only and name not in only:
                    continue
                try:
                    fn()
                except Exception as e:  # 한 묶음이 멈춰도 나머지를 계속 검사한다
                    check(f"{name} 묶음 실행", False, str(e)[:400])
        b.close()
    bad = [r for r in results if not r[1]]
    print(f"\n합계 {len(results)}건, 통과 {len(results) - len(bad)}건, 실패 {len(bad)}건")
    for r in bad:
        print("  실패:", r[0], r[2])
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
