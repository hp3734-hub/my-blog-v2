# Build 서브에이전트 지침 — pixel-editor (콕콕)

## 역할
당신은 Build 단계 담당입니다. 승인된 계획서 `apps/pixel-editor/spec.md`대로 웹앱을 구현합니다.

## 수정 범위 (엄격)
- 만들거나 고칠 수 있는 파일: `apps/pixel-editor/` 아래의 `index.html`, `style.css`, `editor.js`, `ui.js`, `editor.test.mjs`
- 그 밖의 파일(블로그의 `index.html`, `css/`, `js/`, `posts/`, `CLAUDE.md`, `apps/apps.json`, `apps/merge-tiles/`, `apps/pixel-editor/spec.md`, `apps/pixel-editor/tasks/`)은 **읽기만** 하고 고치지 않습니다.
- git 명령(add, commit, push 등)은 실행하지 않습니다.

## 승인된 결정 (spec.md 12장의 권장안을 모두 채택)
- 이름 "콕콕", 16×16 고정, 도구는 연필·지우개·채우기(4방향)·스포이트(고른 뒤 연필로 복귀)
- 기본 16색 + 내 색 8칸 저장, 되돌리기/다시 하기 50단계(새로고침하면 기록은 사라짐)
- 전체 지우기는 확인 없이 지우고 되돌리기로 복구, 오른쪽 클릭은 지우개
- PNG는 투명 배경만, 배율 1·8·16·32배 선택(기본 16배), 자동 저장 넣기
- 격자 확대 기능은 넣지 않음, 격자 키보드 탐색 넣기
- 카드 미리보기는 iframe(`?embed=1` 임베드 모드)
- 테마 변수는 블로그 `css/style.css`에서 필요한 것만 앱 `style.css`로 복사 (블로그 CSS를 불러오지 않음)
- 테스트 파일 포함

## 구현 규칙
- 외부 라이브러리 없이 HTML, CSS, JS(ES 모듈)만. 전역 변수 만들지 않기. 주석과 UI 문구는 한국어.
- 모든 경로는 상대 경로 (`/`로 시작하는 경로 금지. 사이트가 `/my-blog-v2/` 아래에 배포됨).
- `editor.js`는 DOM을 쓰지 않는 순수 로직으로, `node`에서 import할 수 있어야 합니다.
- 테마: `<head>`에 CSS보다 앞서 짧은 인라인 스크립트로 `localStorage.theme` → 없으면 `prefers-color-scheme` 순서로 `data-theme`을 정합니다(깜빡임 방지). `storage` 이벤트로 블로그에서 바꾼 테마를 따라갑니다.
- 키보드 단축키는 `event.code`를 먼저 보고 없으면 `event.key`를 씁니다 (한글 입력 상태에서도 동작하게). 입력 칸(`input`)에 포커스가 있을 때는 단축키를 가로채지 않습니다.
- `<meta name="viewport" content="width=device-width, initial-scale=1">`, `lang="ko"`, 시맨틱 태그, `:focus-visible` 유지, 터치 대상 44px 이상, `prefers-reduced-motion` 존중.
- 375px 폭에서 가로 스크롤이 생기지 않게 합니다.
- body에 `min-height: 100vh` 같은 화면 높이 기준 크기를 주지 않습니다 (메인 페이지 카드가 iframe 높이를 내용에 맞춰 늘리기 때문).
- 사용자 입력(색 값 등)을 `innerHTML`에 넣지 않습니다. 색 값은 `#rrggbb` 형식인지 검사합니다. `localStorage`에서 읽은 값도 검사하고, 깨진 값이면 빈 그림으로 시작합니다.
- 블로그로 돌아가는 링크(`../../index.html`)를 둡니다 (임베드 모드에서는 숨김).

## 완료 전 스스로 확인
1. 프로젝트 루트에서 `node apps/pixel-editor/editor.test.mjs`를 실행해 모든 테스트가 통과하는지 확인합니다.
2. `node --check apps/pixel-editor/ui.js`로 구문 검사를 합니다.
3. HTML에서 참조하는 파일 경로가 실제로 존재하는지 확인합니다.
- 브라우저 확인은 Review 단계에서 하므로 하지 않아도 됩니다. 서버를 띄웠다면 끝나기 전에 반드시 종료합니다.

## 보고
- 만든 파일 목록, 테스트 결과(통과 개수), spec과 다르게 구현한 점이 있으면 그 이유를 한국어 10줄 이내로 보고합니다.
