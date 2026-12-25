import assert from 'node:assert/strict';
import test from 'node:test';
import { bindTableInput } from '../site/table-input.mjs';
import { diffTables, parseTable } from '../plugins/deskrelay/skills/relay-diff/scripts/diff.mjs';

const old = '编号\t场次\n0037\t周五\n0061\t周三';
const newer = '编号\t场次\n0061\t周三\n0037\t周日';

function editor() {
  const areas = [{ value: '样例,旧\n0011,a' }, { value: '样例,新\n0012,b' }];
  let sample = true, resets = 0, edits = 0;
  for (const box of areas) {
    bindTableInput(box, () => sample, () => {
      resets++;
      for (const field of areas) field.value = '';
    }, field => {
      assert.ok(areas.includes(field));
      edits++;
      sample = false;
    });
  }
  return { areas, counts: () => ({ resets, edits }) };
}

function input(box, start, end, text, event) {
  box.selectionStart = start;
  box.selectionEnd = end;
  box.onbeforeinput();
  box.value = box.value.slice(0, start) + text + box.value.slice(end);
  box.oninput(event);
}

test('paste into either sample first, then paste the other side and match only user IDs', () => {
  for (const first of [0, 1]) {
    const { areas, counts } = editor();
    const text = [old, newer];
    const second = 1 - first;
    let intercepted = 0;
    const paste = s => ({ clipboardData: { getData: type => type === 'text/plain' ? s : '' },
      preventDefault: () => { intercepted++; } });
    areas[first].onpaste(paste(text[first]));
    assert.equal(areas[first].value, text[first]);
    assert.equal(areas[second].value, '');
    areas[second].onpaste(paste(text[second]));
    assert.equal(intercepted, 1);
    input(areas[second], 0, 0, text[second], { inputType: 'insertFromPaste' });
    assert.deepEqual(areas.map(a => a.value), text);
    assert.deepEqual(counts(), { resets: 1, edits: 2 });
    const result = diffTables(...areas.map(a => parseTable(a.value)), ['编号']);
    assert.equal(result.summary.changed, 1);
    assert.equal(result.summary.unchanged, 1);
    assert.deepEqual(result.changes[0].key, ['0037']);
  }
});

test('system paste in the middle of a sample discards both the prefix and suffix', () => {
  for (const event of [
    { inputType: 'insertFromPaste', data: null },
    { inputType: 'insertText', data: old },
    { inputType: 'insertReplacementText', data: null }
  ]) {
    for (const [start, end] of [[0, 0], [4, 4], [1, 6], [0, 11]]) {
      const { areas, counts } = editor();
      input(areas[0], start, end, old, event);
      assert.deepEqual(areas.map(a => a.value), [old, '']);
      assert.deepEqual(counts(), { resets: 1, edits: 1 });
    }
  }
});

test('ordinary typing, IME composition, deletion and empty clipboard leave other cells alone', () => {
  for (const [text, event] of [
    ['改', { inputType: 'insertText', data: '改' }],
    ['\n', { inputType: 'insertLineBreak' }],
    ['一\t二', { data: '一\t二', isComposing: true }],
    ['', { inputType: 'deleteByCut' }]
  ]) {
    const { areas, counts } = editor();
    const other = areas[1].value;
    areas[0].onpaste({ clipboardData: { getData: () => '' }, preventDefault: assert.fail });
    input(areas[0], 1, 3, text, event);
    assert.equal(areas[1].value, other);
    assert.deepEqual(counts(), { resets: 0, edits: 1 });
  }
});

test('a subsequent edit keeps whitespace, existing rows and the opposite table', () => {
  const { areas, counts } = editor();
  input(areas[1], 0, 0, newer, { data: newer });
  input(areas[0], 0, 0, old, { data: old });
  const extra = '\n 0012 \t  ';
  input(areas[0], old.length, old.length, extra, { inputType: 'insertFromPaste', data: extra });
  assert.deepEqual(areas.map(a => a.value), [old + extra, newer]);
  assert.deepEqual(counts(), { resets: 1, edits: 3 });
});
