import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseTable, decodeTable, diffTables } from '../plugins/deskrelay/skills/relay-diff/scripts/diff.mjs';
import { diffReport } from '../plugins/deskrelay/skills/relay-diff/scripts/report.mjs';

const compare = (a, b, keys = ['id']) => diffTables(parseTable(a), parseTable(b), keys);
const demo = async file => readFile(new URL('../plugins/deskrelay/skills/relay-diff/assets/' + file, import.meta.url), 'utf8');
test('compare two real sample exports and keep identifier zeroes', async () => {
  const report = compare(await demo('before.csv'), await demo('after.csv'), ['报名编号']);
  assert.deepEqual(report.summary, { before: 3, after: 3, added: 1, removed: 1, changed: 1, unchanged: 1, cells: 1 });
  const changed = report.changes.find(row => row.type === 'changed');
  assert.deepEqual(changed.key, ['0012']);
  assert.deepEqual(changed.edits, [{ column: '场次', before: '周六下午', after: '周日上午' }]);
  assert.equal(changed.before, 3);
  assert.equal(changed.after, 2);
});

test('BOM, CRLF, escaped quotes, multiline cells, blank lines and trailing empty cells', () => {
  const csv = '\uFEFFid,name,note\r\n1,"a,b","one""\r\ntwo"\r\n\r\n2,三,\r\n';
  const t = parseTable(csv);
  assert.deepEqual(t.columns, ['id', 'name', 'note']);
  assert.deepEqual(t.rows, [['1', 'a,b', 'one"\ntwo'], ['2', '三', '']]);
});

test('UTF-16 and legacy Chinese names decode explicitly, corrupt UTF-8 fails', () => {
  assert.equal(decodeTable(Uint8Array.of(0xd6, 0xd0, 0xce, 0xc4), 'gb18030'), '中文');
  assert.equal(decodeTable(Buffer.from('编号', 'utf16le'), 'utf-16le'), '编号');
  assert.throws(() => decodeTable(Uint8Array.of(0xff)), /encoding/u);
});

test('separator detection ignores quoted punctuation and supports an override', () => {
  assert.equal(parseTable('"id,a,b";b\n1;2').separator, ';');
  assert.deepEqual(parseTable('id\ta\n1\t2').rows, [['1', '2']]);
  assert.deepEqual(parseTable('ref,tag\nx,z', 'tab').columns, ['ref,tag']);
});

test('a reorder of columns or rows does not change records, typed-looking values remain text', () => {
  const a = 'id,v\n0001,1.0\n1,12';
  assert.equal(compare(a, 'v\tid\n12\t1\n1.0\t0001').changes.length, 0);
  const b = compare(a, 'v\tid\n12\t1\n1\t0001');
  assert.deepEqual(b.changes[0].edits[0], { column: 'v', before: '1.0', after: '1' });
});

test('composite keys remain distinct even when their parts contain separators', () => {
  const a = 'id,office,v\nA|B,C,1\nA,B|C,2\nA,B,3';
  assert.deepEqual(compare(a, a, ['id', 'office']).changes, []);
  assert.throws(() => compare(a, a), /Duplicate key/u);
  assert.throws(() => compare(a, a, ['id', 'id']), /distinct/u);
});

test('reject ambiguous records and headers without exposing the key value', () => {
  for (const csv of ['id, id\nx,y', 'id,\na,b', 'id\n""', 'id\n"a"b', 'id\n"a', 'id\na"b', 'id,v\n1', 'id\nx\0']) {
    assert.throws(() => compare(csv, 'id'));
  }
  assert.throws(() => compare('id\nprivate\nprivate', 'id'), e => e.message.includes('2, 3') && !e.message.includes('private'));
  assert.throws(() => compare('id', 'other'), /After/u);
});

test('added or removed fields affect matched rows even if the field is empty', () => {
  const d = compare('id,old\n1,', 'id,new\n1,');
  assert.deepEqual(d.columns, { added: ['new'], removed: ['old'] });
  assert.equal(d.summary.cells, 2);
  assert.deepEqual(d.changes[0].edits, [{ column: 'old', before: '', after: null }, { column: 'new', before: null, after: '' }]);
  assert.equal(compare('id\nA', 'id\nB').changes.length, 2);
  assert.equal(compare('id,old', 'id,new').changes.length, 0);
});

test('report is self-contained, input remains inert and unknown keys are just text', () => {
  const d = compare('id,__proto__\nA,ok', 'id,__proto__\nA,<script>0</script>\n"<img src=x>",=2+2');
  const html = diffReport(d, 'en');
  assert.doesNotMatch(html, /<(script|img|iframe)\b/iu);
  assert.ok(html.includes('&lt;script&gt;0&lt;/script&gt;'));
  assert.ok(html.includes('=2+2'));
  assert.ok(html.includes('type="radio"'));
  assert.ok(html.includes('__proto__'));
});

test('matched, deleted and added counts reconcile for many input shapes', () => {
  for (let step = 1; step <= 20; step++) {
    const a = Array.from({ length: 70 }, (_, i) => i).filter(i => i % 5);
    const b = Array.from({ length: 74 }, (_, i) => i).filter(i => i % (step + 1)).reverse();
    const data = (keys, change) => 'id,v\n' + keys.map(i => i + ',' + (change && i % step === 0 ? 2 : 1)).join('\n');
    const { summary: s } = compare(data(a, false), data(b, true));
    assert.equal(a.length, s.changed + s.removed + s.unchanged);
    assert.equal(b.length, s.changed + s.added + s.unchanged);
    assert.equal(s.changed, a.filter(i => b.includes(i) && i % step === 0).length);
  }
});

test('reject excessive columns and oversized cells early', () => {
  assert.throws(() => parseTable('id\n' + 'x'.repeat(65537)), /limits/u);
  assert.throws(() => parseTable(Array(257).fill('x').join(',')), /limits/u);
});
