const $=id=>document.getElementById(id);
const el=(name,css,text)=>{
  const node=document.createElement(name);
  if (css) node.className=css;
  if (text!==undefined) node.textContent=text;
  return node;
};
const info={
  'worksheet.html':['空白练习卷','HTML','worksheet'],
  'answers.html':['答案与解法','HTML','answer'],
  'report.html':['批改报告','HTML','answer'],
  'mistakes.json':['错题重练','JSON','json'],
  'skipped.json':['未答题','JSON','json'],
  'review.md':['复习交接单','MD','md']
};
const inputs=[$('bank'),$('answers')];
let graded=true, example=true, current=null;
const tokens=[0,0], reading=[false,false];
for (const [i,area] of inputs.entries()) {
  area.onscroll=()=>{
    const other=inputs[1-i];
    const max=other.scrollHeight-other.clientHeight;
    if (graded && max>0 && area.scrollTop<=max && Math.abs(area.scrollTop-other.scrollTop)>1) {
      other.scrollTop=area.scrollTop;
    }
  };
}

function download(file,data) {
  const type={html:'text/html',json:'application/json',md:'text/markdown',csv:'text/csv',zip:'application/zip'}[file.split('.').at(-1)];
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
function busy() {
  $('prepare').disabled=reading[0] || (graded && reading[1]);
}
function invalidate() {
  current=null;
  $('pending').hidden=false;
  $('ready').hidden=true;
  $('sampleFlag').hidden=!example;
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
function render(report) {
  const {stats:s}=report;
  const circle=el('div','donut'), middle=el('div','middle');
  circle.style.setProperty('--right',(100*(graded?s.correct:s.calculated)/s.total)+'%');
  circle.style.setProperty('--answered',(100*(graded?s.attempted:s.calculated)/s.total)+'%');
  middle.append(el('strong','',s.total),el('small','','道题'));
  circle.append(middle);
  const legend=el('div','legend');
  const series=graded?[['答对',s.correct,'good'],['答错',s.wrong,'bad'],['未答',s.skipped,'other']]:
    [['自动计算',s.calculated,'good'],['题库答案',s.total-s.calculated,'other']];
  for (const [label,value,tone] of series) {
    const row=el('div','row');
    row.append(el('i',tone),el('span','',label),el('strong','num',value));
    legend.append(row);
  }
  $('score').replaceChildren(circle,legend);
  $('score').setAttribute('aria-label',report.summary);
  $('review').hidden=!report.review;
  if (report.review) showQuestion();
  const files=$('results');
  files.replaceChildren();
  for (const [name,content] of report.files) {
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
  $('sampleFlag').hidden=!example;
  $('privacy').textContent=graded?'分享练习时只发送空白卷。报告和重练题库含答案。':'空白卷与答案已分开。分享前请核对题干和选项。';
}
function prepare(scroll=true) {
  if ($('prepare').disabled) return;
  invalidate();
  try {
    const next=createPacket(inputs[0].value,graded?inputs[1].value:null);
    current=next;
    render(next);
    if (scroll && window.innerWidth<=830) $('resultHead').scrollIntoView({block:'start'});
  } catch(error) {
    message(error.message);
  }
}
function refreshMode() {
  $('gradeMode').setAttribute('aria-pressed',String(graded));
  $('sheetMode').setAttribute('aria-pressed',String(!graded));
  $('responses').hidden=!graded;
  $('bank').closest('.fields').classList.toggle('single',!graded);
  $('inputHead').textContent=graded?'题目和作答':'题目';
  $('inputHelp').textContent=!graded?'出卷会生成两个文件。答案与解法只在答案页显示。':
    example?'作答按题号排列。第四行留空，代表第四题未答。':'每行一个作答，未答请保留空行。也支持含 null 的 JSON 数组。';
  busy();
}
function changeMode(value) {
  if (graded===value) return;
  graded=value;
  invalidate();refreshMode();
  if (example) prepare(false);
}
function clearPreset() {
  if (!example) return;
  example=false;
  inputs[0].value='';
  inputs[1].value='';
}
for (const [i,field] of inputs.entries()) {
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
    if (example) {example=false;inputs[1-i].value='';}
    invalidate();refreshMode();
  };
}
function connect(i,picker,button) {
  button.onclick=()=>picker.click();
  picker.onchange=async()=>{
    const file=picker.files[0];
    picker.value='';
    if (!file) return;
    const token=++tokens[i];
    reading[i]=true;
    invalidate();busy();
    try {
      if (!file.size || file.size>1048576) throw Error('请选择非空的文件，每个文件最多 1 MiB。');
      const text=new TextDecoder('utf8',{fatal:true}).decode(await file.arrayBuffer());
      if (token!==tokens[i]) return;
      if (!text.trim()) throw Error('文件里没有可用内容。');
      clearPreset();
      inputs[i].value=text;
      invalidate();
    } catch(error) {
      if (token===tokens[i]) message(error instanceof TypeError?'请将文件另存为 UTF-8 编码。':error.message);
    } finally {
      if (token===tokens[i]) {reading[i]=false;refreshMode();}
    }
  };
}
function reset(preset,first=false) {
  if (!first && !example && inputs.some(a=>a.value) &&
    !window.confirm(preset?'载入示例会替换当前题库和作答，确定继续吗？':'确定清空这次输入吗？')) return;
  for (let i=0;i<2;i++) {++tokens[i];reading[i]=false;}
  inputs[0].value=preset?sample.bank:'';
  inputs[1].value=preset?sample.answers:'';
  graded=true;example=preset;
  invalidate();refreshMode();
  if (preset) prepare(false);
  else inputs[0].focus();
}
connect(0,$('bankFile'),$('chooseBank'));
connect(1,$('answerFile'),$('chooseAnswers'));
$('sample').onclick=()=>reset(true);
$('empty').onclick=()=>reset(false);
$('gradeMode').onclick=()=>changeMode(true);
$('sheetMode').onclick=()=>changeMode(false);
$('prepare').onclick=()=>prepare();
$('download').onclick=()=>{
  if (!current) return;
  try {download(graded?'review.zip':'worksheet.zip',packetBytes(current.files));}
  catch(error){message(error.message);}
};
$('template').onclick=()=>download('questions.csv','\ufeff'+sample.csv);
reset(true,true);
