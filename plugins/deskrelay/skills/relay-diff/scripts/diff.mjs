// Tabular data stays text. No formula evaluation, numeric coercion or row-order matching.
export const maxBytes = 8 * 1024 * 1024;
export function decodeTable(bytes, encoding = 'utf-8') {
  if (bytes.byteLength > maxBytes) throw Error('文件超过 8 MiB / File exceeds 8 MiB.');
  if (!['utf-8', 'utf-16le', 'utf-16be', 'gb18030'].includes(encoding)) throw Error('Unknown encoding.');
  try { return new TextDecoder(encoding, { fatal: true }).decode(bytes); }
  catch { throw Error('请检查编码或另存为 UTF-8 / Check encoding or save as UTF-8.'); }
}

function detect(text) {
  const counts = new Map([[',', 0], ['\t', 0], [';', 0]]);
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    if (quoted) continue;
    if (ch === '\n') break;
    if (counts.has(ch)) counts.set(ch, counts.get(ch) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0][0];
}

export function parseTable(source, delimiter = 'auto') {
  if (typeof source !== 'string' || source.length > maxBytes || new TextEncoder().encode(source).length > maxBytes)
    throw Error('表过大 / Table too large.');
  const text = source.replace(/^\uFEFF/u, '').replace(/\r\n?/gu, '\n').replace(/^\n+/u, '');
  if (text.includes('\0')) throw Error('含空字符，请检查文件格式或编码 / NUL in input. Check file format or encoding.');
  const sep = delimiter === 'auto' ? detect(text) : new Map([['comma', ','], ['tab', '\t'], ['semicolon', ';']]).get(delimiter);
  if (!sep) throw Error('Unknown delimiter.');
  let row = [], value = '', quoted = false, closed = false, touched = false, total = 0;
  const rows = [];
  const at = () => ' · 记录 / record ' + (rows.length + 1);
  function cell() {
    if (row.length >= 256 || ++total > 500000 || value.length > 65536) throw Error('表格超过列、单元格或文字上限 / Table exceeds field limits.' + at());
    row.push(value);
    closed = false;
    value = '';
  }
  function finish() {
    if (!touched && !row.length) return;
    cell();
    if (rows.length && row.length !== rows[0].length) throw Error('列数与表头不一致 / Column count mismatch.' + at());
    if (rows.length >= 50001) throw Error('数据超过 50,000 行 / Over 50,000 rows.');
    rows.push(row);
    touched = false;
    row = [];
  }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') value += ch;
      else if (text[i + 1] === '"') { value += '"'; i++; }
      else { quoted = false; closed = true; }
      continue;
    }
    if (ch === '\n') { finish(); continue; }
    touched = true;
    if (ch === sep) { cell(); continue; }
    if (closed) throw Error('引号后有额外字符 / Unexpected character after quote.' + at());
    if (ch === '"') {
      if (value) throw Error('引号位置错误 / Unexpected quote.' + at());
      quoted = true;
    } else value += ch;
  }
  if (quoted) throw Error('引号未配对 / Unclosed quote.' + at());
  finish();
  if (!rows.length) throw Error('缺少表头 / Missing header.');
  const columns = rows.shift().map(c => c.trim());
  if (columns.some(c => !c) || new Set(columns).size !== columns.length) throw Error('表头有空值或重名 / Blank or duplicate header.');
  return { columns, rows, separator: sep };
}

function indexBy(table, keys, label) {
  const positions = keys.map(key => table.columns.indexOf(key));
  if (positions.includes(-1)) throw Error(label + '缺少匹配列 / Missing key column.');
  const map = new Map();
  table.rows.forEach((row, i) => {
    const id = positions.map(j => row[j]);
    if (id.some(part => !part.trim())) throw Error(label + '编号为空 / Blank key · ' + (i + 2));
    const key = JSON.stringify(id);
    if (map.has(key)) throw Error(label + '编号重复 / Duplicate key · ' + map.get(key).record + ', ' + (i + 2));
    map.set(key, { id, row, record: i + 2 });
  });
  return map;
}

export function diffTables(before, after, keys) {
  if (!Array.isArray(keys) || !keys.length || keys.some(k => typeof k !== 'string' || !k.trim()) || new Set(keys).size !== keys.length)
    throw Error('请指定唯一匹配列，可用多列组合 / Choose one or more distinct key columns.');
  const a = indexBy(before, keys, '旧表 / Before · '), b = indexBy(after, keys, '新表 / After · ');
  const added = after.columns.filter(c => !before.columns.includes(c));
  const removed = before.columns.filter(c => !after.columns.includes(c));
  const fields = [...before.columns, ...added].filter(c => !keys.includes(c)).map(column =>
    ({ column, x: before.columns.indexOf(column), y: after.columns.indexOf(column) }));
  const summary = { before: a.size, after: b.size, added: 0, removed: 0, changed: 0, unchanged: 0, cells: 0 };
  const changes = [];
  let payload = 0;
  function visit(old, current) {
    const type = !old ? 'added' : !current ? 'removed' : 'changed';
    const edits = [];
    for (const { column, x, y } of fields) {
      const previous = old?.row[x] ?? null, next = current?.row[y] ?? null;
      if (previous !== next) {
        payload += column.length + (previous?.length || 0) + (next?.length || 0);
        if (payload > 8000000) throw Error('差异文本过多，请分批比较 / Too much changed text. Split the inputs.');
        edits.push({ column, before: previous, after: next });
      }
    }
    if (type === 'changed' && !edits.length) { summary.unchanged++; return; }
    if (type === 'changed') summary.cells += edits.length;
    summary[type]++;
    changes.push({ type, key: (old ?? current).id, before: old?.record ?? null, after: current?.record ?? null, edits });
  }
  for (const [key, record] of a) visit(record, b.get(key));
  for (const [key, record] of b) if (!a.has(key)) visit(null, record);
  return { schema: 1, keys: [...keys], columns: { added, removed }, summary, changes };
}
