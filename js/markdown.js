// 마크다운 → HTML 변환기 (외부 라이브러리 없음)
//
// 원문의 HTML은 모두 이스케이프하므로, 마크다운 안에 쓴 <script> 같은 태그는
// 실행되지 않고 글자 그대로 보입니다.

const ESCAPE_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (ch) => ESCAPE_MAP[ch]);
}

/**
 * 맨 앞의 `---` 블록(프론트매터)을 읽어 { data, body }로 나눕니다.
 * 값이 [a, b] 형태면 배열로 바꿉니다.
 */
export function parseFrontMatter(text) {
  const src = String(text).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const match = src.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  if (!match) return { data: {}, body: src };

  const data = {};
  for (const line of match[1].split('\n')) {
    const idx = line.indexOf(':');
    if (idx < 1) continue;
    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();
    if (/^\[.*\]$/.test(value)) {
      value = value
        .slice(1, -1)
        .split(',')
        .map((v) => unquote(v.trim()))
        .filter(Boolean);
    } else {
      value = unquote(value);
    }
    data[key] = value;
  }
  return { data, body: src.slice(match[0].length) };
}

function unquote(v) {
  return v.replace(/^(["'])(.*)\1$/, '$2');
}

/** 마크다운 본문을 HTML 문자열로 바꿉니다. */
export function markdownToHtml(md) {
  const lines = String(md).replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
  const ctx = { ids: new Map() };
  return parseBlocks(lines, ctx, false);
}

/* ───────────── 블록 ───────────── */

const RE = {
  fence: /^ {0,3}(`{3,}|~{3,})[ \t]*([^`\s]*)/,
  heading: /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/,
  hr: /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/,
  quote: /^ {0,3}> ?/,
  list: /^( *)([-*+]|\d{1,9}[.)])[ \t]+(.*)$/,
  tableSep: /^ {0,3}\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/,
};

const indentOf = (line) => line.match(/^ */)[0].length;

function isTableStart(lines, i) {
  return (
    i + 1 < lines.length &&
    lines[i].includes('|') &&
    lines[i + 1].includes('|') &&
    RE.tableSep.test(lines[i + 1])
  );
}

function isBlockStart(lines, i) {
  const line = lines[i];
  return (
    RE.fence.test(line) ||
    RE.heading.test(line) ||
    RE.hr.test(line) ||
    RE.quote.test(line) ||
    RE.list.test(line) ||
    isTableStart(lines, i)
  );
}

/**
 * @param {string[]} lines
 * @param {{ids: Map<string, number>}} ctx  제목 id 중복 방지용
 * @param {boolean} tight  true면 문단을 <p>로 감싸지 않음 (촘촘한 목록 항목용)
 */
function parseBlocks(lines, ctx, tight) {
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    let m;

    // 코드 블록
    if ((m = line.match(RE.fence))) {
      const ch = m[1][0] === '`' ? '`' : '~';
      const close = new RegExp(`^ {0,3}${ch}{${m[1].length},}[ \\t]*$`);
      const lang = m[2].replace(/[^\w+#.-]/g, '');
      const buf = [];
      i++;
      while (i < lines.length && !close.test(lines[i])) buf.push(lines[i++]);
      i++; // 닫는 펜스 건너뛰기
      const cls = lang ? ` class="language-${escapeHtml(lang)}"` : '';
      const label = lang ? ` data-lang="${escapeHtml(lang)}"` : '';
      out.push(
        `<div class="scroll-x code-block"${label}><pre><code${cls}>${escapeHtml(buf.join('\n'))}</code></pre></div>`
      );
      continue;
    }

    // 제목
    if ((m = line.match(RE.heading))) {
      const level = m[1].length;
      const text = (m[2] || '').trim();
      out.push(`<h${level} id="${uniqueId(text, ctx)}">${inline(text)}</h${level}>`);
      i++;
      continue;
    }

    // 수평선 (목록보다 먼저 검사: "- - -"도 수평선)
    if (RE.hr.test(line)) {
      out.push('<hr>');
      i++;
      continue;
    }

    // 인용문
    if (RE.quote.test(line)) {
      const buf = [];
      while (i < lines.length) {
        const l = lines[i];
        if (RE.quote.test(l)) {
          buf.push(l.replace(RE.quote, ''));
        } else if (l.trim() && buf.length && buf[buf.length - 1].trim() && !isBlockStart(lines, i)) {
          buf.push(l); // '>' 없이 이어지는 줄
        } else {
          break;
        }
        i++;
      }
      out.push(`<blockquote>${parseBlocks(buf, ctx, false)}</blockquote>`);
      continue;
    }

    // 표
    if (isTableStart(lines, i)) {
      const head = splitRow(lines[i]);
      const aligns = splitRow(lines[i + 1]).map((c) => {
        const left = c.startsWith(':');
        const right = c.endsWith(':');
        return left && right ? 'center' : right ? 'right' : left ? 'left' : '';
      });
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) rows.push(splitRow(lines[i++]));

      const cell = (tag, text, k) =>
        `<${tag}${aligns[k] ? ` style="text-align:${aligns[k]}"` : ''}>${inline(text)}</${tag}>`;
      const thead = `<thead><tr>${head.map((c, k) => cell('th', c, k)).join('')}</tr></thead>`;
      const tbody = rows.length
        ? `<tbody>${rows
            .map((r) => `<tr>${head.map((_, k) => cell('td', r[k] ?? '', k)).join('')}</tr>`)
            .join('')}</tbody>`
        : '';
      out.push(`<div class="scroll-x"><table>${thead}${tbody}</table></div>`);
      continue;
    }

    // 목록
    if (RE.list.test(line)) {
      const res = parseList(lines, i, ctx);
      out.push(res.html);
      i = res.next;
      continue;
    }

    // 문단
    const buf = [line.trimStart()];
    i++;
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines, i)) buf.push(lines[i++].trimStart());
    const html = inline(buf.join('\n'));
    out.push(tight ? html : `<p>${html}</p>`);
  }

  return out.join('\n');
}

function splitRow(row) {
  return row
    .trim()
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, '|'));
}

function parseList(lines, start, ctx) {
  const first = lines[start].match(RE.list);
  const baseIndent = first[1].length;
  const ordered = /\d/.test(first[2]);
  const startNum = ordered ? parseInt(first[2], 10) : 1;
  const items = [];
  let loose = false;
  let i = start;

  const isSibling = (l) => {
    const m = l.match(RE.list);
    return m && m[1].length === baseIndent && /\d/.test(m[2]) === ordered && !RE.hr.test(l);
  };

  while (i < lines.length && isSibling(lines[i])) {
    const m = lines[i].match(RE.list);
    const contentIndent = m[1].length + m[2].length + 1;
    let text = m[3];
    let task = null;
    const taskMatch = text.match(/^\[([ xX])\][ \t]+/);
    if (taskMatch) {
      task = taskMatch[1] !== ' ';
      text = text.slice(taskMatch[0].length);
    }
    const itemLines = [text];
    i++;
    let sawBlank = false;

    while (i < lines.length) {
      const l = lines[i];
      if (!l.trim()) {
        let j = i + 1;
        while (j < lines.length && !lines[j].trim()) j++;
        if (j < lines.length && indentOf(lines[j]) > baseIndent) {
          // 빈 줄 뒤에도 같은 항목이 이어짐
          while (i < j) {
            itemLines.push('');
            i++;
          }
          sawBlank = true;
          continue;
        }
        if (j < lines.length && isSibling(lines[j])) {
          loose = true; // 항목 사이에 빈 줄 → 느슨한 목록
          i = j;
        }
        break;
      }
      const ind = indentOf(l);
      if (ind > baseIndent) {
        itemLines.push(l.slice(Math.min(ind, contentIndent)));
        i++;
        continue;
      }
      if (sawBlank || RE.list.test(l) || isBlockStart(lines, i)) break;
      itemLines.push(l.trim()); // 들여쓰기 없이 이어지는 줄
      i++;
    }

    if (sawBlank) loose = true;
    items.push({ lines: itemLines, task });
  }

  const tag = ordered ? 'ol' : 'ul';
  const startAttr = ordered && startNum !== 1 ? ` start="${startNum}"` : '';
  const hasTask = items.some((it) => it.task !== null);
  const lis = items
    .map((it) => {
      const body = parseBlocks(it.lines, ctx, !loose);
      if (it.task === null) return `<li>${body}</li>`;
      const box = `<input type="checkbox" disabled${it.task ? ' checked' : ''}> `;
      return `<li class="task-item">${box}${body}</li>`;
    })
    .join('');
  const cls = hasTask ? ' class="task-list"' : '';
  return { html: `<${tag}${startAttr}${cls}>${lis}</${tag}>`, next: i };
}

function uniqueId(text, ctx) {
  const base =
    text
      .toLowerCase()
      .replace(/[`*_~\[\]()]/g, '')
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .trim()
      .replace(/\s+/g, '-') || 'section';
  const count = ctx.ids.get(base) || 0;
  ctx.ids.set(base, count + 1);
  return count ? `${base}-${count}` : base;
}

/* ───────────── 인라인 ───────────── */

const EXTERNAL = ' target="_blank" rel="noopener noreferrer"';

/** 허용된 주소(http, https, mailto, 상대 경로)만 통과시키고 나머지는 '#'으로 바꿉니다. */
function safeUrl(url) {
  const check = url
    .replace(/&amp;/g, '&')
    .replace(/[\u0000- \u007f]/g, '')
    .toLowerCase();
  if (/^[a-z][a-z0-9+.-]*:/.test(check) && !/^(https?|mailto):/.test(check)) return '#';
  return url;
}

function inline(src) {
  const store = [];
  // 변환이 끝난 조각을 자리표시자로 빼 두어, 뒤 단계의 치환에서 보호합니다.
  const keep = (html) => `\u0000${store.push(html) - 1}\u0000`;

  let s = String(src).replace(/\u0000/g, '');

  // 1) 인라인 코드: 내용은 그대로 보여 줌
  s = s.replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g, (_, __, code) => keep(`<code>${escapeHtml(code.trim())}</code>`));

  // 2) 백슬래시 이스케이프: \* → *
  s = s.replace(/\\([\\`*_{}\[\]()#+\-.!~|>])/g, (_, ch) => keep(escapeHtml(ch)));

  // 3) 남은 원문의 HTML 이스케이프
  s = escapeHtml(s);

  // 4) 자동 링크 <https://...>
  s = s.replace(/&lt;((?:https?:\/\/|mailto:)[^\s]*?)&gt;/gi, (_, url) => {
    const ext = /^https?:/i.test(url) ? EXTERNAL : '';
    return keep(`<a href="${safeUrl(url)}"${ext}>${url}</a>`);
  });

  // 5) 이미지 ![alt](url "title")
  s = s.replace(/!\[([^\]]*)\]\(\s*([^\s)]+)(?:\s+&quot;(.*?)&quot;)?\s*\)/g, (_, alt, url, title) =>
    keep(`<img src="${safeUrl(url)}" alt="${alt}"${title ? ` title="${title}"` : ''} loading="lazy">`)
  );

  // 6) 링크 [text](url "title")
  s = s.replace(/\[([^\]]+)\]\(\s*([^\s)]+)(?:\s+&quot;(.*?)&quot;)?\s*\)/g, (_, label, url, title) => {
    const href = safeUrl(url);
    const ext = /^https?:\/\//i.test(href) ? EXTERNAL : '';
    return keep(`<a href="${href}"${title ? ` title="${title}"` : ''}${ext}>`) + label + keep('</a>');
  });

  // 7) 강조
  s = s.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^\p{L}\p{N}_])__(?=\S)([\s\S]*?\S)__(?![\p{L}\p{N}_])/gu, '$1<strong>$2</strong>');
  s = s.replace(/\*(?=\S)([\s\S]*?\S)\*/g, '<em>$1</em>');
  s = s.replace(/(^|[^\p{L}\p{N}_])_(?=\S)([\s\S]*?\S)_(?![\p{L}\p{N}_])/gu, '$1<em>$2</em>');
  s = s.replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>');

  // 8) 강제 줄바꿈: 줄 끝 공백 두 칸 또는 백슬래시
  s = s.replace(/(?: {2,}|\\)\n/g, '<br>\n');

  // 9) 자리표시자 복원 (이미지 alt 안의 코드처럼 겹친 경우가 있어 반복)
  const PH = /\u0000(\d+)\u0000/g;
  while (PH.test(s)) {
    PH.lastIndex = 0;
    s = s.replace(PH, (_, n) => store[n]);
  }
  return s;
}
