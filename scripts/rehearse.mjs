import { join } from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { prepare, diagnose } from './combinations.mjs';
import { build, json, read, inScratch } from './knolo.mjs';
import { audit } from './audit.mjs';
import { renderPage } from './map.mjs';

export function assemble(plan,changes,cases,runs) {
  return {format:'deskrelay-edits-v1',license:plan.license,cards:plan.cards,changes,cases,
    decision:diagnose(changes,cases,runs),runs};
}

export async function rehearse({folder,plan,cases,out,replay=false}) {
  const {changes,render}=await prepare(folder,plan,cases);
  if (!replay) await mkdir(out);
  const runs=[];
  for (let mask=0; mask<(1<<changes.length); mask++) {
    const slug='subset-'+mask;
    const dir=join(out,slug);
    const pin=await inScratch(async home=>{
      const dest=replay?join(home,'rebuilt'):dir;
      const built=await build(home,render(mask),dest,plan.license);
      if (replay) {
        assert.deepEqual(await read(join(dir,'pin.json')),built,'Rebuilt pin differs for '+slug);
        for (const name of ['pack.v5','policy.json']) {
          const bytes=await readFile(join(dest,name));
          assert.ok(bytes.equals(await readFile(join(dir,name))),'Rebuilt '+name+' differs for '+slug);
        }
      }
      return built;
    });
    const results=await audit({image:join(dir,'pack.v5'),policy:join(dir,'policy.json'),pin,cases,
      out:join(dir,'evidence'),replay});
    runs.push({mask,dir:slug,...results});
  }
  const result=assemble(plan,changes,cases,runs);
  const index=join(out,'index.html'), summary=join(out,'diagnosis.json');
  const page=renderPage(result);
  if (replay) {
    assert.deepEqual(await read(summary),result,'Saved diagnosis differs from replay');
    assert.equal(await readFile(index,'utf8'),page,'Rebuilt report differs');
  } else {
    await writeFile(index,page,{flag:'wx'});
    await json(summary,result);
  }
  return result;
}
