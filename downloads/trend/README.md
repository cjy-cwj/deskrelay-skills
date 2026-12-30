# 一段时间内，哪些发布文件的下载量变了？

[中文示例](https://cjy-cwj.github.io/deskrelay-skills/downloads/trend/#zh) · [English demo](https://cjy-cwj.github.io/deskrelay-skills/downloads/trend/#en) · [English guide](#english)

先看示例中的第三段。2 月 5 日到 6 日，合计从 117 降到 108。选「看附件变化」，会看到 `v1.4.0/note-win.zip` 两次出现。文件名相同，附件 ID 从 11 换成了 17。旧包的 32 次计数移出合计，新包当时为 0 次，其他文件合计增加 23 次，所以净变化是 −9 次。

## 换成自己的记录

1. 在[下载量对比工具](https://cjy-cwj.github.io/deskrelay-skills/downloads/)中查询公开仓库，点「保存本次记录」。过一段时间再查同一组仓库，另存一份 JSON。也可以用 [relay-releases](../README.md) 的 `--format snapshot`。请保留原始记录，分析报告和 GitHub 接口返回的原始 JSON 都不能代替它。
2. 打开[趋势页](https://cjy-cwj.github.io/deskrelay-skills/downloads/trend/#zh)，选 2 至 60 份记录 JSON，或直接选一个 DeskRelay 记录 ZIP。页面按 UTC 时间排序。仓库和起点都可以切换，终点是最新一份。勾选「排除校验和清单」可以按文件名过滤常见的校验、签名及来源文件。
3. 点图中的时段，查看哪些附件带来了变化。「导出时段 CSV」保存所选范围内的各段数据。「导出文件变化 CSV」只保存当前一段的变化，包含全部分页。
4. 点「保存全部记录 ZIP」，把所有时点和仓库打成一个包。下次把这个包和新的 JSON 一起选中，就能接着看。仓库、起点和工具文件筛选只影响报表。包内统一使用 UTC，只保留记录格式中的字段。分享前请确认仓库、版本、附件名和 ID 可以公开。
5. 想离线使用，可以在页面底部保存网页。网页自带虚构示例，不会把刚才打开的记录写进网页。示例 ZIP 和此页生成的记录 ZIP 均可直接打开。重新压缩过的 ZIP 和其他格式请先解压，选里面的记录 JSON。

一个批次最多选一个 ZIP，连同单独选择的 JSON 共 2 至 60 份记录，重复记录也算在上限内。同一时刻的等价记录只算一次。内容冲突、仓库范围不同或只有一个有效时间点时，先检查文件再导入。每份非空 JSON 最多 2 MiB，合计不超过 12 MiB 和 8 万条附件记录。优先按附件 ID 匹配，旧格式缺少 ID 时按版本标签和文件名近似匹配，可能漏掉同名换包。

### 怎样读这些数字

示例账号 `demo-workshop` 的五次合计是 99、105、117、108、135。四段中，新附件首次出现时已有 8 次，从 0 开始的增加有 15 次，原来已有下载的附件又增加了 45 次，旧附件带走 32 次。净变化为 **+36 次**。只看工具文件时是 91 到 122，净变化为 **+31 次**。

每段只比较相邻两份记录。首次看到某文件时，它可能已经存在一段时间。两次读取之间的短暂变化无法还原。下载次数可能包含重复、镜像和自动请求，不能推算人数或安装量。Pages 直链、自动生成的源码归档和 Git 克隆未计入。导入和导出都在本机进行，分享 CSV 前留意仓库名、文件名和附件 ID。

## English

Open the [interactive example](https://cjy-cwj.github.io/deskrelay-skills/downloads/trend/#en) and inspect the third interval. The total falls from 117 to 108. Under `v1.4.0`, `note-win.zip` changed from asset 11 to asset 17. The old counter of 32 left the total. Its replacement started at zero, while the other files gained 23. The net change is −9.

1. Use the [counter](https://cjy-cwj.github.io/deskrelay-skills/downloads/) to save a snapshot, then save another for the same account and repositories later. The [relay-releases CLI](../README.en.md) can also create these files with `--format snapshot`. Analysis reports and raw GitHub API responses have different formats.
2. Select 2–60 snapshots in JSON files or open a DeskRelay ZIP directly. The viewer sorts them by UTC time. Choose a repository and a starting point. The series ends at the latest snapshot. The optional filter excludes common checksum, signature and provenance files by name.
3. Choose a bar to inspect the files behind a change. The intervals CSV covers the selected range. The changes CSV covers every page of the chosen interval. Both use UTC. Check repository names, file names and IDs before sharing.
4. Use **Save all snapshots as ZIP** to keep every time and repository, even if you filtered the report. Next time, select that ZIP and your new JSON files together. The bundle keeps only snapshot fields and uses UTC. Check the contents before sharing.
5. Save an offline copy of the viewer from the footer. The page keeps imported files in memory, sends no snapshots over the network and reopens with fictional data. The example ZIP and history ZIP open directly. Extract other archives or repacked ZIPs first and select the JSON files.

Choose at most one ZIP. The limit of 60 counts every snapshot, including duplicates and any extra JSON files. Each JSON file must be nonempty and no larger than 2 MiB. The batch limit is 12 MiB and 80,000 asset entries. Equivalent snapshots at the same instant count once. Conflicting snapshots, mixed scopes and fewer than two distinct times are rejected. Older snapshots without IDs use tag and filename matching, which can miss replacements.

The five fictional totals are 99, 105, 117, 108 and 135. The first observed counts of incoming files add 8, increases from zero add 15, further increases add 45 and outgoing counters subtract 32. The net is **+36** across all assets and **+31** for tools alone. Adjacent snapshots cannot recover events between checks. Retries, mirrors and automatic requests may count. Downloads cannot establish user or install counts. Direct Pages downloads, automatic source archives and Git clones are outside this measure.

## CLI

在仓库根目录运行，使用 Node.js 22 或更新版本，无需安装依赖。前三条使用虚构数据，后面的命令需要替换成自己的文件名和仓库简称。默认输出中文摘要。命令只读本地文件，结果写到标准输出。

Run from the repository root with Node.js 22 or newer. No packages are required. The first three commands use fictional data. Replace the sample paths and repository slug in the remaining commands with your own. The CLI reads local files and writes to stdout.

```sh
node downloads/trend/run.mjs --sample --lang en
node downloads/trend/run.mjs --sample --tools
node downloads/trend/run.mjs --sample --format changes --step 3
node downloads/trend/run.mjs history.zip
node downloads/trend/run.mjs history.zip new.json --format intervals
node downloads/trend/run.mjs old.json middle.json new.json --tools --repo note-kit
node downloads/trend/run.mjs --format intervals old.json middle.json new.json
```

`--step` 从 1 开始，按时间排序后编号，只用于 `--format changes`，默认最后一段。CSV 使用带 BOM 的 UTF-8。运行 `node downloads/trend/build.mjs` 可生成独立网页 `dist/downloads/trend/index.html`。

`--step` selects a one-based interval in chronological order for `--format changes` and defaults to the last interval. CSV output uses UTF-8 with a BOM. Run `node downloads/trend/build.mjs` to create the standalone `dist/downloads/trend/index.html`.

[MIT](../../LICENSE)
