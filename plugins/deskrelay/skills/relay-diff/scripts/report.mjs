// A standalone report. The three radio filters work even when scripts are disabled.
const css = `
*{box-sizing:border-box}html{color-scheme:light}body{margin:0;background:#f5f5f9;color:#212138;font:15px/1.65 system-ui,"PingFang SC","Microsoft YaHei",sans-serif}
main{width:min(100% - 36px,920px);margin:auto;padding:40px 0 64px}
header{display:flex;align-items:center;justify-content:space-between;gap:12px;font-weight:750}
small,footer{font-size:13px;color:#656477;font-weight:450}header span{color:#5644b9;letter-spacing:.05em}
h1{font-size:clamp(26px,5vw,38px);line-height:1.25;letter-spacing:-.025em;margin:26px 0 8px}
p{margin:8px 0;overflow-wrap:anywhere}.meta{color:#59586a}.summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:24px 0}
.summary div{background:white;border:1px solid #dedee8;border-radius:13px;padding:12px 16px;font-size:14px}.summary b{font-size:28px;line-height:1.25;display:block}
.added{--ink:#0b694d;--bg:#e1f5ea}.removed{--ink:#a52e36;--bg:#ffe8e6}.changed{--ink:#5641ae;--bg:#eeeaff}
.summary b,strong{color:var(--ink,#585768)}strong{display:inline-block;font-weight:650;font-size:13px;background:var(--bg);padding:3px 10px;border-radius:7px;white-space:nowrap}
.schema{padding:10px 16px;background:#fff2d7;border-radius:9px;font-size:14px}
section{margin-top:24px}article{background:#fff;border-radius:14px;border:1px solid #dedee8;overflow:hidden;margin:14px 0;break-inside:avoid}
h2{margin:0;font-weight:650;font-size:16px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:15px 18px;overflow-wrap:anywhere}
h2 small{margin-left:auto}h2 span{min-width:0;white-space:pre-wrap}footer{margin-top:26px}
.row{display:grid;grid-template-columns:1.1fr 2fr 2fr;gap:12px;padding:11px 18px;border-top:1px solid #ededf1;overflow-wrap:anywhere}
.row span{white-space:pre-wrap;min-width:0;unicode-bidi:isolate}.row span:first-child{font-weight:550}.row.head{background:#f8f8fc;padding-block:7px;font-size:13px;color:#626176}
.row:not(.head) span:last-child{color:#096348}.row:not(.head) span:nth-child(2){color:#99343b}em{font-size:13px;font-style:normal;color:#69687b}
input{opacity:0;position:absolute;width:1px;height:1px}
label{display:inline-block;border:1px solid #d1d0dd;border-radius:20px;font-weight:550;font-size:14px;line-height:1.4;cursor:pointer;margin:0 6px 6px 0;padding:7px 14px}
input:checked+label{color:#fff;background:#323146;border-color:#323146}input:focus-visible+label{outline:3px solid #7765d2;outline-offset:2px}
#added:checked~div article:not(.added),#removed:checked~div article:not(.removed),#changed:checked~div article:not(.changed){display:none}
@media(max-width:550px){main{width:calc(100% - 26px);padding:22px 0}.summary{grid-template-columns:1fr 1fr;gap:7px}.summary div{padding:10px 14px}.row{padding:10px 12px;gap:7px;font-size:14px}.row.head{font-size:12px}h2{padding:13px;font-size:15px}h2 small{margin-left:0}label{font-size:13px;padding:7px 10px}}
@media print{body{background:white;color:black;font-size:11pt}main{width:100%;padding:0}input,label{display:none}section article{display:block!important}article{border-radius:4px}.summary{grid-template-columns:repeat(4,1fr)}header{border-bottom:1px solid #d7d7df}}
`;
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
  .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, ch => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));

export function diffReport(report, lang = 'zh') {
  const zh = lang === 'zh';
  const t = (a, b) => zh ? a : b;
  const { keys, summary: s, changes, columns } = report;
  const labels = {
    added: t('新增', 'Added'), removed: t('删除', 'Removed'), changed: t('修改', 'Changed'),
    unchanged: t('未变', 'Unchanged'), all: t('全部差异', 'All changes')
  };
  const detail = changes.reduce((sum, row) => sum + Math.max(1, row.edits.length), 0);
  const repeated = keys.join('').length * changes.length;
  if (detail > 25000 || repeated > 4000000) throw Error(t('差异报告过长，请改用 JSON 报告或分批比较。', 'Report too long. Use JSON or split the inputs.'));
  const stats = ['added', 'removed', 'changed', 'unchanged'].map(key =>
    '<div class="' + key + '"><b>' + s[key] + '</b>' + labels[key] + '</div>').join('');
  const schema = ['added', 'removed'].filter(k => columns[k].length).map(k =>
    '<p class="schema">' + labels[k] + t('列 · ', ' columns · ') + columns[k].map(esc).join(' / ') + '</p>').join('');
  const tabs = ['all', 'changed', 'added', 'removed'].filter(k => k === 'all' || s[k]).map(k =>
    '<input type="radio" name="filter" id="' + k + '"' + (k === 'all' ? ' checked' : '') + '><label for="' + k + '">' +
    labels[k] + ' ' + (k === 'all' ? changes.length : s[k]) + '</label>').join('');
  const title = t('两版表格的变化', 'Table changes');
  const cell = x => x === null ? '<em>' + t('不存在', 'Absent') + '</em>' : x === '' ? '<em>' + t('空值', 'Empty') + '</em>' :
    esc(x.replace(/^[ \t]+|[ \t]+$/gu, w => w.replaceAll(' ', '␠').replaceAll('\t', '⇥')));
  const heading = '<div class="row head"><span>' + t('字段', 'Field') + '</span><span>' + t('旧表', 'Before') + '</span><span>' + t('新表', 'After') + '</span></div>';
  const body = changes.map(row => {
    const id = row.key.map((value, i) => '<span>' + esc(keys[i]) + ' · <bdi>' + cell(value) + '</bdi></span>').join('');
    const lines = row.edits.map(edit => '<div class="row"><span>' + esc(edit.column) + '</span><span>' +
      cell(edit.before) + '</span><span>' + cell(edit.after) + '</span></div>').join('');
    return '<article class="' + row.type + '"><h2><strong>' + labels[row.type] + '</strong>' + id + '<small>' +
      t('记录 ', 'Record ') + (row.before ?? '—') + ' → ' + (row.after ?? '—') + '</small></h2>' +
      (lines ? heading + lines : '') + '</article>';
  }).join('\n');
  return '<!doctype html><html lang="' + t('zh-CN', 'en') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">' +
    '<title>' + title + '</title><style>' + css + '</style></head><body><main><header><span>DeskRelay</span><small>CSV / TSV</small></header><h1>' +
    title + '</h1><p class="meta">' + s.before + ' → ' + s.after + t(' 条记录，按 ', ' records, matched by ') + keys.map(esc).join(' + ') +
    t('。匹配到的记录共修改 ', '. Matched records have ') + s.cells + t(' 个单元格。', ' changed cells.') + '</p><div class="summary">' +
    stats + '</div>' + schema + (schema ? '<p>' + t('增删列也会计入匹配记录的改动。', 'Added and removed columns count as cell changes on matched rows.') + '</p>' : '') +
    '<section aria-label="' + title + '">' + (body ? tabs + '<div>' + body + '</div>' : '<p>' + t('没有行级差异。', 'No row changes.') + '</p>') +
    '</section><footer>' + t('表头算第 1 条记录，忽略空行。␠ 和 ⇥ 标记首尾空白。打印时包含所有差异。分享前请检查隐私。', 'Header is record 1. Blank lines are skipped. Edge spaces and tabs show as ␠ and ⇥. Printing includes all changes. Review before sharing.') +
    '</footer></main></body></html>\n';
}
