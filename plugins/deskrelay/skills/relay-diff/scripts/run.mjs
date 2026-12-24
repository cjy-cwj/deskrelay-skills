import { readFile, writeFile, stat } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { decodeTable, parseTable, diffTables, maxBytes } from './diff.mjs';
import { diffReport } from './report.mjs';

const help = [
  'node run.mjs --before old.csv --after new.csv --key ID [--key Site] --out changes.html',
  '  [--encoding utf-8|gb18030|utf-16le|utf-16be] [--separator auto|comma|tab|semicolon] [--lang zh|en]',
  'Output may be .html or .json. Omit --out for counts only. No files are overwritten.'
].join('\n');

async function table(path, opts, label) {
  try {
    const file = await stat(path);
    if (!file.isFile() || file.size > maxBytes) throw Error('Expected a file up to 8 MiB.');
    return parseTable(decodeTable(await readFile(path), opts.encoding), opts.separator);
  } catch (error) { throw Error(label + ' · ' + error.message); }
}

async function main() {
  const str = { type: 'string' };
  const { values: opts } = parseArgs({ options: {
    before: str, after: str, key: { ...str, multiple: true }, out: str, lang: str,
    encoding: str, separator: str, help: { type: 'boolean' }
  } });
  if (opts.help) return console.log(help);
  if (!opts.before || !opts.after || !opts.key || !['zh', 'en'].includes(opts.lang ?? 'zh')) throw Error(help);
  const report = diffTables(await table(opts.before, opts, 'Before'), await table(opts.after, opts, 'After'), opts.key);
  if (opts.out) {
    if (!/\.(?:json|html)$/iu.test(opts.out)) throw Error('Use an .html or .json output path.');
    const content = /\.html$/iu.test(opts.out) ? diffReport(report, opts.lang) : JSON.stringify(report, null, 2) + '\n';
    await writeFile(opts.out, content, { flag: 'wx' });
  }
  console.log(JSON.stringify({ ...report.summary, addedColumns: report.columns.added.length, removedColumns: report.columns.removed.length }));
}

main().catch(error => { console.error(error.code === 'EEXIST' ? 'Output exists. Choose another file.' : error.message); process.exitCode = 2; });
