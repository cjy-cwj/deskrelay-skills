# DeskRelay · 项目 Skill / Project skills

## 中文

1. 把压缩包解压到新目录。打开 `skills/`，每个子目录是一项独立的 Skill。`guides/` 里有对应的示例、来源和校验值。
2. 先看该项的 `SKILL.md` 和脚本。脚本需要 Node.js 22 或更新版本。只复制需要且尚未安装的子目录到项目的 `.agents/skills/`，保留里面的所有文件。项目中应能看到 `.agents/skills/<名称>/SKILL.md`。
3. 如果已经装过包含同名 Skill 的插件，先核对名称和版本。不要覆盖已有文件。回到项目新开会话，选择刚添加的 Skill，用指南中的示例试一次。各客户端是否启用项目 Skill 取决于版本和配置。
4. 想停用时，把这次新增的子目录移出 `.agents/skills/` 并重开会话。保留安装前已有的目录和个人改动。

如果客户端列表里没有出现某项，可以在新会话中按完整名称调用，也可以直接运行 `guides/` 中的示例命令。在解压目录下运行示例无需安装 Skill 或联网。整套插件的安装命令见 https://github.com/cjy-cwj/deskrelay-skills/blob/main/kit/README.md 。

生成压缩包不读取个人文件，不安装程序。调用助手时请按所用客户端的数据设置处理私人材料。下载统计工具的在线查询会访问 GitHub，离线示例只需使用包内文件。每个 Skill 的许可见对应的 LICENSE。

## English

1. Extract to a new directory. Each folder in `skills/` is independent. Open the matching file in `guides/` for an example, source and checksums.
2. Review its `SKILL.md` and scripts. Scripts need Node.js 22 or later. Copy only the missing folders you want into your project's `.agents/skills/`, keeping each folder intact. Check for `.agents/skills/<name>/SKILL.md`.
3. Check for matching names in installed plugins before copying. Keep existing files. Start a new session in the project, select a skill and try its bundled example. Project discovery depends on your client version and settings.
4. To undo the change, move only the folders you added out of `.agents/skills/` and start a fresh session. Preserve existing folders and local edits.

If a skill is missing from the list, try its full name in a new session. You can also run the example in `guides/` directly from the extracted folder without installing a skill or connecting to the internet. For full plugin installation, see https://github.com/cjy-cwj/deskrelay-skills/blob/main/kit/README.en.md .

The picker reads no personal files and installs nothing. Check your AI client's data settings before sharing private material. A live release query contacts GitHub. You can use the bundled samples offline. Each skill includes its own LICENSE.
