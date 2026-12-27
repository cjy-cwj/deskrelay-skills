import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {build} from '../build.mjs';
import {skillName,version} from '../relay-releases/scripts/view.mjs';
import {html} from '../../scripts/build.mjs';

test('build is repeatable and the ZIP only contains the skill, synthetic examples and license',async()=>{
  const {site,pack}=await build();
  assert.deepEqual((await build()).site,site);
  assert.equal(pack.size,13);
  for(const [path,text] of pack){
    assert.match(path,/^relay-releases\/(?:SKILL\.md|LICENSE|agents\/openai\.yaml|scripts\/[a-z]+\.mjs|assets\/[a-z]+\.(?:json|html|css|js))$/u);
    assert.doesNotMatch(text,/\b(?:TODO|FIXME)\b|\r|[A-Z]:[\\/]Users[\\/]/iu);
    if(path.endsWith('.json'))assert.equal(JSON.parse(text).owner,'demo-workshop');
  }
  assert.equal(site.get(skillName).readUInt32LE(0),0x04034b50);
  assert.equal(site.get(skillName).readUInt16LE(site.get(skillName).length-12),pack.size);
  assert.equal(site.size,5);
  for (const [name,n] of [['SHA256SUMS-'+version+'.txt',2],['SHA256SUMS.txt',4]]){
    const lines=site.get(name).trim().split('\n');
    assert.equal(lines.length,n);
    for(const line of lines){
      const [expected,file]=line.split('  ');
      assert.equal(createHash('sha256').update(site.get(file)).digest('hex'),expected);
    }
  }
});

test('the new companion entry appears only in the online core app',async()=>{
  const live=await html(),offline=await html(true);
  assert.ok(live.includes('href="https://cjy-cwj.github.io/deskrelay-skills/downloads/"'));
  assert.doesNotMatch(offline,/deskrelay-skills\/downloads\//u);
});
