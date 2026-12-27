import { sources, snapshotURL } from '../kit/sources.mjs';

// The six DeskRelay Kit inputs plus the separately distributed release tool.
// Each has its own license and can run without any of the other six.
const publicRevision='c18dec125b412ae216c0ebb71c92f0a6eeb6288d';
function extra(name,version,folder,hash,files){
  const archive=name+'-'+version+'.zip';
  return {name,version,hash,archive,
    pinned:'https://raw.githubusercontent.com/cjy-cwj/deskrelay-skills/'+publicRevision+'/'+folder+'/'+archive,
    files:['SKILL.md','agents/openai.yaml','LICENSE',...files].map(f=>name+'/'+f)};
}
export const inputs=[
  ...sources.map(spec=>({...spec,pinned:snapshotURL(spec)})),
  extra('relay-worksheet','0.3.0','kit','feeb19324b9ebda3c5ebd3bcc1c9b91abfe901b4f99cd9d43b06e0fcbe3c00cb',
    ['scripts/engine.mjs','scripts/grade.mjs','assets/math.txt','assets/answers.json','assets/questions.csv','assets/intro.vtt']),
  extra('relay-releases','0.1.0','downloads','cf16d54933c4172e31a1baa28a9b61b8d467f4989c5b3cf4406bc86427ff4634',
    ['scripts/run.mjs','scripts/record.mjs','scripts/compare.mjs','scripts/github.mjs','scripts/view.mjs',
      'assets/before.json','assets/after.json','assets/page.html','assets/client.js','assets/style.css'])
];

const home='https://cjy-cwj.github.io/';
export const cards=[
  {
    id:'relay-releases',icon:'bars',
    label:['看下载量变化','Track downloads'],
    detail:['分清旧附件新增下载、换包和新发布。','Separate gains on existing files from replacements and new releases.'],
    example:['用自带的 before.json 和 after.json 比较下载量。列出原附件增长、换包和新增附件，别访问网络。',
      'Compare the bundled before.json and after.json offline. Separate existing gains, replacements and new files.'],
    demo:home+'deskrelay-skills/downloads/'
  },
  {
    id:'treeferry',icon:'open',
    label:['检查 ZIP 文件名','Check ZIP names'],
    detail:['解压前找出重名、保留名和路径冲突。','Spot reserved names and path collisions before extraction.'],
    example:['检查自带的 after.txt，以 before.txt 为旧版，用 --align-roots 对齐两个顶层目录。只列新增的命名问题，不修改文件。',
      'Compare the bundled after.txt against before.txt with --align-roots. Report only new naming issues and leave the files unchanged.'],
    demo:home+'treeferry/zh/practice/',demoEn:home+'treeferry/practice/'
  },
  {
    id:'relay-handoff',icon:'send',
    label:['交接长任务','Hand off a task'],
    detail:['把决定、证据和下一步留给下一段对话。','Pass decisions, evidence and next steps to the next session.'],
    example:['用自带的 example.json 整理一份交接单，把已完成和待确认的事项分开。',
      'Turn the bundled example.json into a handoff. Separate completed work from open questions.'],
    demo:home+'deskrelay-skills/#handoff'
  },
  {
    id:'relay-diff',icon:'grid',
    label:['对比两份表格','Compare tables'],
    detail:['按编号匹配 CSV 或 TSV，保留新增、删除和改动。','Compare CSV or TSV rows by key, even after reordering.'],
    example:['检查自带的 before.csv 和 after.csv，以第一列为编号，分别列出新增、删除和改动的行。',
      'Compare the bundled before.csv and after.csv by their first column. List added, removed and edited rows.'],
    demo:home+'deskrelay-skills/#diff'
  },
  {
    id:'relay-page',icon:'page',
    label:['排版 Markdown','Format Markdown'],
    detail:['生成可打印的离线 HTML 文档。','Create a printable, offline HTML document.'],
    example:['把自带的 example.md 排成可打印的离线网页，保留各级标题。',
      'Format the bundled example.md as printable offline HTML and keep its heading levels.'],
    demo:home+'deskrelay-skills/#page'
  },
  {
    id:'relay-worksheet',icon:'card',
    label:['从字幕出卷','Make a worksheet'],
    detail:['做离线答题卡，逐份批改或按题汇总。','Create offline answer cards and summarize responses by question.'],
    example:['用自带的 intro.vtt 和原词“磁盘”“大小写”“Setup.md”做三道填空题，分开保存答题卡和含答案的题库。',
      'Use the bundled intro.vtt and the terms 磁盘, 大小写 and Setup.md to make three cloze questions. Keep the answer card separate from the bank.'],
    demo:home+'deskrelay-skills/kit/#captions'
  },
  {
    id:'studyloop',icon:'check',
    label:['批改自测题','Review a quiz'],
    detail:['核对作答，分开整理错题与未答题。','Check practice answers and separate mistakes from blanks.'],
    example:['用自带的 math.txt 和 answers.json 批改自测题，把答错和未作答的题分开。',
      'Grade the bundled math.txt with answers.json. List wrong and unanswered questions separately.'],
    demo:home+'studyloop/'
  }
];
export const presets=[
  {id:'release',label:['开源维护','Open source'],ids:['relay-releases','treeferry','relay-handoff']},
  {id:'desk',label:['日常办公','Office'],ids:['relay-handoff','relay-diff','relay-page']},
  {id:'study',label:['学习复习','Study'],ids:['relay-worksheet','studyloop']}
];

// The optional CLI examples run from the extracted deskrelay-selection folder.
// They only need files that ship in the corresponding single-skill package.
export const samples={
  'relay-releases':[
    'node skills/relay-releases/scripts/run.mjs --after skills/relay-releases/assets/after.json --before skills/relay-releases/assets/before.json',
    '示例的下载总数从 99 变成 135。与起点匹配的附件净增 17 次，另有 1 项同名换包。',
    'The sample total changes from 99 to 135. Matched assets gain 17 downloads and one name is reused for a replacement.'
  ],
  treeferry:[
    'node skills/treeferry/scripts/treeferry.mjs --list skills/treeferry/assets/after.txt --base-list skills/treeferry/assets/before.txt --align-roots --lang zh --fail-on never',
    '报告一项新增的 CASE_CLASH，涉及 Guide.md 和 guide.md。演示命令会显示问题并正常退出。',
    'Expect one new CASE_CLASH for Guide.md and guide.md. The demo prints the issue and exits successfully.'
  ],
  'relay-handoff':[
    'node skills/relay-handoff/scripts/run.mjs --input skills/relay-handoff/assets/example.json --lang zh --out handoff-demo.md',
    '打开 handoff-demo.md，查看读书会签到名单的整理进度和待办事项。',
    'Open handoff-demo.md to review progress and remaining tasks for a reading group check-in list.'
  ],
  'relay-diff':[
    'node skills/relay-diff/scripts/run.mjs --before skills/relay-diff/assets/before.csv --after skills/relay-diff/assets/after.csv --key 报名编号 --lang zh --out diff-demo.html',
    '打开 diff-demo.html。编号 0012 改了场次，0013 被删除，0014 是新增记录。',
    'Open diff-demo.html. Entry 0012 changes sessions, 0013 disappears and 0014 is new.'
  ],
  'relay-page':[
    'node skills/relay-page/scripts/run.mjs --input skills/relay-page/assets/example.md --theme paper --lang zh --out page-demo.html',
    '打开 page-demo.html，在读书会手册的目录里点「时间安排」查看表格。',
    'Open page-demo.html. Select 时间安排 in the reading group handbook to see its schedule.'
  ],
  'relay-worksheet':[
    'node skills/relay-worksheet/scripts/grade.mjs --captions skills/relay-worksheet/assets/intro.vtt --term 磁盘 --term 大小写 --term Setup.md --out worksheet-demo.zip',
    '解压 worksheet-demo.zip。练习用 answer-card.html，含答案的其余文件留给自己。',
    'Extract worksheet-demo.zip. Use answer-card.html for practice and keep the answer material private.'
  ],
  studyloop:[
    'node skills/studyloop/scripts/studyloop.mjs skills/studyloop/assets/math.txt --answers skills/studyloop/assets/answers.json --format json',
    '在 summary 中查看 5 道题的结果。3 道正确、1 道错误、1 道未答。',
    'In summary, five questions produce three correct answers, one incorrect answer and one blank.'
  ]
};
