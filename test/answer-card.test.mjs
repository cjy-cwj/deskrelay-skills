import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Script } from 'node:vm';
import { readFile } from 'node:fs/promises';
import { faceRows, matchPaper, paperCode, answerCard } from '../kit/card.mjs';
import { validateDraft } from '../kit/card-draft.mjs';
import { cardTemplate } from '../kit/build.mjs';
import { checksum, packetBytes } from '../kit/store-zip.mjs';
import { workbook } from '../kit/workbook.mjs';
import { adapters, base, kitVersion } from '../kit/adapters.mjs';
import { sources } from '../kit/sources.mjs';

const template=await cardTemplate();
const questions=[
 {question:'Pick one.',options:['一','二'],kind:'single',answer:'B',explanation:'private-reason-827',lesson:'private-token-424'},
 {question:'Pick several.',options:['甲','乙','丙'],kind:'multiple',answer:'AC'},
 {question:'Another name?',options:[],kind:'text',answer:'private-answer-728',input:'private-input-614'},
 {question:'0.2 + 0.1',options:[],kind:'math',steps:['private-solution-832']}
];
const faces=faceRows(questions);
const code=paperCode(faces,checksum);
const layout=faces.map(({mode,choices})=>({mode,count:choices.length}));
const page=bank=>answerCard(faceRows(bank),paperCode(faceRows(bank),checksum),template);
test('an interactive card uses public prompts and ordered options only',()=>{
  const a=page(questions);
  assert.doesNotMatch(a,/private-|答案　|解析　|<\/?form[ >]|<iframe|onerror=/iu);
  assert.match(a,/data-type="single"/);
  assert.equal(a.match(/type="radio"/gu).length,2);
  assert.equal(a.match(/type="checkbox"/gu).length,3);
  assert.equal(a.match(/class="write"/gu).length,2);
  const b=questions.map(q=>({...q,answer:'other-answer',explanation:'not for sharing',input:'learner B',steps:['xyz']}));
  assert.equal(page(b),a);
  assert.deepEqual(Object.keys(faces[0]),['body','mode','choices']);
  assert.ok(a.includes(code));
});
test('the standalone script hash matches exact bytes, no external requests or persistent storage',()=>{
  const html=page(questions), scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/gu)];
  assert.equal(scripts.length,1);
  new Script(scripts[0][1]);
  assert.ok(html.includes("'sha256-"+createHash('sha256').update(scripts[0][1]).digest('base64')+"'"));
  assert.ok(html.includes("connect-src 'none'"));
  assert.doesNotMatch(html,/fetch\s*\(|localStorage|sessionStorage|sendBeacon|indexedDB|<script src|\.innerHTML/iu);
});
test('literal markup, template markers and direction controls cannot change the card layout',()=>{
  const text='覆盖 @@TOTAL@@ $& </script><img src=x> \u202eABC\r&"';
  const card=page([{question:text,kind:'single',options:['@@QUESTIONS@@','</label><input>']}]);
  assert.ok(card.includes('@@TOTAL@@ $&amp; &lt;/script&gt;&lt;img src=x&gt; ABC\n&amp;&quot;'));
  assert.ok(card.includes('@@QUESTIONS@@'));
  assert.equal(card.match(/<script>/gu).length,1);
  assert.doesNotMatch(card,/<img |<\/label><input>|\u202e|<input>/iu);
  assert.ok(card.includes('0</span> / 1 题'));
});
test('paper numbers bind the public order, not lesson names, solutions or attempts',()=>{
  assert.match(code,/^[A-F0-9]{8}$/u);
  const variants=[questions.toReversed(),questions.map((q,i)=>i?q:{...q,question:'Another prompt'}),
    questions.map((q,i)=>i?q:{...q,options:q.options.toReversed()}),questions.map((q,i)=>i?q:{...q,kind:'multiple'})];
  for(const bank of variants)assert.notEqual(paperCode(faceRows(bank),checksum),code);
  assert.equal(matchPaper('responses-'+code+'.json',code),true);
  assert.equal(matchPaper('responses-'+code+'-a123456789ab.json',code),true);
  assert.equal(matchPaper('responses-'+code+'-a123456789ab (1).json',code),true);
  assert.equal(matchPaper('C:\\folder\\responses-'+code.toLowerCase()+' (1).json',code),true);
  assert.equal(matchPaper('answers.json',code),false);
  assert.throws(()=>matchPaper('responses-00000000.json',code),/另一份试卷/u);
});
test('a malformed or oversized public question list fails before producing HTML',()=>{
  for(const invalid of [[],Array(601).fill(questions[0]),[{question:'',options:[]}],[{question:'x',options:[1,2]}],
    [{question:'x',options:['only']}],[{question:'x',options:Array(9).fill('v')}],[{question:'\ud800',options:[]}]]){
    assert.throws(()=>faceRows(invalid));
  }
  assert.throws(()=>answerCard(faces,'not-a-code',template));
  assert.throws(()=>answerCard(faces,code,'bad template'));
});
test('JSON drafts keep skipped positions, Unicode, multi-select order and literal formula text',()=>{
  const ok='\ufeff'+JSON.stringify(['b','ca','  e\u0301  ',' 1/3 ']);
  assert.deepEqual(validateDraft(ok,layout),['B','AC','é','1/3']);
  assert.deepEqual(validateDraft('[null,"C",null,"0"]',layout),['','C','','0']);
  assert.deepEqual(validateDraft('[null,null,null,null]',layout),['','','','']);
});
test('invalid posted drafts reject the whole input',()=>{
  for(const bad of [null,'', '1','["A"]','["AB",null,null,null]','["C",null,null,null]',
    '[null,"AAC",null,null]','[null,"D",null,null]','[null,{},null,null]','[null,null,123,null]',
    JSON.stringify([null,null,'x'.repeat(261),null]),JSON.stringify([null,null,'\u0000',null]),
    JSON.stringify([null,null,'\ud800',null]),'字'.repeat(355000)]){
    assert.throws(()=>validateDraft(bad,layout));
  }
});
test('only fixed answer card and bank names can be added to a review archive',()=>{
  const bytes=packetBytes(new Map([['answer-card.html',page(questions)],['questions.json','{"questions":[]}']]));
  assert.ok(bytes.length>1000);
  for(const name of ['../answer-card.html','card.html','responses.json','Questions.json']) {
    assert.throws(()=>packetBytes(new Map([[name,'test']])));
  }
});
function fakePipeline() {
  const events=[];
  const tools={
    parseCaptions:text=>[text],captionQuestions:(cues,terms)=>{
      assert.deepEqual(cues,['text']);assert.equal(terms.length,2);return questions.slice(0,2);
    },
    parseBank:()=>questions,parseResponses:raw=>{events.push(raw);return JSON.parse(raw);},
    evaluateBank:(bank,answers)=>({graded:answers!==null}),
    materials:(qs,report)=>({files:new Map([['worksheet.html','blank'],[report.graded?'report.html':'answers.html','solutions']])}),
    beginReview:()=>null,sourceQuestion:q=>({question:q.question,options:q.options,answer:q.answer}),
    faceRows,paperCode,matchPaper,answerCard,checksum
  };
  return {...workbook(tools,template),events};
}
test('a different paper is rejected before grading, even with the right number of answers',()=>{
  const kit=fakePipeline();
  assert.throws(()=>kit.createPacket('bank','[null,null,null,null]','responses-00000000.json'),/另一份/u);
  assert.throws(()=>kit.createPacket('bank','   '),/填写作答/u);
  assert.deepEqual(kit.events,[]);
  const graded=kit.createPacket('bank','["B","AC",null,"0.3"]','responses-'+code+'.json');
  assert.deepEqual([...graded.files.keys()],['worksheet.html','answer-card.html','report.html','questions.json']);
  assert.deepEqual(JSON.parse(graded.files.get('questions.json')).questions.map(q=>q.question),questions.map(q=>q.question));
  assert.equal(graded.code,code);
  assert.equal(kit.events.length,1);
});
test('caption quizzes keep a reusable bank outside the two shareable files',()=>{
  const kit=fakePipeline();
  const sheet=kit.createCaptionPacket('text',['a','b']);
  assert.deepEqual([...sheet.files.keys()],['worksheet.html','answer-card.html','answers.html','questions.json']);
  assert.equal(JSON.parse(sheet.files.get('questions.json')).questions[1].answer,'AC');
  assert.doesNotMatch(sheet.files.get('answer-card.html'),/private-reason-/u);
  const review=kit.createCaptionPacket('text',['a','b'],'["B",null]','responses-'+sheet.code+'.json');
  assert.equal(review.files.get('answer-card.html'),sheet.files.get('answer-card.html'));
  assert.ok(review.files.has('report.html')&&!review.files.has('answers.html'));
});
test('worksheet Skill metadata agrees with plugin manifests and pinned upstream assets',async()=>{
  const raw=await readFile(new URL('../kit/relay-worksheet/SKILL.md',import.meta.url),'utf8');
  assert.match(raw,/^---\r?\nname: relay-worksheet\r?\ndescription: "[^\n]+"\r?\n---/u);
  assert.ok(raw.includes('--card-only')&&raw.includes('--captions'));
  const manifest=JSON.parse(adapters().get(base+'.codex-plugin/plugin.json'));
  assert.equal(manifest.version,kitVersion);
  assert.ok(manifest.interface.defaultPrompt.some(s=>s.includes('答题卡')));
  assert.ok(sources.find(s=>s.name==='studyloop').files.includes('studyloop/assets/intro.vtt'));
  assert.equal(sources.find(s=>s.name==='treeferry').version,'0.5.0');
  assert.equal(sources.find(s=>s.name==='studyloop').version,'0.3.0');
});

test('card-only exports skip grading, private documents, bank encoding and retry setup',()=>{
  const stop=()=>{throw Error('unnecessary private data path');};
  const api=workbook({parseBank:()=>questions,parseCaptions:t=>[t],captionQuestions:()=>questions,
    parseResponses:stop,evaluateBank:stop,sourceQuestion:stop,materials:stop,beginReview:stop,
    faceRows,paperCode,matchPaper,answerCard,checksum},template);
  const card=api.createCard('bank');
  assert.deepEqual(api.createCaptionCard('vtt',['one','two']),card);
  assert.equal(card.code,code);
  assert.equal(card.total,questions.length);
  assert.equal(card.html,fakePipeline().createPacket('bank').files.get('answer-card.html'));
  assert.doesNotMatch(card.html,/private-answer|private-reason|private-input|private-token/u);
});
