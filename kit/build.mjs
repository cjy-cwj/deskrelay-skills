import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { Script } from 'node:vm';
import { createHash } from 'node:crypto';
import { archive } from '../scripts/zip.mjs';
import { sources, unpack, digest, snapshotURL } from './sources.mjs';
import { adapters, base, kitVersion, kitName } from './adapters.mjs';
import { matchPaper } from './card.mjs';

const folder = dirname(fileURLToPath(import.meta.url));
const read = async name=>(await readFile(resolve(folder,name),'utf8')).replaceAll('\r\n','\n');
const plain = src=>src.replace(/^export (?=(?:async function|function|const) )/gmu,'');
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

export async function cardTemplate() {
  const client=["(()=>{'use strict';",matchPaper.toString().replaceAll('\r\n','\n'),
    plain(await read('card-draft.mjs')),await read('card-client.js'),'})();'].join('\n');
  new Script(client);
  if (/<\/script|\.innerHTML|localStorage|fetch\(|sendBeacon/iu.test(client)) throw Error('Unexpected answer card script');
  const vars={HASH:createHash('sha256').update(client).digest('base64'),CLIENT:client};
  return (await read('card.html')).replace(/@@(CLIENT|HASH)@@/gu,(_,key)=>vars[key]);
}

export async function bundleEngine(skills) {
  const skill = path=>skills.get(path).toString('utf8');
  const study = skill('studyloop/scripts/studyloop.mjs');
  const split = study.indexOf("import { createReadStream } from 'node:fs';");
  if (split<0 || !study.startsWith('#!/usr/bin/env node\n')) throw Error('StudyLoop source format changed');
  const names='parseBank,parseResponses,evaluateBank,sourceQuestion,parseCaptions,captionQuestions';
  const template=JSON.stringify(await cardTemplate()).replaceAll('<','\\u003c').replaceAll('@','\\u0040');
  const engine = [
    'const {'+names+'}='+wrapped(study.slice(study.indexOf('\n')+1,split),names)+';',
    'const {page}='+wrapped(skill('relay-page/scripts/page.mjs'),'page')+';',
    'const {handoff}='+wrapped(skill('relay-handoff/scripts/handoff.mjs'),'handoff')+';',
    plain(await read('packets.mjs')),plain(await read('store-zip.mjs')),
    plain(await read('card.mjs')),plain(await read('card-draft.mjs')),
    plain(await read('batch.mjs')),plain(await read('workbook.mjs')),
    'const {createPacket,createCaptionPacket,createCard,createCaptionCard,collectCards}=workbook({'+names+',page,handoff,materials,beginReview,'+
      'faceRows,paperCode,matchPaper,answerCard,checksum,countReturns,validateDraft},'+template+');'
  ].join('\n');
  if (/^(?:import |export )/mu.test(engine) || /<\/script/iu.test(engine)) throw Error('Unsupported engine module');
  new Script("'use strict';\n"+engine);
  return engine;
}

function example(skills) {
  return {
    bank:skills.get('studyloop/assets/math.txt').toString('utf8').trim(),
    answers:JSON.parse(skills.get('studyloop/assets/answers.json').toString('utf8'))
      .map(v=>v??'').join('\n'),
    csv:skills.get('studyloop/assets/questions.csv').toString('utf8'),
    captions:skills.get('studyloop/assets/intro.vtt').toString('utf8').trim(),
    terms:'磁盘\n大小写\nSetup.md'
  };
}
export function kitLinks(offline) {
  const worksheet='relay-worksheet-'+kitVersion+'.zip';
  const prefix=offline?'https://cjy-cwj.github.io/deskrelay-skills/kit/':
    'https://github.com/cjy-cwj/deskrelay-skills/releases/download/kit-v'+kitVersion+'/';
  return {
    KIT:prefix+kitName,WORKSHEET:prefix+worksheet,
    MIRRORS:offline?'':'<div class="mirror-links"><span>GitHub Pages 备用下载</span>'+
      '<a href="'+kitName+'" download>六件套 ↓</a><a href="'+worksheet+'" download>答题卡 Skill ↓</a></div>'
  };
}

async function web(engine,skills,licenses,offline) {
  const sample=example(skills);
  const script = ["(()=>{'use strict';",engine,
    'const sample='+JSON.stringify(sample).replaceAll('<','\\u003c')+';',await read('batch-client.js'),await read('client.mjs'),'})();'].join('\n');
  new Script(script);
  if (/<\/script/iu.test(script)) throw Error('Unexpected script end');
  const vars = {
    SCRIPT:script,HASH:createHash('sha256').update(script).digest('base64'),
    STYLE:await read('style.css')+(offline?'':await read('../site/downloads.css')),VERSION:kitVersion,
    LICENSE:licenses.replaceAll('--','- -'),
    ...kitLinks(offline),
    PRACTICE:(offline?'https://cjy-cwj.github.io/deskrelay-skills/kit/':'')+'Practice.html',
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
  const sample=example(skills);
  const api=new Script("'use strict';\n"+engine+'\n({createCaptionPacket,createPacket,collectCards,countFiles,createCard})').runInNewContext(
    {TextEncoder,TextDecoder,URL},{timeout:4000,contextCodeGeneration:{strings:false,wasm:false}});
  const lesson=api.createCaptionPacket(sample.captions,sample.terms.split('\n'));
  const practice=lesson.files.get('answer-card.html');
  const response='responses-'+lesson.code+'-000000000000.json';
  const roundtrip=api.createPacket(lesson.files.get('questions.json'),'["B","C",null]',response);
  if(roundtrip.code!==lesson.code || roundtrip.stats.correct!==1 || roundtrip.stats.wrong!==1 ||
    roundtrip.stats.skipped!==1 || roundtrip.files.get('answer-card.html')!==practice ||
    !practice.includes('根据 00:08.000') || practice.includes('原句（'))throw Error('Example worksheet mismatch');
  const exampleBank=lesson.files.get('questions.json');
  if(api.createCard(exampleBank).html!==practice)throw Error('Card-only export mismatch');
  const file=(suffix,data,copy='')=>{
    const name='responses-'+lesson.code+'-'+suffix+copy+'.json';
    const bytes=new TextEncoder().encode(JSON.stringify(data));
    return {name,size:bytes.length,arrayBuffer:async()=>bytes};
  };
  const group=await api.collectCards(exampleBank,[
    file('000000000001',['B','A','C']),file('000000000002',['B','C',null]),
    file('000000000003',['B','C','A']),file('000000000002',['B','C',null],' (1)')
  ]);
  if(group.included!==3 || group.totals.correct!==5 || group.totals.wrong!==3 ||
    group.totals.skip!==1 || !api.countFiles(group).get('by-question.csv').includes('2,3,1,2,0,33.3%'))
    throw Error('Batch example mismatch');
  const extra=new Map();
  extra.set('relay-worksheet/SKILL.md',await read('relay-worksheet/SKILL.md'));
  extra.set('relay-worksheet/agents/openai.yaml',await read('relay-worksheet/agents/openai.yaml'));
  extra.set('relay-worksheet/scripts/engine.mjs',engine+'\nexport {createPacket,createCaptionPacket,createCard,createCaptionCard,packetBytes,collectCards,collectMessage,countNotes,countFiles};\n');
  extra.set('relay-worksheet/scripts/grade.mjs',await read('grade.mjs'));
  extra.set('relay-worksheet/LICENSE',permissions);
  for(const filename of ['math.txt','answers.json','questions.csv','intro.vtt']) {
    extra.set('relay-worksheet/assets/'+filename,skills.get('studyloop/assets/'+filename));
  }
  const singleName='relay-worksheet-'+kitVersion+'.zip';
  const single=archive(extra);
  const kit=adapters();
  for (const [name,data] of skills) kit.set(base+'skills/'+name,data);
  for (const [name,data] of extra) kit.set(base+'skills/'+name,data);
  kit.set(base+'index.mjs',await read('plugin.mjs'));
  kit.set(base+'assets/mark.svg',await read('../plugins/deskrelay/assets/mark.svg'));
  kit.set(base+'LICENSE',permissions);
  kit.set('LICENSE',permissions);
  kit.set('README.md',await read('README.md'));
  kit.set('README.en.md',await read('README.en.md'));
  const cli='./'+base+'skills/relay-worksheet/scripts/';
  kit.set('engine.mjs',"export {createPacket,createCaptionPacket,createCard,createCaptionCard,packetBytes,collectCards,collectMessage,countNotes,countFiles} from '"+cli+"engine.mjs';\n");
  kit.set('grade.mjs',"#!/usr/bin/env node\nimport '"+cli+"grade.mjs';\n");
  kit.set('Review.html',await web(engine,skills,permissions,true));
  kit.set('Practice.html',practice);
  const releaseInfo={kitVersion,sources:sources.map(spec=>{
    const {files,...rest}=spec;
    return {...rest,pinned:snapshotURL(spec)};
  }),generated:[{name:'relay-worksheet',version:kitVersion,archive:singleName,hash:digest(single)}]};
  kit.set('sources.json',JSON.stringify(releaseInfo,null,2)+'\n');
  const sums=files=>[...files].map(([name,bytes])=>digest(bytes)+'  '+name).sort().join('\n')+'\n';
  kit.set('SHA256SUMS.txt',sums(kit));
  const zip=archive(new Map([...kit].map(([key,value])=>['deskrelay-kit/'+key,value])));
  const site=new Map([['Review.html',kit.get('Review.html')],['Practice.html',practice],
    [kitName,zip],[singleName,single],['sources.json',kit.get('sources.json')]]);
  // Release checksums cover exactly the downloadable attachments. The
  // unversioned Pages list also covers the site and the previous kit ZIP.
  site.set('SHA256SUMS-'+kitVersion+'.txt',sums(site));
  site.set('index.html',await web(engine,skills,permissions,false));
  site.set('SHA256SUMS.txt',sums(site)+
    '9efdf0f170a0ebd6265ed609e37d735f0af92e5211dee96a34ad7d36c13fae9f  DeskRelay-Kit-0.1.0.zip\n'+
    '775499d22b5f6077b56729c92f974da3c6d856a3925b7308f6038ffd9be9d3ed  DeskRelay-Kit-0.2.0.zip\n'+
    '135d7c373a82e09af6e98ef799921881fc583c1c095bb8403632756a4127c664  relay-worksheet-0.2.0.zip\n');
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
