# DeskRelay Kit 0.2.0

[English guide](README.en.md)

[试答三题](https://cjy-cwj.github.io/deskrelay-skills/kit/Practice.html) · [出卷和批改](https://cjy-cwj.github.io/deskrelay-skills/kit/#captions) · [下载六件套](https://cjy-cwj.github.io/deskrelay-skills/kit/DeskRelay-Kit-0.2.0.zip) · [单独下载答题卡 Skill](https://cjy-cwj.github.io/deskrelay-skills/kit/relay-worksheet-0.2.0.zip) · [校验值](https://cjy-cwj.github.io/deskrelay-skills/kit/SHA256SUMS.txt)

用一份题库或一小段字幕做离线练习。答题人只需要浏览器，出题人可以批改交回的 JSON，分别导出错题和未答题。网页在本机处理文件，无需账号或 API 密钥。插件合集另含六个可独立安装的 Skill。

## 先试一次出卷和收卷

1. 解压后打开 `Practice.html`。答两题，留一题空白，点「导出作答」。保留下载文件的原名。中途离开也可以用「载入作答」继续，页面不会自动保存。
2. 打开同一目录里的 `Review.html`，选「字幕出卷」。默认的三道示例题与上一步相同。点「下一题预览」核对内容，然后点「载入作答并批改」，选刚才的 JSON。
3. 结果中有一道未答题。点 `skipped.json` 单独下载，或者下载完整 ZIP 自己留存。点「重练错题和未答题」可以当场再练。

只想自测算式时，直接打开 [Review.html](https://cjy-cwj.github.io/deskrelay-skills/kit/Review.html)。「批改练习」默认载入五道算式和示例作答，答对 3 题、答错 1 题、未答 1 题。

## 换成自己的题

- **题库出卷**　导入 UTF-8 编码的 CSV、TSV、JSON 或每行一道算式的 TXT。文字题需要参考答案，纯算式可自动求解。
- **字幕出卷**　导入 SRT 或 WebVTT，选 2 至 8 个原词，每行一个，保留大小写。每个词需要能对应一句不同的字幕。生成后逐题检查填空的位置和上下文。
- **收回作答**　页面还开着时，用「载入作答并批改」逐一批改，每次先保存报告。重新打开页面时，在「题库出卷」中载入原包里的 `questions.json`，点「生成试卷」，再载入作答。

导出的文件名形如 `responses-76EACCDF-b7a813c0da42.json`。前八位是题干、题型和有序选项的 CRC32，后面是每次导出的随机后缀，便于减少重名。编号只帮助发现拿错卷子或题目顺序变化，不能证明提交者身份，也不会反映只改了参考答案的情况。请保留出卷时的配套题库。普通作答没有编号，需要自行核对顺序。

展开「重练错题和未答题」，按原题号重新作答，点「核对」或按回车。也可以展开解法，查看上次作答、参考答案和步骤。重练进度只留在当前页面，修改题库、重新生成或关闭页面后会清空。下载的报告始终对应最初提交的这组作答。

| 文件 | 用途 |
| --- | --- |
| answer-card.html | 发给答题人。支持单选、多选和填写，导出 JSON，未答题保留为 `null`。 |
| worksheet.html | 可打印的空白练习卷，适合纸笔作答。 |
| questions.json | 出卷时的配套题库，含解题所需信息。自己保留。 |
| answers.html | 只出卷时给出参考答案和解法。 |
| report.html | 个人作答、参考答案、批改结果和解题步骤。 |
| mistakes.json | 有错题时生成，导入 [StudyLoop](https://cjy-cwj.github.io/studyloop/#practice) 重练。 |
| skipped.json | 有未答题时生成，同样可以导入。 |
| review.md | 题数、待复习题号与下一步。 |

**只分享答题卡或空白练习卷。** 两个页面都不嵌入参考答案字段、解析、个人作答或评分。发送前仍要检查题干和选项本身有没有提示或个人信息。完整 ZIP 留给出题人，里面有答案，批改后还包含个人作答。工具不会向课程网站提交成绩。

## 项目里安装六个 Skill

选一种方式即可。如果已经安装旧的 DeskRelay、TreeFerry 或 StudyLoop，先看已有名称，只添加缺少的项目，避免重复加载同一个 Skill。

打开解压目录 `deskrelay-kit/plugins/deskrelay-kit/skills/`，把需要的子文件夹放在目标项目的 `.agents/skills/` 里。保留每个文件夹里的 `SKILL.md`、`assets` 和 `scripts`。脚本需要 Node.js 22 或更新版本。

| Skill | 可以这样试 |
| --- | --- |
| [relay-worksheet](https://github.com/cjy-cwj/deskrelay-skills/tree/main/kit/relay-worksheet) | 用这段字幕里的三个词出题，给我离线答题卡和配套题库。 |
| [studyloop](https://github.com/cjy-cwj/studyloop) | 按自测的参考答案批改这张答题纸，错题单独导出。 |
| [treeferry](https://github.com/cjy-cwj/treeferry) | 检查 ZIP 中哪些文件名解压到 Windows 后可能冲突。 |
| [relay-diff](https://github.com/cjy-cwj/deskrelay-skills/tree/main/plugins/deskrelay/skills/relay-diff) | 按报名编号对比两版表格，标出场次变化。 |
| [relay-handoff](https://github.com/cjy-cwj/deskrelay-skills/tree/main/plugins/deskrelay/skills/relay-handoff) | 总结这段对话的决定、证据和下一步，做一份交接单。 |
| [relay-page](https://github.com/cjy-cwj/deskrelay-skills/tree/main/plugins/deskrelay/skills/relay-page) | 把这份 Markdown 手册排成可打印的离线网页。 |

## 整套插件安装

下列命令从解压后的 `deskrelay-kit` 目录执行。选择自己使用的平台，保留解压目录。插件由项目维护者发布，未上架官方商店。助手的模型、联网设置和计费取决于客户端。不要把私人材料发给未获授权的模型服务。

### Codex CLI

```sh
codex plugin marketplace add .
codex plugin add deskrelay-kit@deskrelay-kits
codex plugin list --marketplace deskrelay-kits
```

在新会话中打开 `/skills`。使用插件时可以试 `$deskrelay-kit:relay-worksheet 用自带的字幕示例做三道填空题，分别给我答题卡和配套题库。`

### DeepSeek Harness

使用能识别技能的配置名替换 `web`。安装本地组合包需要 dsh 命令，部分环境还需要创建本地链接的权限。没有可用命令时使用项目目录方式。

```sh
dsh plugin --profile web add ./plugins/deskrelay-kit --offline --ignore-scripts
```

### Antigravity CLI

```sh
agy plugin validate ./plugins/deskrelay-kit --strict
agy plugin install ./plugins/deskrelay-kit
```

## 在解压目录中用命令行出卷

```sh
node grade.mjs --sample --out example.zip
node grade.mjs --captions plugins/deskrelay-kit/skills/relay-worksheet/assets/intro.vtt --term "磁盘" --term "大小写" --term "Setup.md" --out lesson.zip
```

自己的材料和输出路径可以按需替换。解压 `lesson.zip`，把 `answer-card.html` 发给答题人。收回作答后，替换下例中的文件名，用出卷时保存的 `questions.json` 批改。

```sh
node grade.mjs --bank questions.json --answers responses-76EACCDF-b7a813c0da42.json --out my-review.zip
node grade.mjs --bank questions.csv --card-only --out practice.html
node grade.mjs --bank questions.csv --answers answers.json --out review.zip
node grade.mjs --bank questions.csv --out worksheet.zip
```

输出文件已存在时，命令会停下并保留原文件。作答可用 JSON 数组，也可每行一个作答，未答题保留空行。参考[输入说明](https://github.com/cjy-cwj/studyloop/blob/v0.2.0/docs/banks.md)。每个输入与生成的配套题库最多 1 MiB，每组最多 600 题，字幕最多 5,000 句。排版超过 50 万个字符时请分组导出。

## 从源码构建

在 DeskRelay 仓库根目录运行 `node kit/build.mjs --download`，或用 `node kit/build.mjs --from 下载目录` 指向已保存的五个独立 ZIP。输入名称和 SHA-256 见 [sources.mjs](https://github.com/cjy-cwj/deskrelay-skills/blob/main/kit/sources.mjs)。构建只接受清单中的版本。如果在线包已升级，请使用对应的历史发行附件。

本版从 DeskRelay 0.1.2、TreeFerry 0.4.0 和 StudyLoop 0.2.0 的五个独立包构建，再生成第六个 Skill `relay-worksheet`。各组件保留 MIT 许可。正式分发文件位于 `dist/kit/`。`sources.json` 记录各个输入的固定版本地址和校验值。
