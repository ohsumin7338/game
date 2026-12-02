# ZERO BREACH

**DETECT. DEFEND. SURVIVE.**

120초 동안 CORE SERVER를 지키는 2D 사이버 방어 액션 게임입니다. 파란색 패킷은 통과시키고, 빨간색과 주황색 패킷은 서버에 닿기 전에 클릭해 차단하세요.

## 실행

`index.html`을 브라우저로 여세요. 설치, 로그인, 서버가 필요 없습니다. PC Chrome에서 검사했습니다.

## 조작

| 조작 | 동작 |
|---|---|
| 왼쪽 클릭 | 패킷 차단 |
| Q | SCAN. 모든 패킷 감속 |
| E | FIREWALL. 서버 보호막 |
| Space | EMP. 충전 100%일 때 모든 위협 제거 |
| Esc | 일시정지와 재개 |
| 방향키, Enter | 키보드로 패킷 선택, 차단 |

## 구조

```text
index.html        화면 진입점
css/              base(공통 부품) layout(배치·설정·기록) menu game rulebook effects responsive
js/config.js      모든 규칙과 수치
js/state.js       이벤트 버스, 상태 기계
js/game.js        규칙 시뮬레이션 (DOM을 모름)
js/packets.js     경로, 시드 기반 생성 일정, 클릭 판정
js/skills.js      스킬 상태
js/renderer.js    전투 화면 / scene.js 타이틀 배경 / glyphs.js 표제 글자 / icons.js 아이콘·등급
js/effects.js     시각 효과 / audio.js 효과음 합성
js/input.js       입력 / ui.js 화면·HUD / rulebook.js / tutorial.js / records.js 기록·실험
js/storage.js     저장과 손상 복구
js/main.js        상태 전이와 단일 게임 루프
tests/            자동 검사, 검사 기록, 실험 양식 (배포 제외)
docs/             설계, 과제 기준 대조, 제출문 양식 (배포 제외)
```

## 데이터

닉네임, 기록, 설정은 사용하는 브라우저의 localStorage에만 저장합니다. 외부로 전송하는 데이터가 없습니다.

## 제작물

그래픽, 표제 글자, 효과음은 모두 코드로 직접 만들었습니다. 외부 이미지, 음원, 폰트 파일을 포함하지 않으며 본문 글꼴은 운영체제에 설치된 글꼴을 씁니다.
