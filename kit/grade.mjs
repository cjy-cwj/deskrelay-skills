#!/usr/bin/env node
import { lstat, opendir, readFile, stat, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { join } from 'node:path';
import { createPacket, createCaptionPacket, createCard, createCaptionCard, packetBytes,
  collectCards,collectMessage,countNotes,countFiles } from './engine.mjs';
const guide=[
  'node grade.mjs --bank questions.csv --answers answers.json --out review.zip',
  'node grade.mjs --bank math.txt --out worksheet.zip',
  'node grade.mjs --bank questions.csv --card-only --out practice.html',
  'node grade.mjs --captions intro.vtt --term 磁盘 --term 大小写 --term Setup.md --out lesson.zip',
  'node grade.mjs --bank questions.json --returns ./cards --out summary.zip',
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
async function collectFrom(directory) {
  const info=await lstat(directory);
  if (!info.isDirectory()||info.isSymbolicLink())throw Error('请提供本机的普通作答目录。');
  const entries=[];
  for await (const item of await opendir(directory)) {
    if(!item.isFile()||!/^responses-.*\.json$/iu.test(item.name))continue;
    if(entries.length>=100)throw Error('单个目录最多汇总 100 份作答。');
    const path=join(directory,item.name);
    const file=await lstat(path);
    if(!file.isFile()||file.isSymbolicLink())continue;
    entries.push({name:item.name,size:file.size,arrayBuffer:async()=>{
      const next=await lstat(path);
      if(!next.isFile()||next.size!==file.size||next.mtimeMs!==file.mtimeMs)
        throw Error('文件有变化。');
      return readFile(path);
    }});
  }
  return entries.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
}
async function main() {
  const file={type:'string'},flag={type:'boolean'};
  const {values}=parseArgs({options:{help:flag,bank:file,answers:file,returns:file,out:file,sample:flag,
    'card-only':flag,captions:file,term:{...file,multiple:true}}});
  if (values.help) return console.log(guide);
  const card=Boolean(values['card-only']);
  const modes=[values.sample,values.bank,values.captions].filter(v=>v!==undefined).length;
  if ((values.returns!==undefined&&(!values.bank||card||!values.returns||values.answers!==undefined))||
      modes!==1 || !values.out || !(card?/\.html$/iu:/\.zip$/iu).test(values.out) ||
      values.bank==='' || values.captions==='' || values.answers==='' ||
      ((values.sample||card) && values.answers!==undefined) || Boolean(values.captions)!==Boolean(values.term)) throw Error(guide);
  const example=name=>new URL('../assets/'+name,import.meta.url);
  const bank=await readText(values.sample?example('math.txt'):values.captions||values.bank);
  if(values.returns) {
    const files=await collectFrom(values.returns);
    const report=await collectCards(bank,files);
    const data=packetBytes(countFiles(report));
    await writeFile(values.out,data,{flag:'wx',mode:0o600});
    console.log('试卷编号 '+report.code+'。'+collectMessage(report));
    const notes=countNotes(report);
    if(notes)console.log('未计入　'+notes+'。');
    console.log('已生成 summary.html 和 by-question.csv。按导出文件计数，份数无法换算为人数。');
    return;
  }
  if(card) {
    const result=values.captions?createCaptionCard(bank,values.term):createCard(bank);
    await writeFile(values.out,result.html,{flag:'wx',mode:0o600});
    console.log('试卷编号 '+result.code);
    return console.log('已保存离线答题卡，共 '+result.total+' 题。');
  }
  const answers=values.sample?await readText(example('answers.json')):
    values.answers===undefined?null:await readText(values.answers);
  const result=values.captions?createCaptionPacket(bank,values.term,answers,values.answers):
    createPacket(bank,answers,values.answers);
  const data=packetBytes(result.files);
  await writeFile(values.out,data,{flag:'wx',mode:0o600});
  console.log('试卷编号 '+result.code);
  console.log(result.summary);
  console.log([...result.files.keys()].join(' · '));
  console.log('请保留原包中的 questions.json 以便收卷。完整 ZIP 含答案，对外只分享 worksheet.html 或 answer-card.html，发送前请检查题面。');
}
main().catch(err=>{
  console.error(err.code==='EEXIST'?'文件已存在，请使用新的输出名。':err.message);
  process.exitCode=1;
});
