// 메인 페이지의 웹앱 카드 목록 (apps/apps.json을 읽어 그림)

import { SLUG_RE, el, fetchText, notice, renderTags } from './common.js';

const listEl = document.getElementById('app-list');

/** 상대 경로만 허용 (사이트가 /my-blog-v2/ 아래에 배포되므로 /로 시작하는 경로와 외부 주소는 막음) */
function safePath(value) {
  const path = String(value ?? '');
  if (!path || /^[a-z][a-z0-9+.-]*:/i.test(path) || path.startsWith('/') || path.startsWith('\\')) return null;
  return path;
}

function renderPreview(app) {
  const preview = app.preview || {};
  const src = safePath(preview.src);
  if (!src) return null;

  if (preview.type === 'image') {
    return el('img', {
      class: 'app-card__image',
      src,
      alt: preview.alt || `${app.title} 미리보기`,
      loading: 'lazy',
    });
  }

  const frame = el('iframe', {
    src,
    title: `${app.title} 미리보기`,
    loading: 'lazy',
  });
  frame.addEventListener('load', () => fitFrame(frame));
  return el('div', { class: 'app-card__frame' }, [frame]);
}

/** 같은 사이트의 웹앱이면 iframe 높이를 내용에 맞춰 늘림 (안쪽 스크롤 없이 전체가 보이게) */
function fitFrame(frame) {
  let doc;
  try {
    doc = frame.contentDocument;
  } catch {
    return; // 다른 출처라 읽을 수 없으면 CSS 기본 높이를 그대로 씀
  }
  if (!doc?.documentElement) return;

  // body는 내용 높이만큼만 커지므로(화면 높이에 맞추지 않음), iframe 높이를 바꿔도 다시 커지는 반복이 생기지 않음
  const resize = () => {
    const style = doc.defaultView.getComputedStyle(doc.body);
    const height = doc.body.getBoundingClientRect().height + parseFloat(style.marginTop) + parseFloat(style.marginBottom);
    if (height > 0) {
      frame.style.height = `${Math.ceil(height)}px`;
      frame.parentElement.style.height = 'auto';
    }
  };
  resize();
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(resize);
    observer.observe(doc.body);
  }
}

function renderCard(app) {
  const path = safePath(app.path);
  const tags = el('ul', { class: 'tags', 'aria-label': '태그' });
  renderTags(tags, Array.isArray(app.tags) ? app.tags.map(String) : []);

  return el('li', { class: 'app-card' }, [
    el('article', {}, [
      el('h3', { class: 'app-card__title' }, [
        path ? el('a', { href: path, text: app.title }) : app.title,
      ]),
      app.subtitle && el('p', { class: 'app-card__subtitle', text: app.subtitle }),
      app.description && el('p', { class: 'app-card__desc', text: app.description }),
      renderPreview(app),
      el('div', { class: 'app-card__footer' }, [
        tags,
        path && el('a', { class: 'app-card__open', href: path, text: '전체 화면으로 열기' }),
      ]),
    ]),
  ]);
}

async function main() {
  if (!listEl) return;
  let apps;
  try {
    apps = JSON.parse(await fetchText('apps/apps.json'));
    if (!Array.isArray(apps)) throw new Error('apps.json은 배열이어야 합니다.');
  } catch (error) {
    console.error(error);
    listEl.replaceChildren(el('li', { class: 'notice' }, notice('웹앱 목록을 불러오지 못했습니다.')));
    return;
  }

  const valid = apps.filter((app) => app && typeof app.title === 'string' && SLUG_RE.test(String(app.slug)));
  if (!valid.length) {
    listEl.replaceChildren(el('li', { class: 'notice' }, notice('아직 웹앱이 없습니다.')));
    return;
  }
  listEl.replaceChildren(...valid.map(renderCard));
}

main();
