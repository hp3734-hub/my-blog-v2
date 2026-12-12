// 글 상세 페이지

import { markdownToHtml, parseFrontMatter } from './markdown.js';
import { SLUG_RE, el, fetchText, formatDate, notice, renderTags, toTags } from './common.js';

const article = document.getElementById('post');
const titleEl = document.getElementById('post-title');
const metaEl = document.getElementById('post-meta');
const tagsEl = document.getElementById('post-tags');
const contentEl = document.getElementById('post-content');
const siteName = document.querySelector('.site-title')?.textContent.trim() || '';

const POSTS_BASE = new URL('posts/', location.href);

/** 스킴·루트 경로·해시·쿼리가 아닌 상대 주소인지 */
const isRelative = (url) => Boolean(url) && !/^(?:[a-z][a-z0-9+.-]*:|\/|#|\?)/i.test(url);

/**
 * 마크다운 안의 상대 경로는 .md 파일 위치(posts/) 기준으로 해석합니다.
 * 다른 글로 가는 링크(other-post.md)는 상세 페이지 주소로 바꿉니다.
 */
function resolveLinks(root) {
  for (const img of root.querySelectorAll('img[src]')) {
    const src = img.getAttribute('src');
    if (isRelative(src)) img.setAttribute('src', new URL(src, POSTS_BASE).href);
  }
  for (const a of root.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href');
    if (!isRelative(href)) continue;
    const m = href.match(/^(?:\.\/)?([a-z0-9-]+)\.md(#.*)?$/);
    a.setAttribute('href', m ? `post.html?slug=${m[1]}${m[2] ?? ''}` : new URL(href, POSTS_BASE).href);
  }
}

/** 한국어 기준 분당 약 500자 */
function readingMinutes(text) {
  return Math.max(1, Math.round(text.replace(/\s+/g, '').length / 500));
}

function showError(title, ...lines) {
  document.title = siteName ? `${title} | ${siteName}` : title;
  titleEl.textContent = title;
  metaEl.replaceChildren();
  tagsEl.replaceChildren();
  contentEl.replaceChildren(el('div', { class: 'notice' }, notice(...lines)));
  article.removeAttribute('aria-busy');
}

async function main() {
  const slug = new URLSearchParams(location.search).get('slug');
  if (!slug || !SLUG_RE.test(slug)) {
    showError('잘못된 주소입니다', '글 주소가 올바르지 않습니다.', '목록에서 글을 다시 골라 주세요.');
    return;
  }

  let text;
  try {
    text = await fetchText(`posts/${slug}.md`);
  } catch (error) {
    console.error(error);
    if (error.status === 404) {
      showError('글을 찾을 수 없습니다', `'${slug}' 글이 없거나 삭제되었습니다.`);
    } else {
      showError('글을 불러오지 못했습니다', '잠시 후 다시 시도해 주세요.', '로컬 서버로 열었는지도 확인해 주세요.');
    }
    return;
  }

  const { data, body } = parseFrontMatter(text);
  const title = data.title || slug;
  document.title = siteName ? `${title} | ${siteName}` : title;
  titleEl.textContent = title;

  // 이미지가 잘못된 경로로 먼저 요청되지 않도록 <template> 안에서 경로를 고친 뒤 붙임
  const template = document.createElement('template');
  template.innerHTML = markdownToHtml(body);
  resolveLinks(template.content);
  contentEl.replaceChildren(template.content);

  const meta = [];
  if (data.date) meta.push(el('span', {}, [el('time', { datetime: String(data.date), text: formatDate(data.date) })]));
  meta.push(el('span', { text: `${readingMinutes(contentEl.textContent)}분 읽기` }));
  metaEl.replaceChildren(...meta);
  renderTags(tagsEl, toTags(data.tags));
  tagsEl.setAttribute('aria-label', '태그');

  if (data.summary) {
    const desc = document.querySelector('meta[name="description"]') || el('meta', { name: 'description' });
    desc.setAttribute('content', data.summary);
    document.head.append(desc);
  }

  article.removeAttribute('aria-busy');

  // 주소에 #제목이 있으면 렌더링 후 그 위치로 이동
  if (location.hash) {
    document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  }
}

main();
