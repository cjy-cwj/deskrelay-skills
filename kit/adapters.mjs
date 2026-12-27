export const kitVersion = '0.3.0';
export const kitName = 'DeskRelay-Kit-'+kitVersion+'.zip';
export const base = 'plugins/deskrelay-kit/';
export function adapters() {
  const website='https://cjy-cwj.github.io/deskrelay-skills/kit/';
  const repository='https://github.com/cjy-cwj/deskrelay-skills';
  const displayName='DeskRelay Kit';
  const description='Six local skills for handoff notes, CSV comparison, offline pages, ZIP filename checks and study with transcripts, worksheets and answer cards.';
  const info={name:'deskrelay-kit',version:kitVersion,description,license:'MIT',
    homepage:website,repository,keywords:['csv','zip','markdown','study','offline']};
  const prompts=['按报名编号对比两次 CSV 导出，生成差异报告。','检查压缩包内的文件名能否在 Windows 上共存。','用这份字幕和我选的词出自测卷，给我一张不含答案的离线答题卡。'];
  const file=value=>JSON.stringify(value,null,2)+'\n';
  return new Map([
    ['.agents/plugins/marketplace.json',file({
      name:'deskrelay-kits',interface:{displayName:'DeskRelay Kits'},plugins:[{
        name:info.name,source:{source:'local',path:'./'+base.slice(0,-1)},
        policy:{installation:'AVAILABLE',authentication:'ON_INSTALL'},category:'Productivity'
      }]
    })],
    [base+'.codex-plugin/plugin.json',file({...info,
      author:{name:'DeskRelay contributors'},skills:'./skills/',
      interface:{displayName,shortDescription:'六个本地技能，处理表格、笔记、ZIP 文件名和练习题',
        longDescription:'整理任务交接，比较两版表格，将 Markdown 排成离线网页，检查文件名冲突，用字幕出题并制作离线答题卡。脚本使用 Node.js 22 或更新版本。',
        developerName:'DeskRelay contributors',category:'Productivity',capabilities:['Read','Write'],
        websiteURL:website,supportURL:repository+'/issues',defaultPrompt:prompts,
        brandColor:'#275A49',logo:'./assets/mark.svg',composerIcon:'./assets/mark.svg'}
    })],
    [base+'.antigravity-plugin/plugin.json',file({
      $schema:'https://antigravity.google/schemas/v1/plugin.json',...info,
      displayName,author:{name:'DeskRelay contributors'},logo:'assets/mark.svg',suggestedPrompts:prompts
    })],
    [base+'package.json',file({
      name:'dsh-deskrelay-kit',version:kitVersion,description,license:'MIT',
      author:'DeskRelay contributors',homepage:website,type:'module',main:'./index.mjs',
      files:['index.mjs','cordis.patch.yml','skills','assets','LICENSE'],
      dsh:{bundle:{patch:'./cordis.patch.yml'}}
    })],
    [base+'cordis.patch.yml','- insert:\n    - id: deskrelay-kit\n      name: dsh-deskrelay-kit\n']
  ]);
}
