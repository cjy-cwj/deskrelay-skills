// scripts/build.mjs provides these same four modules and demos to the offline page.
const $ = id => document.getElementById(id);
const all = query => [...document.querySelectorAll(query)];
const tools = {
  diff: {
    title: ['两份表格，', '哪里变了？'], sub: '按编号匹配两次导出，即使顺序打乱，也能找到新增、删除和改动。',
    source: '两次导出', result: '对比结果', save: '保存报告', extra: '存为 JSON',
    ask: '按报名编号对比早晚两份 CSV，生成差异报告。先指出重复编号，保留前导零。'
  },
  handoff: {
    title: ['换个 AI，', '接着做。'], sub: '把长对话里的决定、证据和下一步整理好，复制给新对话。浏览器版只整理你填的要点。',
    source: '任务要点', result: '交接单', save: '下载 MD', extra: '复制正文',
    ask: '把当前对话整理成简短交接单，区分已核实和待确认，标出下一步，去掉私人信息。'
  },
  page: {
    title: ['一份笔记，', '一页读完。'], sub: '把 Markdown 排成一份带目录的离线网页。可以发给同事，也可以直接打印。',
    source: 'Markdown 原文', result: '阅读效果', save: '保存网页', extra: '保存原文',
    ask: '把这份 Markdown 排成暖纸主题的离线网页，保留所有数字和表格，不要发布。'
  }
};
const fieldNames = { goal: '目标 *', constraints: '约束与权限', decisions: '已确定', done: '已完成', evidence: '验证依据', pending: '待确认', next: '下一步 *' };
const kindNames = { all: '全部', added: '新增', removed: '删除', changed: '修改', unchanged: '未变' };
const sample = { diff: true, handoff: true, page: true };
const imports = new Map();
let mode = 'diff', result, filter = 'all', limit = 30, timer, toastTimer, fileTarget, columns = [], keys = [];
let method = 'skills';
function node(tag, text, cls) {
  const out = document.createElement(tag);
  if (text !== undefined) out.textContent = text;
  if (cls) out.className = cls;
  return out;
}
function notify(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3600);
}
function save(name, content, mime) {
  const url = URL.createObjectURL(new Blob([content], { type: mime + ';charset=utf-8' }));
  const link = node('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    notify('已复制');
  } catch {
    const area = node('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    document.body.append(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* clipboard can be blocked */ }
    area.remove();
    if (ok) notify('已复制');
    else window.prompt('请手动复制', text);
  }
}
for (const key of fields) {
  const box = node('div', undefined, 'field');
  const label = node('label', fieldNames[key]);
  const area = node('textarea');
  area.id = 'field-' + key;
  label.htmlFor = area.id;
  area.rows = 2;
  area.maxLength = 12000;
  box.append(label, area);
  $('notes').append(box);
}
function setExample(which, use) {
  sample[which] = use;
  if (which === 'diff') {
    for (const id of ['before', 'after']) {
      $(id).value = use ? demo[id].trimEnd() : '';
      $(id + '-label').textContent = use ? (id === 'before' ? '上午导出.csv' : '晚间导出.csv') : '';
    }
    $('encoding').value = 'utf-8';
    $('find').value = '';
    filter = 'all';
    columns = [];
    keys = use ? ['报名编号'] : [];
    $('keys').replaceChildren();
  } else if (which === 'handoff') {
    for (const field of fields) $('field-' + field).value = use ? [demo.notes[field]].flat().join('\n') : '';
    $('brief').checked = false;
  } else {
    $('source').value = use ? demo.markdown : '';
    $('theme').value = 'paper';
  }
}
function clearImportError(id) {
  const alert = $(id + '-error');
  alert.hidden = true;
  alert.textContent = '';
}
function resetCurrent(use) {
  if (!sample[mode] && all('#edit-' + mode + ' textarea').some(a => a.value) &&
      !confirm(use ? '恢复示例会替换当前输入，继续吗？' : '清空这个工具的全部输入？')) return;
  imports.clear();
  if (mode === 'diff') {
    clearImportError('before');
    clearImportError('after');
  } else if (mode === 'page') clearImportError('source');
  setExample(mode, use);
  update();
}
$('reset').onclick = () => resetCurrent(true);
$('empty').onclick = () => resetCurrent(false);

function updateColumns(next) {
  if (JSON.stringify(columns) === JSON.stringify(next)) return;
  keys = keys.filter(key => next.includes(key));
  columns = next;
  $('keys').replaceChildren();
  for (const key of columns) {
    const label = node('label');
    const box = node('input');
    box.type = 'checkbox';
    box.checked = keys.includes(key);
    box.onchange = () => {
      if (box.checked) keys.push(key);
      else keys = keys.filter(v => v !== key);
      update();
    };
    label.append(box, document.createTextNode(key));
    $('keys').append(label);
  }
}
const showValue = x => x === null ? '（不存在）' : x === '' ? '（空值）' :
  x.replace(/^[ \t]+|[ \t]+$/gu, w => w.replaceAll(' ', '␠').replaceAll('\t', '⇥'));
function visibleRows() {
  if (mode !== 'diff' || !result) return;
  const q = $('find').value.trim().toLowerCase();
  const contains = text => text !== null && text.toLowerCase().includes(q);
  const rows = result.changes.filter(row => (filter === 'all' || row.type === filter) &&
    (!q || row.key.some(contains) || row.edits.some(e => contains(e.column) || contains(e.before) || contains(e.after))));
  const output = $('changes');
  output.replaceChildren();
  if (!rows.length) output.append(node('p', result.changes.length ? '没有匹配的差异。' : '没有行级差异。', 'help'));
  for (const row of rows.slice(0, limit)) {
    const item = node('article', undefined, row.type);
    const h = node('h3');
    h.append(node('b', kindNames[row.type]), node('span', row.key.map((v, i) => result.keys[i] + ' ' + showValue(v)).join(' · ')),
      node('small', '记录 ' + (row.before ?? '—') + ' → ' + (row.after ?? '—')));
    item.append(h);
    if (row.type === 'changed') {
      for (const edit of row.edits.slice(0, 12)) {
        const line = node('div', undefined, 'detail');
        line.append(node('span', edit.column), node('del', showValue(edit.before)), node('span', '→'), node('ins', showValue(edit.after)));
        item.append(line);
      }
    } else if (row.edits.length) {
      item.append(node('p', row.edits.slice(0, 12).map(e => e.column + ' ' + showValue(e.before ?? e.after)).join(' · ')));
    }
    if (row.edits.length > 12) item.append(node('p', '其余字段请查看完整导出。', 'help'));
    output.append(item);
  }
  $('more').hidden = rows.length <= limit;
  const s = result.summary;
  $('totals').textContent = '旧表 ' + s.before + ' 行，新表 ' + s.after + ' 行。匹配记录中 ' + s.cells +
    ' 个单元格变化。当前显示 ' + Math.min(limit, rows.length) + ' / ' + rows.length + ' 条，导出包含全部差异。';
}
function resetFilter() {
  limit = 30;
  $('changes').scrollTop = 0;
  for (const b of all('[data-filter]')) b.setAttribute('aria-pressed', String(b.dataset.filter === filter));
  visibleRows();
}
for (const key of ['all', 'changed', 'added', 'removed']) {
  const btn = node('button', kindNames[key]);
  btn.dataset.filter = key;
  btn.onclick = () => { filter = key; resetFilter(); };
  $('filters').append(btn);
}
$('find').oninput = resetFilter;
$('more').onclick = () => { limit += 30; visibleRows(); };
function compare(prepared) {
  const read = (id, label) => {
    if (prepared?.id === id) return prepared.data;
    try { return parseTable($(id).value); }
    catch (error) { throw Error(label + ' · ' + error.message); }
  };
  if (!$('before').value.trim() || !$('after').value.trim()) {
    updateColumns([]);
    throw Error('请粘贴或导入旧表和新表，再选匹配列。');
  }
  const a = read('before', '旧表'), b = read('after', '新表');
  updateColumns(a.columns.filter(c => b.columns.includes(c)));
  if (!columns.length) throw Error('两份表中没有同名的列，请检查表头与编码。');
  if (!keys.length) throw Error('请从两表共有的列中选出能唯一识别每条记录的列。');
  result = diffTables(a, b, keys);
  $('stats').replaceChildren();
  for (const type of ['changed', 'added', 'removed', 'unchanged']) {
    const stat = node('div', undefined, 'stat ' + type);
    stat.append(node('b', String(result.summary[type])), document.createTextNode(kindNames[type]));
    $('stats').append(stat);
  }
  const schema = [];
  if (result.columns.added.length) schema.push('新增列 ' + result.columns.added.join('、'));
  if (result.columns.removed.length) schema.push('移除列 ' + result.columns.removed.join('、'));
  $('schema').hidden = !schema.length;
  $('schema').textContent = schema.join('。') + '。列的增删也计入每条匹配记录的修改。';
  resetFilter();
}
function renderNote() {
  const notes = Object.fromEntries(fields.map(key => [key, $('field-' + key).value]));
  result = handoff(notes, { brief: $('brief').checked });
  $('note-output').textContent = result.markdown;
  $('note-count').textContent = result.length + ' 字 · 已遮盖 ' + result.redactions + ' 处';
}
function renderPage(prepared) {
  result = prepared?.id === 'source' ? prepared.data : page($('source').value, { theme: $('theme').value });
  $('reader').srcdoc = result.html;
  $('reader-info').textContent = result.sections + ' 个章节 · ' + result.links + ' 个链接' +
    (result.inert ? ' · ' + result.inert + ' 处图片或链接以文字显示' : '') +
    (result.unclosed ? ' · 有代码块未闭合' : '') + '。下载后可使用系统打印功能。';
}
function invalid(message) {
  result = null;
  $('problem').textContent = message;
  $('problem').hidden = false;
  $('preview-' + mode).hidden = true;
  $('download').disabled = true;
  $('secondary').disabled = true;
}
function update(prepared) {
  clearTimeout(timer);
  $('problem').hidden = true;
  $('badge').textContent = sample[mode] ? '读书会示例' : '';
  $('download').disabled = false;
  $('secondary').disabled = false;
  $('preview-' + mode).hidden = false;
  try {
    if (mode === 'diff') compare(prepared);
    else if (mode === 'handoff') renderNote();
    else renderPage(prepared);
  } catch (error) { invalid(error.message); }
}
function clearTableExample() {
  const encoding = $('encoding').value;
  setExample('diff', false);
  $('encoding').value = encoding;
}
function edited(area) {
  imports.delete(area.id);
  if (mode !== 'handoff') clearImportError(area.id);
  sample[mode] = false;
  if (mode === 'diff') {
    $(area.id + '-label').textContent = '已编辑';
    $('find').value = '';
    filter = 'all';
  }
  result = null;
  $('download').disabled = $('secondary').disabled = true;
  clearTimeout(timer);
  timer = setTimeout(update, 130);
}
for (const area of all('.edit textarea')) {
  if (area.id === 'before' || area.id === 'after') {
    bindTableInput(area, () => sample.diff, clearTableExample, edited);
  } else area.oninput = () => edited(area);
}
$('theme').onchange = $('brief').onchange = () => update();
$('download').onclick = () => {
  if (!result) return;
  try {
    if (mode === 'diff') save('changes.html', diffReport(result), 'text/html');
    else if (mode === 'handoff') save('handoff.md', result.markdown, 'text/markdown');
    else save('reader.html', result.html, 'text/html');
  } catch (error) { notify(error.message); }
};
$('secondary').onclick = () => {
  if (!result) return;
  if (mode === 'diff') save('changes.json', JSON.stringify(result, null, 2) + '\n', 'application/json');
  else if (mode === 'handoff') copy(result.markdown);
  else save('notes.md', $('source').value, 'text/markdown');
};
$('to-page').onclick = () => {
  if (!result || !result.markdown) return;
  if (!sample.page && $('source').value && !confirm('用交接单替换当前排版原文？')) return;
  clearImportError('source');
  $('source').value = result.markdown;
  sample.page = false;
  location.hash = 'page';
};
for (const button of all('[data-import]')) button.onclick = () => {
  fileTarget = button.dataset.import;
  $('input-file').value = '';
  $('input-file').accept = fileTarget === 'source' ? '.md,.txt,.markdown' : '.csv,.tsv,.txt';
  $('input-file').click();
};
$('input-file').onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  // A new read supersedes only the same field. Either table can finish first.
  const ticket = Symbol(), id = fileTarget, table = id !== 'source', encoding = $('encoding').value;
  imports.set(id, ticket);
  let value, data;
  try {
    if (table && /\.xlsx?$/iu.test(file.name)) throw Error('请先把需要的工作表导出为 CSV，再导入。');
    if (file.size > (table ? maxBytes : 2097152)) throw Error(table ? '每份表上限 8 MiB。' : '单篇上限 2 MiB。');
    const bytes = await file.arrayBuffer();
    if (imports.get(id) !== ticket) return;
    value = decodeTable(bytes, table ? encoding : 'utf-8');
    if (value.includes('\0')) throw Error('请检查文件格式与编码。');
    // Check just this file before replacing any text. A different schema or
    // unmatched key can still be corrected by changing the other table.
    data = table ? parseTable(value) : page(value, { theme: $('theme').value });
  } catch (error) {
    if (imports.get(id) === ticket) {
      const alert = $(id + '-error');
      alert.textContent = '未导入「' + file.name + '」。' + error.message + ' 原输入已保留。';
      alert.hidden = false;
    }
    return;
  } finally {
    if (imports.get(id) === ticket) imports.delete(id);
  }
  clearImportError(id);
  if (table && sample.diff) clearTableExample();
  if (table) {
    $(id + '-label').textContent = file.name;
    $('find').value = '';
    filter = 'all';
  }
  $(id).value = value;
  sample[mode] = false;
  update({ id, data });
};
function prompt() {
  const prefix = method === 'codex' ? '$deskrelay:relay-' : method === 'skills' ? '$relay-' : '/relay-';
  $('example-prompt').textContent = prefix + mode + ' ' + tools[mode].ask;
}
$('copy-prompt').onclick = () => copy($('example-prompt').textContent);
for (const b of all('[data-copy]')) b.onclick = () => copy($(b.dataset.copy).textContent);
for (const b of all('[data-method]')) b.onclick = () => {
  method = b.dataset.method;
  for (const other of all('[data-method]')) {
    const active = other === b;
    other.setAttribute('aria-pressed', String(active));
    $('guide-' + other.dataset.method).hidden = !active;
  }
  prompt();
};
function openTool() {
  const next = location.hash.slice(1);
  if (!Object.hasOwn(tools, next) && next) return;
  imports.clear();
  mode = next || 'diff';
  const info = tools[mode];
  $('headline').replaceChildren(document.createTextNode(info.title[0]), node('em', info.title[1]));
  $('subtitle').textContent = info.sub;
  $('source-title').textContent = info.source;
  $('result-title').textContent = info.result;
  $('save-label').textContent = info.save;
  $('secondary').textContent = info.extra;
  for (const b of all('[data-tool]')) {
    const key = b.dataset.tool;
    if (key === mode) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
    $('edit-' + key).hidden = $('preview-' + key).hidden = key !== mode;
  }
  prompt();
  update();
  window.scrollTo(0, 0);
}
for (const key of Object.keys(tools)) setExample(key, true);
window.addEventListener('hashchange', openTool);
if (location.hash && !Object.hasOwn(tools, location.hash.slice(1))) { prompt(); update(); }
else openTool();
