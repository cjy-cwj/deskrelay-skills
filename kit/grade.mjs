#!/usr/bin/env node
import { readFile, stat, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { createPacket, createCaptionPacket, packetBytes } from './engine.mjs';
const guide=[
  'node grade.mjs --bank questions.csv --answers answers.json --out review.zip',
  'node grade.mjs --bank math.txt --out worksheet.zip',
  'node grade.mjs --bank questions.csv --card-only --out practice.html',
  'node grade.mjs --captions intro.vtt --term 磁盘 --term 大小写 --term Setup.md --out lesson.zip',
  'node grade.mjs --sample --out example.zip',
  '输入为 UTF-8。完整 ZIP 含参考答案。只要无答案的答题卡时，加 --card-only 并输出 HTML。已有文件不会被覆盖。'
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
  const {values}=parseArgs({options:{help:flag,bank:file,answers:file,out:file,sample:flag,
    'card-only':flag,captions:file,term:{...file,multiple:true}}});
  if (values.help) return console.log(guide);
  const card=Boolean(values['card-only']);
  const modes=[values.sample,values.bank,values.captions].filter(v=>v!==undefined).length;
  if (modes!==1 || !values.out || !(card?/\.html$/iu:/\.zip$/iu).test(values.out) ||
      values.bank==='' || values.captions==='' || values.answers==='' ||
      ((values.sample||card) && values.answers!==undefined) || Boolean(values.captions)!==Boolean(values.term)) throw Error(guide);
  const example=name=>new URL('../assets/'+name,import.meta.url);
  const bank=await readText(values.sample?example('math.txt'):values.captions||values.bank);
  const answers=values.sample&&!card?await readText(example('answers.json')):
    values.answers===undefined?null:await readText(values.answers);
  const result=values.captions?createCaptionPacket(bank,values.term,answers,values.answers):
    createPacket(bank,answers,values.answers);
  const data=card?result.files.get('answer-card.html'):packetBytes(result.files);
  await writeFile(values.out,data,{flag:'wx',mode:0o600});
  console.log('试卷编号 '+result.code);
  if(card)return console.log('已保存离线答题卡，共 '+result.stats.total+' 题。');
  console.log(result.summary);
  console.log([...result.files.keys()].join(' · '));
  console.log('请保留原包中的 questions.json 以便收卷。完整 ZIP 含答案，对外只分享 worksheet.html 或 answer-card.html，发送前请检查题面。');
}
main().catch(err=>{
  console.error(err.code==='EEXIST'?'文件已存在，请使用新的输出名。':err.message);
  process.exitCode=1;
});
