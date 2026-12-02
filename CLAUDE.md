# ZERO BREACH

120초 사이버 방어 브라우저 게임. 빌드 없이 여는 정적 사이트다. SKT ALEPH 과제 2.

## 실행과 검사

- 실행: `index.html`을 브라우저로 연다.
- 자동 검사: `pip install playwright` 뒤 `python tests/browser_test.py` (설치된 Chrome 사용)
- 묶음 하나만: `--only core,skills` / 10분 검사: `--soak` / 화면 캡처: `--shots 폴더`

## 지킬 것

- 규칙과 수치는 `js/config.js`에서만 바꾼다. 룰북, HUD, 결과 화면에 숫자를 직접 쓰지 않는다.
- 규칙 수치를 바꾸면 `configVersion`을 올린다. 난이도 실험을 시작한 뒤에는 `difficulty` 이외의 값을 바꾸지 않는다. 바꾸면 설정 지문이 달라져 이전 기록과 비교할 수 없다.
- `game.js`는 DOM과 Canvas를 모른다. 결과는 이벤트 버스로 알리고 `ui.js`, `effects.js`, `audio.js`가 받는다.
- 시간 계산은 세션의 `elapsed`(전투 시간)만 쓴다. `setTimeout`이나 벽시계로 게임을 진행하지 않는다.
- 생성 일정은 시드 난수로 시작 전에 전부 정한다. 효과에는 `Math.random`을 쓰고 둘을 섞지 않는다.
- 입력 리스너는 `input.js`에서 한 번만 등록한다. 버튼은 `data-action` 이름으로 `main.js`의 `actions`에 연결한다.
- 외부 요청, 외부 폰트, 프레임워크를 넣지 않는다. ES 모듈도 쓰지 않는다(`file://`에서 열려야 한다).
- 화면 크기 단위는 rem이며 1rem이 논리 좌표 100이다.
- 실제로 수행한 검사만 통과로 적는다. 20회 플레이 기록과 최종 난이도는 사람이 정한다.
- 개인정보, 로컬 경로, 계정 이름을 파일에 남기지 않는다.
