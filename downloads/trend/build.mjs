import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {Script} from 'node:vm';
import {archive} from '../../scripts/zip.mjs';
import {encodeRecord} from '../relay-releases/scripts/record.mjs';
import {examples} from './samples.mjs';
import {prepare,seriesFor,rangeFor} from './model.mjs';

const root=new URL('./',import.meta.url);
const text=async name=>(await readFile(new URL(name,root),'utf8')).replaceAll('\r\n','\n');
const hash=bytes=>createHash('sha256').update(bytes).digest('base64');

// The public page can embed only the synthetic fixtures. No GitHub client,
// imported snapshot, or session data is included in the saved viewer.
export async function buildTrend(){
  const data=prepare(await examples());
  const series=seriesFor(data);
  if(data.owner!=='demo-workshop'||data.slugs.join(',')!=='ink-reader,note-kit'||
     series.length!==5||rangeFor(series).net!==36)throw Error('Unexpected sample');
  const pack=new Map(data.records.map((r,i)=>['snapshot-'+(i+1)+'-'+r.sampledAt.slice(0,10)+'.json',encodeRecord(r)]));
  const zip=archive(pack);
  const parts=["(()=>{'use strict';","const trendEngine=(()=>{"];
  for(const name of ['../relay-releases/scripts/record.mjs','../relay-releases/scripts/compare.mjs','flow.mjs','archive.mjs','model.mjs']){
    const plain=(await text(name)).replace(/^import \{[^\n]*\} from '[./a-z-]+\.mjs';\n/gmu,'')
      .replace(/^export \{[a-zA-Z,]+\};\n/gmu,'')
      .replace(/^export (?=(?:async )?(?:function|const) )/gmu,'');
    if(/^(?:export|import)\s/mu.test(plain))throw Error('Unresolved module '+name);
    parts.push(plain);
  }
  const source=JSON.stringify(data.records).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
  parts.push('return {prepare,readSeries,historyBytes,seriesFor,rangeFor,inspectInterval,segmentTable,changesTable};})();',
    'const fixtures='+source+';','const exampleZip="'+zip.toString('base64')+'";',await text('client.js'),'})();');
  const js=parts.join('\n');
  new Script(js);
  if(/<\/script|\bfetch\s*\(|XMLHttpRequest|\.innerHTML|eval\(|sendBeacon|document\.cookie|localStorage|sessionStorage/iu.test(js))
    throw Error('Unexpected browser code');
  const css=await text('style.css');
  const fields={JS:js,JS_HASH:hash(js),CSS:css,CSS_HASH:hash(css),
    MARK:Buffer.from(await text('../../plugins/deskrelay/assets/mark.svg')).toString('base64')};
  const html=(await text('index.html')).replace(/@@([A-Z_]+)@@/gu,(_,key)=>{
    if(!Object.hasOwn(fields,key))throw Error('Unknown template field '+key);
    return fields[key];
  });
  if(/@@[A-Z_]+@@/u.test(html)||Buffer.byteLength(html)>512*1024)throw Error('Unexpected page output');
  return {html,zip,pack};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const {html}=await buildTrend();
  const out=new URL('../../dist/downloads/trend/',root);
  await mkdir(out,{recursive:true});
  await writeFile(new URL('index.html',out),html);
  console.log('dist/downloads/trend/index.html',Buffer.byteLength(html),createHash('sha256').update(html).digest('hex'));
}
