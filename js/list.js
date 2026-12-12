// 글 목록 페이지

import { parseFrontMatter } from './markdown.js';
import { SLUG_RE, el, fetchText, formatDate, makeExcerpt, notice, renderTags, toTags } from './common.js';

const listEl = document.getElementById('post-list');

function showNotice(...lines) {
  listEl.replaceChildren(el('li', { class: 'notice' }, notice(...lines)));
}

async function loadPost(slug) {
  const { data, body } = parseFrontMatter(await fetchText(`posts/${slug}.md`));
  return {
    slug,
    title: data.title || slug,
    date: String(data.date || ''),
    tags: toTags(data.tags),
    summary: data.summary || makeExcerpt(body),
  };
}

function renderCard(post) {
  const tags = el('ul', { class: 'tags', 'aria-label': '태그' });
  renderTags(tags, post.tags);

  return el('li', { class: 'post-card' }, [
    el('article', {}, [
      el('h2', { class: 'post-card__title' }, [
        el('a', {
          class: 'post-card__link',
          href: `post.html?slug=${encodeURIComponent(post.slug)}`,
          text: post.title,
        }),
      ]),
      post.date && el('p', { class: 'post-card__meta' }, [el('time', { datetime: post.date, text: formatDate(post.date) })]),
      post.summary && el('p', { class: 'post-card__summary', text: post.summary }),
      tags,
    ]),
  ]);
}

async function main() {
  let slugs;
  try {
    slugs = JSON.parse(await fetchText('posts/posts.json'));
    if (!Array.isArray(slugs)) throw new Error('posts.json은 배열이어야 합니다.');
  } catch (error) {
    console.error(error);
    showNotice('글 목록을 불러오지 못했습니다.', '로컬 서버로 열었는지, posts/posts.json이 올바른지 확인해 주세요.');
    return;
  }

  const valid = slugs.filter((slug) => typeof slug === 'string' && SLUG_RE.test(slug));
  const results = await Promise.allSettled(valid.map(loadPost));
  const posts = [];
  results.forEach((result, idx) => {
    if (result.status === 'fulfilled') posts.push(result.value);
    else console.warn(`'${valid[idx]}' 글을 불러오지 못했습니다:`, result.reason);
  });

  if (!posts.length) {
    showNotice('아직 글이 없습니다.');
    return;
  }

  // 최신 글이 위로 (YYYY-MM-DD 문자열은 사전순 비교로 정렬됨)
  // 날짜가 같으면 posts.json에서 뒤에 있는(나중에 추가한) 글이 위로
  const order = new Map(valid.map((slug, idx) => [slug, idx]));
  posts.sort((a, b) => b.date.localeCompare(a.date) || order.get(b.slug) - order.get(a.slug));
  listEl.replaceChildren(...posts.map(renderCard));
}

main();
