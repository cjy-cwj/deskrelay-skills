// Small, explicit Markdown subset. Only our renderer constructs markup.
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#39;');

function safeLink(value) {
  if (!/^https?:\/\/[^\s\\<>"']+$/iu.test(value)) return '';
  try {
    const url = new URL(value);
    if (!url.hostname || url.username || url.password) return '';
    return escape(url.href);
  } catch { return ''; }
}

function inline(text, counts, depth = 0) {
  // Bound both token size and recursion. Escaping happens at each literal span.
  const terms = /\\([\\`*_[\]<>~|#+!>-])|`([^`\n]{1,1024})`|(!?)\[([^\]\n]{0,300})\]\(([^()\n]{1,2048})\)|\*\*([^*\n]{1,1024})\*\*|~~([^~\n]{1,1024})~~|\*([^*\n]{1,512})\*/gu;
  let at = 0, html = '';
  for (const m of text.matchAll(terms)) {
    html += escape(text.slice(at, m.index));
    const [, literal, code, image, label, url, strong, del, emphasis] = m;
    if (literal) html += escape(literal);
    else if (code) html += '<code>' + escape(code) + '</code>';
    else if (url !== undefined) {
      const href = image ? '' : safeLink(url);
      if (href) {
        html += '<a href="' + href + '" target="_blank" rel="noreferrer noopener">' + escape(label || url) + '</a>';
        counts.links++;
      } else {
        counts.inert++;
        html += image ? '<span class="image">[ ' + escape(label || 'Image') + ' ]</span>' : escape(m[0]);
      }
    } else {
      const tag = strong ? 'strong' : del ? 'del' : 'em';
      const body = strong || del || emphasis;
      html += '<' + tag + '>' + (depth < 2 ? inline(body, counts, depth + 1) : escape(body)) + '</' + tag + '>';
    }
    at = m.index + m[0].length;
  }
  return html + escape(text.slice(at));
}

function tableCells(line) {
  const raw = line.trim().replace(/^\||(?<!\\)\|$/gu, '');
  return raw.split(/(?<!\\)\|/u).map(value => value.trim());
}
function alignment(line) {
  if (!line?.includes('|')) return null;
  const row = tableCells(line);
  if (!row.length || !row.every(value => /^:?-{3,}:?$/u.test(value))) return null;
  return row.map(value => value.endsWith(':') ? value.startsWith(':') ? 'center' : 'right' : 'left');
}
const block = /^(?:#{1,6}\s+|>|-{3,}\s*$|[*+-]\s+|\d{1,9}\.\s+|`{3,}|~{3,})/u;
const list = /^(?:([*+-])|(\d{1,9})\.)\s+(.*)$/u;

function render(source, zh, counts) {
  const lines = source.replace(/^\uFEFF/u, '').replace(/\r\n?/gu, '\n').split('\n');
  const headings = [], blocks = [];
  let i = 0, title = '', tocIndex = 0;
  const span = value => inline(value, counts);
  while (i < lines.length) {
    const line = lines[i++];
    if (!line.trim()) continue;
    if (blocks.length > 12000) throw Error(zh ? '段落过多，请分篇导出。' : 'Too many blocks. Split the document.');
    const fence = /^(`{3,}|~{3,})(.*)$/u.exec(line);
    if (fence) {
      const code = [];
      while (i < lines.length && !(lines[i].startsWith(fence[1]) && lines[i].trimEnd().split('').every(x => x === fence[1][0]))) code.push(lines[i++]);
      if (i === lines.length) counts.unclosed++;
      else i++;
      blocks.push('<pre><code>' + escape(code.join('\n')) + '</code></pre>');
      continue;
    }
    const h = /^(#{1,6})\s+(.+)$/u.exec(line);
    if (h) {
      if (h[1].length === 1 && !title && !blocks.length) {
        title = h[2].trim();
        continue;
      }
      const depth = Math.max(2, h[1].length), id = 'section-' + ++tocIndex;
      const content = span(h[2]);
      blocks.push('<h' + depth + ' id="' + id + '">' + content + '</h' + depth + '>');
      if (depth <= 3) headings.push({ id, label: h[2], depth });
      continue;
    }
    if (/^-{3,}\s*$/u.test(line)) { blocks.push('<hr>'); continue; }
    if (line.startsWith('>')) {
      const quote = [line];
      while (lines[i]?.startsWith('>')) quote.push(lines[i++]);
      blocks.push('<blockquote>' + quote.map(q => span(q.replace(/^>\s?/u, ''))).join('<br>') + '</blockquote>');
      continue;
    }
    const item = list.exec(line);
    if (item) {
      const tag = item[1] ? 'ul' : 'ol';
      const start = tag === 'ol' && item[2] !== '1' ? ' start="' + Number(item[2]) + '"' : '';
      const items = [];
      let current = item;
      while (current && Boolean(current[1]) === Boolean(item[1])) {
        const check = /^\[([xX ])\]\s+(.*)$/u.exec(current[3]);
        if (check) {
          const done = check[1] !== ' ';
          const label = zh ? (done ? '已完成' : '待办') : (done ? 'Done' : 'To do');
          items.push('<li class="task"><span role="img" aria-label="' + label + '">' + (done ? '☑' : '☐') + '</span> ' + span(check[2]) + '</li>');
        } else items.push('<li>' + span(current[3]) + '</li>');
        current = list.exec(lines[i] ?? '');
        if (current && Boolean(current[1]) === Boolean(item[1])) i++;
      }
      blocks.push('<' + tag + start + '>' + items.join('') + '</' + tag + '>');
      continue;
    }
    const align = line.includes('|') && alignment(lines[i]);
    if (align && tableCells(line).length === align.length) {
      i++;
      const row = (cells, tag) => '<tr>' + cells.map((value, index) =>
        '<' + tag + ' class="' + align[index] + '">' + span(value) + '</' + tag + '>').join('') + '</tr>';
      const head = row(tableCells(line), 'th'), body = [];
      while (i < lines.length && lines[i].includes('|') && !block.test(lines[i])) {
        const cells = tableCells(lines[i]);
        if (cells.length !== align.length) break;
        body.push(row(cells, 'td'));
        i++;
      }
      blocks.push('<div class="scroll" tabindex="0"><table><thead>' + head + '</thead><tbody>' + body.join('') + '</tbody></table></div>');
      continue;
    }
    const para = [line];
    while (i < lines.length && lines[i].trim() && !block.test(lines[i]) && !(lines[i].includes('|') && alignment(lines[i + 1]))) para.push(lines[i++]);
    blocks.push('<p>' + para.map(span).join('<br>') + '</p>');
  }
  return { title, headings, body: blocks.join('\n') };
}

const themes = {
  paper: ['#f6f1e6', '#fffdf7', '#302921', '#715d4f', '#97401e', '#f7ebdb', '#e5d9c9'],
  ink: ['#efeff7', '#fff', '#242338', '#625f79', '#5641b6', '#f2efff', '#e0dfec'],
  sea: ['#e8f1ed', '#fcfffd', '#143831', '#4b6961', '#086754', '#e6f4ee', '#d5e5de']
};

function themeCss(theme) {
  const [bg, page, ink, mute, accent, soft, line] = themes[theme];
  return ':root{--bg:' + bg + ';--page:' + page + ';--ink:' + ink + ';--mute:' + mute + ';--accent:' + accent + ';--soft:' + soft + ';--line:' + line + '}' + `
*{box-sizing:border-box}html{color-scheme:light;scroll-padding-top:22px}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.9 system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif}
main{max-width:900px;margin:36px auto;background:var(--page);padding:clamp(24px,7vw,82px);border-radius:10px;box-shadow:0 12px 54px #21160f09;overflow-wrap:anywhere}
h1,h2,h3,h4,h5,h6{line-height:1.35;text-wrap:balance;break-after:avoid}
h1,h2{font-family:Georgia,"Songti SC","STSong","Noto Serif CJK SC",serif;letter-spacing:-.025em}h1{font-size:clamp(30px,5vw,48px);margin:.42em 0 .65em}
h2{margin:1.7em 0 .6em;font-size:1.62em}h3{font-size:1.2em}h4,h5,h6{font-size:1.04em}
p,ol,ul{margin:.95em 0}li{margin:.45em 0}ul,ol{padding-left:1.55em}li::marker,.task span{color:var(--accent);font-weight:700}.task{list-style:none;margin-left:-1.3em}.task span{margin-right:5px}
a{color:var(--accent);text-decoration-thickness:1px;text-underline-offset:.22em}nav{padding:18px 0;border-block:1px solid var(--line);display:flex;gap:8px 22px;flex-wrap:wrap;align-items:baseline;font-size:.89em;margin:0 0 1.8em}nav a{text-decoration:none}nav b{color:var(--mute)}nav a:hover{text-decoration:underline}
small,footer,.image{color:var(--mute);font-size:.81em}small{display:flex;align-items:center;gap:10px;font-weight:600;letter-spacing:.11em}small:before{content:"";width:32px;height:4px;background:var(--accent)}
blockquote{margin:1.48em 0;padding:14px 22px;border-left:4px solid var(--accent);background:var(--soft);border-radius:0 8px 8px 0}
hr{border:0;border-top:1px solid var(--line);margin:2em 0}.scroll{overflow:auto;border:1px solid var(--line);border-radius:8px;margin:1.25em 0}
table{border-collapse:collapse;width:100%;font-size:.9em}th,td{padding:10px 16px;white-space:nowrap}th{background:var(--soft)}td{border-top:1px solid var(--line)}
.left{text-align:left}.right{text-align:right}.center{text-align:center}code{font: .88em/1.65 ui-monospace,Consolas,monospace;background:var(--soft);color:var(--accent);border-radius:5px;padding:.13em .35em}
pre{padding:20px;background:#252637;color:#f4f3f8;overflow:auto;border-radius:9px;tab-size:2}pre code{background:none;color:inherit;padding:0}
footer{border-top:1px solid var(--line);margin-top:3em;padding-top:15px;display:flex;justify-content:space-between;gap:16px}
@media(max-width:920px){main{margin:0;border-radius:0}body{font-size:16px}h2{font-size:1.45em}}
@media print{@page{margin:17mm}body{font-size:11pt;background:white;color:#111}main{margin:auto;box-shadow:none;max-width:none;padding:0;background:white}h1{font-size:23pt}nav,footer{display:none}pre,pre code{white-space:pre-wrap;overflow-wrap:anywhere;background:white;color:black}blockquote,tr{break-inside:avoid}.scroll{overflow:visible}td,th{white-space:normal;font-size:9pt;padding:5pt}table{table-layout:fixed}p{orphans:3;widows:3}}
`;
}

export function page(source, { title, lang = 'zh', theme = 'paper' } = {}) {
  if (!Object.hasOwn(themes, theme)) throw Error('Use paper, ink or sea.');
  if (!['zh', 'en'].includes(lang)) throw Error('Use zh or en.');
  const zh = lang === 'zh';
  if (typeof source !== 'string' || !source.trim() || source.includes('\0') || source.length > 500000)
    throw Error(zh ? '请输入非空 Markdown，长度不超过 50 万个 UTF-16 单元。' : 'Expected nonempty Markdown up to 500,000 UTF-16 units.');
  const counts = { links: 0, inert: 0, unclosed: 0 };
  const doc = render(source, zh, counts);
  const heading = title?.trim() || doc.title || (zh ? '阅读笔记' : 'Reading notes');
  const toc = doc.headings.length > 1 ? '<nav aria-label="' + (zh ? '目录' : 'Contents') + '"><b>' +
    (zh ? '目录' : 'Contents') + '</b>' + doc.headings.map(h => '<a href="#' + h.id + '">' + escape(h.label) + '</a>').join('') + '</nav>' : '';
  const safeTitle = escape(heading);
  const html = '<!doctype html><html lang="' + (zh ? 'zh-CN' : 'en') + '"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">' +
    '<title>' + safeTitle + '</title><style>' + themeCss(theme) + '</style></head><body><main id="top"><small>DESKRELAY</small>' +
    '<h1>' + safeTitle + '</h1>' + toc + doc.body + '<footer><span>DeskRelay</span><a href="#top">' +
    (zh ? '回到顶部 ↑' : 'Back to top ↑') + '</a></footer></main></body></html>\n';
  return { html, title: heading, sections: doc.headings.length, ...counts };
}
