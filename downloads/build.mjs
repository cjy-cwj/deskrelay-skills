import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {archive} from '../scripts/zip.mjs';
import {dashboard,skillName,version} from './relay-releases/scripts/view.mjs';

const root=new URL('./',import.meta.url);
const read=async name=>(await readFile(new URL(name,root),'utf8')).replaceAll('\r\n','\n');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const sums=files=>[...files].map(([key,body])=>digest(body)+'  '+key).sort().join('\n')+'\n';
const names=[
  'SKILL.md','agents/openai.yaml','scripts/run.mjs','scripts/record.mjs','scripts/compare.mjs',
  'scripts/github.mjs','scripts/view.mjs','assets/before.json','assets/after.json',
  'assets/page.html','assets/client.js','assets/style.css'
];

export async function build() {
  const pack=new Map();
  for(const name of names){
    const path='relay-releases/'+name;
    pack.set(path,await read(path));
  }
  pack.set('relay-releases/LICENSE',await read('../LICENSE'));
  const offline=await dashboard();
  const site=new Map([['Downloads.html',offline],[skillName,archive(pack)]]);
  site.set('SHA256SUMS-'+version+'.txt',sums(site));
  // Link the history viewer from the website only. Keep the standalone
  // app, archived skill and versioned checksum list byte-for-byte stable.
  const live=await dashboard({hosted:true});
  const lead='查看每个版本的下载次数。对比两份记录，分清新发附件、原有文件和同名换包的影响。';
  if(live.split(lead).length!==2)throw Error('Update the hosted introduction');
  site.set('index.html',live.replace(lead,lead+
    ' <a href="./trend/" target="_blank" rel="noreferrer">用多份记录查看趋势 ↗</a>'));
  site.set('SHA256SUMS.txt',sums(site));
  return {site,pack};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const {site}=await build();
  const out=new URL('../dist/downloads/',root);
  await mkdir(out,{recursive:true});
  for(const [name,body]of site)await writeFile(new URL(name,out),body);
  console.log(skillName,site.get(skillName).length,digest(site.get(skillName)));
}
