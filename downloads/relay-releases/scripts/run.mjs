#!/usr/bin/env node
import { open,writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { MAX_BYTES,decodeRecord,encodeRecord,scope } from './record.mjs';
import { publicRecord } from './github.mjs';
import { dashboard } from './view.mjs';
import { reportFor,summaryTable,detailTable,signed } from './compare.mjs';

const help=[
  'node run.mjs --sample',
  'node run.mjs --repo owner/repo [--repo owner/other] --format snapshot --out now.json',
  'node run.mjs --after now.json [--before old.json] [--format text|summary|details|json|snapshot|html] [--out report.csv]',
  'node run.mjs --repo owner/repo --before old.json --format summary --out totals.csv',
  '只有 --repo 会查询 GitHub 的公开发布信息。其他模式在本机运行。仅接受同一个账号的 1–8 个仓库。',
  'text 输出摘要。summary 和 details 输出 CSV。json 输出分析。snapshot 只保存本次完整记录，供下次比较。',
  'html 生成可交互的离线页面，包含当前记录和所选的对比起点。分享前检查仓库范围。',
  '省略 --out 时写到标准输出。已有文件不会被覆盖。'
].join('\n');

async function loadRecord(path) {
  const f=await open(path,'r');
  try{
    const st=await f.stat();
    if(!st.isFile()||st.size<=0||st.size>MAX_BYTES)throw Error('需要非空且不超过 2 MiB 的普通文件。');
    const buf=Buffer.alloc(st.size+1);
    let used=0;
    while(used<buf.length){
      const {bytesRead}=await f.read(buf,used,buf.length-used);
      if(!bytesRead)break;
      used+=bytesRead;
    }
    if(used!==st.size)throw Error('读取时文件大小发生变化，请重新打开。');
    return decodeRecord(buf.subarray(0,used));
  }finally{await f.close();}
}

function describe(report,demo){
  const {stats,was,owner,from,sampledAt,net,split}=report;
  const lines=[(demo?'示例数据 · ':'')+sampledAt+' · '+owner+' · '+report.repos.length+' 个仓库',
    stats.versions+' 个版本，'+stats.files+' 个附件，累计下载 '+stats.downloads+' 次。',
    '发布文件 '+stats.primary+' 次，校验与签名 '+stats.checks+' 次，来源与清单 '+stats.manifests+' 次。'];
  if(report.preKnown&&stats.preVersions)lines.push('其中预发布版本 '+stats.preVersions+' 个，附件下载 '+stats.preDownloads+' 次。');
  if(was){
    lines.push('对比 '+from+'，附件累计下载由 '+was.downloads+' 变为 '+stats.downloads+'，下载净变化 '+signed(net)+' 次。');
    lines.push('出现的附件计入 '+split.incoming+' 次，消失的附件原有 '+split.outgoing+' 次，与起点匹配的计数净变化 '+signed(split.counters)+' 次。');
    if(split.replaced)lines.push('同名换包 '+split.replaced+' 项，旧计数和新计数分开列出。');
    if(split.renamed)lines.push('按 ID 识别改名或移版 '+split.renamed+' 项。');
    if(split.drops)lines.push('有 '+split.drops+' 项计数回落，请核对两次记录。');
    if(report.legacy)lines.push('旧记录缺少 ID，仅按版本标签和文件名匹配，无法确认同名文件是否换包。');
  }
  for(const r of report.repos)lines.push(owner+'/'+r.slug+'  '+r.stats.downloads+' 次，其中发布文件 '+r.stats.primary+' 次'+
    (r.was?'，下载净变化 '+signed(r.stats.downloads-r.was.downloads)+' 次':''));
  lines.push('按文件名估算分类。下载可能包含重试和自动请求，无法推算人数。未统计网站直链、自动生成的源码包或 Git 克隆。');
  return lines.join('\n')+'\n';
}

async function run() {
  const str={type:'string'}, flag={type:'boolean'};
  let args;
  try{args=parseArgs({options:{help:flag,sample:flag,repo:{...str,multiple:true},before:str,after:str,format:str,out:str}}).values;}
  catch{throw Error(help);}
  if(args.help){console.log(help);return;}
  const format=args.format??'text';
  const ext={text:'.txt',summary:'.csv',details:'.csv',json:'.json',snapshot:'.json',html:'.html'};
  if(Number(Boolean(args.repo))+Number(Boolean(args.sample))+Number(args.after!==undefined)!==1||
    (args.sample&&args.before!==undefined)||[args.before,args.after,args.out].some(x=>x!==undefined&&!x.trim())||
    !Object.hasOwn(ext,format)||(args.out&&!args.out.toLowerCase().endsWith(ext[format])))throw Error(help);
  const sampleFile=name=>new URL('../assets/'+name+'.json',import.meta.url);
  const before=args.sample?await loadRecord(sampleFile('before')):args.before?await loadRecord(args.before):null;
  if(args.repo&&before){
    const selection=scope(args.repo);
    if(selection.owner!==before.owner||selection.slugs.join('/')!==before.repos.map(r=>r.slug).join('/'))
      throw Error('查询范围与旧记录不同，请核对账号和仓库。');
  }
  const after=args.sample?await loadRecord(sampleFile('after')):args.repo?await publicRecord(args.repo):await loadRecord(args.after);
  const report=reportFor(after,before);
  const result=await ({
    text:()=>describe(report,args.sample),
    html:()=>dashboard(args.sample?{}:{after,before}),
    summary:()=>summaryTable(report),
    details:()=>detailTable(report),
    json:()=>JSON.stringify({sample:Boolean(args.sample),...report,repos:report.repos.map(({slug,stats,was})=>({slug,stats,was}))},null,2)+'\n',
    snapshot:()=>encodeRecord(after)
  })[format]();
  if(!args.out){process.stdout.write(result);return;}
  await writeFile(args.out,result,{flag:'wx',mode:0o600});
  console.log((args.sample?'示例 · ':'')+'已保存 '+format+' 文件，统计时间 '+after.sampledAt+'，附件累计下载 '+report.stats.downloads+' 次。');
}
run().catch(e=>{
  const message=e.code==='EEXIST'?'输出已存在，请换一个新文件名。':
    e.code?'无法读写指定文件，请检查路径和权限。':e.message;
  console.error(message);process.exitCode=2;
});
