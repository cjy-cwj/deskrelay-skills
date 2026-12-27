// Work with individual exports, never with names or learner identities.
// Do not use the text of identical answers as a proxy for the same person.
const batchLimit=100,returnLimit=1048576,readBudget=16*1048576;
const outcomes={
  included:'已计入',copy:'同一导出的副本',conflict:'同一导出编号有不同作答',name:'不是答题卡导出的文件名',
  other:'另一份试卷',size:'文件为空或超过 1 MiB',read:'读取失败或不是 UTF-8',format:'作答格式或题数不符'
};
function receipt(file,code,index) {
  const row={number:index+1,status:'',key:''};
  // Also recognize the extra number a browser can add on a second save.
  const m=/^responses-([a-f0-9]{8})-([a-f0-9]{12})(?:[ \u3000]*(?:\([0-9０-９]{1,6}\)|（[0-9０-９]{1,6}）))?\.json$/iu.exec(file?.name??'');
  if(!m)row.status='name';
  else if(m[1].toUpperCase()!==code)row.status='other';
  else if(!Number.isSafeInteger(file.size)||file.size<1||file.size>returnLimit)row.status='size';
  else {row.key=m[2].toLowerCase();row.numbered=/[(（]/u.test(file.name);}
  return row;
}
export async function countReturns(files,questions,faces,code,tools,progress=()=>{}){
  if(!Array.isArray(files)||!files.length||files.length>batchLimit)
    throw Error('请一次选择 1 至 100 份答题卡导出的 JSON。');
  if(!/^[A-F0-9]{8}$/u.test(code)||!questions.length||faces.length!==questions.length||questions.length>600)
    throw Error('请先生成当前试卷。');
  const records=files.map((file,i)=>receipt(file,code,i));
  const bytes=files.reduce((n,f,i)=>n+(records[i].key?f.size:0),0);
  if(bytes>readBudget)throw Error('本批有效文件合计超过 16 MiB，请分批汇总。');
  const layout=faces.map(f=>({mode:f.mode,count:f.choices.length}));
  const groups=new Map(),decoder=new TextDecoder('utf-8',{fatal:true});
  for(let i=0;i<files.length;i++){
    progress(i,files.length);
    const item=records[i];
    if(item.status)continue;
    let raw;
    try{
      const data=await files[i].arrayBuffer();
      if(data.byteLength!==files[i].size)throw Error('文件已变化');
      raw=decoder.decode(data);
    }catch{item.status='read';continue;}
    let responses;
    try{
      responses=tools.validateDraft(raw,layout);
    }catch{item.status='format';continue;}
    const key=JSON.stringify(responses);
    const group=groups.get(item.key);
    if(!group)groups.set(item.key,{key,responses,items:[item],conflict:false});
    else {
      group.items.push(item);
      if(key!==group.key)group.conflict=true;
    }
  }
  progress(files.length,files.length);
  const rows=questions.map((_,i)=>({number:i+1,correct:0,wrong:0,skip:0}));
  let included=0;
  for(const {responses,items,conflict} of groups.values()){
    if(conflict){
      for(const item of items)item.status='conflict';
      continue;
    }
    const result=tools.evaluateBank(questions,responses);
    if(result.rows.length!==rows.length)throw Error('批改题数与试卷不同。');
    for(const [i,row]of result.rows.entries()){
      if(row.number!==i+1||!['correct','wrong','skip'].includes(row.status))throw Error('批改结果无效。');
      rows[i][row.status]++;
    }
    const original=items.find(r=>!r.numbered)??items[0];
    for(const item of items)item.status=item===original?'included':'copy';
    included++;
  }
  const counts={};
  const slips=records.map(({number,status})=>{
    if(!Object.hasOwn(outcomes,status))throw Error('部分文件尚未处理。');
    counts[status]=(counts[status]??0)+1;
    return {number,status,reason:outcomes[status]};
  });
  const totals={correct:0,wrong:0,skip:0};
  for(const row of rows){
    if(row.correct+row.wrong+row.skip!==included)throw Error('每题统计与作答份数不同。');
    for(const field of Object.keys(totals))totals[field]+=row[field];
  }
  return {code,selected:files.length,included,excluded:files.length-included,counts,rows,slips,totals};
}

export function collectMessage(report){
  return '选中 '+report.selected+' 份，计入 '+report.included+' 份，未计入 '+report.excluded+' 份。';
}
export function mostMissed(rows,key){
  if(!['wrong','skip'].includes(key))throw Error('未知分类');
  const max=Math.max(...rows.map(r=>r[key]));
  if(!max)return '无';
  const items=rows.filter(r=>r[key]===max);
  return '第 '+items.slice(0,5).map(r=>r.number).join('、')+' 题'+(items.length>5?'等 '+items.length+' 题':'')+
    '（'+(items.length>1?'各 ':'')+max+' 份）';
}
export function countNotes(report) {
  return Object.keys(outcomes).filter(key=>key!=='included'&&report.counts[key])
    .map(key=>outcomes[key]+' '+report.counts[key]+' 份').join('，');
}
export function countFiles(report,example=false) {
  const {code,included:n,selected,rows,totals:t}=report;
  if(!n)throw Error(countNotes(report)||'没有可以汇总的作答。');
  if(!/^[A-F0-9]{8}$/u.test(code)||![n,selected,t.correct,t.wrong,t.skip,...Object.values(report.counts),
      ...rows.flatMap(r=>[r.number,r.correct,r.wrong,r.skip])].every(v=>Number.isSafeInteger(v)&&v>=0)||
      n>selected||selected>batchLimit||report.excluded!==selected-n||
      rows.some((r,i)=>r.number!==i+1||r.correct+r.wrong+r.skip!==n))throw Error('汇总数据无效。');
  const prefix=example?'示例 · ':'';
  const message=collectMessage(report);
  const exclusions=countNotes(report);
  const rate=value=>(100*value/n).toFixed(1)+'%';
  const csv=[['题号','计入份数','答对','答错','未答','答对占比（含未答）'],
    ...rows.map(r=>[r.number,n,r.correct,r.wrong,r.skip,rate(r.correct)])];
  if(example)csv[0][0]='示例题号';
  const bars=r=>'<div class="meter" aria-hidden="true"><i style="flex:'+r.correct+'"></i><i style="flex:'+r.wrong+
    '"></i><i style="flex:'+r.skip+'"></i></div>';
  const body=rows.map(r=>'<tr><th scope="row">'+r.number+'</th><td>'+r.correct+'</td><td>'+r.wrong+'</td><td>'+
    r.skip+'</td><td>'+rate(r.correct)+'</td><td>'+bars(r)+'</td></tr>').join('');
  const html='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'+
    '<title>'+prefix+'作答汇总 · '+code+'</title><style>'+summaryStyle+'</style></head><body><main>'+
    '<header><b>DESKRELAY　 /　 '+code+'</b><h1>'+prefix+'作答汇总</h1><p>'+message+'</p>'+
    (exclusions?'<p class="excluded">'+exclusions+'。</p>':'')+'</header>'+
    '<section><div><strong>'+n+'</strong> 份作答</div><div><strong>'+rows.length+'</strong> 道题</div>'+
    '<div><strong>'+t.correct+'</strong> 次答对</div><div><strong>'+t.wrong+'</strong> 次答错</div>'+
    '<div><strong>'+t.skip+'</strong> 次未答</div></section>'+
    '<p>答错最多　'+mostMissed(rows,'wrong')+'<br>未答最多　'+mostMissed(rows,'skip')+'</p>'+
    '<h2>逐题结果</h2><p class="key"><span><i></i>答对　<i></i>答错　<i></i>未答　 ·　</span>答对占比按计入的全部作答计算。</p>'+
    '<table><thead><tr><th>题号</th><th>对</th><th>错</th><th>未答</th><th>答对占比</th><th>分布</th></tr></thead><tbody>'+
    body+'</tbody></table><footer>每个导出编号最多计一次。独立导出的相同作答会分别计入，份数无法换算为人数。'+
    '小样本仍可能暴露作答情况，请妥善保管。</footer></main></body></html>\n';
  // These two exports contain aggregate counts only. Keep all filenames, raw
  // inputs, per-file scores, prompts, answer keys and error text out of them.
  return new Map([['summary.html',html],['by-question.csv','\ufeff'+csv.map(r=>r.join(',')).join('\r\n')+'\r\n']]);
}
const summaryStyle=[
  '*{box-sizing:border-box}body{margin:0;color:#232035;background:#f4f3f0;font:16px/1.65 system-ui,sans-serif}',
  'main{max-width:880px;margin:24px auto;background:white;padding:clamp(16px,5vw,56px);border-radius:18px}',
  'b{font-size:13px;letter-spacing:.1em;color:#5344b3}h1{margin:12px 0 0;font-size:clamp(28px,5vw,40px)}h2{margin:32px 0 0}',
  'p{margin:8px 0 16px}.excluded{color:#8d381a}section{border-block:1px solid #e3e1e9;display:flex;gap:18px 24px;flex-wrap:wrap;padding:20px 0;margin:24px 0}',
  'section div{flex:auto}strong{display:block;font-size:26px;font-variant-numeric:tabular-nums}',
  'table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{padding:9px 5px;text-align:right;border-bottom:1px solid #e1e2e8}',
  'th:first-child{text-align:left}th:last-child{width:32%}th:last-child,td:last-child{text-align:left;padding-left:20px}',
  '.meter{display:flex;height:10px;overflow:hidden;border-radius:3px}.key,footer{font-size:14px;color:#5f5d6b}',
  '.key i{display:inline-block;width:10px;height:10px;margin-right:4px;border-radius:2px}',
  'i:nth-of-type(1){background:#14785e}i:nth-of-type(2){background:#cf592d}i:nth-of-type(3){background:#b4b3bf}footer{margin-top:28px}',
  '@media(max-width:580px){body{font-size:14px}main{margin:0}th:last-child,td:last-child,.key span{display:none}td,th{padding:7px 3px}section{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:14px 8px}section div{grid-column:span 2}section div:nth-child(-n+2){grid-column:span 3}strong{font-size:clamp(20px,5vw,26px)}}',
  '@media print{body,main{margin:0;background:#fff;color:#000}main{padding:0}tr{break-inside:avoid}.meter,.key{print-color-adjust:exact}thead{display:table-header-group}}'
].join('');
