import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
import {snapshot} from '../relay-releases/scripts/record.mjs';
import {dashboard,skillName,version as skillVersion} from '../relay-releases/scripts/view.mjs';

const version='1.0', at='2025-01-25T00:00:00Z';
const name='</script><img src=x> $& @@SEED@@.zip';
const after=snapshot({owner:'demo',sampledAt:at,repos:[{slug:'temp',releases:[
  {version,at,id:1,pre:false,assets:[[name,3,123]]}
]}]});
const extract=src=>JSON.parse(src.match(/<script id="seed" type="application\/json">(.+?)<\/script>/u)[1]);

test('the browser build has one integrity-bound app script, no remote resources or background analytics',async()=>{
  for(const html of [await dashboard(),await dashboard({hosted:true}),await dashboard({after})]){
    const matches=[...html.matchAll(/<script>([\s\S]*?)<\/script>/gu)];
    assert.equal(matches.length,1);
    const script=matches[0][1];
    const digest=createHash('sha256').update(script).digest('base64');
    assert.ok(html.includes("script-src 'sha256-"+digest+"'"));
    assert.ok(html.includes("connect-src https://api.github.com;"));
    assert.doesNotThrow(()=>new Script(script));
    assert.doesNotMatch(script,/\.innerHTML|\beval\s*\(|localStorage|document\.cookie|XMLHttpRequest|sendBeacon|Authorization/iu);
    assert.doesNotMatch(html,/<(?:link|script|img|iframe|form)\b[^>]*(?:src|href|action)=/iu);
    const ids=[...html.matchAll(/\bid="([^"]+)"/gu)].map(x=>x[1]);
    assert.equal(ids.length,new Set(ids).size);
    for(const m of script.matchAll(/\$\('([a-zA-Z]+)'\)/gu))assert.ok(ids.includes(m[1]),m[1]);
  }
});

test('CLI reports preserve special filename characters only as inert data, discarding unrelated input',async()=>{
  const marked={...after,local:'private-marker'};
  const html=await dashboard({after:marked});
  assert.doesNotMatch(html,/private-marker|<img src=x>/u);
  const payload=extract(html);
  assert.equal(payload.report.after.repos[0].releases[0].assets[0][0],name);
  assert.equal(payload.report.before,null);
  assert.equal(payload.demo.after.totals.downloads,135);
  await assert.rejects(()=>dashboard({before:after}),/当前记录/u);
});

test('hosted build rejects custom snapshots and offline links use canonical URLs',async()=>{
  await assert.rejects(()=>dashboard({after,hosted:true}),/内置/u);
  const live=await dashboard({hosted:true}),offline=await dashboard();
  assert.equal(extract(live).report,null);
  assert.equal(extract(offline).report,null);
  assert.ok(live.includes('href="./Downloads.html" download'));
  assert.ok(live.includes('href="./'+skillName+'" download'));
  for(const page of [live,offline]){
    assert.ok(page.includes('/releases/download/downloads-v'+skillVersion+'/'+skillName));
  }
  assert.ok(live.includes('/releases/download/downloads-v'+skillVersion+'/Downloads.html'));
  assert.ok(offline.includes('https://'));
  assert.doesNotMatch(offline,/href="\.\/Downloads\.html"/u);
  assert.doesNotMatch(live,/@@[A-Z_]+@@/u);
});
