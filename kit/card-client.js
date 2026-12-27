const byId=id=>document.getElementById(id);
const code=byId('code').textContent;
const sets=Array.from(document.querySelectorAll('fieldset'));
const inputs=sets.map(field=>Array.from(field.querySelectorAll('input')));
const layout=sets.map((field,i)=>({mode:field.dataset.type,count:inputs[i].length}));
const status=byId('status');
const readAt=i=>layout[i].mode==='text'?inputs[i][0].value.trim():inputs[i].filter(e=>e.checked).map(e=>e.value).join('');
const readAll=()=>sets.map((_,i)=>readAt(i)||null);
let version=0;
let answered=0;
function setAt(i,value) {
  if(layout[i].mode==='text')inputs[i][0].value=value;
  else for(const e of inputs[i])e.checked=value.includes(e.value);
}
function paint(i){
  const present=!!readAt(i),box=sets[i];
  const was=box.classList.contains('filled');
  if(present!==was)answered+=present?1:-1;
  box.classList.toggle('filled',present);
  box.querySelector('.state').textContent=present?'已答':'未答';
}
function update(i){
  ++version;
  status.textContent='';
  if(i===undefined)sets.forEach((_,index)=>paint(index));else paint(i);
  byId('done').textContent=answered;
  byId('progress').value=answered;
  byId('blank').disabled=answered===sets.length;
}
sets.forEach((box,i)=>{
  box.oninput=()=>update(i);
  box.querySelector('.erase').onclick=()=>{
    setAt(i,'');update(i);inputs[i][0].focus();
  };
});
byId('blank').onclick=()=>{
  const at=sets.findIndex((_,i)=>!readAt(i));
  if(at<0)return;
  sets[at].scrollIntoView({block:'center'});
  inputs[at][0].focus({preventScroll:true});
};
byId('save').onclick=()=>{
  try {
    const values=validateDraft(JSON.stringify(readAll()),layout).map(v=>v||null);
    const json=JSON.stringify(values)+'\n';
    if(new TextEncoder().encode(json).length>1048576)throw Error('作答较长，请精简后导出。');
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([json],{type:'application/json'}));
    // A new, non-persistent suffix reduces collisions when collecting
    // multiple anonymous files in one directory. Never store it with a user.
    const suffix=Array.from(crypto.getRandomValues(new Uint8Array(6)),v=>v.toString(16).padStart(2,'0')).join('');
    a.download='responses-'+code+'-'+suffix+'.json';
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    status.textContent='已请求下载 '+a.download+'。'+(values.some(v=>!v)?'未答位置保留为空。':'已全部填写。');
  }catch(e){status.textContent=e.message;}
};
byId('load').onclick=()=>byId('file').click();
byId('file').onchange=async()=>{
  const f=byId('file').files[0];
  byId('file').value='';
  if(!f)return;
  const at=++version;
  try{
    if(!matchPaper(f.name,code))throw Error('请选择文件名以 responses-'+code+' 开头的 JSON 作答。');
    if(!f.size||f.size>1048576)throw Error('作答文件应为非空的 JSON，最多 1 MiB。');
    const raw=new TextDecoder('utf8',{fatal:true}).decode(await f.arrayBuffer());
    if(at!==version)return;
    const values=validateDraft(raw,layout);
    if(answered && !window.confirm('载入后会替换本页作答，确定继续吗？'))return;
    values.forEach((v,i)=>setAt(i,v));
    update();
    status.textContent='已载入 '+answered+' 道作答。';
  }catch(e){
    if(at===version)status.textContent=e instanceof TypeError?'请选择 UTF-8 编码的作答文件。':e.message;
  }
};
update();
