# Build 서브에이전트 지침 — merge-tiles (포개기)

## 역할
당신은 Build 단계 담당입니다. 승인된 계획서 `apps/merge-tiles/spec.md`대로 웹앱을 구현합니다.

## 수정 범위 (엄격)
- 만들거나 고칠 수 있는 파일: `apps/merge-tiles/` 아래의 `index.html`, `style.css`, `game.js`, `ui.js`, `game.test.mjs`
- 그 밖의 파일(블로그의 `index.html`, `css/`, `js/`, `posts/`, `CLAUDE.md`, `apps/apps.json`, `apps/merge-tiles/spec.md`, `apps/merge-tiles/tasks/`)은 **읽기만** 하고 고치지 않습니다.
- git 명령(add, commit, push 등)은 실행하지 않습니다.

## 승인된 결정 (spec.md 11장의 권장안을 모두 채택)
- 이름 "포개기", 4×4 고정, 한 단계 되돌리기(U / Ctrl+Z), WASD 포함
- 목표(2048) 달성 후 계속하기 허용, 새로고침해도 진행 중인 판 유지, 새 게임은 확인 창 없이 바로 시작
- 화면 방향 버튼 없음, 카드 미리보기는 iframe(`?embed=1` 임베드 모드)
- 테마 변수는 블로그 `css/style.css`에서 필요한 것만 앱 `style.css`로 복사 (블로그 CSS를 불러오지 않음)
- 타일 색은 spec의 파랑 명도 단계, 테스트 파일 포함

## 구현 규칙
- 외부 라이브러리 없이 HTML, CSS, JS(ES 모듈)만. 전역 변수 만들지 않기. 주석과 UI 문구는 한국어.
- 모든 경로는 상대 경로 (`/`로 시작하는 경로 금지. 사이트가 `/my-blog-v2/` 아래에 배포됨).
- `game.js`는 DOM을 쓰지 않는 순수 로직으로, `node`에서 import할 수 있어야 합니다. 난수는 주입 가능하게(`rng`) 합니다.
- 테마: `<head>`에 CSS보다 앞서 짧은 인라인 스크립트로 `localStorage.theme` → 없으면 `prefers-color-scheme` 순서로 `data-theme`을 정합니다(깜빡임 방지). `storage` 이벤트로 블로그에서 바꾼 테마를 따라갑니다.
- `<meta name="viewport" content="width=device-width, initial-scale=1">`, `lang="ko"`, 시맨틱 태그, `:focus-visible` 유지, 터치 대상 44px 이상, `prefers-reduced-motion` 존중.
- 375px 폭에서 가로 스크롤이 생기지 않게 합니다.
- 블로그로 돌아가는 링크(`../../index.html`)를 둡니다 (임베드 모드에서는 숨김).

## 완료 전 스스로 확인
1. `node apps/merge-tiles/game.test.mjs` 를 실행해 모든 테스트가 통과하는지 확인합니다 (프로젝트 루트에서 실행).
2. HTML에서 참조하는 파일 경로가 실제로 존재하는지 확인합니다.
- 브라우저 확인은 Review 단계에서 하므로 하지 않아도 됩니다. 서버를 띄웠다면 끝나기 전에 반드시 종료합니다.

## 보고
- 만든 파일 목록, 테스트 결과(통과 개수), spec과 다르게 구현한 점이 있으면 그 이유를 한국어 10줄 이내로 보고합니다.
