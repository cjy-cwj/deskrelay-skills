import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';
import { materials, beginReview } from '../kit/packets.mjs';
import { packetBytes } from '../kit/store-zip.mjs';
import { digest, sources, unpack, snapshotURL } from '../kit/sources.mjs';
import { adapters, base, kitVersion } from '../kit/adapters.mjs';
import { handoff } from '../plugins/deskrelay/skills/relay-handoff/scripts/handoff.mjs';
import { page } from '../plugins/deskrelay/skills/relay-page/scripts/page.mjs';
import { html, release, version } from '../scripts/build.mjs';
import { kitLinks } from '../kit/build.mjs';

const tools={page,handoff,sourceQuestion:q=>({...q})};
const questions=[
  {question:'参观顺序？',options:['花园','展厅'],answer:'B',explanation:'explanation-only-178'},
  {question:'另一种颜色？',options:[],answer:'answer-only-816'},
  {question:'2 + 3',options:[],answer:'5'}
];
function make(mode='grade',status=['wrong','skip','correct'],bank=questions) {
  const rows=bank.map((q,i)=>({
    ...q,number:i+1,source:i===2?'calculator':'key',result:q.answer,
    input:mode==='demo'?null:status[i]==='skip'?'':status[i]==='correct'?q.answer:'response-only-274',
    steps:i===2?['step-only-352']:[],status:mode==='demo'?'demo':status[i]
  }));
  const count=key=>rows.filter(r=>r.status===key).length;
  const summary={total:rows.length,wrong:count('wrong'),correct:count('correct'),
    skipped:count('skip'),calculated:rows.filter(r=>r.source==='calculator').length,
    attempted:count('wrong')+count('correct')};
  return {mode,rows,summary};
}

test('the companion is linked online without silently repacking DeskRelay 0.1.2',async()=>{
  const live=await html(), standalone=await html(true);
  assert.match(live,/href="https:\/\/cjy-cwj\.github\.io\/deskrelay-skills\/kit\/"/u);
  assert.doesNotMatch(standalone,/\/kit\/|@@[A-Z_]+@@/u);
  assert.doesNotMatch(live,/@@[A-Z_]+@@/u);
  if (version==='0.1.2') {
    const all=await release();
    assert.equal(digest(all.get('DeskRelay-0.1.2.zip')),'971e04339c5d3072450b828a2f3d324ac62f56159ba5dc1697b526883c1414fe');
  }
});

test('the web apps link to the correct tagged downloads, retain Pages mirrors and keep previews local',async()=>{
  const url='https://github.com/cjy-cwj/deskrelay-skills/releases/download/';
  const core='DeskRelay-'+version+'.zip';
  const live=await html();
  assert.equal(live.split('href="'+url+'v'+version+'/'+core+'"').length,3);
  assert.ok(live.includes('href="./'+core+'" download'));
  assert.equal(live.split('/releases/download/').length,3);
  assert.ok(live.includes('href="./relay-diff-'+version+'.zip"'));
  assert.doesNotMatch(await html(true),/\/releases\/download\//u);
  const links=kitLinks(false), local=kitLinks(true);
  for (const [key,name] of [['KIT','DeskRelay-Kit-'],['WORKSHEET','relay-worksheet-']]){
    const file=name+kitVersion+'.zip';
    assert.equal(links[key],url+'kit-v'+kitVersion+'/'+file);
    assert.ok(links.MIRRORS.includes('href="'+file+'" download'));
    assert.equal(local[key],'https://cjy-cwj.github.io/deskrelay-skills/kit/'+file);
  }
  assert.equal(local.MIRRORS,'');
});

test('worksheet contains only prompts and options, no answer, attempt or rationale fields',()=>{
  const {files,summary}=materials(questions,make(),tools);
  assert.deepEqual([...files.keys()],['worksheet.html','report.html','mistakes.json','skipped.json','review.md']);
  const blank=files.get('worksheet.html');
  assert.match(blank,/A\. 花园\nB\. 展厅/u);
  assert.doesNotMatch(blank,/only-\d+|作答　response|未答的题号|答案　B/u);
  for (const key of ['explanation-only-178','answer-only-816','response-only-274','step-only-352']) {
    assert.ok(files.get('report.html').includes(key));
    assert.ok(!files.get('review.md').includes(key));
  }
  assert.deepEqual(JSON.parse(files.get('mistakes.json')),{questions:[questions[0]]});
  assert.deepEqual(JSON.parse(files.get('skipped.json')),{questions:[questions[1]]});
  assert.equal(summary,'共 3 题，答对 1 题，答错 1 题，跳过 1 题。');
  assert.match(files.get('review.md'),/第 1 题/u);
  assert.match(files.get('review.md'),/第 2 题/u);
});

test('solved drills and ungraded worksheets omit unused files',()=>{
  const perfect=make('grade',['correct','correct','correct']);
  const graded=materials(questions,perfect,tools);
  assert.deepEqual([...graded.files.keys()],['worksheet.html','report.html','review.md']);
  assert.match(graded.files.get('review.md'),/全部答对/u);
  assert.equal(beginReview(questions,perfect,{}),null);
  const demo=make('demo');
  const sheet=materials(questions,demo,tools);
  assert.deepEqual([...sheet.files.keys()],['worksheet.html','answers.html']);
  assert.match(sheet.files.get('answers.html'),/step-only-352/u);
  assert.equal(beginReview(questions,demo,{}),null);
  assert.equal(graded.files.get('worksheet.html'),sheet.files.get('worksheet.html'));
});

test('fences, markdown, fake tags, CR and bidi controls stay literal in printed material',()=>{
  const q=[{question:'题目\r~~~~~~\r\n<img src=x>\n[点这](https://invalid.example)\n~~~\u202e',options:['</code></pre><script>','乙'],answer:'B'}];
  const report=make('demo',[],q);
  for (const text of materials(q,report,tools).files.values()) {
    assert.doesNotMatch(text,/<img |<script|href="https:\/\/invalid\.example|\u202e/u);
    assert.match(text,/&lt;img src=x&gt;/u);
    assert.match(text,/~~~~~~/u);
    assert.match(text,/&lt;script&gt;/u);
  }
});

test('mismatched inputs and oversized printable results fail before returning files',()=>{
  assert.throws(()=>materials(questions.slice(1),make(),tools),/数量/u);
  assert.throws(()=>materials(questions.toReversed(),make(),tools),/次序/u);
  const long=[{question:'长'.repeat(500001),options:[],answer:'A'}];
  assert.throws(()=>materials(long,make('demo',[],long),tools),/分成两组/u);
  assert.throws(()=>materials(questions,make(),{...tools,sourceQuestion:()=>({x:'长'.repeat(355000)})}),/1 MiB/u);
});

const scorer={
  parseResponses(text,bank) {
    const [raw]=JSON.parse(text);
    if (raw==='BAD') throw Error('第 1 个作答：格式错误');
    assert.equal(bank.length,1);
    return [raw.trim()];
  },
  evaluateBank(bank,answers) {
    return {rows:[{status:bank[0].answer===answers[0]?'correct':'wrong'}]};
  }
};
test('retry tracks unique corrected items in original order and leaves exports untouched',()=>{
  const report=make(), before=structuredClone(report);
  const packet=materials(questions,report,tools);
  const initial=packetBytes(packet.files);
  const drill=beginReview(questions,report,scorer);
  assert.equal(drill.total,2);
  assert.equal(drill.row.number,1);
  assert.equal(drill.position,1);
  assert.throws(()=>drill.check('  '),/写下/u);
  assert.throws(()=>drill.check('BAD'),/^Error: 格式错误$/u);
  assert.throws(()=>drill.move(2),/逐题/u);
  assert.equal(drill.check('A'),false);
  assert.equal(drill.done,0);
  assert.equal(drill.check('B'),true);
  assert.equal(drill.check('B'),true);
  assert.equal(drill.done,1);
  drill.move(-1);
  assert.equal(drill.row.number,2);
  assert.equal(drill.solved,false);
  assert.equal(drill.check('[text]'),false);
  assert.equal(drill.check('answer-only-816'),true);
  drill.move(1);
  assert.equal(drill.position,1);
  assert.equal(drill.done,drill.total);
  assert.equal(drill.solved,true);
  assert.deepEqual(report,before);
  assert.deepEqual(packetBytes(packet.files),initial);
});

test('zip accepts only the fixed export names with bounded text contents',()=>{
  assert.throws(()=>packetBytes(new Map()),/为空/u);
  assert.throws(()=>packetBytes(new Map([['../worksheet.html','a']])),/清单/u);
  assert.throws(()=>packetBytes(new Map([['review.md',new Uint8Array(10)]])),/清单/u);
  assert.throws(()=>packetBytes(new Map([['review.md','测'.repeat(4194305)]])),/分组/u);
  const data=Buffer.from(packetBytes(new Map([['review.md','📝 错题\n']])));
  assert.equal(data.readUInt32LE(0),0x04034b50);
  assert.equal(data.readUInt32LE(14),crc32(Buffer.from('📝 错题\n')));
  assert.equal(data.readUInt32LE(data.length-22),0x06054b50);
  assert.equal(data.readUInt16LE(data.length-12),1);
});

test('pinned inputs are checked before unpacking, including names, lengths and CRC',()=>{
  const data=Buffer.from(packetBytes(new Map([['review.md','hello']])));
  const spec={archive:'input.zip',files:['review.md'],hash:digest(data)};
  assert.equal(unpack(spec,data).get('review.md').toString(),'hello');
  assert.throws(()=>unpack({...spec,files:['other.md']},data),/input\.zip/u);
  for (const broken of [Buffer.alloc(24),Buffer.alloc(1048576),Buffer.from(data.subarray(2))]) {
    assert.throws(()=>unpack(spec,broken),/input\.zip/u);
  }
  const modified=Buffer.from(data);
  modified[39]^=1;
  assert.throws(()=>unpack(spec,modified),/input\.zip/u);
  assert.throws(()=>unpack({...spec,hash:digest(modified)},modified),/input\.zip/u);
});

test('online builds use fixed release commits even when Pages follows a later release',()=>{
  for (const spec of sources) {
    const pinned=new URL(snapshotURL(spec));
    assert.equal(pinned.origin,'https://raw.githubusercontent.com');
    const [,owner,repo,sha,archive]=pinned.pathname.split('/');
    assert.equal(owner,'cjy-cwj');
    assert.equal(repo,new URL(spec.url).pathname.split('/')[1]);
    assert.match(sha,/^[0-9a-f]{40}$/u);
    assert.equal(archive,spec.archive);
  }
  assert.throws(()=>snapshotURL({...sources[0],archive:'other.zip'}),/Unknown release input/u);
});

test('five independent inputs map to one local marketplace without setup hooks',()=>{
  assert.deepEqual(sources.map(s=>s.name).sort(),['relay-diff','relay-handoff','relay-page','studyloop','treeferry']);
  for (const spec of sources) {
    assert.match(spec.hash,/^[0-9a-f]{64}$/u);
    assert.ok(spec.files.includes(spec.name+'/SKILL.md'));
    assert.ok(spec.files.includes(spec.name+'/LICENSE'));
    assert.equal(new Set(spec.files).size,spec.files.length);
  }
  const files=adapters();
  const market=JSON.parse(files.get('.agents/plugins/marketplace.json'));
  assert.equal(market.plugins[0].source.path,'./'+base.slice(0,-1));
  for (const path of ['.codex-plugin/plugin.json','.antigravity-plugin/plugin.json','package.json']) {
    const manifest=JSON.parse(files.get(base+path));
    assert.equal(manifest.version,kitVersion);
    assert.equal(manifest.license,'MIT');
    assert.ok(!manifest.hooks && !manifest.scripts);
  }
});

test('a 590-question worksheet and report can each exceed half a million characters',()=>{
  const q=Array.from({length:590},(_,i)=>({
    question:'Marker-'+(i+1)+'! '+'x'.repeat(440),options:['a'.repeat(225),'b'.repeat(223)],
    answer:'B',explanation:'explanation-only-'+(i+1)+' '+'private '.repeat(42)
  }));
  const {files}=materials(q,make('demo',[],q),tools);
  const blank=files.get('worksheet.html'),key=files.get('answers.html');
  for(const html of [blank,key]){
    assert.ok(html.length>500000);
    const ids=[...html.matchAll(/<pre><code>Marker-([0-9]+)!/gu)].map(m=>Number(m[1]));
    assert.deepEqual(ids,Array.from({length:q.length},(_,i)=>i+1));
    assert.ok(!html.includes('DR-ROW-'));
  }
  assert.doesNotMatch(blank,/explanation-only|private /u);
  assert.ok(key.includes('explanation-only-590 '));
});

test('render markers and replacement tokens in literal text are never expanded a second time',()=>{
  const q=[{question:'<pre><code>DR-ROW-2</code></pre>\r\n~~~\n[link](https://invalid.example)\n$1 $&',options:[],answer:'private-only'},
    {question:'DR-ROW-1',options:[],answer:'another-private'}];
  const {files}=materials(q,make('demo',[],q),tools);
  const html=files.get('worksheet.html');
  assert.ok(html.includes('&lt;pre&gt;&lt;code&gt;DR-ROW-2&lt;/code&gt;&lt;/pre&gt;\n~~~\n[link](https://invalid.example)\n$1 $&amp;'));
  assert.ok(html.includes('<pre><code>DR-ROW-1</code></pre>'));
  assert.doesNotMatch(html,/href="https|private/u);
  const broken={...tools,page:()=>({html:'<pre><code>DR-ROW-1</code></pre>'})};
  assert.throws(()=>materials(q,make('demo',[],q),broken),/排版不完整/u);
});
