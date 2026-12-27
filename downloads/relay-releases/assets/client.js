const $=id=>document.getElementById(id);
const el=(tag,value,css)=>{
  const e=document.createElement(tag);
  if(value!==undefined)e.textContent=value;
  if(css)e.className=css;
  return e;
};
const fmt=n=>n===null||n===undefined?'—':n.toLocaleString('zh-CN');
const sign=n=>(n>0?'+':'')+fmt(n);
const tone=n=>n>0?'up':n<0?'minus':'';
const beijing=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',
  day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const when=s=>beijing.format(instant(s));
const compact=s=>when(s).replace(/\D/gu,'');
const seed=JSON.parse($('seed').textContent);
let current=null,previous=null,report=null,scopeRows=[],page=0,origin='',pending=false;
const perPage=30;
function notice(message,problem=false){
  $('notice').textContent=message;
  $('notice').classList.toggle('error',problem);
}
function sumCard(){
  const {stats,net,was,split,legacy,from,preKnown}=report;
  $('account').textContent=report.owner;
  $('origin').textContent=origin;
  $('origin').classList.toggle('demo',origin==='示例数据');
  $('fill').hidden=origin==='示例数据';
  $('restore').hidden=!seed.report||origin==='初始记录';
  $('report').classList.toggle('large',Math.max(stats.downloads,was?.downloads??0)>=1000000);
  $('when').textContent=when(report.sampledAt)+' 北京时间';
  $('total').textContent=fmt(stats.downloads);
  $('total').classList.toggle('long',stats.downloads>=10000000);
  $('total').classList.toggle('huge',stats.downloads>=100000000000);
  $('coverage').textContent=report.repos.length+' 个仓库 · '+fmt(stats.versions)+' 个版本 · '+fmt(stats.files)+' 个附件';
  $('share').textContent=stats.downloads?'发布文件占 '+(stats.primary/stats.downloads*100).toFixed(1)+'%':'暂无下载';
  const legend=$('legend');legend.replaceChildren();
  for(const [key,title] of [['primary','发布文件'],['checks','校验与签名'],['manifests','来源与清单']]){
    $(key).style.width=(stats.downloads?100*stats[key]/stats.downloads:0)+'%';
    const label=el('div');
    label.append(el('span',title,key),el('b',fmt(stats[key])));
    legend.append(label);
  }
  $('change').hidden=!was;
  if(was){
    $('changeTitle').textContent='累计下载 '+fmt(was.downloads)+' → '+fmt(stats.downloads);
    $('range').textContent='对比起点 '+when(from);
    const parts=$('parts');parts.replaceChildren();
    for(const [title,n] of [['新出现的附件',split.incoming],['匹配附件的变化',split.counters],
        ['不再显示的附件',-split.outgoing],['下载净变化',net]]){
      const group=el('div',undefined,n<0?'negative':'');
      group.append(el('dt',title),el('dd',sign(n||0)));parts.append(group);
    }
    const notes=[];
    if(split.replaced)notes.push('同名换包 '+fmt(split.replaced)+' 项。新包计入新出现，原包计入不再显示。');
    if(split.renamed)notes.push('改名或移版 '+fmt(split.renamed)+' 项，按原 ID 继续比较。');
    if(legacy)notes.push('旧记录缺少 ID，按版本和文件名对照，无法确认是否换过包。');
    if(split.drops)notes.push('有 '+fmt(split.drops)+' 项计数回落，请核实记录。');
    if(!notes.length)notes.push('匹配到 '+fmt(split.matched)+' 个同一 ID 的附件。新出现和不再显示的计数已单列。');
    $('explain').textContent=notes.join(' ');
  }
  const pre=preKnown?(stats.preVersions?'含 '+fmt(stats.preVersions)+' 个预发布版本的 '+fmt(stats.preDownloads)+' 次下载。':''):'旧记录未标注预发布版本。';
  $('tip').textContent=pre+' 下载次数可能包含自动请求和重复下载，无法推算使用人数。Pages 直链、克隆和自动生成的源码包未计入。';
}
function repoRows(){
  const body=$('projects');body.replaceChildren();
  const picker=$('pick');picker.replaceChildren(new Option('全部仓库',''));
  $('netCol').hidden=!report.was;
  const sorted=[...report.repos].sort((a,b)=>b.stats.downloads-a.stats.downloads);
  for(const {slug,stats,was} of sorted){
    const tr=el('tr'),heading=el('th');heading.scope='row';
    const button=el('button',slug);
    button.type='button';button.title='筛选 '+slug+' 的附件';
    button.onclick=()=>{
      resetFilters();picker.value=slug;applyFilters();picker.focus({preventScroll:true});
      $('detail').scrollIntoView({block:'start'});
    };
    heading.append(button);
    if(!stats.versions)heading.append(el('small','没有发布版本'));
    else if(!stats.files)heading.append(el('small','没有附件'));
    else if(stats.preVersions)heading.append(el('small','含 '+fmt(stats.preVersions)+' 个预发布版本'));
    const addValue=(title,s,style)=>{
      const cell=el('td',s,style);cell.dataset.caption=title;tr.append(cell);
    };
    tr.append(heading);
    addValue('版本',fmt(stats.versions),'wide');addValue('附件',fmt(stats.files),'wide');
    addValue('累计下载',fmt(stats.downloads));addValue('发布文件',fmt(stats.primary));
    if(was)addValue('净变化',sign(stats.downloads-was.downloads),tone(stats.downloads-was.downloads));
    body.append(tr);
    picker.append(new Option(slug,slug));
  }
  $('projectHint').textContent='点击仓库名称筛选下方明细。发布文件按名称排除了常见校验、签名和来源清单。汇总 CSV 包含全部仓库和合计。';
}

function buildRow(row) {
  const {slug,before:a,after:b,event,change}=row, focus=b??a;
  const tr=el('tr'), heading=el('th',focus.name);
  heading.scope='row';
  const version=slug+' · '+focus.tag+(focus.pre?' · 预发布':'')+' · '+LABELS[focus.type];
  heading.append(el('small',version));
  if(event==='moved')heading.append(el('small','原为 '+a.tag+' / '+a.name));
  if(event==='replaced')heading.append(el('small','ID '+a.id+' → '+b.id,'identity'));
  else if(focus.id)heading.append(el('small','ID '+focus.id,'identity'));
  tr.append(heading);
  if(report.was){
    const state=el('td',undefined,'state');
    state.append(el('span',EVENTS[event],'status '+event));
    if(row.drop&&event!=='decreased')state.append(el('small','计数回落'));
    tr.append(state);
  }
  const val=(title,value,css)=>{const cell=el('td',value,css);cell.dataset.caption=title;tr.append(cell);};
  if(report.was)val('起点',fmt(a?.n));
  val('当前',fmt(b?.n));
  if(report.was&&!report.legacy)val('同一 ID 增量',change===null?'—':sign(change),tone(change));
  return tr;
}
function renderRows(){
  const n=scopeRows.length;
  const start=page*perPage;
  const shown=scopeRows.slice(start,start+perPage);
  $('assets').replaceChildren(...shown.map(buildRow));
  $('shown').textContent=n?(n>perPage?'第 '+fmt(start+1)+'–'+fmt(start+shown.length)+' 行 · ':'')+'共 '+fmt(n)+' 项':'没有符合条件的附件';
  $('empty').hidden=Boolean(n);
  $('empty').textContent=report.rows.length?'试试清除筛选，或搜索其他文件名。':'当前记录中没有发布附件。';
  $('detailCSV').disabled=!n;
  $('pages').hidden=n<=perPage;
  $('pageNo').textContent=(page+1)+' / '+Math.ceil(n/perPage);
  $('back').disabled=page===0;$('next').disabled=start+perPage>=n;
  const note=!report.was?'选择早期记录，可以查看改名、换包和计数变化。':
    report.legacy?'按标签和文件名对照，旧记录不能识别同名换包。':
    '只有同一附件 ID 且计数没有回落时，才显示增量。「—」表示缺少可比值。';
  $('detailHint').textContent=note+' 明细 CSV 会导出符合筛选条件的所有页。';
}
function applyFilters(){
  const slug=$('pick').value,status=$('event').value,exclude=$('exclude').checked,q=$('search').value.trim().toLowerCase();
  scopeRows=report.rows.filter(row=>{
    if(slug&&row.slug!==slug)return false;
    if(status==='any'&&row.event==='steady')return false;
    if(status==='drop'&&!row.drop)return false;
    if(status==='changed'&&!(row.before&&row.after&&row.event!=='replaced'&&row.before.n!==row.after.n))return false;
    if(status&&!['any','drop','changed'].includes(status)&&status!==row.event)return false;
    if(exclude&&(row.after??row.before).type!=='file')return false;
    return !q||[row.after,row.before].some(item=>item&&
      (item.name.toLowerCase().includes(q)||item.tag.toLowerCase().includes(q)));
  }).sort((a,b)=>(b.after?.n??-1)-(a.after?.n??-1));
  page=0;renderRows();
}
function resetFilters(){
  $('pick').value='';$('event').value='';$('search').value='';$('exclude').checked=false;
}

function display(after,before,label){
  const next=validated(after),start=before?validated(before):null;
  const result=reportFor(next,start);
  current=next;previous=start;report=result;origin=label;
  sumCard();repoRows();
  $('eventCol').hidden=$('previousCol').hidden=$('event').hidden=!start;
  $('gainCol').hidden=!start||report.legacy;
  $('event').querySelector('[value="replaced"]').disabled=report.legacy;
  $('event').querySelector('[value="moved"]').disabled=report.legacy;
  resetFilters();applyFilters();
}

async function readLocal(file) {
  if(!file||file.size<=0||file.size>MAX_BYTES)throw Error('记录文件应为非空且不超过 2 MiB 的 JSON。');
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(bytes.length!==file.size)throw Error('记录文件读取不完整。');
  return decodeRecord(bytes);
}
async function attempt(action){
  if(pending)return;
  pending=true;
  const controls=['go','scope','open','fill','example','restore','compare','detach'];
  for(const id of controls)$(id).disabled=true;
  try{await action();}
  catch(err){notice((err.message||'读取失败。')+' 保留原结果。',true);}
  finally{pending=false;for(const id of controls)$(id).disabled=false;}
}
function choose(id,callback){
  $(id).onchange=()=>{
    const files=[...$(id).files];$(id).value='';
    if(files.length)attempt(()=>callback(files));
  };
}

$('open').onclick=()=>$('files').click();
$('fill').onclick=()=>{
  $('scope').value=current.repos.map(r=>current.owner+'/'+r.slug).join(', ');
  $('scope').focus();
  notice('已填入 '+current.repos.length+' 个仓库，核对后点击查询即可比较。');
};
$('compare').onclick=()=>$('older').click();
choose('files',async files=>{
  if(files.length>2)throw Error('一次请选择一份或两份 JSON。');
  const docs=await Promise.all(files.map(readLocal));
  docs.sort((a,b)=>instant(b.sampledAt)-instant(a.sampledAt));
  display(docs[0],docs[1]??null,'本机记录');
  $('scope').value='';
  notice('已在本机打开 '+docs.length+' 份记录。');
});
choose('older',async files=>{
  if(files.length!==1)throw Error('请选择一份较早的记录。');
  display(current,await readLocal(files[0]),origin==='初始记录'?'本机记录':origin);
  notice('已对比旧记录。');
});
$('detach').onclick=()=>{display(current,null,origin==='初始记录'?'本机记录':origin);notice('已结束对比。');};
$('restore').onclick=()=>{
  if(!seed.report)return;
  display(seed.report.after,seed.report.before,'初始记录');$('scope').value='';notice('已恢复页面附带的记录。');
};
$('example').onclick=()=>{display(seed.demo.after,seed.demo.before,'示例数据');$('scope').value='';notice('正在查看虚构的示例仓库。');};
$('lookup').onsubmit=e=>{
  e.preventDefault();
  attempt(async()=>{
    const names=$('scope').value.trim().split(/[\s,，]+/u).filter(Boolean);
    const selection=scope(names);
    notice('正在读取 '+selection.slugs.length+' 个仓库的公开发布信息…');
    const data=await publicRecord(names);
    const same=origin!=='示例数据'&&current.owner===data.owner&&
      current.repos.map(r=>r.slug).join('/')===data.repos.map(r=>r.slug).join('/');
    const base=same&&instant(current.sampledAt)<instant(data.sampledAt)?current:null;
    display(data,base,'公开查询');
    notice(base?'已刷新，正在与上一份记录比较。':'已读取公开附件计数。保存记录即可在下次查询时对比。');
  });
};
for(const id of ['pick','event','exclude'])$(id).onchange=applyFilters;
$('search').oninput=applyFilters;
$('clear').onclick=()=>{resetFilters();applyFilters()};
function move(amount){
  const next=page+amount;
  if(next<0||next*perPage>=scopeRows.length)return;
  page=next;renderRows();
  $('detail').scrollIntoView({block:'start'});
}
$('back').onclick=()=>move(-1);
$('next').onclick=()=>move(1);
function saveAs(text,mime,label,extension){
  const url=URL.createObjectURL(new Blob([text],{type:mime+';charset=utf-8'}));
  const a=el('a');
  a.href=url;a.download=label+'-'+report.owner+'-'+compact(current.sampledAt)+'.'+extension;
  a.hidden=true;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
$('save').onclick=()=>{
  try{saveAs(encodeRecord(current),'application/json','release-counts','json');
    notice('已请求保存当前记录。导出文件包含全部仓库，不含对比起点。');}
  catch(e){notice(e.message,true);}
};
$('summaryCSV').onclick=()=>saveAs(summaryTable(report),'text/csv','release-summary','csv');
$('detailCSV').onclick=()=>saveAs(detailTable(report,scopeRows),'text/csv','release-files','csv');
if(seed.report)display(seed.report.after,seed.report.before,'初始记录');
else display(seed.demo.after,seed.demo.before,'示例数据');
