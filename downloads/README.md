# DeskRelay · GitHub 下载量对比

在[下载趋势页](https://cjy-cwj.github.io/deskrelay-skills/downloads/trend/#zh)选择 2 至 60 份记录，查看哪些附件从零增加、哪些继续增长。可将全部记录保存为 ZIP，下次和新的 JSON 一起打开。文件只在本机读取，也可[从命令行使用](trend/README.md)。

[在线试用](https://cjy-cwj.github.io/deskrelay-skills/downloads/) · [离线网页](https://github.com/cjy-cwj/deskrelay-skills/releases/download/downloads-v0.1.0/Downloads.html) · [下载 Skill](https://github.com/cjy-cwj/deskrelay-skills/releases/download/downloads-v0.1.0/relay-releases-0.1.0.zip) · [校验值](https://cjy-cwj.github.io/deskrelay-skills/downloads/SHA256SUMS-0.1.0.txt) · [English](README.en.md)

想知道新版发布以后，老版本的下载量有没有变化？输入公开仓库名，查看每个版本、每个文件的累计下载次数。保存两次记录后，可以看出总数变化有多少来自新附件、原有文件和下架的旧包。

这是独立的 `relay-releases` Skill 和单文件网页。查询时直接读取 GitHub 公开接口，无需账号或令牌。历史对比和导出都在本机完成。现有 DeskRelay 三件套和 Kit 六件套保持原样，可以单独添加这个 Skill。

## 先看一个换包例子

首页从两份虚构记录开始，数字从 99 变成 135。在「附件明细」中，把「全部状态」改为「同名换包」，能看到 `note-win.zip`。原文件下载了 32 次，后来同一版本、同一名字出现了 ID 不同的新文件，新计数为 4。

| 两份记录里发生的变化 | 对合计的影响 |
| --- | ---: |
| 新版 3 个附件共 47 次，加上同名新包的 4 次 | +51 |
| 两次记录都能按 ID 找到的附件，含 1 个改名文件 | +17 |
| 同名旧包先前的 32 次移出合计 | −32 |
| 合计的净变化 | **+36** |

新包的 4 次和旧包的 32 次分别归到两行。旧计数消失可能让总数下降。通过两份记录无法得知两次观察之间发生过的所有下载事件。

## 查自己的仓库

1. 在「公开仓库」填 `owner/repo`，同一账号的多个仓库用逗号或空格隔开，点「查询下载量」。查看「按仓库查看」和「附件明细」。
2. 点「保存本次记录」保留 JSON。它包含本次读取的全部版本和附件，筛选不会删掉其他仓库。
3. 下次先用「打开本机记录」载入文件，点击「填入当前仓库」并核对，再查询即可对比。也可先查最新数据，再选「对比旧记录」。离线时可以同时选两份 JSON，应用会根据记录时间排序。
4. 「仓库汇总 CSV」列出所有仓库和合计。「明细 CSV」按当前仓库、状态、名称与分类筛选，包含所有分页。出现同名换包时，明细分列两个附件 ID 和各自计数。输入文件或网络请求出错时保留上一次结果。

网页显示北京时间。导出的机器可读记录和 CSV 保留带时区的 ISO 时间。上传了文件但下载次数为零和没有发布过版本是两种情况，汇总里都保留。

## 在编程助手里使用

解压 Skill ZIP。把整个 `relay-releases` 文件夹放到目标项目的 `.agents/skills/`。已安装同名 Skill 时先比较版本，避免重复安装。打开支持项目技能的客户端，在新会话里试用。

| 客户端 | 提示示例 |
| --- | --- |
| Codex | `$relay-releases 比较我指定的两份记录，列出同名换包和校验文件计数。` |
| DeepSeek Harness | `/relay-releases 按仓库汇总本次公开发布附件下载量，保存 JSON 供下次使用。` |
| Antigravity | `/relay-releases 把 before.json 和 after.json 做成离线下载量看板。` |

也可以直接在解压后的 `relay-releases` 目录运行命令。需要 Node.js 22 或更新版本。无需 `npm install`。每次使用新的输出名，已有文件会保留。

```sh
node scripts/run.mjs --sample
node scripts/run.mjs --sample --format html --out example.html
node scripts/run.mjs --before assets/before.json --after assets/after.json --format summary --out repos.csv
node scripts/run.mjs --before assets/before.json --after assets/after.json --format details --out files.csv
```

将下一组命令里的 `owner/project` 换成实际仓库。第二条及以后的命令读取同一次记录，完全离线。只看一个时间点时省略 `--before`。有两次记录后可比较同一组仓库。

```sh
node scripts/run.mjs --repo owner/project --format snapshot --out now.json
node scripts/run.mjs --after now.json
node scripts/run.mjs --after now.json --format html --out downloads.html
node scripts/run.mjs --before old.json --after now.json --format summary --out comparison.csv
```

- 多个仓库用多个 `--repo`。只有这个参数会触发公开查询。脚本不读取 GitHub 登录配置。
- `--format snapshot` 保存下次能导入的单份记录。`--format json` 导出包含变动状态的分析结果。后者不能充当单份记录。
- `--format html` 生成可再次打开的独立看板，内嵌当前与起点的完整记录。分享前检查仓库范围和文件名。旧版记录缺少附件 ID 时，按标签和文件名近似匹配，页面会提示限制。
- CLI 成功时退出码为 0，遇到不完整的响应、范围不符、错误参数或输出冲突时为 2。

## 统计口径与边界

- 通过 [GitHub Releases](https://docs.github.com/en/rest/releases/releases#list-releases) 和[附件列表](https://docs.github.com/en/rest/releases/assets#list-release-assets)读取 `download_count`。计入已公开版本中上传完成的附件，含预发布版本。查询不会访问附件的下载地址。Pages 文件直链、Git 克隆和 GitHub 自动生成的源码归档未计入。
- 校验文件、签名与来源清单按常见文件名识别，其他文件归入「发布文件」。分类与文件实际用途可能有差异。下载次数可能含重试、镜像和自动请求，无法据此得出独立用户数、安装量或活跃用户数。
- 比较前检查仓库范围、时间顺序、计数、重复字段和总数。记录能被编辑，一致性检查无法证明内容来自 GitHub。历史只包含保存下来的时间点。
- 单次最多 8 个同账号仓库、每仓库 1000 个版本、总计 2 万个附件。每份 JSON 不超过 2 MiB，最多 32 个公开接口请求，整次读取约 45 秒超时。网络受限、限流、仓库跳转或响应超限时不提供部分合计。需要时可减少仓库数量或先打开一份现成记录。
- 离线备用下载有 [Downloads.html](https://cjy-cwj.github.io/deskrelay-skills/downloads/Downloads.html) 和 [Skill ZIP](https://cjy-cwj.github.io/deskrelay-skills/downloads/relay-releases-0.1.0.zip)。网页与 Skill 使用相同的比较逻辑。

## 从源码构建

在仓库根目录执行 `node --test` 和 `node downloads/build.mjs`。输出写到 `dist/downloads/`。公开页面用合成数据，不需要上传或提供实际仓库记录。源码与示例按 [MIT](../LICENSE) 许可发布。
