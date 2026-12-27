// One batch belongs to one generated paper. Imported report contents never
// replace the single-card result, questions, answers or retry progress.
function attachBatch({$,el,download,getPaper,onBusy}) {
  let token=0,active=false;
  const panel=$('batch'),picker=$('batchFiles'),message=$('batchState');
  const controls=[$('batchRead'),$('batchExample')];
  const links=[$('batchPage'),$('batchCsv'),$('batchZip')];
  function exportControls(result,filenames){
    for(const [i,b]of links.entries()){
      b.onclick=()=>{
        if(!getPaper()||active)return;
        download(filenames[i],i===2?packetBytes(result):result.get(i===0?'summary.html':'by-question.csv'));
      };
    }
  }
  function clearResult(){
    $('batchOutput').hidden=true;
    $('batchTable').replaceChildren();
    $('batchSummary').textContent='';
    $('batchHint').textContent='';
    $('batchFailures').hidden=true;
    $('batchFailures').open=false;
    $('batchList').replaceChildren();
    $('batchReasons').textContent='';
    for(const b of links)b.onclick=null;
  }
  function clear(){
    token++;
    panel.open=false;
    active=false;
    message.className='';
    message.textContent='';
    clearResult();
  }
  function chart(rows){
    const body=$('batchTable');
    const fragment=document.createDocumentFragment();
    for(const r of rows) {
      const tr=el('tr'),th=el('th','',r.number),band=el('td'),meter=el('div','meter');
      th.scope='row';meter.setAttribute('aria-hidden','true');
      tr.append(th);
      for(const field of ['correct','wrong','skip']) {
        const value=r[field],column=el('td','',value),segment=el('i',field);
        segment.style.flex=String(value);
        tr.append(column);meter.append(segment);
      }
      band.append(meter);
      tr.append(band);fragment.append(tr);
    }
    body.replaceChildren(fragment);
    $('batchScroll').scrollTop=0;
  }
  function showFailures(report,files) {
    const issues=report.slips.filter(r=>r.status!=='included');
    $('batchReasons').textContent='查看未计入的 '+issues.length+' 份';
    const list=$('batchList');
    for(const row of issues) {
      const item=el('li');
      const label=files[row.number-1].name.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/gu,'');
      item.append(el('bdi','',label),el('span','',row.reason));
      list.append(item);
    }
    $('batchFailures').hidden=!issues.length;
  }
  async function run(files,example=false) {
    const paper=getPaper();
    if(active||!paper||!files.length||controls.some(b=>b.disabled))return;
    const id=++token;
    active=true;
    onBusy();
    message.className='';
    message.textContent='正在核对试卷编号…';
    for(const b of links)b.disabled=true;
    const check=()=>{if(token!==id||paper!==getPaper())throw Error('当前试卷已更换。');};
    try {
      const report=await collectCards(paper.files.get('questions.json'),files,(i,n)=>{
        check();
        message.textContent='正在核对 '+i+' / '+n+' 份…';
      });
      check();
      if(report.code!==paper.code)throw Error('题目顺序有变化，请重新生成试卷。');
      if(!report.included)throw Error('没有计入任何作答。'+countNotes(report)+'。');
      const result=countFiles(report,example);
      const prefix=example?'example-':'';
      const filenames=[prefix+'summary-'+report.code+'.html',prefix+'by-question-'+report.code+'.csv',prefix+'summary-'+report.code+'.zip'];
      clearResult();
      $('batchSummary').textContent=(example?'示例 · ':'')+report.included+' / '+report.selected+' 份计入汇总';
      $('batchHint').textContent='答错最多　'+mostMissed(report.rows,'wrong')+'。未答最多　'+mostMissed(report.rows,'skip')+'。';
      showFailures(report,files);
      chart(report.rows);
      exportControls(result,filenames);
      $('batchOutput').hidden=false;
      message.textContent=example?'演示用的四份文件中，有一份重复副本。':
        '汇总已更新。'+(report.excluded?countNotes(report)+'。':'');
    } catch(error){
      if(id!==token)return;
      message.className='warn';
      message.textContent=error.message+($('batchOutput').hidden?'':'下方仍是上一次成功的汇总。');
    } finally {
      if(id===token){
        active=false;
        for(const b of links)b.disabled=false;
        onBusy();
      }
    }
  }
  function demo() {
    if($('batchExample').hidden||!getPaper())return;
    const code=getPaper().code;
    const file=(id,answers,copy='')=>new File([JSON.stringify(answers)],
      'responses-'+code+'-'+id.padStart(12,'0')+copy+'.json',{type:'application/json'});
    panel.open=true;
    const second=['B','C',null];
    return run([file('1',['B','A','C']),file('2',second),file('3',['B','C','A']),file('2',second,' (1)')],true);
  }
  $('batchExample').onclick=demo;
  $('batchRead').onclick=()=>picker.click();
  picker.onchange=()=>{
    const files=[...picker.files];
    picker.value='';
    if(!$('batchRead').disabled)run(files);
  };
  return {
    clear,demo,
    refresh(canShowSample){$('batchExample').hidden=!canShowSample;},
    busy(locked){for(const b of controls)b.disabled=locked||active;return active;}
  };
}
