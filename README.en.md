# DeskRelay

[Try the tools](https://cjy-cwj.github.io/deskrelay-skills/) · [Download the kit](https://cjy-cwj.github.io/deskrelay-skills/DeskRelay-0.1.2.zip) · [Checksums](https://cjy-cwj.github.io/deskrelay-skills/SHA256SUMS-0.1.2.txt) · [中文](README.md)

Three portable skills for Codex, DeepSeek Harness and Antigravity. Each works on its own. The kit includes a Chinese-language browser demo that runs offline as `DeskRelay.html`. It uses the same processing code as the CLI, with no model or API key involved.

Paste a range with headers into either the old (旧表) or new (新表) table. The first paste replaces both untouched samples. Paste the other range and select the key column. If you already edited the demo, click 清空 to clear it first. You can also import CSV or TSV files.

If a table has an unclosed quote or duplicate headers, or a Markdown file is empty, the editor keeps the previous input and preview. Correct the file and retry that field. When you select both tables in quick succession, they can finish loading in either order.

| Skill | Job | Download |
| --- | --- | --- |
| `relay-diff` | Compare two delimited exports by ID or composite keys. Keep leading zeroes, flag duplicates and inspect field-level changes. | [ZIP](https://cjy-cwj.github.io/deskrelay-skills/relay-diff-0.1.2.zip) |
| `relay-handoff` | Prepare a restart note with decisions, evidence, constraints, unresolved questions and a next step. | [ZIP](https://cjy-cwj.github.io/deskrelay-skills/relay-handoff-0.1.2.zip) |
| `relay-page` | Make a single printable HTML file from Markdown. Includes three themes and section navigation. | [ZIP](https://cjy-cwj.github.io/deskrelay-skills/relay-page-0.1.2.zip) |

## Install one way

Local scripts require Node.js 22+. There are no npm dependencies. For one project, extract the skill folder into `.agents/skills/` so that, for example, `.agents/skills/relay-diff/SKILL.md` sits beside `scripts/`. Start a new session. Try `$relay-diff` in [Codex CLI](https://developers.openai.com/codex/skills/) or `/relay-diff` in [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness/tree/master/packages/skill/skill-filesystem) and [Antigravity](https://antigravity.google/docs/skills/).

For all three, unzip the kit and open the directory containing `.agents` and `plugins`. Pick one of these options. Keep the extracted folder for linked installs.

**Codex CLI** uses a [local marketplace](https://developers.openai.com/plugins/build/plugins). After installation, open a fresh session and select `$deskrelay:relay-handoff`.

```sh
codex plugin marketplace add .
codex plugin add deskrelay@deskrelay-skills
```

**DeepSeek Harness** uses a [Cordis bundle](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/publish.md). Replace `web` with the desired profile that has the skills service. Reopen that profile and try `/relay-handoff`. Use the project method if directory links are restricted or the CLI is unavailable.

```sh
dsh plugin --profile web add ./plugins/deskrelay --offline
```

**Antigravity CLI** supports a [local plugin](https://antigravity.google/docs/build-plugins/). Inspect the result of validation before installing.

```sh
agy plugin validate ./plugins/deskrelay --strict
agy plugin install ./plugins/deskrelay
```

These packages are independently distributed. For [OpenCode](https://opencode.ai/docs/skills/) use `.agents/skills/` and for [Claude Code](https://code.claude.com/docs/en/skills) use `.claude/skills/`. Those last two paths are based on documentation only.

## Try without an AI client

Run from the kit root. These examples use synthetic Chinese event registrations and English report labels. The old and new CSV files each have three records. One was added, one removed, one changed and one left unchanged. Record `0012` changed time slots.

```sh
node plugins/deskrelay/skills/relay-diff/scripts/run.mjs --before plugins/deskrelay/skills/relay-diff/assets/before.csv --after plugins/deskrelay/skills/relay-diff/assets/after.csv --key 报名编号 --out changes.html --lang en
node plugins/deskrelay/skills/relay-handoff/scripts/run.mjs --input plugins/deskrelay/skills/relay-handoff/assets/example.json --out handoff.md --lang en
node plugins/deskrelay/skills/relay-page/scripts/run.mjs --input handoff.md --out reader.html --theme ink --lang en
```

Each script accepts `--help`, refuses existing output paths, and exits 2 on error. The scripts and demo process data locally. The host model may receive information supplied to the agent. Check its data and billing settings, and review generated files before sharing.

- Tables use exact strings, with line endings normalized. Schema changes affect all matching records. Use CSV or TSV exported from your intended sheet. Each input is limited to 8 MiB, 50,000 data rows, 256 columns and 500,000 cells. Prefer JSON for large changes.
- Handoffs use curated JSON notes, not automatic transcript collection. The model can distill the current task. The script formats the notes, checks their length and masks a few common sensitive patterns. Review it manually.
- The reader handles a Markdown subset. Raw HTML is escaped, image descriptions are kept, and only ordinary absolute HTTP(S) links without embedded credentials are clickable.

To develop from source, run `node --test` and `node scripts/build.mjs`. [Contributing](CONTRIBUTING.md) · [MIT](LICENSE)
