import assert from 'node:assert/strict';
import test from 'node:test';
import { Script } from 'node:vm';
import { html } from '../scripts/build.mjs';

const before = '编号,场次\n0037,周六\n0011,周三';
const after = '编号\t场次\n0011\t周三\n0037\t周日';
const [markup, code] = (await html()).split('<script>');
const source = code.split('</script>')[0];
const client = new Script(source);

// Exercise the actual handlers from the generated page. Only the browser's
// file picker and DOM are stand-ins. File reads, parsers and renderers are real.
function editor() {
  const elements = [];
  function create(tag) {
    const el = {
      tag, value: '', dataset: {}, children: [],
      append(...items) { this.children.push(...items); },
      replaceChildren(...items) { this.children = items; },
      setAttribute(key, value) { this[key] = value; },
      removeAttribute(key) { delete this[key]; },
      click() { assert.equal(this.id, 'input-file'); }
    };
    elements.push(el);
    return el;
  }
  for (const [, tag, attrs] of markup.matchAll(/<([a-z0-9]+)\b([^>]*)>/gu)) {
    if (!/\b(?:id|data-\w+)="/u.test(attrs)) continue;
    const el = create(tag);
    el.hidden = /\bhidden\b/u.test(attrs);
    for (const [, attr, value] of attrs.matchAll(/\b(id|data-\w+)="([^"]+)"/gu)) {
      if (attr === 'id') el.id = value;
      else el.dataset[attr.slice(5)] = value;
    }
  }
  const get = id => {
    const el = elements.find(e => e.id === id);
    assert.ok(el, id);
    return el;
  };
  const document = {
    createElement: create, createTextNode: textContent => ({ textContent }), getElementById: get,
    querySelectorAll(selector) {
      if (selector.endsWith(' textarea')) return elements.filter(e => e.tag === 'textarea');
      const attr = selector.match(/^\[data-(\w+)\]$/u)?.[1];
      assert.ok(attr, selector);
      return elements.filter(e => attr in e.dataset);
    }
  };
  let change;
  const location = { hash: '#diff' };
  const window = { scrollTo() {}, addEventListener(type, fn) { if (type === 'hashchange') change = fn; } };
  client.runInNewContext({ document, window, location, TextDecoder, TextEncoder, URL, clearTimeout, setTimeout, confirm: () => true });
  assert.equal(get('problem').hidden, true, get('problem').textContent);
  function load(side, data, name) {
    elements.find(e => e.dataset.import === side).onclick();
    const file = name ? new File([data], name) : data;
    return get('input-file').onchange({ target: { files: file ? [file] : [] } });
  }
  function selectKey() {
    const box = get('keys').children.find(c => c.children[1].textContent === '编号').children[0];
    box.checked = true;
    box.onchange();
  }
  return { get, load, selectKey, open(tool) { location.hash = '#' + tool; change(); } };
}

function slowFile() {
  let finish;
  const data = new Promise(resolve => { finish = resolve; });
  return {
    file: { name: 'slow.csv', size: 100, arrayBuffer: () => data },
    complete(text) { finish(new TextEncoder().encode(text).buffer); }
  };
}

test('offline and hosted editors use the same file import code', async () => {
  assert.equal((await html(true)).split('<script>')[1].split('</script>')[0], source);
});

test('rejected files preserve the current inputs, filenames, matching key and usable result', async () => {
  const { load, get, selectKey } = editor();
  await load('before', before, 'early.csv');
  await load('after', after, 'late.tsv');
  selectKey();
  const original = get('changes').children[0];
  for (const bad of ['编号,场次\n0037,"未结束', '编号,编号\n1,2', '编号,场次\n1', '', 'x\0y', new Uint8Array([255])]) {
    await load('after', bad, 'bad.csv');
    assert.equal(get('after').value, after);
    assert.equal(get('after-label').textContent, 'late.tsv');
    assert.equal(get('before').value, before);
    assert.equal(get('download').disabled, false);
    assert.equal(get('changes').children[0], original);
    assert.equal(get('after-error').hidden, false);
    assert.match(get('after-error').textContent, /原输入已保留/u);
  }
  await load('after', before, 'corrected.csv');
  assert.equal(get('after-error').hidden, true);
  assert.match(get('totals').textContent, /0 个单元格变化/u);
});

test('failed first import keeps the sample, successful retry keeps the selected encoding', async () => {
  const { load, get } = editor();
  const first = get('before').value, other = get('after').value;
  await load('before', null);
  await load('before', 'a,a', 'bad.csv');
  assert.equal(get('before').value, first);
  assert.equal(get('after').value, other);
  get('encoding').value = 'utf-16le';
  await load('before', Buffer.from(before, 'utf16le'), 'early.csv');
  assert.equal(get('encoding').value, 'utf-16le');
  assert.equal(get('before').value, before);
  assert.equal(get('after').value, '');
  assert.equal(get('before-error').hidden, true);
});

test('two files selected in quick succession can finish in reverse order', async () => {
  const { load, get, selectKey } = editor();
  const slow = slowFile();
  const pending = load('before', slow.file);
  await load('after', after, 'late.tsv');
  slow.complete(before);
  await pending;
  assert.equal(get('before').value, before);
  assert.equal(get('after').value, after);
  selectKey();
  assert.match(get('totals').textContent, /1 个单元格变化/u);
});

test('an edit in one field leaves the other import intact and clears only the edited error', async () => {
  const { load, get } = editor();
  await load('before', before, 'early.csv');
  await load('before', '', 'empty.csv');
  const slow = slowFile();
  const pending = load('after', slow.file);
  get('before').value = '编号,场次\n0037,周二';
  get('before').oninput({ inputType: 'insertText', data: '二' });
  slow.complete(after);
  await pending;
  assert.equal(get('before').value, '编号,场次\n0037,周二');
  assert.equal(get('before-error').hidden, true);
  assert.equal(get('after').value, after);
});

test('a failed read that finishes late cannot shadow a successful replacement', async () => {
  const { load, get } = editor();
  let fail;
  const data = new Promise((_, reject) => { fail = reject; });
  const pending = load('before', { name: 'old.csv', size: 10, arrayBuffer: () => data });
  await load('before', before, 'new.csv');
  fail(Error('Too late'));
  await pending;
  assert.equal(get('before').value, before);
  assert.equal(get('before-label').textContent, 'new.csv');
  assert.equal(get('before-error').hidden, true);
});

test('a later import, manual edit, reset or tool change cancels a stale read', async () => {
  for (const action of ['replace', 'edit', 'reset', 'leave']) {
    const { load, get, open } = editor();
    await load('before', before, 'early.csv');
    const slow = slowFile();
    const pending = load('before', slow.file);
    if (action === 'replace') await load('before', after, 'later.tsv');
    if (action === 'edit') {
      get('before').value = '手动';
      get('before').oninput({ inputType: 'insertText', data: '动' });
    }
    if (action === 'reset') get('reset').onclick();
    if (action === 'leave') open('page');
    const expected = get('before').value;
    slow.complete('a\nreplaced');
    await pending;
    assert.equal(get('before').value, expected, action);
  }
});

test('invalid Markdown leaves the original source and reader in place', async () => {
  const { load, get, open } = editor();
  open('page');
  const text = '# 清单\n\n- [ ] 保留编号';
  await load('source', text, 'keep.md');
  const preview = get('reader').srcdoc;
  for (const bad of ['', ' \n ', 'a'.repeat(500001)]) {
    await load('source', bad, 'invalid.md');
    assert.equal(get('source').value, text);
    assert.equal(get('reader').srcdoc, preview);
    assert.match(get('source-error').textContent, /原输入已保留/u);
  }
  await load('source', '新的内容', 'new.md');
  assert.equal(get('source-error').hidden, true);
  assert.match(get('reader').srcdoc, /新的内容/u);
});
