import { readFile, stat, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { page } from './page.mjs';

const help = 'node run.mjs --input notes.md --out notes.html [--theme paper|ink|sea] [--title Title] [--lang zh|en]';
async function main() {
  const str = { type: 'string' };
  const { values: opt } = parseArgs({ options: { input: str, out: str, lang: str, title: str, theme: str, help: { type: 'boolean' } } });
  if (opt.help) return console.log(help);
  if (!opt.input || !/\.html?$/iu.test(opt.out ?? '')) throw Error(help);
  const file = await stat(opt.input);
  if (!file.isFile() || file.size > 2 * 1024 * 1024) throw Error('Use a Markdown file up to 2 MiB.');
  const source = new TextDecoder('utf-8', { fatal: true }).decode(await readFile(opt.input));
  const { html, title, ...stats } = page(source, opt);
  await writeFile(opt.out, html, { flag: 'wx' });
  console.log(JSON.stringify(stats));
}
main().catch(error => { console.error(error.code === 'EEXIST' ? 'Output exists. Choose another file.' : error.message); process.exitCode = 2; });
