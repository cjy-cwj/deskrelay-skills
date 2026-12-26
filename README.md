# DeskRelay

[**直接试用**](https://cjy-cwj.github.io/deskrelay-skills/) · [**下载整套 ZIP**](https://cjy-cwj.github.io/deskrelay-skills/DeskRelay-0.1.2.zip) · [校验值](https://cjy-cwj.github.io/deskrelay-skills/SHA256SUMS-0.1.2.txt) · [English](README.en.md)

给 Codex、DeepSeek Harness 和 Antigravity 的三个开源 Skill。把一段长对话交接给下一个 AI，按编号找出两次导出间的变化，或把 Markdown 变成能离线打开的手册。

[![DeskRelay 的任务交接、表格对比与离线排版](https://cjy-cwj.github.io/deskrelay-skills/preview.png)](https://cjy-cwj.github.io/deskrelay-skills/)

## 先用示例试一次

打开[表格对比](https://cjy-cwj.github.io/deskrelay-skills/#diff)，点「修改」。读书会的两张报名表顺序不同，编号 `0012` 从周六下午改到了周日上午。切到[任务交接](https://cjy-cwj.github.io/deskrelay-skills/#handoff)查看同一案例的待确认事项，点「排成网页」，就能把交接单保存为独立 HTML。

网页不需要账号或 API 密钥。整套 ZIP 里的 `DeskRelay.html` 可以断网使用。浏览器版只整理你输入的要点。需要 AI 从当前对话提炼进度时，用对应的 Skill。

**换成自己的表格**　从表格软件复制带表头的几行，直接粘贴到「旧表」或「新表」。首次粘贴会移除两份内置示例。接着粘贴另一张表，勾选编号列即可。也可以分别导入 CSV 或 TSV 文件。如果已手动修改过示例，先点「清空」。

**导入失败时**　如果文件有未闭合的引号、重复表头，或 Markdown 为空，输入框旁会显示原因。原来的内容和预览会保留。修正文件后，只要重新导入那一份。两张表可以连续选择，读取顺序不影响配对。

| 工具 | 能得到什么 | 单独下载 |
| --- | --- | --- |
| [relay-diff](plugins/deskrelay/skills/relay-diff/SKILL.md) | 按一列或多列比对 CSV、TSV，保留前导零，识别重复编号，导出可筛选的 HTML 或 JSON | [表格对比 ZIP](https://cjy-cwj.github.io/deskrelay-skills/relay-diff-0.1.2.zip) |
| [relay-handoff](plugins/deskrelay/skills/relay-handoff/SKILL.md) | 可复制的 Markdown 交接单，区分决定、证据、未决问题和下一步 | [任务交接 ZIP](https://cjy-cwj.github.io/deskrelay-skills/relay-handoff-0.1.2.zip) |
| [relay-page](plugins/deskrelay/skills/relay-page/SKILL.md) | 带章节导航、任务清单和打印样式的单文件网页，可选暖纸、墨紫、松绿 | [离线排版 ZIP](https://cjy-cwj.github.io/deskrelay-skills/relay-page-0.1.2.zip) |

## 选择一种安装方式

本地脚本使用 Node.js 22 或以上版本，无需 `npm install`。同名 Skill 只装一份，避免在选择器里重复出现。

### 只给一个项目使用

解压单个 ZIP，把整个 `relay-…` 文件夹放进目标项目。例如 `.agents/skills/relay-diff/SKILL.md` 和 `.agents/skills/relay-diff/scripts/` 应该在一起。新开对话后试用以下提示。

| 客户端 | 项目目录 | 示例 |
| --- | --- | --- |
| [Codex CLI](https://developers.openai.com/codex/skills/) | `.agents/skills/` | `$relay-handoff 整理这段对话，保留已核实的进度和下一步。` |
| [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/skill/skill-filesystem/README.zh.md) | `.agents/skills/` 或 `.dsh/skills/` | `/relay-diff 按报名编号对比早晚两版 CSV。` |
| [Antigravity](https://antigravity.google/docs/skills/) | `.agents/skills/` | `/relay-page 把手册.md 排成松绿主题网页。` |

[OpenCode](https://opencode.ai/docs/skills/) 可按文档使用 `.agents/skills/`，[Claude Code](https://code.claude.com/docs/en/skills) 可使用 `.claude/skills/`。这两个客户端尚未实测。

### 整套装到 Codex CLI

解压整套 ZIP，进入含 `.agents` 和 `plugins` 的 `deskrelay-skills` 目录。使用[本地插件市场](https://developers.openai.com/plugins/build/plugins)安装。

```sh
codex plugin marketplace add .
codex plugin add deskrelay@deskrelay-skills
codex plugin list --marketplace deskrelay-skills
```

在新会话输入 `/skills` 查看。插件里的名称带前缀，例如 `$deskrelay:relay-diff 按订单号对比两次导出，不修改原表。`

### 整套装到 DeepSeek Harness

在同一解压目录里，按[组合包安装说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/publish.zh.md)把 `web` 换成已启用技能服务的目标配置名。保留插件目录，命令会建立本地链接。

```sh
dsh plugin --profile web add ./plugins/deskrelay --offline
```

重新打开对应配置，试用 `/relay-handoff`。如果桌面版没有配置 `dsh` 命令，或 Windows 不允许创建链接，可用上面的项目目录方式。

### 整套装到 Antigravity CLI

在同一解压目录里执行[插件校验](https://antigravity.google/docs/build-plugins/)，确认来源和内容后安装。

```sh
agy plugin validate ./plugins/deskrelay --strict
agy plugin install ./plugins/deskrelay
```

新会话中使用 `/relay-page`。这些都是用户自行安装的开源插件，未上架官方商店。

## 用命令行复现

在整套解压目录或项目根目录运行。下面的文件名仅作示例，已有文件不会被覆盖。第二条生成的交接单可以直接交给第三条排版。

```sh
node plugins/deskrelay/skills/relay-diff/scripts/run.mjs --before plugins/deskrelay/skills/relay-diff/assets/before.csv --after plugins/deskrelay/skills/relay-diff/assets/after.csv --key 报名编号 --out changes.html
node plugins/deskrelay/skills/relay-handoff/scripts/run.mjs --input plugins/deskrelay/skills/relay-handoff/assets/example.json --out handoff.md
node plugins/deskrelay/skills/relay-page/scripts/run.mjs --input handoff.md --theme sea --out handoff.html
```

预期两份表各有 3 行，1 条新增、1 条删除、1 条修改、1 条不变。用 `--help` 查看选项。退出码 2 表示运行失败。

## 使用边界

- **表格**　按文字精确比较，调序不算改动。新增或删除整列会影响所有匹配记录。某条记录从新版消失，只说明这份导出没有它。每份最多 8 MiB、5 万条数据、256 列、50 万个单元格。超大差异用 JSON。先把 Excel 的目标工作表导出为 CSV，确认编号仍保留前导零。
- **交接**　只基于当前任务和指定材料。脚本读取结构化 JSON，做格式化、限长和常见敏感信息遮盖。不能保证完全脱敏，分享前需复核。
- **排版**　支持常用 Markdown 子集。原始 HTML 显示为文本，图片只显示说明。仅普通 HTTP(S) 链接可点击，离线阅读无需外部资源。
- **隐私**　网页和本地脚本没有上传或遥测逻辑。把对话、文件或报告交给模型时，数据处理和费用取决于所用客户端及模型。生成的报告可能含原始字段。

## 参与维护

从源码执行 `node --test` 和 `node scripts/build.mjs`。测试使用合成样例和临时工作区。欢迎提交[最小复现](https://github.com/cjy-cwj/deskrelay-skills/issues/new?template=reproduce.md)，请替换个人信息、内部链接和真实业务值。[贡献说明](CONTRIBUTING.md) · [MIT 许可](LICENSE)
