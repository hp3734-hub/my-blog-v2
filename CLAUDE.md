# CLAUDE.md

이 파일은 이 저장소에서 작업하는 Claude Code에게 프로젝트의 목표, 구조, 규칙을 알려줍니다.

## 프로젝트 개요

마크다운(`.md`) 파일로 쓴 글을 읽어서 블로그 웹사이트로 보여주는 정적 사이트입니다.

- **기술 스택:** 순수 HTML, CSS, JavaScript (ES2020+)만 사용합니다.
- **금지:** React, Vue, Svelte 같은 프레임워크, Tailwind/Bootstrap 같은 CSS 프레임워크, jQuery, 번들러(Webpack, Vite 등), npm 런타임 의존성.
- **마크다운 파서도 직접 구현합니다** (`js/markdown.js`). 외부 라이브러리(marked, markdown-it 등)를 CDN으로 불러오지 않습니다.
- 빌드 과정 없이 정적 파일 서버만 있으면 동작해야 합니다.

## 디렉터리 구조

```
my-blog/
├── index.html          # 글 목록 페이지
├── post.html           # 글 상세 페이지 (?slug=파일명 으로 글 지정)
├── css/
│   └── style.css       # 전체 스타일 (CSS 변수로 라이트/다크 테마)
├── js/
│   ├── markdown.js     # 마크다운 → HTML 변환기 (프론트매터 파싱 포함)
│   ├── common.js       # 공용 도구 (slug 검사, fetch, 날짜 형식, 요소 생성)
│   ├── theme.js        # 다크 모드 토글 및 저장
│   ├── list.js         # 목록 페이지 렌더링
│   └── post.js         # 상세 페이지 렌더링
├── posts/
│   ├── posts.json      # 글 목록 매니페스트 (파일명 배열)
│   ├── images/         # 글에 넣는 이미지
│   └── *.md            # 블로그 글
├── serve.mjs           # 개발용 정적 서버 (Node 기본 모듈만 사용)
├── .claude/launch.json # 미리보기용 서버 설정
└── CLAUDE.md
```

구조를 바꿀 필요가 생기면 이 문서도 함께 갱신합니다.

## 동작 방식

1. `index.html`이 `posts/posts.json`을 `fetch`로 읽어 글 파일 목록을 얻습니다.
2. 각 `.md` 파일을 불러와 프론트매터(제목, 날짜, 태그, 요약)를 파싱하고 날짜 내림차순으로 목록을 보여줍니다.
3. 글을 클릭하면 `post.html?slug=<파일명>`으로 이동하고, 해당 `.md`를 HTML로 변환해 렌더링합니다.

### 글 작성 형식

```markdown
---
title: 글 제목
date: 2026-12-12
tags: [javascript, 일상]
summary: 목록에 보일 한두 문장 요약
---

본문은 여기서부터 마크다운으로 작성합니다.
```

- 파일명이 곧 slug입니다 (예: `posts/hello-world.md` → `?slug=hello-world`). 파일명은 영문 소문자, 숫자, 하이픈만 씁니다.
- 새 글을 추가하면 `posts/posts.json`에도 파일명을 추가해야 합니다.
- 글 안의 상대 경로는 `.md` 파일 위치(`posts/`) 기준입니다. 이미지는 `images/사진.png`처럼 쓰고, 다른 글은 `다른-글.md`로 링크하면 상세 페이지 주소로 바뀝니다 (`js/post.js`의 `resolveLinks`).
- 밑줄 강조(`_기울임_`)는 바로 뒤에 글자가 붙으면 동작하지 않습니다. 조사가 붙을 때는 별표(`*기울임*을`)를 씁니다.

### 마크다운 지원 범위

`js/markdown.js`는 최소한 다음을 지원해야 합니다.

- 제목 `#`~`######`, 문단, 줄바꿈
- **굵게**, *기울임*, ~~취소선~~, `인라인 코드`
- 링크, 이미지
- 순서 있는/없는 목록 (중첩 포함)
- 인용문 `>`
- 코드 블록 (```언어 표기 → `class="language-xxx"`)
- 수평선 `---`
- 표 (GFM 스타일)

**보안:** 변환 전에 원문의 HTML 특수문자(`<`, `>`, `&`, `"`)를 이스케이프하고, 링크의 `javascript:` 스킴은 막습니다. `innerHTML`에는 변환기를 거친 결과만 넣습니다.

## 디자인 원칙

깔끔하고 읽기 좋은 디자인이 최우선입니다. 장식보다 가독성을 택합니다.

- **본문 폭:** 최대 약 `68ch` (한 줄 65~75자). 가운데 정렬.
- **글꼴:** 시스템 폰트 스택. 한글을 고려해 `"Pretendard", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif` 순서. 코드는 `ui-monospace, "SFMono-Regular", Consolas, monospace`.
- **본문 크기와 행간:** `font-size: 1.0625rem`(17px) 전후, `line-height: 1.75`. 한글은 `word-break: keep-all`.
- **여백:** 문단·제목 사이 여백을 넉넉히. 간격은 `rem` 기반 일정한 단계(0.5, 1, 1.5, 2, 3rem)로만 씁니다.
- **색:** 강조색은 한 가지만. 본문 대비는 WCAG AA(4.5:1) 이상.
- **코드 블록:** 배경색을 약간 다르게, 가로 스크롤 허용(`overflow-x: auto`), 둥근 모서리.
- 애니메이션은 테마 전환 등 최소한으로, `prefers-reduced-motion`을 존중합니다.

## 다크 모드

- 모든 색은 `:root`의 CSS 변수(`--bg`, `--text`, `--muted`, `--accent`, `--border`, `--code-bg` 등)로 정의하고, `[data-theme="dark"]`에서 덮어씁니다. 컴포넌트 CSS에 색상값을 직접 쓰지 않습니다.
- 초기 테마 결정 순서: `localStorage`에 저장된 값 → 없으면 `prefers-color-scheme`.
- 헤더에 토글 버튼을 둡니다 (`aria-label` 포함, 키보드로 조작 가능).
- 페이지가 처음 그려질 때 깜빡임(FOUC)을 막기 위해, 테마를 정하는 짧은 인라인 스크립트를 `<head>` 안 CSS보다 앞에 둡니다.
- 다크 모드 배경은 순수 검정(`#000`) 대신 짙은 회색 계열, 글자는 순수 흰색 대신 약간 낮춘 밝기를 씁니다.

## 반응형 / 모바일

- **모바일 우선**으로 작성하고, 넓은 화면은 `min-width` 미디어 쿼리로 확장합니다.
- `<meta name="viewport" content="width=device-width, initial-scale=1">` 필수.
- 좌우 여백은 모바일에서 최소 `1rem`, 본문이 화면 끝에 붙지 않게 합니다.
- 이미지·표·코드 블록이 화면 밖으로 넘치지 않게: `img { max-width: 100%; height: auto; }`, 표와 코드는 가로 스크롤 컨테이너로 감쌉니다.
- 버튼·링크 등 터치 대상은 최소 44×44px.
- 375px 폭에서 가로 스크롤이 생기지 않는지 확인합니다.

## 코딩 규칙

- HTML: 시맨틱 태그(`header`, `main`, `article`, `nav`, `footer`, `time`) 사용. `lang="ko"`.
- CSS: 파일 하나(`css/style.css`)를 기본으로, 클래스 이름은 간단한 BEM 스타일(`post-card__title`).
- JS: ES 모듈(`<script type="module">`), `const`/`let`, `async/await`. 전역 변수 만들지 않기.
- 오류 처리: 글을 찾지 못하거나 `fetch`가 실패하면 사용자에게 읽을 수 있는 안내 문구를 보여줍니다.
- 주석과 UI 문구는 한국어로 씁니다.
- 접근성: 이미지 `alt`, 충분한 색 대비, 포커스 표시(`:focus-visible`)를 지우지 않습니다.

## 로컬에서 실행

`fetch`를 쓰기 때문에 `file://`로 직접 열면 동작하지 않습니다. 정적 서버로 실행합니다.
이 PC에는 Python이 설치되어 있지 않으므로, 설치할 것이 없는 Node 서버를 씁니다.

```powershell
node serve.mjs
```

그다음 브라우저에서 `http://localhost:8000`을 엽니다.

## 배포 (GitHub Pages)

- **저장소:** https://github.com/hp3734-hub/my-blog-v2 (공개, 기본 브랜치 `main`)
- **사이트:** https://hp3734-hub.github.io/my-blog-v2/
- **방식:** `main` 브랜치의 루트(`/`)를 그대로 배포합니다. 빌드 단계나 GitHub Actions는 없고, `git push` 후 1~2분 뒤 반영됩니다.
- **`.nojekyll`을 지우지 않습니다.** 이 파일이 없으면 GitHub Pages의 Jekyll이 프론트매터가 있는 `posts/*.md`를 HTML로 바꿔 버려서, 블로그가 원본 `.md`를 `fetch`하지 못합니다.
- **경로는 상대 경로로 씁니다.** 사이트가 도메인 루트가 아니라 `/my-blog-v2/` 아래에 있으므로, `/css/style.css`처럼 `/`로 시작하는 경로는 깨집니다.
- **이름이 비슷한 다른 저장소 주의:** 같은 계정의 `hp3734-hub/my-blog`는 별개 프로젝트(웹앱 포트폴리오)이고 따로 배포 중입니다. 그쪽으로 푸시하지 않습니다.
- **커밋 작성자 이메일:** 공개 저장소이므로 이 저장소에는 GitHub noreply 주소(`363849275+hp3734-hub@users.noreply.github.com`)를 씁니다 (`git config user.email`, 저장소 단위 설정).

## 변경 후 확인할 것

- 라이트/다크 모드 양쪽에서 목록·상세 페이지가 잘 보이는지
- 모바일 폭(375px)과 데스크톱 폭에서 레이아웃이 깨지지 않는지
- 샘플 글에서 마크다운 요소(표, 코드, 목록, 인용문)가 모두 올바르게 렌더링되는지
- 브라우저 콘솔에 오류가 없는지
