const $=id=>document.getElementById(id);
const el=(name,css,text)=>{
  const node=document.createElement(name);
  if (css) node.className=css;
  if (text!==undefined) node.textContent=text;
  return node;
};
const info={
  'worksheet.html':['空白练习卷','HTML','worksheet'],
  'answer-card.html':['离线答题卡','HTML','card'],
  'questions.json':['配套题库（含答案）','JSON','json'],
  'answers.html':['答案与解法','HTML','answer'],
  'report.html':['批改报告','HTML','answer'],
  'mistakes.json':['错题重练','JSON','json'],
  'skipped.json':['未答题','JSON','json'],
  'review.md':['复习交接单','MD','md']
};
const inputs=[$('bank'),$('answers'),$('captionText'),$('terms')];
let graded=true, captionMode=false, example=true, sampleCaptions=true, current=null;
const tokens=[0,0,0,0], reading=[false,false,false,false];
let answerName='',receiveId=0,receiving=false;
const presetActive=()=>captionMode?sampleCaptions:example;
for (const [i,area] of inputs.slice(0,2).entries()) {
  area.onscroll=()=>{
    const other=inputs[1-i];
    const max=other.scrollHeight-other.clientHeight;
    if (graded && max>0 && area.scrollTop<=max && Math.abs(area.scrollTop-other.scrollTop)>1) {
      other.scrollTop=area.scrollTop;
    }
  };
}

function download(file,data) {
  const type={html:'text/html',json:'application/json',md:'text/markdown',csv:'text/csv',zip:'application/zip',vtt:'text/vtt'}[file.split('.').at(-1)];
  const ref=URL.createObjectURL(new Blob([data],{type}));
  const a=el('a');
  a.href=ref; a.download=file;
  document.body.append(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(ref),30000);
}
function message(text='') {
  $('error').textContent=text.replace('未作答请保留空行或填 null','未答请在文本里留空行，或在 JSON 数组里填 null');
  $('error').hidden=!text;
}
const batch=attachBatch({$,el,download,getPaper:()=>current,onBusy:busy});
function busy() {
  $('prepare').disabled=captionMode?reading[2]:reading[0] || (graded && reading[1]);
  const blocked=receiving||reading.some(Boolean);
  const active=batch.busy(blocked);
  $('receiveBtn').disabled=blocked||active;
}
function invalidate(keepBatch=false) {
  ++receiveId;
  receiving=false;
  current=null;
  if(!keepBatch)batch.clear();
  $('paper').textContent='';
  busy();
  $('received').textContent='';
  $('received').className='';
  $('pending').hidden=false;
  $('ready').hidden=true;
  $('sampleFlag').hidden=!presetActive();
  $('results').replaceChildren();
  $('score').replaceChildren();
  $('score').removeAttribute('aria-label');
  $('review').open=false;
  $('review').hidden=true;
  $('trial').value='';
  for (const id of ['prompt','solution','feedback','questionID','reviewHeading','reviewPosition']) $(id).textContent='';
  message();
}
function progress() {
  const r=current.review;
  $('reviewHeading').textContent='重练错题和未答题 · 已练对 '+r.done+'/'+r.total;
  $('reviewPosition').textContent=r.position+' / '+r.total;
}
function showSolution(open) {
  $('solution').hidden=!open;
  $('explain').setAttribute('aria-expanded',String(open));
  $('explain').textContent=open?'收起解法':'查看解法';
  $('solution').textContent='';
  if (!open || !current?.review) return;
  const q=current.review.row;
  $('solution').textContent=['原作答　'+(q.input||'未答'),'答案　'+q.result,...q.steps,
    ...(q.explanation?['解析　'+q.explanation]:[])].join('\n');
}
function showQuestion(delta=0) {
  const r=current?.review;
  if (!r) return;
  if (delta) r.move(delta);
  progress();
  const q=r.row;
  $('questionID').textContent='第 '+q.number+' 题 · '+(q.status==='wrong'?'首次答错':'首次未答');
  $('prompt').textContent=[q.question,...q.options.map((v,i)=>String.fromCharCode(65+i)+'. '+v)].join('\n');
  $('trial').value='';
  $('stepper').hidden=r.total===1;
  $('feedback').className=r.solved?'correct':'';
  $('feedback').textContent=r.solved?'这道题已经练对了。':'';
  showSolution(false);
  if (delta) $('trial').focus();
}
function judge() {
  const r=current?.review;
  if (!r) return;
  const feedback=$('feedback');
  feedback.className='';
  try {
    const ok=r.check($('trial').value);
    feedback.className=ok?'correct':'';
    feedback.textContent=ok?(r.done===r.total?'答对了，这组题已全部练对。':'答对了！'):'这次没答对。再试一次，或查看解法。';
    progress();
  } catch(error) {feedback.textContent=error.message;}
}
$('judge').onclick=judge;
$('trial').onkeydown=event=>{
  if (event.key==='Enter' && !event.isComposing) {event.preventDefault();judge();}
};
$('trial').oninput=()=>{$('feedback').textContent='';};
$('explain').onclick=()=>showSolution($('solution').hidden);
$('prev').onclick=()=>showQuestion(-1);
$('next').onclick=()=>showQuestion(1);
function showPreview(rows) {
  const bar=el('div','row'),mark=el('strong'),next=el('button','mini','下一题预览');
  const question=el('p','paperText'),options=el('div','previewOptions');
  let index=0;
  function draw(){
    const row=rows[index];
    mark.textContent='题面预览　'+(index+1)+' / '+rows.length;
    question.textContent=row.question;
    options.replaceChildren(...row.options.map((v,i)=>el('span','',String.fromCharCode(65+i)+'. '+v)));
    options.hidden=!row.options.length;
    question.scrollTop=0;
    options.scrollTop=0;
  }
  bar.append(mark);
  if(rows.length>1){
    bar.append(next);next.onclick=()=>{index=(index+1)%rows.length;draw();};
  }
  $('score').replaceChildren(bar,question,options);
  draw();
}
function showGrade(report) {
  const {stats:s}=report;
  const circle=el('div','donut'), middle=el('div','middle');
  circle.style.setProperty('--right',(100*s.correct/s.total)+'%');
  circle.style.setProperty('--answered',(100*s.attempted/s.total)+'%');
  middle.append(el('strong','',s.total),el('small','','道题'));
  circle.append(middle);
  const legend=el('div','legend');
  const series=[['答对',s.correct,'good'],['答错',s.wrong,'bad'],['未答',s.skipped,'other']];
  for (const [label,value,tone] of series) {
    const row=el('div','row');
    row.append(el('i',tone),el('span','',label),el('strong','num',value));
    legend.append(row);
  }
  $('score').replaceChildren(circle,legend);
}
function render(report,returned=false) {
  const graded=report.files.has('report.html');
  $('score').classList.toggle('preview',!graded);
  if(graded)showGrade(report);else showPreview(report.rows);
  $('score').setAttribute('aria-label',report.summary);
  $('paper').textContent=report.code;
  batch.refresh(captionMode&&sampleCaptions);
  $('received').textContent=returned?'已批改这份作答。再次载入可批改下一份。':'选择答题卡导出的 JSON。改题或调换选项会改变试卷编号，请留好配套题库。';
  $('received').className='';
  $('review').hidden=!report.review;
  if (report.review) showQuestion();
  const files=$('results');
  files.replaceChildren();
  for (const [name,content] of report.files) {
    if(name==='worksheet.html'||name==='answers.html'||name==='report.html')files.append(
      el('div','ownerLabel',name==='worksheet.html'?'发给答题人':'自己保留 · 含答案'));
    const [title,extension,css]=info[name], b=el('button','file');
    const slot=el('span'), mark=el('span','stamp '+css,extension==='HTML'?'H':extension==='JSON'?'{}':'M');
    mark.setAttribute('aria-hidden','true');
    slot.append(el('strong','',title),el('small','',name));
    const icon=$('download').querySelector('svg').cloneNode(true);
    b.append(mark,slot,icon);
    b.title='下载 '+name;
    b.setAttribute('aria-label','下载'+title+' '+name);
    b.onclick=()=>{if(current===report) download(name,content);};
    files.append(b);
  }
  $('ready').hidden=false;
  $('pending').hidden=true;
  $('sampleFlag').hidden=returned||!presetActive();
  $('privacy').textContent=graded?'完整 ZIP 含答案和个人作答。只分享答题卡或空白卷，发送前请查看题面。':'完整 ZIP 含答案。只分享答题卡或空白卷，发送前请查看题面。';
}
function makeReport(answers,filename=''){
  if(!captionMode)return createPacket(inputs[0].value,answers,filename);
  const terms=inputs[3].value.split(/\r?\n/u).map(v=>v.trim()).filter(Boolean);
  return createCaptionPacket(inputs[2].value,terms,answers,filename);
}
function prepare(scroll=true) {
  if ($('prepare').disabled) return;
  invalidate();
  try {
    const next=makeReport(graded?inputs[1].value:null,graded?answerName:'');
    current=next;
    render(next);
    if (scroll && window.innerWidth<=830) $('resultHead').scrollIntoView({block:'start'});
  } catch(error) {
    message(error.message);
  }
}
function refreshMode() {
  $('gradeMode').setAttribute('aria-pressed',String(graded));
  $('sheetMode').setAttribute('aria-pressed',String(!graded&&!captionMode));
  $('captionMode').setAttribute('aria-pressed',String(captionMode));
  $('captionFields').hidden=!captionMode;
  $('bankFields').hidden=captionMode;
  $('responses').hidden=!graded;
  $('bankFields').classList.toggle('single',!graded);
  $('inputHead').textContent=captionMode?'字幕和原词':graded?'题目和作答':'题库';
  $('templateText').textContent=captionMode?'字幕示例':'题库模板';
  $('trySample').hidden=!(captionMode&&sampleCaptions);
  $('makeLabel').textContent=graded?'生成复习包':'生成试卷';
  $('inputHelp').textContent=captionMode?'选 2 至 8 个原词，每行一个，保留大小写。每个词要能对应不同的句子。配套题库含答案，请自己保留。':
    !graded?'生成打印卷、离线答题卡和单独的答案页。收到作答后可在同一份卷上直接批改。':
    example?'作答按题号排列。第四行留空，代表第四题未答。':'每行一个作答，未答请保留空行。也支持含 null 的 JSON 数组。';
  busy();
}
function changeMode(mode) {
  if (graded===(mode==='grade') && captionMode===(mode==='caption')) return;
  for (let i=0;i<tokens.length;i++) {++tokens[i];reading[i]=false;}
  graded=mode==='grade';
  captionMode=mode==='caption';
  invalidate();refreshMode();
  if (presetActive()) prepare(false);
}
function clearPreset() {
  if (!example) return;
  example=false;
  answerName='';
  inputs[0].value='';
  inputs[1].value='';
}
for (const [i,field] of inputs.slice(0,2).entries()) {
  // Typing in the example edits it. Pasting a new bank starts a fresh pair.
  field.onbeforeinput=event=>{
    if (!example) return;
    if (event.inputType==='insertFromPaste' || event.inputType==='insertFromDrop') clearPreset();
    else example=false;
    invalidate();
    refreshMode();
  };
  field.oninput=()=>{
    ++tokens[i];reading[i]=false;
    if(i===1)answerName='';
    if (example) {example=false;inputs[1-i].value='';}
    invalidate();refreshMode();
  };
}
for(const i of [2,3]){
  inputs[i].onbeforeinput=e=>{
    if(i===2 && sampleCaptions && ['insertFromPaste','insertFromDrop'].includes(e.inputType)){
      inputs[2].value='';inputs[3].value='';
    }
  };
  inputs[i].oninput=()=>{
    ++tokens[i];reading[i]=false;sampleCaptions=false;
    invalidate();refreshMode();
  };
}
async function localText(file){
  if (!file.size || file.size>1048576) throw Error('请选择非空的文件，每个文件最多 1 MiB。');
  const text=new TextDecoder('utf8',{fatal:true}).decode(await file.arrayBuffer());
  if (!text.trim()) throw Error('文件里没有可用内容。');
  return text;
}
function connect(i,picker,button) {
  button.onclick=()=>picker.click();
  picker.onchange=async()=>{
    const file=picker.files[0];
    picker.value='';
    if (!file) return;
    ++receiveId;
    receiving=false;
    const token=++tokens[i];
    reading[i]=true;
    message();busy();
    try {
      const text=await localText(file);
      if (token!==tokens[i]) return;
      if(i===2){
        parseCaptions(text);
        if(sampleCaptions)inputs[3].value='';
        sampleCaptions=false;
      }else{
        clearPreset();
        if(i===1)answerName=file.name;
      }
      inputs[i].value=text;
      invalidate();
    } catch(error) {
      if (token===tokens[i]) message((error instanceof TypeError?'请将文件另存为 UTF-8 编码。':error.message)+' 未替换当前内容。');
    } finally {
      if (token===tokens[i]) {reading[i]=false;refreshMode();}
    }
  };
}
function reset(preset,first=false) {
  const offset=captionMode?2:0;
  const label=captionMode?'字幕和原词':'题库和作答';
  if (!first && !presetActive() && inputs.slice(offset,offset+2).some(a=>a.value) &&
    !window.confirm((preset?'载入示例会替换当前':'确定清空当前')+label+'，继续吗？')) return;
  for (let i=0;i<tokens.length;i++) {++tokens[i];reading[i]=false;}
  if(captionMode){
    inputs[2].value=preset?sample.captions:'';
    inputs[3].value=preset?sample.terms:'';
    sampleCaptions=preset;
  }else{
    inputs[0].value=preset?sample.bank:'';
    inputs[1].value=preset?sample.answers:'';
    answerName='';
    example=preset;
  }
  invalidate();refreshMode();
  if (preset) prepare(false);
  else inputs[offset].focus();
}
connect(0,$('bankFile'),$('chooseBank'));
connect(1,$('answerFile'),$('chooseAnswers'));
connect(2,$('captionFile'),$('chooseCaption'));
$('receiveBtn').onclick=()=>$('returnFile').click();
$('returnFile').onchange=async()=>{
  const file=$('returnFile').files[0];
  $('returnFile').value='';
  if(!file||!current||reading.some(Boolean))return;
  const id=++receiveId;
  receiving=true;busy();
  const note=$('received');
  try{
    if(!matchPaper(file.name,current.code))throw Error('请保留文件名中的试卷编号，或在「批改练习」中按顺序导入普通作答。');
    const text=await localText(file);
    if(id!==receiveId)return;
    if(!text.trimStart().startsWith('['))throw Error('请选择答题卡导出的 JSON 数组。');
    const result=makeReport(text,file.name);
    if(result.code!==current.code)throw Error('当前题目有改动，请重新生成试卷。');
    // Regenerating a graded review must use the answers just received,
    // not the sample (or previous learner's work) still in the text area.
    if(graded){
      inputs[1].value=text;
      answerName=file.name;
      example=false;
    }
    // A single returned card does not change an aggregate for the exact same bank.
    // The public paper code alone cannot detect edits to private answer keys.
    const sameBank=current.files.get('questions.json')===result.files.get('questions.json');
    invalidate(sameBank);refreshMode();current=result;render(current,true);
  }catch(error){
    if(id===receiveId){
      note.className='warn';
      note.textContent=(error instanceof TypeError?'作答文件需要 UTF-8 编码。':error.message)+' 保留了上一次结果。';
    }
  }finally{if(id===receiveId){receiving=false;busy();}}
};
$('sample').onclick=()=>reset(true);
$('empty').onclick=()=>reset(false);
$('gradeMode').onclick=()=>changeMode('grade');
$('sheetMode').onclick=()=>changeMode('sheet');
$('captionMode').onclick=()=>changeMode('caption');
$('prepare').onclick=()=>prepare();
$('download').onclick=()=>{
  if (!current) return;
  try {download(current.files.has('report.html')?'review.zip':'worksheet.zip',packetBytes(current.files));}
  catch(error){message(error.message);}
};
$('template').onclick=()=>captionMode?download('intro.vtt',sample.captions+'\n'):download('questions.csv','\ufeff'+sample.csv);
inputs[2].value=sample.captions;inputs[3].value=sample.terms;
reset(true,true);
if(location.hash==='#captions'||location.hash==='#batch')changeMode('caption');
if(location.hash==='#batch'&&current)batch.demo();
window.addEventListener('hashchange',()=>{if(location.hash==='#captions')changeMode('caption');});
