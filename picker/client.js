const byId=id=>document.getElementById(id);
const el=(tag,value,cls)=>{
  const node=document.createElement(tag);
  if(value!==undefined)node.textContent=value;
  if(cls)node.className=cls;
  return node;
};
const copyPairs=Array.from(document.querySelectorAll('[data-en]'),node=>[node,node.textContent,node.dataset.en]);
const icons={
  bars:'M4 4v16h16M8 16v-4m5 4V6m5 10V9',
  open:'M3 18V5h6l2 3h9v3M3 19l4-8h15l-4 8z',
  send:'M3 7h17l-4-4m4 4-4 4m5 6H4l4-4m-4 4 4 4',
  grid:'M3 4h18v16H3zm0 5h18M3 14h18M9 9v11',
  page:'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6M9 16h4',
  card:'M4 4h16v16H4zm4 5h1m3 0h4M8 14h1m3 0h4',
  check:'M3 5l2 2 4-4m3 3h9M3 12l2 2 4-4m3 3h9M3 19l2 2 4-4m3 3h9'
};
const symbol=key=>{
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  path.setAttribute('d',icons[key]);
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  svg.append(path);
  return svg;
};

let state=fromLink(bundle,location.hash);
const local=(zh,en)=>state.language==='zh'?zh:en;
const all=bundle.cards.map(card=>card.id);
const demoOf=(card)=>local(card.demo,card.demoEn||card.demo);
const boxes=new Map();
let lastCopy=0;
function buildList(){
  const controls=bundle.presets.map(preset=>{
    const button=el('button',local(...preset.label));
    button.type='button';
    button.onclick=()=>choose(preset.ids);
    return button;
  });
  byId('presets').replaceChildren(...controls);
  byId('presets').setAttribute('aria-label',local('常用组合','Presets'));
  const rows=bundle.cards.map(card=>{
    const label=local(...card.label);
    const row=el('div',undefined,'item');
    const field=el('label');
    const box=el('input');
    box.type='checkbox';
    box.name=card.id;
    box.setAttribute('aria-label',label+' · '+card.id);
    box.onchange=()=>choose(all.filter(name=>boxes.get(name).checked));
    boxes.set(card.id,box);
    const badge=el('span',undefined,'badge '+card.icon);
    badge.append(symbol(card.icon));
    const copy=el('span',undefined,'details');
    const heading=el('strong',label);
    heading.append(el('code',card.id));
    copy.append(heading,el('span',local(...card.detail)));
    field.append(box,badge,copy);
    const demo=el('a',local('试用 ↗','Try ↗'));
    demo.setAttribute('aria-label',local('试用','Try')+' '+card.id);
    demo.target='_blank';
    demo.rel='noopener noreferrer';
    demo.href=demoOf(card);
    row.append(field,demo);
    return row;
  });
  byId('cards').replaceChildren(...rows);
}
function updatePrompt(){
  const selected=bundle.cards.find(c=>c.id===byId('example').value);
  byId('prompt').textContent=selected?local('请使用 '+selected.id+'。','Use '+selected.id+'. ')+local(...selected.example):'';
}
function updateView(){
  clearCopy();
  byId('zipStatus').textContent=state.invalid?local('链接里的组合无法识别，请重新选择。','Unknown selection. Pick the skills you want.'):'';
  const {names}=state;
  const n=names.length;
  const active=bundle.cards.filter(c=>names.includes(c.id));
  for(const [index,button] of Array.from(byId('presets').children).entries()){
    const preset=bundle.presets[index].ids;
    button.setAttribute('aria-pressed',String(n===preset.length&&preset.every(name=>names.includes(name))));
  }
  for(const [name,input] of boxes){
    input.checked=names.includes(name);
    input.closest('.item').classList.toggle('picked',input.checked);
  }
  byId('toggle').textContent=n===all.length?local('全部清空','Clear all'):local('全部选择','Select all');
  byId('download').disabled=byId('quick').disabled=byId('share').disabled=!n;
  byId('starter').hidden=!n;
  const summary=n?selectionInfo(bundle,names):null;
  const kb=summary?(summary.size/1024).toFixed(1):0;
  const amount=local(n+' 个 Skill',n+' skill'+(n===1?'':'s'));
  byId('summary').textContent=summary?amount+' · '+local(summary.count+' 个文件',summary.count+' files')+' · '+kb+' KiB':
    local('还没有选中工具。先勾选需要的项目。','Select at least one skill to build a ZIP.');
  byId('jump').textContent=local('已选 '+n+' 项 ↓',n+' selected ↓');
  byId('chosen').replaceChildren(...active.map(card=>{
    const item=el('div');
    const remove=el('button','×');
    remove.type='button';
    remove.setAttribute('aria-label',local('移除 ','Remove ')+card.id);
    remove.onclick=()=>{
      const position=active.indexOf(card);
      choose(names.filter(k=>k!==card.id));
      const after=byId('chosen').querySelectorAll('button');
      (after[position]||after[position-1]||boxes.get(card.id)).focus();
    };
    item.append(el('code',card.id),el('span','v'+card.version),remove);
    return item;
  }));
  const previous=byId('example').value;
  byId('example').replaceChildren(...active.map(card=>{
    const opt=el('option',local(...card.label)+' · '+card.id);
    opt.value=card.id;
    return opt;
  }));
  if(names.includes(previous))byId('example').value=previous;
  updatePrompt();
  updateQuickBar();
}

function syncLink(){
  const hash=toHash(bundle,state.language,state.names);
  try{history.replaceState(null,'',hash);}
  catch{ /* A local viewer can forbid History API writes. Copy still works. */ }
}
function choose(names){
  state.names=orderedNames(bundle.cards,names);
  state.invalid=false;
  updateView();
  syncLink();
}
function show(){
  document.documentElement.lang=local('zh-CN','en');
  document.title=local('按需打包 Skill','Pick project skills')+' · DeskRelay';
  for(const [node,zh,en] of copyPairs)node.textContent=local(zh,en);
  byId('language').textContent=local('English','简体中文');
  byId('language').lang=local('en','zh-CN');
  byId('manual').setAttribute('aria-label',local('手动复制','Copy manually'));
  byId('plugins').href='https://github.com/cjy-cwj/deskrelay-skills/blob/main/kit/'+local('README.md','README.en.md');
  byId('offline').hidden=location.protocol==='file:';
  buildList();
  updateView();
  byId('workspace').hidden=byId('mobile').hidden=false;
  updateQuickBar();
}

// Once the main download is in view, leave the instructions unobstructed.
function updateQuickBar(){
  const mobile=byId('mobile');
  const hide=byId('download').getBoundingClientRect().top<window.innerHeight-60;
  if(mobile.hidden!==hide)mobile.hidden=hide;
}
window.addEventListener('scroll',updateQuickBar,{passive:true});
window.addEventListener('resize',updateQuickBar);

function clearCopy(){
  lastCopy++;
  byId('copy').disabled=false;
  byId('copy').textContent=local('复制提示词','Copy prompt');
  byId('share').disabled=!state.names.length;
  byId('share').textContent=local('复制组合链接','Copy selection link');
  byId('copyStatus').textContent='';
  byId('manual').hidden=true;
  byId('manual').value='';
}
async function copy(value,control){
  clearCopy();
  const token=lastCopy;
  try{
    await navigator.clipboard.writeText(value);
    if(token!==lastCopy)return;
    const prior=control.textContent;
    control.disabled=true;
    control.textContent=local('已复制','Copied');
    setTimeout(()=>{
      if(token!==lastCopy)return;
      control.textContent=prior;
      control.disabled=control.id==='share'&&!state.names.length;
    },1500);
  }catch{
    if(token!==lastCopy)return;
    const area=byId('manual');
    byId('copyStatus').textContent=local('请手动复制下方文字。','Copy the text below.');
    area.hidden=false;
    area.value=value;
    area.focus();
    area.select();
  }
}
function download(){
  if(!state.names.length)return;
  const status=byId('zipStatus');
  try{
    const bytes=selectedZip(bundle,state.names);
    const blob=new Blob([bytes],{type:'application/zip'});
    const url=URL.createObjectURL(blob);
    const link=el('a');
    link.href=url;
    link.download='DeskRelay-'+state.names.join('_')+'.zip';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),45000);
    status.textContent=local('已请求下载。解压后打开 README.md。','Download requested. Extract and open README.md.');
  }catch{
    status.textContent=local('未能生成 ZIP，请重新打开页面或用 GitHub 的单件包。','Could not build the ZIP. Reopen the page or use individual packages on GitHub.');
  }
  status.scrollIntoView({block:'nearest'});
}
byId('toggle').onclick=()=>choose(state.names.length===all.length?[]:all);
byId('language').onclick=()=>{state.language=local('en','zh');show();if(!state.invalid)syncLink();};
byId('example').onchange=()=>{clearCopy();updatePrompt();};
byId('copy').onclick=e=>copy(byId('prompt').textContent,e.currentTarget);
byId('share').onclick=e=>copy(document.querySelector('link[rel=canonical]').href+
  toHash(bundle,state.language,state.names),e.currentTarget);
byId('download').onclick=byId('quick').onclick=download;
byId('jump').onclick=()=>{
  byId('heading').focus({preventScroll:true});
  byId('heading').scrollIntoView({block:'start'});
};
window.addEventListener('hashchange',()=>{state=fromLink(bundle,location.hash);show();});
show();
