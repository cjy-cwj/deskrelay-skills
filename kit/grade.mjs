#!/usr/bin/env node
import { readFile, stat, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { createPacket, packetBytes } from './engine.mjs';
const guide=[
  'node grade.mjs --bank questions.csv --answers answers.json --out review.zip',
  'node grade.mjs --bank math.txt --out worksheet.zip',
  'node grade.mjs --sample --out example.zip',
  'UTF-8 输入。省略 --answers 时只出题和展示解法，已有的 ZIP 不会被覆盖。'
].join('\n');
async function readText(name) {
  const info=await stat(name);
  if (!info.isFile() || info.size>1048576) throw Error('需要不超过 1 MiB 的普通文件');
  const bytes=await readFile(name);
  if (bytes.length>1048576) throw Error('文件超过 1 MiB');
  return new TextDecoder('utf8',{fatal:true}).decode(bytes);
}
async function main() {
  const file={type:'string'},flag={type:'boolean'};
  const {values}=parseArgs({options:{help:flag,bank:file,answers:file,out:file,sample:flag}});
  if (values.help) return console.log(guide);
  if (!values.out || !/\.zip$/iu.test(values.out) || (values.sample?
    (values.bank!==undefined || values.answers!==undefined):(!values.bank || values.answers===''))) throw Error(guide);
  const example=name=>new URL('./plugins/deskrelay-kit/skills/studyloop/assets/'+name,import.meta.url);
  const bank=await readText(values.sample?example('math.txt'):values.bank);
  const answers=values.sample?await readText(example('answers.json')):
    values.answers===undefined?null:await readText(values.answers);
  const result=createPacket(bank,answers);
  await writeFile(values.out,packetBytes(result.files),{flag:'wx',mode:0o600});
  console.log(result.summary);
  console.log([...result.files.keys()].join(' · '));
}
main().catch(err=>{
  console.error(err.code==='EEXIST'?'文件已存在，请使用新的输出名。':err.message);
  process.exitCode=1;
});
