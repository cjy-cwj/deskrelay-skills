# DeskRelay Skill Picker

[中文选择页](https://cjy-cwj.github.io/deskrelay-skills/pick/) · [English picker](https://cjy-cwj.github.io/deskrelay-skills/pick/#en) · [安装和移除 / Install and remove](INSTALL.md)

在同一个 ZIP 里带走所选的项目 Skill。浏览器在本机打包，页面不会读取项目目录或自动安装文件。首次加载后可在页脚保存一份 HTML，之后断网也能打包。

| 常用组合 | 包含的 Skill |
| --- | --- |
| [开源维护](https://cjy-cwj.github.io/deskrelay-skills/pick/#zh/release) | 看附件下载变化、检查 ZIP 文件名、交接任务 |
| [日常办公](https://cjy-cwj.github.io/deskrelay-skills/pick/#zh/desk) | 交接任务、对比表格、排版 Markdown |
| [学习复习](https://cjy-cwj.github.io/deskrelay-skills/pick/#zh/study) | 从字幕出卷、批改自测题 |

## 先装两项

1. 打开[下载量与文件名检查](https://cjy-cwj.github.io/deskrelay-skills/pick/#zh/relay-releases,treeferry)。可以继续增减项目。点「复制组合链接」只会分享语言和选择的名称。
2. 点「下载所选 ZIP」，解压到新目录。打开 `deskrelay-selection/README.md` 和 `guides/` 下的示例，检查每项的 `SKILL.md`、脚本和 LICENSE。
3. 把 `skills/relay-releases` 和 `skills/treeferry` 中还没有安装的目录放进项目的 `.agents/skills/`。已有插件若包含同名项，跳过它。脚本需要 Node.js 22 或更新版本。
4. 在项目里开新会话，选择对应的 Skill，试一下示例提示词。可用的项目技能取决于客户端版本与设置。要安装完整插件，请看[六件套](../kit/README.md)。

如果 DeepSeek Harness 等客户端没有在列表里显示项目 Skill，可以试着在新会话中指定完整名称。想直接试运行，在刚解压的 `deskrelay-selection` 目录打开终端，运行 `guides/` 中对应的示例命令，对照预期结果。命令只使用包内的示例数据。

每份指南都列出了单件 ZIP 的固定来源、原始 SHA-256 和压缩包内各文件的摘要。自选包外层有安装说明和指南，因此不能拿单件 ZIP 的摘要去比整个自选包。这里生成的文件不会触发 GitHub Release 附件下载。

## Pick two skills

Start with [release counts and ZIP checks](https://cjy-cwj.github.io/deskrelay-skills/pick/#en/relay-releases,treeferry). Adjust your selection and choose **Download ZIP**. To save the picker for later, use the offline link at the bottom. Sharing a selection includes only the language and skill names.

Extract to a fresh directory, review the included instructions and scripts, then copy the missing folders from `deskrelay-selection/skills/` into your project's `.agents/skills/`. Skip duplicate names, including skills provided by plugins. Scripts require Node.js 22 or later. In a fresh project session, select a skill and try its sample prompt. Discovery depends on your client and configuration. See [Kit](../kit/README.en.md) for full plugin installation.

If your client, such as DeepSeek Harness, omits project skills from its list, try the full name in a fresh session. You can also open a terminal in the extracted `deskrelay-selection` folder and run the example command from the matching guide. Each example uses only bundled data and includes an expected result.

The picker creates the ZIP locally. It never reads your project, installs files or downloads Release attachments in the background. Each guide links to the pinned single-skill archive and lists SHA-256 digests of its files. The digest of an input ZIP will differ from that of a custom bundle.

## 从源码构建 / Build from source

在仓库根目录选一种输入方式。`--download` 读取固定提交中的七份公开 ZIP。`--from` 只读取指定目录里的七个原始 ZIP。输入名称、明确的文件清单和 SHA-256 见 [catalog.mjs](catalog.mjs) 与 [sources.mjs](../kit/sources.mjs)。

Choose one input source from the repository root. The network build reads seven ZIPs from pinned public revisions. The offline build needs those exact archives in one directory. Both check the filenames, file contents and hashes before building.

```sh
node picker/build.mjs --download
node picker/build.mjs --from ./archives
```

输出是 `dist/pick/index.html`。执行 `node --test test/picker.test.mjs` 可离线检验 127 种非空组合。运行时只拼接构建阶段准备好的文件块。每份 Skill 中的文件保留原始字节。

The standalone output is `dist/pick/index.html`. Run `node --test test/picker.test.mjs` for an offline test of all 127 nonempty selections. The browser joins prebuilt blocks without changing the bytes of the original skill files.
