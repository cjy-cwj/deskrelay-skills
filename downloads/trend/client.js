const $=id=>document.getElementById(id);
function dom(tag,text,cls){
  const result=document.createElement(tag);
  if(text!==undefined)result.textContent=String(text);
  if(cls)result.className=cls;
  return result;
}
let english=location.hash==='#en'||(location.hash!=='#zh'&&!/^zh\b/iu.test(navigator.language));
const t=(zh,en)=>english?en:zh;
const format=n=>n.toLocaleString(t('zh-CN','en-US'));
const signed=n=>(n>0?'+':'')+format(n);
const tone=n=>n>0?'up':n<0?'down':'';
const stamp=value=>value.replace('T',' ').replace(/(?:\.000)?Z$/u,'');
function short(value){
  const first=series[start].at.slice(0,4)===series.at(-1).at.slice(0,4)?5:0;
  return stamp(value).slice(first,timeDigits);
}
const copy=Array.from(document.querySelectorAll('[data-en]'),e=>[e,e.textContent,e.dataset.en]);
const errors={
  quantity:['合计需要 2 至 60 份记录，可选多份 JSON 或一个记录 ZIP。','Choose 2–60 snapshots as JSON files or a record ZIP.'],
  archive:['请选择完整的 DeskRelay 记录包，其他 ZIP 请先解压再选 JSON。','Use an intact DeskRelay history ZIP. For other archives, extract the JSON files first.'],
  multiple:['一次最多选一个记录 ZIP，可以同时加选 JSON。','Select at most one ZIP, optionally with more JSON files.'],
  scope:['每份记录必须来自同一账号，且覆盖相同的仓库。','All snapshots must cover the same account and repositories.'],
  conflict:['同一时刻的记录内容不同。请核对后重新选择。','Snapshots with the same time disagree. Check them and retry.'],
  times:['仅发现一个记录时刻。请再选至少一个不同时间的记录。','These copies represent only one instant. Include another time.'],
  size:['每份 JSON 需非空且不超过 2 MiB。','Choose nonempty JSON files of up to 2 MiB each.'],
  totalSize:['文件合计超过 12 MiB。请减少记录数量。','Choose fewer files to stay within 12 MiB.'],
  entries:['附件条目总数超过 8 万。请选较少的记录。','Over 80,000 asset entries. Select fewer snapshots.'],
  unreadable:['文件读取失败，请重新选择。','Could not read a file. Select the files again.'],
  malformed:['请选择 DeskRelay 导出的完整记录 JSON，检查格式和合计。','Use complete DeskRelay snapshot JSON files. Check the format and totals.'],
  unknown:['无法处理这组记录，请检查文件。','Could not process this set. Check the files.']
};
const labels={
  appeared:['新出现时已有','Incoming counts'],
  fromZero:['从零增加','Gains from zero'],
  continued:['已有下载后继续增加','Gains from positive counts'],
  decreased:['计数回落','Counter decreases'],
  gone:['旧附件移出','Outgoing counts'],
  intoTools:['改名后计入','Renamed into scope'],
  outOfTools:['改名后移出','Renamed out of scope'],
  renamed:['改名或移版','Renamed or moved']
};
const initial=trendEngine.prepare(fixtures);
const perPage=20;
let data=initial,series,slug='',start=0,include=true,index=3,page=0,items=[],busy=false,timeDigits=16;
function note(text,error=false){
  $('message').textContent=text;
  $('message').className=error?'error':'';
}
function option(value,name){
  const opt=dom('option',name);
  opt.value=String(value);
  return opt;
}
const activeKey=()=>include?'all':'tools';
const at=i=>series[i][activeKey()];
function difference(i){return at(i)-at(i-1);}
function initialIndex(rows){
  for(let i=rows.length-1;i>0;i--)if(Object.values(rows[i].flow[activeKey()]).some(n=>n!==0))return i;
  return rows.length-1;
}
function language(){
  for(const [el,zh,en]of copy)el.textContent=t(zh,en);
  document.documentElement.lang=t('zh-CN','en');
  document.title=t('下载变化','Download history')+' · DeskRelay';
  $('lang').textContent=t('English','中文');
  $('lang').lang=t('en','zh-CN');
  $('interval').setAttribute('aria-label',t('按结束时间选择时段','Choose interval by end time'));
  $('prev').setAttribute('aria-label',t('前一段','Previous interval'));
  $('next').setAttribute('aria-label',t('后一段','Next interval'));
  $('offline').hidden=location.protocol==='file:';
  $('choose').disabled=busy;
  $('sample').disabled=busy;
}
function drawControls(){
  const demo=data===initial;
  $('view').hidden=false;
  $('source').className=demo?'demo':'';
  $('source').textContent=demo?t('虚构示例','Example'):t('本机记录','Local files');
  $('owner').textContent=data.owner;
  $('size').textContent=t(series.length+' 份记录',series.length+' snapshots');
  $('saveSamples').hidden=!demo;
  $('saveHistory').hidden=demo;
  $('archiveInfo').hidden=demo;
  $('sample').hidden=demo;
  $('repo').replaceChildren(option('',t('全部仓库','All repositories')),...data.slugs.map(s=>option(s,s)));
  $('repo').value=slug;
  $('start').replaceChildren(...series.slice(0,-1).map((s,i)=>option(i,stamp(s.at))));
  $('start').value=String(start);
  $('only').checked=!include;
}
function drawTotals(){
  const result=trendEngine.rangeFor(series,start,include);
  const last=series.at(-1);
  $('countTitle').textContent=include?t('发布附件累计下载','Release asset downloads'):t('工具文件累计下载','Tool downloads');
  $('lastTime').textContent=stamp(last.at)+' UTC';
  $('total').textContent=format(last[activeKey()]);
  $('delta').className=tone(result.net);
  $('delta').textContent=signed(result.net);
  $('period').textContent=short(series[start].at)+' → '+short(last.at)+' UTC · '+
    t(result.steps+' 个时段',result.steps+(result.steps===1?' interval':' intervals'));
  const lines=[];
  for(const key of ['appeared','fromZero','continued','gone','decreased','intoTools','outOfTools']){
    if(!result[key]&&['intoTools','outOfTools','decreased'].includes(key))continue;
    const value=['gone','decreased','outOfTools'].includes(key)?-result[key]:result[key];
    const label=dom('span',undefined,key);
    label.append(dom('em',t(...labels[key])));
    const row=dom('div',undefined,'line');
    row.append(label,dom('b',signed(value),tone(value)));
    lines.push(row);
  }
  $('lines').replaceChildren(...lines);
  $('balance').textContent=signed(result.net);
  $('balance').className=tone(result.net);
  $('caution').textContent=result.approximate?t(
    result.approximate+' 个时段缺少完整附件 ID，只能按版本和文件名近似匹配。同名换包可能被误判为计数增减。',
    result.approximate+' interval(s) lack complete IDs. Matching by tag and filename can miss same-name replacements.'):'';
}
function drawBars(){
  const maximum=Math.max(1,...series.slice(start).map((_,i)=>at(start+i)));
  const multipleYears=series[start].at.slice(0,4)!==series.at(-1).at.slice(0,4);
  const bars=series.slice(start).map((record,n)=>{
    const i=n+start;
    const title=stamp(record.at)+' UTC · '+format(at(i))+(n?' · '+signed(difference(i)):t(' · 起点',' · Baseline'));
    const bar=dom(n?'button':'div',undefined,'bar'+(n?'':' baseline'));
    bar.title=title;
    if(n){
      bar.type='button';
      bar.setAttribute('aria-label',title);
      bar.addEventListener('click',()=>setIndex(i));
    }
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'),rect=document.createElementNS(ns,'rect');
    svg.setAttribute('viewBox','0 0 54 100');
    svg.setAttribute('preserveAspectRatio','none');
    svg.setAttribute('aria-hidden','true');
    const height=at(i)?Math.max(.9,100*at(i)/maximum):0;
    for(const [name,value]of Object.entries({x:7,y:100-height,width:40,height,rx:2.5}))
      rect.setAttribute(name,String(value));
    svg.append(rect);
    const date=record.at.slice(multipleYears?0:5,10).replaceAll('-','/');
    bar.append(dom('b',format(at(i))),svg,dom('span',date),dom('span',record.at.slice(11,timeDigits)));
    return bar;
  });
  $('bars').replaceChildren(...bars);
}
function markBar(){
  const bars=$('bars');
  for(const [n,bar]of Array.from(bars.children).entries()){
    if(n)bar.setAttribute('aria-pressed',String(n+start===index));
  }
  const current=bars.children[index-start];
  const rect=current.getBoundingClientRect(),frame=bars.getBoundingClientRect();
  if(rect.left<frame.left||rect.right>frame.right)
    bars.scrollLeft+=rect.left-frame.left-(frame.width-rect.width)/2;
}
function badge(row){
  if(row.event==='replaced')return row.key==='gone'?t('同名旧包移出','Replaced · old asset'):t('同名新包计入','Replaced · new asset');
  if(row.event==='moved'&&!['intoTools','outOfTools'].includes(row.key))return t(...labels.renamed);
  if(row.key==='appeared')return t('新出现','New asset');
  if(row.key==='gone')return t('已移出','Removed');
  return t(...labels[row.key]);
}
function paintPage(){
  const pages=Math.ceil(items.length/perPage);
  const rows=items.slice(page*perPage,(page+1)*perPage).map(r=>{
    const {before:a,after:b,delta}=r;
    const item=b??a;
    const name=a&&b&&a.name!==b.name?a.name+' → '+b.name:item.name;
    const tag=a&&b&&a.tag!==b.tag?a.tag+' → '+b.tag:item.tag;
    const heading=dom('div');
    const id=a?.id??b?.id;
    heading.append(dom('strong',name),dom('small',r.slug+' · '+tag+(id?' · ID '+id:'')));
    const entry=dom('div',undefined,'change');
    entry.append(heading,dom('span',badge(r),'tag'),dom('span',(a?format(a.n):'—')+' → '+(b?format(b.n):'—')),
      dom('b',signed(delta),tone(delta)));
    return entry;
  });
  $('rows').replaceChildren(...(rows.length?rows:[dom('p',t('这个时段没有符合条件的变化。','No changes in this interval for the current filter.'))]));
  $('pager').hidden=pages<=1;
  $('back').disabled=page===0;
  $('more').disabled=page>=pages-1;
  $('page').textContent=(page+1)+' / '+pages;
}
function setIndex(i,reset=true){
  index=i;
  if(reset)page=0;
  markBar();
  $('interval').value=String(i);
  $('prev').disabled=i<=start+1;
  $('next').disabled=i>=series.length-1;
  $('span').textContent=stamp(series[i-1].at)+' → '+stamp(series[i].at)+' UTC';
  $('selection').textContent=format(at(i-1))+' → '+format(at(i))+' ('+signed(difference(i))+')';
  items=trendEngine.inspectInterval(data,index,slug,include);
  const text=format(at(i-1))+' → '+format(at(i))+' · '+t('净变化 ','Net ')+signed(difference(i));
  const replaced=items.find(item=>item.event==='replaced'&&item.key==='gone');
  let detail='';
  if(replaced){
    const removed=replaced.before;
    const added=items.find(item=>item.event==='replaced'&&item.slug===replaced.slug&&item.after?.tag===removed.tag&&item.after?.name===removed.name)?.after;
    if(added){
      const rest=signed(BigInt(difference(i))+BigInt(removed.n)-BigInt(added.n));
      detail=t('。'+removed.name+' 同名换包，旧包移出 '+format(removed.n)+' 次，新包计入 '+format(added.n)+' 次。其他附件净变化 '+rest+' 次。',
        '. '+removed.name+' was replaced. The old file accounted for '+format(removed.n)+' downloads and the new one has '+format(added.n)+'. Other changes total '+rest+'.');
    }
  }
  $('outcome').textContent=text+detail;
  $('saveFiles').disabled=!items.length;
  $('matching').textContent=(series[i-1].id&&series[i].id?
    t('该段按附件 ID 匹配。同名换包会把旧包和新包分两行列出。','Matched by asset ID. A replacement is shown as two rows.'):
    t('该段缺少附件 ID，按版本和文件名近似匹配。','Approximate match by tag and filename because IDs are missing.'))+
    t('「—」表示本次没有计入该附件。重复下载和自动请求也可能计数。',' A dash means the asset is outside that observation or filter. Retries and automatic requests may count.');
  paintPage();
}
function draw(reset=true){
  const times=series.slice(start).map(r=>r.at);
  timeDigits=[16,19,23].find(n=>new Set(times.map(s=>s.slice(0,n))).size===times.length);
  drawControls();
  drawTotals();
  drawBars();
  $('interval').replaceChildren(...series.slice(start+1).map((record,n)=>{
    const i=start+n+1;
    return option(i,short(record.at)+' · '+signed(difference(i)));
  }));
  setIndex(Math.max(index,start+1),reset);
}
function loadSet(set){
  const pending=trendEngine.seriesFor(set);
  data=set;
  series=pending;
  slug='';
  start=0;
  index=set===initial?3:initialIndex(pending);
  draw();
}
$('choose').onclick=()=>$('files').click();
$('jump').onclick=()=>{
  $('changes').focus({preventScroll:true});
  $('detail').scrollIntoView({block:'start'});
};
async function loadFiles(chosen){
  if(!chosen.length||busy)return;
  busy=true;
  for(const key of ['choose','sample','saveHistory','lang'])$(key).disabled=true;
  note(t('正在本机读取文件…','Reading files locally…'));
  try{
    const set=await trendEngine.readSeries(chosen);
    loadSet(set);
    const duplicates=set.duplicates?t('，已合并 '+set.duplicates+' 份重复记录',' · '+set.duplicates+' duplicate(s) merged'):'';
    note(t('已载入 '+set.records.length+' 个时点','Loaded '+set.records.length+' snapshots')+duplicates+t('。','.'));
  }catch(error){
    const source=error.position?t('第 '+error.position+' 份记录 · ','Snapshot '+error.position+' · '):'';
    note(source+t(...(errors[error.code]??errors.unknown))+t('已保留原来的结果。',' Previous results kept.'),true);
  }finally{
    busy=false;
    for(const key of ['choose','sample','saveHistory','lang'])$(key).disabled=false;
  }
}
$('files').onchange=e=>{
  const chosen=Array.from(e.target.files);
  e.target.value='';
  return loadFiles(chosen);
};
$('sample').onclick=()=>{note('');include=true;loadSet(initial);};
$('repo').onchange=e=>{
  slug=e.target.value;
  series=trendEngine.seriesFor(data,slug);
  draw();
};
$('start').onchange=e=>{start=Number(e.target.value);draw();};
$('only').onchange=e=>{include=!e.target.checked;draw();};
$('interval').onchange=e=>setIndex(Number(e.target.value));
$('prev').onclick=()=>{if(index>start+1)setIndex(index-1);};
$('next').onclick=()=>{if(index<series.length-1)setIndex(index+1);};
function jump(next){page=next;paintPage();$('detail').scrollIntoView({block:'start'});}
$('back').onclick=()=>jump(page-1);
$('more').onclick=()=>jump(page+1);
$('lang').onclick=()=>{
  english=!english;note('');language();draw(false);
  try{history.replaceState(null,'',english?'#en':'#zh');}catch{}
};
function save(blob,name){
  const link=dom('a');
  const url=URL.createObjectURL(blob);
  link.href=url;link.download=name;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),45000);
  note(t('已请求保存 ','Requested download of ')+name);
}
function csv(text,name){
  const date=series[name==='files'?index:series.length-1].at.slice(0,19).replace(/\D/gu,'');
  save(new Blob([text],{type:'text/csv;charset=utf-8'}),'DeskRelay-'+name+'-'+date+'Z.csv');
}
$('saveTrend').onclick=()=>csv(trendEngine.segmentTable(data,series,{start,include,slug}),'intervals');
$('saveFiles').onclick=()=>csv(trendEngine.changesTable(data,index,slug,include),'files');
$('saveSamples').onclick=()=>save(new Blob([Uint8Array.from(atob(exampleZip),s=>s.charCodeAt(0))],{type:'application/zip'}),'DeskRelay-trend-samples.zip');
$('saveHistory').onclick=()=>{
  if(busy||data===initial)return;
  try{
    const date=data.records.at(-1).sampledAt.replace(/\D/gu,'');
    const bytes=trendEngine.historyBytes(data);
    save(new Blob([bytes],{type:'application/zip'}),'DeskRelay-history-'+date+'Z.zip');
  }catch(error){
    note(t('无法保存记录包。','Could not save the archive. ')+t(...(errors[error.code]??errors.unknown)),true);
  }
};
language();
loadSet(initial);
