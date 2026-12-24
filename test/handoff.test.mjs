import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { handoff, mask } from '../plugins/deskrelay/skills/relay-handoff/scripts/handoff.mjs';

const sample = JSON.parse(await readFile(new URL('../plugins/deskrelay/skills/relay-handoff/assets/example.json', import.meta.url)));
test('the demo gives a useful first action and preserves restrictions', () => {
  const { markdown, redactions, length } = handoff(sample);
  assert.ok(markdown.includes('0012'));
  assert.ok(markdown.includes('不公开姓名'));
  assert.equal(length, [...markdown].length);
  assert.equal(redactions, 0);
});

test('a missing row is left unresolved across the handoff and field checklist', async () => {
  const { markdown } = handoff(sample);
  const guide = await readFile(new URL('../plugins/deskrelay/skills/relay-page/assets/example.md', import.meta.url), 'utf8');
  assert.ok(markdown.includes('0013 仅见于旧表'));
  assert.ok(markdown.includes('原因待查'));
  assert.doesNotMatch(markdown, /取消/u);
  assert.match(guide, /\[ \] [^\n]*0013/u);
});

test('brief mode retains constraints, unresolved questions, decisions and next step', () => {
  const copy = structuredClone(sample);
  const { markdown, omitted } = handoff(sample, { brief: true, lang: 'en' });
  for (const key of ['constraints', 'pending', 'decisions', 'next']) assert.ok(markdown.includes([sample[key]].flat()[0]));
  for (const key of ['done', 'evidence']) assert.ok(!markdown.includes([sample[key]].flat()[0]));
  assert.ok(omitted);
  assert.deepEqual(sample, copy);
});

test('do not drop additions to an unknown schema or invent missing actions', () => {
  assert.throws(() => handoff({ next: 'Check' }), /目标/u);
  assert.throws(() => handoff({ goal: 'Do', next: '  ' }), /下一步/u);
  assert.throws(() => handoff({ ...sample, missing: 'detail' }), /字段/u);
  assert.throws(() => handoff({ ...sample, evidence: [null] }));
});

test('count Unicode points, preserve whole lines and remove duplicate bullets', () => {
  const input = { goal: '🌿', next: '  - Review\nReview\n• Review' };
  const out = handoff(input);
  assert.equal(out.markdown.match(/Review/gu).length, 1);
  assert.equal(out.markdown.length, out.length + 1);
  assert.deepEqual(handoff(input, { budget: out.length }), out);
  assert.throws(() => handoff(input, { budget: out.length - 1 }), /超过/u);
});

test('remove common private data from structured notes, regardless of section', () => {
  const names = [
    'Key: api_key="sample value"', 'access_token = Bearer sample', '密码：sample',
    'Authorization: Bearer sample', 'Cookie: name=sample; login=123',
    'hello@sample.example', 'C:\\Users\\sample\\app', '/home/sample/file',
    'https://user:sample@example.org/', 'https://example.org/x?xsec_token=sample',
    '-----BEGIN PRIVATE KEY-----\nsample\n-----END PRIVATE KEY-----'
  ];
  for (const value of names) {
    const { text, count } = mask(value);
    assert.ok(count > 0);
    assert.ok(!text.includes('sample'));
  }
  const out = handoff({ goal: 'reader', next: 'mail sample@example.org', constraints: 'token=sample' });
  assert.equal(out.redactions, 2);
  assert.doesNotMatch(out.markdown, /sample/u);
});

test('user-supplied lines cannot become headings, images or active links in the reader', () => {
  const { markdown } = handoff({ goal: '# Hello\n## Next', next: '![a](https://example.org)\n<script>no</script>' });
  assert.ok(!markdown.includes('!['));
  assert.ok(!markdown.includes('<script>'));
  assert.equal(markdown.split('\n').filter(l => l.startsWith('#')).length, 3);
});

test('phone masks cover compact and grouped mobile numbers, keeping short IDs intact', () => {
  for (const phone of ['13812345678', '138-1234-5678', '+86 138 1234 5678', '138\u00a01234\u00a05678']) {
    assert.deepEqual(mask('contact ' + phone + ' · 0012'), { count: 1, text: 'contact […] · 0012' });
  }
  assert.equal(mask('ID 001381234567890').count, 0);
});
