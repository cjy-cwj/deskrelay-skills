// The renderer only sees our headings and numbered placeholders. The
// (possibly long) answers and prompts go into text nodes in one final
// pass. They cannot introduce Markdown links, headings or template fields.
function sheetBody(header) {
  const layout=[...header],content=[];
  return {
    append(title,lines,blank=false) {
      const text=lines.join('\n').replace(/\r\n?/gu,'\n').replace(/[\u202a-\u202e\u2066-\u2069]/gu,'');
      if(text.length>500000)throw Error('单题内容较长，请将题目分成两组后再导出。');
      const n=content.push(text);
      layout.push('',title,'','~~~','DR-ROW-'+n,'~~~');
      if(blank)layout.push('','作答　________________________________');
    },
    render(renderer,theme) {
      const {html}=renderer(layout.join('\n'),{theme});
      let used=0;
      const page=html.replace(/<pre><code>DR-ROW-([0-9]+)<\/code><\/pre>/gu,(_,index)=>{
        if(Number(index)!==++used || used>content.length)throw Error('题目排版次序不一致。');
        const safe=content[used-1].replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
          .replaceAll('"','&quot;').replaceAll("'",'&#39;');
        return '<pre><code>'+safe+'</code></pre>';
      });
      if(used!==content.length)throw Error('题目排版不完整。');
      return page.replace('</style>',printStyle+'</style>');
    }
  };
}

const printStyle='pre{white-space:pre-wrap;overflow-wrap:anywhere;word-break:normal;line-height:1.65}'+
    '@media print{nav,footer,main>small{display:none!important}h2{break-after:avoid}pre{break-inside:avoid;white-space:pre-wrap;background:white!important;color:black!important;border:1px solid #ddd}main{padding:0!important}}';

function labelIds(items) {
  if (!items.length) return '无';
  const first=items.slice(0,24).map(item=>item.number).join('、');
  return '第 '+first+' 题'+(items.length>24?'等 '+items.length+' 题':'');
}

export function materials(questions,report,{page,handoff,sourceQuestion}) {
  const rows=report.rows;
  const graded=report.mode==='grade';
  if (questions.length!==rows.length || !rows.length) throw Error('题目和批改结果数量不匹配');
  const wrong=rows.filter(r=>r.status==='wrong');
  const skipped=rows.filter(r=>r.status==='skip');
  const stats=report.summary;
  const summary=graded?
    '共 '+stats.total+' 题，答对 '+stats.correct+' 题，答错 '+stats.wrong+' 题，跳过 '+stats.skipped+' 题。':
    '共 '+stats.total+' 题，其中 '+stats.calculated+' 题由算式求解，其余按题库参考答案展示。';
  const blank=sheetBody(['# 自测练习卷','','共 '+rows.length+' 题。姓名 ____________　日期 ____________']);
  const header=['# '+(graded?'练习批改报告':'参考答案与解法'),'',summary];
  if (graded) header.push('','答错的题号　'+labelIds(wrong),'','未答的题号　'+labelIds(skipped));
  const solutions=sheetBody(header);
  for (let i=0;i<rows.length;i++) {
    const row=rows[i], q=questions[i];
    if (row.number!==i+1 || q.question!==row.question) throw Error('题目次序发生变化');
    const title='## 第 '+(i+1)+' 题';
    const prompt=[q.question,...q.options.map((text,j)=>String.fromCharCode(65+j)+'. '+text)];
    blank.append(title,prompt,true);
    const status={wrong:'答错',skip:'未答',correct:'答对',demo:row.source==='calculator'?'自动计算':'题库答案'}[row.status];
    const answer=[...prompt,''];
    if (graded) answer.push('作答　'+(row.input || '未作答'));
    answer.push('答案　'+row.result,...row.steps);
    if (q.explanation) answer.push('解析　'+q.explanation);
    solutions.append(title+' · '+status,answer);
  }
  const output=new Map();
  // Build the blank worksheet from question prompts and options only. The
  // answer key and history do not exist in its HTML, even as hidden elements.
  output.set('worksheet.html',blank.render(page,'paper'));
  output.set(graded?'report.html':'answers.html',solutions.render(page,'sea'));
  for (const [name,group] of [['mistakes.json',wrong],['skipped.json',skipped]]) {
    if (!group.length) continue;
    const data=group.map(r=>sourceQuestion(questions[r.number-1]));
    const json=JSON.stringify({questions:data});
    if (new TextEncoder().encode(json+'\n').length>1048576) throw Error('重练题库超过 1 MiB，请分组后导出。');
    output.set(name,json+'\n');
  }
  if (graded) {
    const todo=[];
    if (skipped.length) todo.push('把 skipped.json 导入 StudyLoop，先独立完成未答的题。');
    if (wrong.length) todo.push('把 mistakes.json 导入 StudyLoop，重做后再对照 report.html 中的解析。');
    if (!todo.length) todo.push('本轮没有错题或未答题。可用 worksheet.html 再做一次限时自测。');
    const summaryDoc=handoff({
      goal:'独立复习本轮中尚未掌握的题目。',
      constraints:'复习题库含参考答案。给同学发题前先看题面，只分享打印卷 worksheet.html 或离线答题卡 answer-card.html。',
      decisions:'错题和未答题分别记录。未答不归入答错。',
      done:summary, evidence:['答错　'+labelIds(wrong)+'。','未答　'+labelIds(skipped)+'。'],
      pending:wrong.length+skipped.length?'复习后再核实掌握情况。':'本轮已全部答对。',
      next:todo
    },{lang:'zh'});
    const content=summaryDoc.markdown.split('\n\n## ').slice(1).join('\n\n## ')
      .replace('## 约束与权限','## 分享练习卷').replace('## 已确定','## 统计方法')
      .replace('## 已完成','## 本轮结果').replace('## 验证依据','## 需要重做的题')
      .replace('## 待确认','## 复习进度');
    output.set('review.md','# 复习交接单\n\n## '+content);
  }
  return {files:output,summary,stats,wrong,skipped,rows};
}

// Keep retries separate from the first attempt. Exports must always describe
// the answers that were entered when the packet was generated.
export function beginReview(questions, report, {parseResponses,evaluateBank}) {
  const items=report.rows.filter(r=>r.status==='wrong' || r.status==='skip');
  if (report.mode!=='grade' || !items.length) return null;
  const passed=new Set();
  let index=0;
  return {
    get row(){return items[index];},
    get position(){return index+1;},
    get total(){return items.length;},
    get done(){return passed.size;},
    get solved(){return passed.has(index);},
    move(delta) {
      if (delta!==1 && delta!==-1) throw Error('请逐题移动');
      index=(index+items.length+delta)%items.length;
    },
    check(input) {
      if (typeof input!=='string' || !input.trim()) throw Error('请先写下你的答案。');
      const row=items[index], bank=[questions[row.number-1]];
      if (!bank[0] || bank[0].question!==row.question) throw Error('题目次序发生变化');
      // A single entry is always a string, even when the text starts with "[".
      let answers;
      try {answers=parseResponses(JSON.stringify([input]),bank);}
      catch (error) {throw Error(error.message.replace(/^第 1 个作答：/u,''));}
      const ok=evaluateBank(bank,answers).rows[0].status==='correct';
      if (ok) passed.add(index);
      return ok;
    }
  };
}
