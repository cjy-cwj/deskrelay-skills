// The public card only receives a projection of the prompt, question type
// and ordered choices. It never receives an answer key or a learner's work.
function faceText(text) {
  if (typeof text!=='string' || !text.isWellFormed()) throw Error('题面文字无效');
  return text.replace(/\r\n?/gu,'\n').replace(/[\u202a-\u202e\u2066-\u2069]/gu,'');
}
export function faceRows(questions) {
  if (!Array.isArray(questions) || !questions.length || questions.length>600) throw Error('答题卡需要 1 至 600 题');
  return questions.map(q=>{
    const body=faceText(q.question);
    if (!body.trim() || !Array.isArray(q.options) || q.options.length>8 || q.options.length===1) throw Error('题干或选项无效');
    const mode=q.options.length?(q.kind==='multiple'?'multiple':'single'):'text';
    return {body,mode,choices:q.options.map(faceText)};
  });
}
export function paperCode(faces,crc) {
  // This is a convenience check for accidental mixups, not authentication.
  return crc(new TextEncoder().encode(JSON.stringify(faces))).toString(16).padStart(8,'0').toUpperCase();
}
export function matchPaper(name,code) {
  const base=String(name||'').split(/[\\/]/u).at(-1);
  const match=/^responses-([0-9a-f]{8})(?=[-_\s.(]|$)/iu.exec(base);
  if (match && match[1].toUpperCase()!==code) throw Error('作答文件对应另一份试卷。请核对题干、选项和顺序，或重新载入配套题库。');
  return Boolean(match);
}
const encodeFace=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
export function answerCard(faces,code,template) {
  if (!/^[A-F0-9]{8}$/u.test(code) || !template.includes('@@QUESTIONS@@')) throw Error('答题卡模板不完整');
  const rows=faces.map(({body,mode,choices},i)=>{
    const name='q'+(i+1),multi=mode==='multiple';
    const control=mode==='text'?
      '<input class="write" type="text" aria-label="第 '+(i+1)+' 题作答" maxlength="260" autocomplete="off" spellcheck="false" placeholder="输入作答，可留空">':
      choices.map((value,j)=>{
        const letter=String.fromCharCode(65+j);
        return '<label><input type="'+(multi?'checkbox':'radio')+'" name="'+name+'" value="'+letter+'">'+
          '<span class="letter">'+letter+'</span><span class="word">'+encodeFace(value)+'</span></label>';
      }).join('\n');
    return '<fieldset data-type="'+mode+'"><legend>第 '+(i+1)+' 题　'+
      ({single:'单选',multiple:'多选',text:'填写'})[mode]+'</legend>'+
      '<p class="question">'+encodeFace(body)+'</p><div class="options">'+control+'</div>'+
      '<div class="row foot"><span class="state">未答</span><button type="button" class="erase" aria-label="清空第 '+(i+1)+' 题">清空本题</button></div></fieldset>';
  });
  const replacements={PAPER:code,TOTAL:rows.length,QUESTIONS:rows.join('\n')};
  // A single pass keeps marker-like text in the user's prompt literal.
  return template.replace(/@@(PAPER|TOTAL|QUESTIONS)@@/gu,(_,k)=>replacements[k]);
}
