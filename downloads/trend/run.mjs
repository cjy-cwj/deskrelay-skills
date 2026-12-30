// Local snapshots and record bundles only. The relay-releases CLI collects public snapshots.
import {lstat,open} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {prepare,readSeries,seriesFor,rangeFor,segmentTable,changesTable,maxRecords} from './model.mjs';
import {examples} from './samples.mjs';

const usage=[
  'node downloads/trend/run.mjs --sample',
  'node downloads/trend/run.mjs history.zip [new.json ...]',
  'node downloads/trend/run.mjs [--tools] [--repo slug] old.json middle.json new.json',
  'node downloads/trend/run.mjs --format intervals old.json new.json',
  'node downloads/trend/run.mjs --format changes [--step 1] old.json new.json',
  'Read 2–60 snapshots as JSON or one DeskRelay ZIP with optional JSON. No network or file writes.',
  '按时间排序。--step 从 1 开始，省略时选最后一段。支持 --lang zh 或 --lang en。'
].join('\n');
const messages={
  quantity:'Select 2–60 snapshots. / 一次选择 2 至 60 份记录。',
  archive:'Use an intact DeskRelay ZIP or extract the JSON files first. / 请选择完整的 DeskRelay 记录包，其他 ZIP 请先解压后选择 JSON。',
  multiple:'Choose one ZIP and optional JSON files. / 一次最多选一个记录 ZIP，可同时加选 JSON。',
  unreadable:'Check each local file. / 请检查本机记录文件。',
  scope:'Use the same owner and repositories. / 每份记录的账号和仓库需一致。',
  size:'Each file must be 1 byte to 2 MiB. / 每份记录需非空且不超过 2 MiB。',
  totalSize:'Choose up to 12 MiB. / 文件合计不能超过 12 MiB。',
  entries:'Select at most 80,000 asset entries. / 附件条目合计不能超过 8 万。',
  conflict:'Conflicting snapshots at the same instant. / 同一时刻的记录内容不同。',
  times:'Select at least two different times. / 请提供至少两个时刻的记录。',
  project:'Choose a repository in these files. / 请核对仓库简称。',
  interval:'Check the interval number. / 请核对时段编号。',
  malformed:'Invalid snapshot. / 请选择完整的下载记录 JSON。'
};
async function localSource(path){
  const file=resolve(path);
  if(!/\.(?:json|zip)$/iu.test(file)||/^[\\/]{2}/u.test(file))throw Error('Invalid file');
  const info=await lstat(file);
  if(!info.isFile())throw Error('Expected a regular file');
  return {name:/\.zip$/iu.test(file)?'history.zip':'record.json',size:info.size,async arrayBuffer(){
    const handle=await open(file,'r');
    try{
      const current=await handle.stat();
      if(!current.isFile()||current.size!==info.size||current.dev!==info.dev||current.ino!==info.ino)throw Error('File changed');
      // readSeries validates all declared sizes before opening any input.
      const bytes=new Uint8Array(info.size+1);
      let offset=0;
      while(offset<bytes.length){
        const {bytesRead}=await handle.read(bytes,offset,bytes.length-offset,offset);
        if(!bytesRead)break;
        offset+=bytesRead;
      }
      if(offset!==info.size)throw Error('File changed');
      return bytes.buffer.slice(0,offset);
    }finally{await handle.close();}
  }};
}

export async function run(args){
  const flag={type:'boolean'},value={type:'string'};
  const {values:v,positionals,tokens}=parseArgs({args,tokens:true,allowPositionals:true,options:{
    sample:flag,tools:flag,format:value,repo:value,step:value,lang:value,help:flag
  }});
  if(v.help)return usage+'\n';
  const format=v.format??'text';
  const names=tokens.filter(t=>t.kind==='option').map(o=>o.name);
  if(new Set(names).size!==names.length||!['text','intervals','changes'].includes(format)||
     !['zh','en'].includes(v.lang??'zh')||v.repo===''||
     (v.step!==undefined&&(format!=='changes'||!/^[1-9]\d?$/u.test(v.step)))||
     (v.sample?positionals.length:!positionals.length||positionals.length>maxRecords||
       (positionals.length===1&&!/\.zip$/iu.test(positionals[0]))))throw Error(usage);
  let set;
  if(v.sample)set=prepare(await examples());
  else{
    const inputs=[];
    for(const path of positionals){
      try{inputs.push(await localSource(path));}
      catch{throw Object.assign(new Error('unreadable'),{code:'unreadable',position:inputs.length+1});}
    }
    set=await readSeries(inputs);
  }
  const slug=(v.repo??'').toLowerCase(),include=!v.tools;
  const series=seriesFor(set,slug);
  if(format==='intervals')return segmentTable(set,series,{include,slug});
  if(format==='changes')return changesTable(set,Number(v.step??(series.length-1)),slug,include);
  const f=rangeFor(series,0,include);
  const key=include?'all':'tools';
  const signed=n=>(n>0?'+':'')+n;
  const t=(zh,en)=>v.lang==='en'?en:zh;
  const lines=[
    (v.sample?t('虚构示例','Example')+' · ':'')+set.owner+'/'+(slug||'*')+' · '+(include?t('全部附件','All assets'):t('工具文件','Tools only')),
    series[0].at+' → '+series.at(-1).at+' · '+t(f.steps+' 个时段',f.steps+(f.steps===1?' interval':' intervals')),
    series[0][key]+' → '+series.at(-1)[key]+' · '+t('净变化 ','Net ')+signed(f.net),
    t('新出现时已有 ','Incoming ')+f.appeared+' · '+t('从零增加 ','Gains from zero ')+f.fromZero+
      ' · '+t('已有下载后继续增加 ','Gains from positive counts ')+f.continued,
    t('计数回落 ','Decreases ')+f.decreased+' · '+t('旧附件移出 ','Outgoing ')+f.gone
  ];
  if(f.intoTools||f.outOfTools)lines.push(t('因改名计入 ','Renamed in ')+f.intoTools+' · '+t('因改名移出 ','Renamed out ')+f.outOfTools);
  if(f.approximate)lines.push(t('按版本和名称近似匹配的时段数 ','Intervals with approximate tag/name matching ')+f.approximate);
  if(set.duplicates)lines.push(t('合并的重复记录数 ','Duplicate snapshots merged ')+set.duplicates);
  lines.push(t('可能包含重复或自动请求，无法换算为人数。','Retries or automatic requests may count. Users cannot be inferred.'));
  return lines.join('\n')+'\n';
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  run(process.argv.slice(2)).then(value=>process.stdout.write(value)).catch(error=>{
    const notice=Object.hasOwn(messages,error.code)?messages[error.code]:usage;
    console.error((error.position?'#'+error.position+' · ':'')+notice);
    process.exitCode=2;
  });
}
