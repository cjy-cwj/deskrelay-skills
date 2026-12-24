import { readFile, stat, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { handoff } from './handoff.mjs';

const help = 'node run.mjs --input notes.json [--out handoff.md] [--lang zh|en] [--brief] [--budget 6000]';
async function main() {
  const str = { type: 'string' }, flag = { type: 'boolean' };
  const { values: opt } = parseArgs({ options: { input: str, out: str, lang: str, brief: flag, budget: str, help: flag } });
  if (opt.help) return console.log(help);
  if (!opt.input) throw Error(help);
  const info = await stat(opt.input);
  if (!info.isFile() || info.size > 512 * 1024) throw Error('Use a JSON file up to 512 KiB.');
  const raw = await readFile(opt.input);
  if (raw.length > 512 * 1024) throw Error('Input exceeds 512 KiB. Use short notes.');
  let notes;
  try { notes = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)); }
  catch { throw Error('Expected valid UTF-8 JSON. See assets/example.json.'); }
  const result = handoff(notes, { lang: opt.lang, brief: opt.brief, budget: Number(opt.budget ?? 6000) });
  if (opt.out && !/\.md$/iu.test(opt.out)) throw Error('Use an .md output path.');
  if (opt.out) await writeFile(opt.out, result.markdown, { flag: 'wx' });
  else process.stdout.write(result.markdown);
  console.error('DeskRelay | ' + result.length + ' characters | ' + result.redactions + ' masks | review before sharing');
}

main().catch(error => { console.error(error.code === 'EEXIST' ? 'Output exists. Choose another file.' : error.message); process.exitCode = 2; });
