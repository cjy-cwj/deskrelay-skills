// Counters observed at two adjacent checks. An unobserved file has no
// prior counter. A replacement contributes the full new and old values
// separately. A rename can change whether a file is considered a tool.
const flowKeys=['appeared','fromZero','continued','decreased','gone','intoTools','outOfTools'];
const flowNet=f=>f.appeared-f.gone+f.fromZero+f.continued-f.decreased+f.intoTools-f.outOfTools;
export function contributions(row,toolsOnly=false){
  const a=row.before,b=row.after;
  const old=a&&(!toolsOnly||a.type==='file');
  const now=b&&(!toolsOnly||b.type==='file');
  const result=[];
  const add=(key,before,after)=>{
    const delta=(after?.n??0)-(before?.n??0);
    result.push({key,delta,slug:row.slug,event:row.event,basis:row.basis,before,after});
  };
  if(!a||!b||row.event==='replaced'){
    if(old)add('gone',a,null);
    if(now)add('appeared',null,b);
  }else if(old&&now){
    if(b.n<a.n)add('decreased',a,b);
    else if(b.n>a.n)add(a.n===0?'fromZero':'continued',a,b);
    else if(row.event==='moved')add('renamed',a,b);
  }else if(old)add('outOfTools',a,null);
  else if(now)add('intoTools',null,b);
  return result;
}

export function intervalFlow(report,toolsOnly=false){
  const counts=Object.fromEntries(flowKeys.map(k=>[k,0]));
  for(const row of report.rows){
    for(const {key,delta} of contributions(row,toolsOnly)){
      if(key!=='renamed')counts[key]+=Math.abs(delta);
    }
  }
  const field=toolsOnly?'primary':'downloads';
  const exact=Object.fromEntries(flowKeys.map(k=>[k,BigInt(counts[k])]));
  if(flowNet(exact)!==BigInt(report.stats[field]-report.was[field]))
    throw Error('分段统计与附件计数不一致。');
  return counts;
}
// Cumulative increases and decreases can each exceed a safe Number even
// when every individual GitHub observation fits in one. Keep them exact.
export function counterFlow(rows,selected,include=true){
  const start=rows.findIndex(r=>r.at===selected);
  if(start<0||start===rows.length-1)throw Error('需要早于当前记录的对比起点。');
  const sums=Object.fromEntries(flowKeys.map(k=>[k,0n]));
  const key=include?'all':'tools';
  let approximate=0;
  for(let i=start+1;i<rows.length;i++){
    const row=rows[i];
    if(!row.id||!rows[i-1].id)approximate++;
    for(const k of flowKeys)sums[k]+=BigInt(row.flow[key][k]);
  }
  const net=rows.at(-1)[key]-rows[start][key];
  if(flowNet(sums)!==BigInt(net))throw Error('分段下载和总变化不一致。');
  return {...sums,net,steps:rows.length-1-start,approximate,start};
}
