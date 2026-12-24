import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { page } from '../plugins/deskrelay/skills/relay-page/scripts/page.mjs';
import { handoff } from '../plugins/deskrelay/skills/relay-handoff/scripts/handoff.mjs';

test('sample has working navigation, task states and a table', async () => {
  const raw = await readFile(new URL('../plugins/deskrelay/skills/relay-page/assets/example.md', import.meta.url), 'utf8');
  const out = page(raw, { theme: 'sea' });
  assert.ok(out.title.includes('周末读书会'));
  assert.equal(out.sections, 3);
  assert.ok(out.html.includes('aria-label="已完成"'));
  assert.ok(out.html.includes('aria-label="待办"'));
  assert.ok(out.html.includes('<td class="right">35 分钟</td>'));
  for (const tag of out.html.matchAll(/href="#([^"]+)"/gu)) assert.ok(out.html.includes('id="' + tag[1] + '"'));
  assert.ok(out.html.includes('@media print'));
});

test('escaping survives closing tags, markup, relative links and URL-like input', () => {
  const out = page('# </title><script>1</script>\n<img src=x>\n[local](file:///tmp/a) [ok](https://example.com/path?x=1&y=two) [credentials](https://a:b@example.com/) ![图](https://example.org/a.png)');
  assert.equal(out.links, 1);
  assert.equal(out.inert, 3);
  assert.doesNotMatch(out.html, /<(script|img|iframe|object|link)\b/iu);
  assert.ok(out.html.includes('href="https://example.com/path?x=1&amp;y=two"'));
  assert.ok(out.html.includes('noreferrer noopener'));
  assert.ok(out.html.includes('&lt;script&gt;'));
});

test('fences protect Markdown and treat an unterminated block as code', () => {
  const code = page('```html\n## code\n<button>Hi</button>\n```\n\n~~~txt\n**hello**');
  assert.equal(code.sections, 0);
  assert.equal(code.unclosed, 1);
  assert.ok(code.html.includes('<pre><code>## code\n&lt;button&gt;'));
  assert.ok(code.html.includes('**hello**'));
});

test('the renderer preserves mixed list types, separators and unsupported table rows', () => {
  const out = page('# first\n1. alpha\n- beta\n3. gamma\n\n---\n\none | two\n--- | :---:\na\\|b | **yes**\none | two | three\n');
  assert.ok(out.html.includes('<ol><li>alpha</li></ol>'));
  assert.ok(out.html.includes('<ul><li>beta</li></ul>'));
  assert.ok(out.html.includes('<ol start="3">'));
  assert.ok(out.html.includes('a|b'));
  assert.ok(out.html.includes('one | two | three'));
  assert.ok(out.html.includes('class="center"><strong>yes</strong>'));
});

test('language, title, and themes are bounded presentation options', () => {
  const modes = ['paper', 'ink', 'sea'].map(theme => page('details', { theme, lang: 'en', title: 'Hello & goodbye' }));
  assert.equal(new Set(modes.map(x => x.html)).size, 3);
  for (const item of modes) assert.ok(item.html.includes('<title>Hello &amp; goodbye</title>'));
  assert.throws(() => page('hello', { theme: '__proto__' }));
  assert.throws(() => page(' '));
  assert.throws(() => page('a'.repeat(500001)));
});

test('handoff text survives a second conversion without turning into an active link', () => {
  const source = handoff({ goal: 'Target <one>', next: 'See [data](https://example.org) and *keep*' });
  const out = page(source.markdown, { lang: 'en' });
  assert.equal(out.links, 0);
  assert.ok(out.html.includes('Target &lt;one&gt;'));
  assert.ok(out.html.includes('*keep*'));
});
