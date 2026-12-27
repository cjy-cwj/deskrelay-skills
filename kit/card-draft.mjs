// Validate the whole import before touching any form controls.
export function validateDraft(raw,layout) {
  if(typeof raw!=='string' || new TextEncoder().encode(raw).length>1048576) throw Error('作答文件最多 1 MiB。');
  let values;
  try {values=JSON.parse(raw.replace(/^\ufeff/u,''));}
  catch {throw Error('请选择之前导出的 JSON 作答。');}
  if(!Array.isArray(values)||values.length!==layout.length) throw Error('作答数量和试卷不一致。');
  return values.map((entry,i)=>{
    if(entry===null)return '';
    const fail=()=>{throw Error('第 '+(i+1)+' 个作答不符合题目格式。');};
    if(typeof entry!=='string'||entry.length>260||!entry.isWellFormed()||/[\u0000-\u001f]/u.test(entry))fail();
    const value=entry.normalize('NFC').trim();
    if(value.length>260)fail();
    if(!value || layout[i].mode==='text')return value;
    const keys=value.toUpperCase();
    if(!/^[A-H]{1,8}$/u.test(keys) || (layout[i].mode==='single'&&keys.length!==1) ||
      new Set(keys).size!==keys.length || [...keys].some(l=>l.charCodeAt(0)-65>=layout[i].count))fail();
    return [...keys].sort().join('');
  });
}
