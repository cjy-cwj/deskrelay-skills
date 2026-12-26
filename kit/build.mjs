import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { Script } from 'node:vm';
import { createHash } from 'node:crypto';
import { archive } from '../scripts/zip.mjs';
import { sources, unpack, digest, snapshotURL } from './sources.mjs';
import { adapters, base, kitVersion, kitName } from './adapters.mjs';

const folder = dirname(fileURLToPath(import.meta.url));
const read = async name=>(await readFile(resolve(folder,name),'utf8')).replaceAll('\r\n','\n');
const plain = src=>src.replace(/^export (?=(?:function|const) )/gmu,'');
const wrapped = (source,names)=>'(()=>{\n'+plain(source)+'\nreturn {'+names+'};\n})()';

async function getArchive(spec,options) {
  if (options.download) {
    const url=snapshotURL(spec);
    const resp=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(25000)});
    if (!resp.ok) throw Error('HTTP '+resp.status+' '+url);
    const chunks=[];
    let size=0;
    for await (const part of resp.body) {
      size+=part.length;
      if (size>1048576) throw Error('Unexpected archive size');
      chunks.push(part);
    }
    return Buffer.concat(chunks);
  }
  if (!options.from) throw Error('Provide --from DIRECTORY or --download');
  return readFile(resolve(options.from,spec.archive));
}

export async function bundleEngine(skills) {
  const skill = path=>skills.get(path).toString('utf8');
  const study = skill('studyloop/scripts/studyloop.mjs');
  const split = study.indexOf("import { createReadStream } from 'node:fs';");
  if (split<0 || !study.startsWith('#!/usr/bin/env node\n')) throw Error('StudyLoop source format changed');
  const engine = [
    'const {parseBank,parseResponses,evaluateBank,sourceQuestion}='+wrapped(study.slice(study.indexOf('\n')+1,split),
      'parseBank,parseResponses,evaluateBank,sourceQuestion')+';',
    'const {page}='+wrapped(skill('relay-page/scripts/page.mjs'),'page')+';',
    'const {handoff}='+wrapped(skill('relay-handoff/scripts/handoff.mjs'),'handoff')+';',
    plain(await read('packets.mjs')),plain(await read('store-zip.mjs')),
    'function createPacket(bank,answers=null) {',
    '  const questions=parseBank(bank);',
    '  if (answers!==null && !answers.trim()) throw Error("请填写作答，或选择只出卷。");',
    '  const picked=answers===null?null:parseResponses(answers,questions);',
    '  const report=evaluateBank(questions,picked);',
    '  const result=materials(questions,report,{page,handoff,sourceQuestion});',
    '  result.review=beginReview(questions,report,{parseResponses,evaluateBank});',
    '  return result;',
    '}'
  ].join('\n');
  if (/^(?:import |export )/mu.test(engine) || /<\/script/iu.test(engine)) throw Error('Unsupported engine module');
  new Script("'use strict';\n"+engine);
  return engine;
}

async function web(engine,skills,licenses,offline) {
  const sample = {
    bank:skills.get('studyloop/assets/math.txt').toString('utf8').trim(),
    answers:JSON.parse(skills.get('studyloop/assets/answers.json').toString('utf8'))
      .map(v=>v??'').join('\n'),
    csv:skills.get('studyloop/assets/questions.csv').toString('utf8')
  };
  const script = ["(()=>{'use strict';",engine,
    'const sample='+JSON.stringify(sample).replaceAll('<','\\u003c')+';',await read('client.mjs'),'})();'].join('\n');
  new Script(script);
  if (/<\/script/iu.test(script)) throw Error('Unexpected script end');
  const vars = {
    SCRIPT:script,HASH:createHash('sha256').update(script).digest('base64'),
    STYLE:await read('style.css'),VERSION:kitVersion,
    LICENSE:licenses.replaceAll('--','- -'),
    KIT:offline?'https://cjy-cwj.github.io/deskrelay-skills/kit/'+kitName:kitName,
    GUIDE:'https://github.com/cjy-cwj/deskrelay-skills/blob/main/kit/README.md'
  };
  const html=(await read('index.html')).replace(/@@([A-Z]+)@@/gu,(_,key)=>{
    if (!Object.hasOwn(vars,key)) throw Error('Unknown template var '+key);
    return vars[key];
  });
  return html;
}

export async function buildKit(options) {
  const skills=new Map();
  for (const spec of sources) {
    const raw=await getArchive(spec,options);
    for (const [key,data] of unpack(spec,raw)) skills.set(key,data);
  }
  const permissions=[...new Set([...skills].filter(([k])=>k.endsWith('/LICENSE')).map(([,v])=>v.toString()))].join('\n');
  const engine=await bundleEngine(skills);
  const kit=adapters();
  for (const [name,data] of skills) kit.set(base+'skills/'+name,data);
  kit.set(base+'index.mjs',await read('plugin.mjs'));
  kit.set(base+'assets/mark.svg',await read('../plugins/deskrelay/assets/mark.svg'));
  kit.set(base+'LICENSE',permissions);
  kit.set('LICENSE',permissions);
  kit.set('README.md',await read('README.md'));
  kit.set('engine.mjs',engine+'\nexport {createPacket,packetBytes};\n');
  kit.set('grade.mjs',await read('grade.mjs'));
  kit.set('Review.html',await web(engine,skills,permissions,true));
  const releaseInfo={kitVersion,sources:sources.map(({files,...v})=>v)};
  kit.set('sources.json',JSON.stringify(releaseInfo,null,2)+'\n');
  const sums=files=>[...files].map(([name,bytes])=>digest(bytes)+'  '+name).sort().join('\n')+'\n';
  kit.set('SHA256SUMS.txt',sums(kit));
  const zip=archive(new Map([...kit].map(([key,value])=>['deskrelay-kit/'+key,value])));
  const site=new Map([['index.html',await web(engine,skills,permissions,false)],
    ['Review.html',kit.get('Review.html')],[kitName,zip],['sources.json',kit.get('sources.json')]]);
  site.set('SHA256SUMS.txt',sums(site));
  return {site,kit};
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const {values}=parseArgs({options:{from:{type:'string'},download:{type:'boolean'}}});
  if (Boolean(values.from)===Boolean(values.download)) throw Error('Use either --from DIRECTORY or --download');
  const {site}=await buildKit(values);
  const out=resolve(folder,'../dist/kit');
  await mkdir(out,{recursive:true});
  for(const [name,content] of site) await writeFile(resolve(out,name),content);
  console.log(kitName,digest(site.get(kitName)),site.get(kitName).length);
}
