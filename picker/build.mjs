import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {Script} from 'node:vm';
import {archive} from '../scripts/zip.mjs';
import {digest, unpack} from '../kit/sources.mjs';
import {cards, inputs, presets, samples} from './catalog.mjs';
import {selectedZip} from './select.mjs';

const here=new URL('./',import.meta.url);
const read=async f=>(await readFile(new URL(f,here),'utf8')).replaceAll('\r\n','\n');
const root='deskrelay-selection/';
const hash=s=>createHash('sha256').update(s).digest('base64');

// Precompute local records and directory records in the build. The browser
// receives no arbitrary filenames and never opens or extracts a user ZIP.
export function fragment(files){
  const bytes=archive(files);
  const end=bytes.length-22;
  const start=bytes.readUInt32LE(end+16);
  const entries=[];
  let p=start;
  while(p<end){
    if(bytes.readUInt32LE(p)!==0x02014b50)throw Error('Invalid archive output');
    entries.push(p-start);
    p+=46+bytes.readUInt16LE(p+28)+bytes.readUInt16LE(p+30)+bytes.readUInt16LE(p+32);
  }
  if(p!==end||entries.length!==files.size)throw Error('Invalid file count');
  return {local:bytes.subarray(0,start).toString('base64'),central:bytes.subarray(start,end).toString('base64'),entries,size:end};
}

async function readSource(spec,options){
  if(options.from){
    const data=await readFile(resolve(options.from,spec.archive));
    return data;
  }
  if(!options.download)throw Error('Set --from DIRECTORY or --download');
  const request=await fetch(spec.pinned,{redirect:'error',signal:AbortSignal.timeout(25000)});
  if(!request.ok)throw Error('HTTP '+request.status+' for '+spec.archive);
  let size=0;
  const pieces=[];
  for await(const chunk of request.body){
    size+=chunk.length;
    if(size>1048576)throw Error('Input larger than expected');
    pieces.push(chunk);
  }
  return Buffer.concat(pieces);
}

export function guide(card,spec,files){
  const [command,zh,en]=samples[card.id];
  const sums=[...files].map(([path,bytes])=>digest(bytes)+'  skills/'+path).sort().join('\n');
  return [
    '# '+card.id+' · '+spec.version,'',
    '## '+card.label[0],'',card.example[0],'',
    '## '+card.label[1],'',card.example[1],'',
    '## 不用助手也能试 / Try without an AI client','',
    '在刚解压的 `deskrelay-selection` 目录打开终端，用 Node.js 22 或更新版本运行下方命令。若同名输出已存在，先更换输出文件名。','',
    'Run this command from a fresh `deskrelay-selection` directory using Node.js 22 or later. If the output already exists, choose a new filename. The examples use Chinese sample data.','',
    '```sh',command,'```','',zh,'',en,'',
    '## 来源 / Source','',spec.pinned,'',
    '原始 ZIP 的 SHA-256 / Original ZIP SHA-256','',
    '```text',spec.hash+'  '+spec.archive,'```','',
    '以下路径以 deskrelay-selection 为起点。 / Paths below are relative to deskrelay-selection.','',
    '```text',sums,'```',''
  ].join('\n');
}

export async function compile(options){
  const data={cards:[],presets,guides:{},skills:{}};
  const docs=new Map([[root+'README.md',await read('INSTALL.md')]]);
  data.readme=fragment(docs);
  for(const card of cards){
    const spec=inputs.find(s=>s.name===card.id);
    if(!spec||Object.hasOwn(data.skills,card.id))throw Error('Check skill list');
    const raw=await readSource(spec,options);
    const source=unpack(spec,raw);
    const readme=source.get(card.id+'/SKILL.md').toString('utf8');
    if(!readme.startsWith('---\nname: '+card.id+'\n')||!source.has(card.id+'/LICENSE'))throw Error('Skill manifest mismatch '+card.id);
    const files=new Map([...source].map(([key,bytes])=>[root+'skills/'+key,bytes]));
    const info=new Map([[root+'guides/'+card.id+'.md',guide(card,spec,source)]]);
    data.cards.push({...card,version:spec.version});
    data.guides[card.id]=fragment(info);
    data.skills[card.id]=fragment(files);
    for(const [key,bytes] of [...info,...files])docs.set(key,bytes);
  }
  if(data.cards.length!==inputs.length)throw Error('Missing skill');
  const full=selectedZip(data,cards.map(c=>c.id));
  if(!archive(docs).equals(full))throw Error('Browser ZIP differs from Node build');
  return {data,docs};
}

export async function render(data){
  const logic=(await read('select.mjs')).replace(/^export function /gmu,'function ');
  const source=["(()=>{'use strict';",logic,'const bundle='+JSON.stringify(data).replaceAll('<','\\u003c')+';',
    await read('client.js'),'})();'].join('\n');
  new Script(source);
  if(/<\/script|\bfetch\s*\(|XMLHttpRequest|sendBeacon|\.innerHTML|document\.cookie|localStorage/iu.test(source))
    throw Error('Unexpected browser API');
  const style=await read('style.css');
  const tokens={JS:source,JS_HASH:hash(source),CSS:style,CSS_HASH:hash(style),
    MARK:Buffer.from(await read('../plugins/deskrelay/assets/mark.svg')).toString('base64')};
  const page=(await read('index.html')).replace(/@@([A-Z_]+)@@/gu,(_,name)=>{
    if(!Object.hasOwn(tokens,name))throw Error('Invalid token '+name);
    return tokens[name];
  });
  if(/@@[A-Z_]+@@/u.test(page)||Buffer.byteLength(page)>1024*1024)throw Error('Unexpected page output');
  return page;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const {values}=parseArgs({options:{from:{type:'string'},download:{type:'boolean'}}});
  if(Boolean(values.from)===Boolean(values.download))throw Error('Use --from DIRECTORY or --download');
  const {data}=await compile(values);
  const page=await render(data);
  const dir=new URL('../dist/pick/',here);
  await mkdir(dir,{recursive:true});
  await writeFile(new URL('index.html',dir),page);
  console.log('dist/pick/index.html',data.cards.length,Buffer.byteLength(page),digest(page));
}
