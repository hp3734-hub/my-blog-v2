// 목록·상세 페이지가 함께 쓰는 도구들

/** 글 파일 이름(slug)으로 허용하는 형식: 영문 소문자, 숫자, 하이픈 */
export const SLUG_RE = /^[a-z0-9-]+$/;

export async function fetchText(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) {
    const error = new Error(`${url} 요청 실패 (${res.status})`);
    error.status = res.status;
    throw error;
  }
  return res.text();
}

/** '2026-12-12' → '2026년 12월 12일' */
export function formatDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? '').trim());
  if (!m) return String(value ?? '');
  return `${Number(m[1])}년 ${Number(m[2])}월 ${Number(m[3])}일`;
}

/** 프론트매터의 tags 값을 문자열 배열로 정리 */
export function toTags(value) {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === 'string' && value.trim()) return value.split(',').map((t) => t.trim()).filter(Boolean);
  return [];
}

/** 요약이 없을 때 본문 첫 부분으로 요약을 만듦 */
export function makeExcerpt(body, max = 120) {
  const text = body
    .replace(/(```|~~~)[\s\S]*?\1/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !/^(#|>|\||[-*_]{3,}|!\[)/.test(line))
    .join(' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(^|\s)([-*+]|\d+\.)\s+/g, '$1')
    .replace(/[*_~`]/g, '');
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

/** 간단한 요소 생성 도우미. 글자는 textContent로 넣어 HTML로 해석되지 않게 함 */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === 'text') node.textContent = value;
    else if (key === 'class') node.className = value;
    else node.setAttribute(key, value);
  }
  for (const child of [].concat(children)) {
    if (child) node.append(child);
  }
  return node;
}

export function renderTags(list, tags) {
  list.replaceChildren(...tags.map((tag) => el('li', { class: 'tag', text: tag })));
}

/** 안내 문구 블록 */
export function notice(...lines) {
  return lines.map((line) => el('p', { text: line }));
}
