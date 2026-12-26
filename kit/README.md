# DeskRelay Kit

[生成复习包](https://cjy-cwj.github.io/deskrelay-skills/kit/) · [下载五件套](https://cjy-cwj.github.io/deskrelay-skills/kit/DeskRelay-Kit-0.1.0.zip) · [离线生成器](https://cjy-cwj.github.io/deskrelay-skills/kit/Review.html) · [校验值](https://cjy-cwj.github.io/deskrelay-skills/kit/SHA256SUMS.txt)

把五个本地 Skill 装到一个项目里。也可以只用复习包生成器，它把题目和作答分别整理成练习卷、批改报告、错题题库和复习交接单。

## 不装插件也能用

解压后打开 `Review.html`。默认五题示例里答对 3 题、答错 1 题、跳过 1 题。点右侧任意文件单独下载，或点「下载复习包 ZIP」。

展开「重练错题和未答题」，按原题号重新作答，点「核对」或按回车。也可以展开解法，查看上次作答、参考答案和步骤。重练进度只留在当前页面，修改题库、重新生成或关闭页面后会清空。下载的报告始终对应最初提交的这组作答。

| 文件 | 用途 |
| --- | --- |
| worksheet.html | 从题干和选项单独生成的可打印空白卷。不会写入参考答案字段、解析、个人作答或评分。请检查题干本身是否透露答案或个人信息。 |
| report.html | 个人作答、参考答案、批改结果和解题步骤。 |
| mistakes.json | 有错题时生成，导入 [StudyLoop](https://cjy-cwj.github.io/studyloop/#practice) 重练。 |
| skipped.json | 有未答题时生成，同样可以导入。 |
| review.md | 题数、待复习题号与下一步。 |

选择「只出卷」时，生成空白卷和 `answers.html`，不读取作答。普通文字题需要题库带有答案，纯算式可自动求解。网页不会上传输入内容，也不写入其他应用的学习记录。复习包包含答案，发给同学做题时请只发送空白卷。

## 项目里安装五个 Skill

选一种方式即可。如果已经安装旧的 DeskRelay、TreeFerry 或 StudyLoop，先看已有名称，只添加缺少的项目，避免重复加载同一个 Skill。

打开解压目录 `deskrelay-kit/plugins/deskrelay-kit/skills/`，把需要的子文件夹放在目标项目的 `.agents/skills/` 里。保留每个文件夹里的 `SKILL.md`、`assets` 和 `scripts`。脚本需要 Node.js 22 或更新版本。

| Skill | 可以这样试 |
| --- | --- |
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

在新会话中打开 `/skills`。使用插件时可以试 `$deskrelay-kit:studyloop 批改示例作答，列出错题和未答题。`

### DeepSeek Harness

使用能识别技能的配置名替换 `web`。安装本地组合包需要 dsh 命令，部分环境还需要创建本地链接的权限。没有可用命令时使用项目目录方式。

```sh
dsh plugin --profile web add ./plugins/deskrelay-kit --offline
```

### Antigravity CLI

```sh
agy plugin validate ./plugins/deskrelay-kit --strict
agy plugin install ./plugins/deskrelay-kit
```

## 用一条命令生成复习包

```sh
node grade.mjs --sample --out example.zip
node grade.mjs --bank questions.csv --answers answers.json --out review.zip
node grade.mjs --bank questions.csv --out worksheet.zip
```

输出文件已存在时，命令会停下并保留原文件。题库使用 UTF-8 的 CSV、TSV、JSON 或每行一个算式的 TXT。作答可用 JSON 数组，也可每行一个作答，未答题保留空行。参考[输入说明](https://github.com/cjy-cwj/studyloop/blob/v0.1.0/docs/banks.md)。每个输入最多 1 MiB，每组最多 600 题。排版超过 50 万个字符时请分组导出。

## 从源码构建

在 DeskRelay 仓库根目录运行 `node kit/build.mjs --download`，或用 `node kit/build.mjs --from 下载目录` 指向已保存的五个独立 ZIP。输入名称和 SHA-256 见 [sources.mjs](https://github.com/cjy-cwj/deskrelay-skills/blob/main/kit/sources.mjs)。构建只接受清单中的版本。如果在线包已升级，请使用对应的历史发行附件。

本版组合了 DeskRelay 0.1.2、TreeFerry 0.3.1 和 StudyLoop 0.1.0 的五个独立 Skill。各组件保留 MIT 许可。正式分发文件位于 `dist/kit/`。
