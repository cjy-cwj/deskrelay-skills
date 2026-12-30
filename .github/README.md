# DeskRelay

[English](README.en.md) · [三件套用法](../README.md) · [六件套用法](../kit/README.md) · [下载量对比](../downloads/README.md) · [MIT](../LICENSE)

用一对示例文件先看结果，再决定要不要装 Skill。浏览器可以直接试用。项目技能支持 Codex、DeepSeek Harness 和 Antigravity。

**[从七个 Skill 里按需打包](https://cjy-cwj.github.io/deskrelay-skills/pick/#zh)**

维护开源项目时，可以只选[下载量对比和 ZIP 检查](https://cjy-cwj.github.io/deskrelay-skills/pick/#zh/relay-releases,treeferry)。浏览器会生成一份 ZIP，内含选中的两个目录、使用示例和校验值。解压到新目录，确认后只复制项目里缺少的 Skill。[使用与构建说明](../picker/README.md)

| 你想做什么 | 在浏览器里试 | 下载 |
| --- | --- | --- |
| 看新版发布以后，旧文件还有多少下载 | [对比两次记录](https://cjy-cwj.github.io/deskrelay-skills/downloads/) | [统计 Skill](https://github.com/cjy-cwj/deskrelay-skills/releases/download/downloads-v0.1.0/relay-releases-0.1.0.zip) · [离线网页](https://github.com/cjy-cwj/deskrelay-skills/releases/download/downloads-v0.1.0/Downloads.html) |
| 找出下载总数下降的原因 | [逐段查看 2 至 60 份记录](https://cjy-cwj.github.io/deskrelay-skills/downloads/trend/) | 打开历史 ZIP，加选新 JSON 后另存 · [命令行用法](../downloads/trend/README.md) |
| 找出报名表里换了场次的人 | [按编号比较 CSV](https://cjy-cwj.github.io/deskrelay-skills/#diff) | [三件套 0.1.2](https://github.com/cjy-cwj/deskrelay-skills/releases/download/v0.1.2/DeskRelay-0.1.2.zip) |
| 把长任务交给下一段对话 | [整理交接单](https://cjy-cwj.github.io/deskrelay-skills/#handoff) · [排版 Markdown](https://cjy-cwj.github.io/deskrelay-skills/#page) | [按需安装](../README.md) |
| 用字幕出题，逐份批改或汇总多份作答 | [试答三题](https://cjy-cwj.github.io/deskrelay-skills/kit/Practice.html) · [出题和批改](https://cjy-cwj.github.io/deskrelay-skills/kit/#captions) · [汇总示例](https://cjy-cwj.github.io/deskrelay-skills/kit/#batch) | [答题卡 Skill](https://github.com/cjy-cwj/deskrelay-skills/releases/download/kit-v0.3.0/relay-worksheet-0.3.0.zip) · [六件套 0.3.0](https://github.com/cjy-cwj/deskrelay-skills/releases/download/kit-v0.3.0/DeskRelay-Kit-0.3.0.zip) |

## 同名新包下载了 4 次，为什么这一项反而少了 28 次？

打开[下载量示例](https://cjy-cwj.github.io/deskrelay-skills/downloads/)，在「附件明细」中选择「同名换包」。同一版本下的 `note-win.zip` 先后用了两个附件 ID。旧包有 32 次下载，替换后的新包只有 4 次，这一处换包就让合计减少了 28 次。

[![虚构示例。起点 99 次，移出旧包 32 次，加上新包 4 次、新版本 47 次和原附件增长 17 次，结果为 135 次。](release-example.svg)](https://cjy-cwj.github.io/deskrelay-skills/downloads/)

这两份**虚构记录**还包含一个新版本和几个继续增长的旧文件，所以总数最终从 99 变成 135，净增 36 次。换成自己的公开仓库，查完后点「保存本次记录」。下次打开这份 JSON 再查询，就能按 ID 比较。[统计口径与命令](../downloads/README.md)

## 选一个安装包

- **三件套**包含 `relay-diff`、`relay-handoff` 和 `relay-page`，用于表格对比、任务交接和离线排版。[版本与校验值](https://cjy-cwj.github.io/deskrelay-skills/SHA256SUMS-0.1.2.txt)
- **六件套**在三件套上加入 `relay-worksheet`、`treeferry` 和 `studyloop`。合集固定使用 TreeFerry 0.5.0 和 StudyLoop 0.3.0。[版本清单](../kit/sources.mjs) · [校验值](https://cjy-cwj.github.io/deskrelay-skills/kit/SHA256SUMS-0.3.0.txt)
- **单独安装** `relay-releases` 0.1.0 可统计 GitHub 下载。也可以单独选 [TreeFerry 0.5.0](https://github.com/cjy-cwj/treeferry/releases/download/v0.5.0/treeferry-skill.zip) 检查 ZIP 文件名，或用 [StudyLoop 0.3.0](https://github.com/cjy-cwj/studyloop/releases/download/v0.3.0/studyloop-skill.zip) 批改练习、比较备份。[下载量工具校验值](https://cjy-cwj.github.io/deskrelay-skills/downloads/SHA256SUMS-0.1.0.txt)

安装单个技能时，把 ZIP 里的技能目录放入项目的 `.agents/skills/`，再打开新会话。已有同名技能时请核对版本，只保留需要的那份。脚本需要 Node.js 22 或更新版本。浏览器试用不需要 Node.js。

```sh
# 在仓库根目录用演示记录生成离线页面，已有文件会保留
node downloads/relay-releases/scripts/run.mjs --sample --format html --out example.html
```

## 文件与隐私

表格、作答记录和下载快照在本机处理。查询公开下载量时，浏览器或脚本会将仓库名发给 GitHub。下载次数可能包含重复或自动请求，不能据此推算使用人数。向 AI 客户端提供文件前，请检查准备发送的内容。

遇到问题可以[提交最小例子](https://github.com/cjy-cwj/deskrelay-skills/issues/new?template=reproduce.md)。请用虚构记录，隐去私人路径、账号与对话内容。[开发说明](../CONTRIBUTING.md) · [运行检查](https://github.com/cjy-cwj/deskrelay-skills/actions)
