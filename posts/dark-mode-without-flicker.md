---
title: 깜빡임 없는 다크 모드 만들기
date: 2026-12-12
tags: [CSS, JavaScript, 다크 모드]
summary: 다크 모드를 켜 둔 채 새로고침하면 화면이 잠깐 하얗게 번쩍이는 문제가 있습니다. 이 블로그에서 그 문제를 어떻게 막았는지 정리합니다.
---

다크 모드를 처음 붙였을 때 거슬리는 점이 하나 있었습니다. 어두운 테마를 골라 둔 상태로 새로고침하면, 화면이 **아주 잠깐 하얗게 번쩍인 뒤** 어두워지는 것이었습니다.

## 왜 번쩍일까

브라우저는 HTML을 위에서부터 읽으며 화면을 그립니다. 테마를 정하는 코드가 페이지 끝의 스크립트에 있으면 순서가 이렇게 됩니다.

1. CSS를 읽고 기본(라이트) 색으로 화면을 그림
2. 스크립트가 실행되어 저장된 테마를 확인
3. 다크 테마로 바꾸고 다시 그림

1번과 3번 사이의 짧은 순간이 번쩍임으로 보입니다.

## 해결: 테마를 가장 먼저 정하기

테마를 정하는 짧은 코드를 `<head>` 안, CSS보다 **앞에** 둡니다. 모듈 스크립트가 아니라 일반 인라인 스크립트여야 바로 실행됩니다.

```html
<script>
  (function () {
    var t = null;
    try { t = localStorage.getItem('theme'); } catch (e) {}
    if (t !== 'light' && t !== 'dark') {
      t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    document.documentElement.dataset.theme = t;
  })();
</script>
<link rel="stylesheet" href="css/style.css">
```

이렇게 하면 첫 화면을 그리기 전에 `<html data-theme="dark">`가 이미 정해져 있어서 번쩍임이 사라집니다.

> `localStorage`는 사생활 보호 모드 같은 환경에서 오류를 낼 수 있어서 `try`로 감쌌습니다.

## 색은 CSS 변수로만

테마마다 CSS를 따로 쓰지 않고, 색을 변수로 정의한 뒤 다크 테마에서 값만 바꿉니다.

```css
:root {
  --bg: #fdfdfc;
  --text: #1f2328;
  color-scheme: light;
}

[data-theme="dark"] {
  --bg: #16181d;
  --text: #e6e6e6;
  color-scheme: dark;
}

body {
  background: var(--bg);
  color: var(--text);
}
```

`color-scheme`을 함께 지정하면 스크롤바나 체크박스 같은 브라우저 기본 요소도 테마에 맞춰집니다.

## 테마를 고르는 순서

| 순서 | 기준 | 설명 |
|:---:|:-----|:-----|
| 1 | 직접 고른 값 | 버튼으로 바꾼 테마를 `localStorage`에 저장 |
| 2 | 시스템 설정 | 저장된 값이 없으면 `prefers-color-scheme`을 따름 |

직접 고른 적이 없다면, 운영체제에서 다크 모드를 켜고 끌 때 블로그도 바로 따라 바뀝니다.

## 정리

- 테마를 정하는 코드는 `<head>`에서 CSS보다 먼저 실행한다.
- 색은 CSS 변수로만 쓰고, 테마별로 값만 바꾼다.
- 사용자가 고른 값이 시스템 설정보다 우선한다.

작은 차이지만, 밤에 블로그를 여는 사람의 눈은 꽤 편해집니다. 전체 문법은 [마크다운 문법 안내](markdown-guide.md)에서 볼 수 있습니다.
