import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import { decodeRecord,validated } from './record.mjs';
import { reportFor } from './compare.mjs';

export const version='0.1.0';
export const skillName='relay-releases-'+version+'.zip';
const home='https://cjy-cwj.github.io/deskrelay-skills/downloads/';
const release='https://github.com/cjy-cwj/deskrelay-skills/releases/download/downloads-v'+version+'/';
const read=async name=>(await readFile(new URL('../'+name,import.meta.url),'utf8')).replaceAll('\r\n','\n');
const sample=async name=>decodeRecord(await readFile(new URL('../assets/'+name+'.json',import.meta.url)));

async function app() {
  const parts=["(()=>{'use strict';"];
  for(const name of ['record','compare','github']){
    const source=(await read('scripts/'+name+'.mjs'))
      .replace(/^import \{[^\n]+\} from '\.\/[a-z]+\.mjs';\n/gmu,'')
      .replace(/^export (?=(?:async )?(?:function|const) )/gmu,'');
    if(/^(?:export|import)\s/mu.test(source))throw Error('Unexpected module format');
    parts.push(source);
  }
  parts.push(await read('assets/client.js'),'})();');
  const js=parts.join('\n');
  if(/<\/script|\.innerHTML|document\.cookie|localStorage|sessionStorage|\beval\(|sendBeacon/iu.test(js))throw Error('Unexpected client code');
  new Script(js);
  return js;
}

// Only the normalized records go into the non-executable JSON block. Never
// splice a user-controlled string into the script or a replacement pattern.
export async function dashboard({after=null,before=null,hosted=false}={}) {
  if(hosted&&(after||before))throw Error('在线示例只允许使用内置数据。');
  if(before&&!after)throw Error('当前记录缺失。');
  const demo={after:await sample('after'),before:await sample('before')};
  const report=after?{after:validated(after),before:before?validated(before):null}:null;
  if(report)reportFor(report.after,report.before);
  const seed=JSON.stringify({demo,report}).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
  const script=await app();
  const fields={
    VERSION:version,STYLE:await read('assets/style.css'),APP:script,SEED:seed,
    HASH:createHash('sha256').update(script).digest('base64'),
    SKILL:release+skillName,
    OFFLINE:hosted?'<a class="offline" href="'+release+'Downloads.html">离线版 ↓</a>':'',
    MIRRORS:hosted?'<span>备用下载</span><a href="./Downloads.html" download>离线网页 ↓</a>'+
      '<a href="./'+skillName+'" download>Skill ZIP ↓</a><a href="./SHA256SUMS-'+version+'.txt">校验值</a>':
      '<a href="'+home+skillName+'">Skill 备用下载 ↓</a>'
  };
  return (await read('assets/page.html')).replace(/@@([A-Z_]+)@@/gu,(_,key)=>{
    if(!Object.hasOwn(fields,key))throw Error('Unknown page placeholder');
    return fields[key];
  });
}
