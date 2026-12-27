import { instant,validated,assetType,count,LABELS } from './record.mjs';

export const EVENTS={now:'当前记录',added:'新出现',removed:'不再显示',replaced:'同名换包',moved:'改名或移版',
  changed:'计数变化',steady:'未变',decreased:'计数回落'};
const blankStats=()=>({versions:0,files:0,downloads:0,primary:0,checks:0,manifests:0,preVersions:0,preDownloads:0});
function flatten(repo) {
  const stats=blankStats(), items=[];
  for (const rel of repo.releases) {
    stats.versions++;
    if(rel.pre)stats.preVersions++;
    for (const [name,n,id] of rel.assets) {
      const type=assetType(name);
      const category=type==='file'?'primary':type==='check'?'checks':'manifests';
      stats.files++;stats.downloads+=n;stats[category]+=n;
      if(rel.pre)stats.preDownloads+=n;
      items.push({id:id??null,release:rel.id??null,tag:rel.version,at:rel.at,pre:rel.pre??null,name,n,type});
    }
  }
  return {stats,items};
}
function combine(list) {
  const stats=blankStats();
  for(const x of list)for(const key of Object.keys(stats))stats[key]=count(stats[key]+x[key]);
  return stats;
}
const place=file=>JSON.stringify([file.tag,file.name]);
function pairAssets(slug,before,now,legacy) {
  const old=before?.items??[];
  const byId=new Map(old.map(x=>[x.id,x]));
  const byPlace=new Map(old.map(x=>[place(x),x]));
  const current=new Set(now.items.map(x=>x.id));
  const used=new Set(),result=[];
  const add=(a,b,event)=>{
    const connected=Boolean(a&&b&&event!=='replaced');
    const difference=connected?b.n-a.n:null;
    const drop=connected&&difference<0;
    const change=connected && !drop && !legacy ? difference:null;
    // Net totals may decrease after deletion or replacement. A missing
    // observation has no counter delta, even if its contribution is zero.
    result.push({slug,before:a,after:b,event,drop,change,
      basis:!before?'single':legacy?'name':'id',
      net:before?(b?.n??0)-(a?.n??0):null});
  };
  for (const b of now.items) {
    if (!before){add(null,b,'now');continue;}
    const atName=byPlace.get(place(b));
    const a=legacy?atName:byId.get(b.id);
    if(a) {
      used.add(a);
      const moved=place(a)!==place(b)||(!legacy&&a.release!==b.release);
      add(a,b,moved?'moved':a.n>b.n?'decreased':a.n!==b.n?'changed':'steady');
    } else if(atName && !current.has(atName.id)) {
      // A name reused by a new ID is a replacement only if the old ID is
      // absent. Swapping two names must keep both original counters.
      used.add(atName);add(atName,b,'replaced');
    } else add(null,b,'added');
  }
  for(const a of old)if(!used.has(a))add(a,null,'removed');
  return result;
}
function sumRows(rows) {
  let incoming=0,outgoing=0,counters=0,matched=0,renamed=0,replaced=0,drops=0;
  for(const r of rows) {
    if(r.event==='added'||r.event==='replaced') incoming+=r.after.n;
    if(r.event==='removed'||r.event==='replaced') outgoing+=r.before.n;
    if(r.before&&r.after&&r.event!=='replaced'){
      counters+=r.net;matched++;
    }
    if(r.event==='moved')renamed++;
    if(r.event==='replaced')replaced++;
    if(r.drop)drops++;
  }
  return {incoming,outgoing,counters,matched,renamed,replaced,drops};
}

export function reportFor(current,previous=null) {
  const now=validated(current),before=previous===null?null:validated(previous);
  if(before){
    if(instant(before.sampledAt)>=instant(now.sampledAt))throw Error('起点必须早于当前记录，请核对先后顺序。');
    if(now.owner!==before.owner||now.repos.length!==before.repos.length||
        now.repos.some((r,i)=>before.repos[i].slug!==r.slug))throw Error('两次记录的账号和仓库列表必须完全一致。');
  }
  const legacy=Boolean(before&&(before.schema===1||now.schema===1));
  const repos=now.repos.map((repo,i)=>{
    const a=before&&flatten(before.repos[i]), b=flatten(repo);
    const rows=pairAssets(repo.slug,a,b,legacy);
    return {slug:repo.slug,was:a?.stats??null,stats:b.stats,rows};
  });
  const stats=combine(repos.map(x=>x.stats));
  const was=before&&combine(repos.map(x=>x.was));
  const rows=repos.flatMap(x=>x.rows);
  const net=before?stats.downloads-was.downloads:null;
  const split=before&&sumRows(rows);
  if(before&&net!==split.incoming-split.outgoing+split.counters)throw Error('附件计数与汇总不符。');
  return {owner:now.owner,sampledAt:now.sampledAt,from:before?.sampledAt??null,legacy,
    preKnown:now.schema===2,stats,was,net,split,repos,rows};
}

export function signed(n) {return n>0?'+'+n:String(n);}
function csvCell(value) {
  let s=String(value??'');
  if(typeof value==='string'&&/^[\s\u200b-\u200f]*[=+@\-＝＋＠－]/u.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}
function asCsv(rows) {
  return '\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
export function summaryTable(report){
  const {owner,sampledAt,from,preKnown}=report;
  const rows=[['仓库','统计时间','附件下载','发布文件','校验与签名','来源与清单','版本数','附件数','预发布版本数','预发布附件下载','起点时间','起点附件下载','总数净变化','起点发布文件','发布文件净变化']];
  for(const r of [...report.repos,{stats:report.stats,was:report.was}]){
    const {stats:s,was:a}=r;
    rows.push([r.slug?owner+'/'+r.slug:'合计',sampledAt,s.downloads,s.primary,s.checks,s.manifests,s.versions,s.files,
      preKnown?s.preVersions:null,preKnown?s.preDownloads:null,from,a?.downloads,a?s.downloads-a.downloads:null,
      a?.primary,a?s.primary-a.primary:null]);
  }
  return asCsv(rows);
}
export function detailTable(report,selection=report.rows){
  const rows=[['仓库','统计时间','起点时间','状态','匹配依据','原版本','原附件','原分类','原 ID','起点下载',
    '现版本','现附件','现分类','现 ID','当前下载','同一 ID 计数增加','计数回落']];
  for (const r of selection) {
    const a=r.before,b=r.after;
    rows.push([report.owner+'/'+r.slug,report.sampledAt,report.from,EVENTS[r.event],
      r.basis==='name'?'标签和文件名':r.basis==='id'?'附件 ID':'',
      a?.tag,a?.name,a&&LABELS[a.type],a?.id,a?.n,b?.tag,b?.name,b&&LABELS[b.type],b?.id,b?.n,
      r.change,r.drop?'是':'']);
  }
  return asCsv(rows);
}
