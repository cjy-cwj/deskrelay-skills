import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {root,read} from './knolo.mjs';
import {sources} from './edits.mjs';

export async function renderReport(where) {
  const report=await read(join(where,'comparison.json'));
  const cards=await sources();
  const evidence={};
  for(const [id,run] of Object.entries(report.runs)){
    evidence[id]={};
    for(const key of Object.keys(run.results)){
      evidence[id][key]=await read(join(where,id,'evidence',key+'.output.json'));
    }
  }
  const data=JSON.stringify({report,cards,evidence}).replaceAll('<','\\u003c').replaceAll('>','\\u003e');
  const template=await readFile(join(root,'scripts','report.html'),'utf8');
  return template.replace('/* EXAMPLE_DATA */',()=>data);
}
if(process.argv[1] && process.argv[1].endsWith('report.mjs')) {
  const dir=join(root,'example');
  await writeFile(join(dir,'review.html'),await renderReport(dir));
}
