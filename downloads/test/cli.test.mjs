import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtempSync,readFileSync,rmSync,writeFileSync,existsSync} from 'node:fs';

const cli=fileURLToPath(new URL('../relay-releases/scripts/run.mjs',import.meta.url));
const asset=name=>fileURLToPath(new URL('../relay-releases/assets/'+name+'.json',import.meta.url));
const run=(args,cwd)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:16000,cwd,windowsHide:true});
const sandbox=t=>{
  const dir=mkdtempSync(join(tmpdir(),'relay-release-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
};

test('the CLI example is network free and states the limits on interpretation',()=>{
  const r=run(['--sample']);
  assert.equal(r.status,0,r.stderr);
  assert.match(r.stdout,/示例数据/u);
  assert.match(r.stdout,/累计下载 135 次/u);
  assert.match(r.stdout,/下载净变化 \+36/u);
  assert.match(r.stdout,/同名换包 1 项/u);
  assert.match(r.stdout,/无法推算人数/u);
});

test('snapshots feed a later comparison from an unrelated working directory',t=>{
  const dir=sandbox(t), name='周五 记录.json';
  const save=run(['--sample','--format','snapshot','--out',name],dir);
  assert.equal(save.status,0,save.stderr);
  const args=['--before',asset('before'),'--after',name,'--format','json'];
  const report=run(args,dir);
  assert.equal(report.status,0,report.stderr);
  const result=JSON.parse(report.stdout);
  assert.equal(result.net,36);
  assert.equal(result.stats.downloads,135);
  assert.equal(result.rows.length,8);
  assert.ok(result.rows.some(x=>x.event==='replaced'&&x.change===null));
  const again=run(['--after',name,'--format','text'],dir);
  assert.doesNotMatch(again.stdout,/净变化/u);
  assert.match(again.stdout,/累计下载 135/u);
});

test('the two CSVs and a local HTML report are generated without installation',t=>{
  const dir=sandbox(t);
  for(const [format,out] of [['summary','totals.csv'],['details','rows.csv'],['html','report.html']]){
    const r=run(['--after',asset('after'),'--before',asset('before'),'--format',format,'--out',out],dir);
    assert.equal(r.status,0,r.stderr);
    const data=readFileSync(join(dir,out),'utf8');
    if(format==='html'){
      assert.match(data,/^<!doctype html>/iu);
      assert.match(data,/"report":\{"after":/u);
      assert.doesNotMatch(data,/@@[A-Z_]+@@|<script\s+src=/iu);
    }else{
      assert.ok(data.startsWith('\ufeff'));
      assert.equal(data.trim().split('\r\n').length,format==='summary'?4:9);
    }
  }
});

test('invalid combinations, mismatched scopes, output extension errors and missing files do not write',t=>{
  const dir=sandbox(t);
  for(const args of [[],['--sample','--after',asset('after')],['--unknown'],['--repo','/absolute'],
      ['--after','missing.json'],['--before',asset('after'),'--after',asset('before')],
      ['--sample','--before',asset('after')],['--before',asset('before'),'--repo','another/project'],
      ['--sample','--format','__proto__'],['--sample','--format','summary']]){
    const r=run([...args,'--out','test.txt'],dir);
    assert.equal(r.status,2,String(args));
    assert.equal(existsSync(join(dir,'test.txt')),false);
  }
});
test('output uses exclusive creation even if the input and output are the same file',t=>{
  const dir=sandbox(t),target=join(dir,'already.json');
  const original=readFileSync(asset('after'));
  writeFileSync(target,original);
  const r=run(['--after',target,'--format','snapshot','--out',target],dir);
  assert.equal(r.status,2);
  assert.match(r.stderr,/已存在/u);
  assert.deepEqual(readFileSync(target),original);
});
