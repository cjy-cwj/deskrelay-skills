# DeskRelay

[简体中文](README.md) · [Core guide](../README.en.md) · [Kit guide](../kit/README.en.md) · [Download reports](../downloads/README.en.md) · [MIT](../LICENSE)

Compare two exports, prepare a handoff or make an offline worksheet. The browser demos use Chinese labels and include examples. Individual skills work with Codex, DeepSeek Harness and Antigravity.

**[Pick from seven skills and download one ZIP](https://cjy-cwj.github.io/deskrelay-skills/pick/#en)**

For release work, try [download tracking and ZIP checks](https://cjy-cwj.github.io/deskrelay-skills/pick/#en/relay-releases,treeferry). Your browser builds a ZIP with those two folders, examples and checksums. Extract to a new directory and copy only the skills your project is missing. [Setup and build guide](../picker/README.md)

| Task | Try it in a browser | Download |
| --- | --- | --- |
| Find out which older files still get downloads after a release | [Compare two snapshots](https://cjy-cwj.github.io/deskrelay-skills/downloads/) | [Release skill](https://github.com/cjy-cwj/deskrelay-skills/releases/download/downloads-v0.1.0/relay-releases-0.1.0.zip) · [Offline HTML](https://github.com/cjy-cwj/deskrelay-skills/releases/download/downloads-v0.1.0/Downloads.html) |
| Explain a drop in total downloads | [Explore 2–60 snapshots](https://cjy-cwj.github.io/deskrelay-skills/downloads/trend/) | Open a history ZIP with new JSON files, then save the updated ZIP · [CLI examples](../downloads/trend/README.md) |
| Find registrations that changed sessions | [Compare CSV files by ID](https://cjy-cwj.github.io/deskrelay-skills/#diff) | [Core 0.1.2](https://github.com/cjy-cwj/deskrelay-skills/releases/download/v0.1.2/DeskRelay-0.1.2.zip) |
| Resume a long task in a new conversation | [Write a handoff](https://cjy-cwj.github.io/deskrelay-skills/#handoff) · [Format Markdown](https://cjy-cwj.github.io/deskrelay-skills/#page) | [Individual tools](../README.en.md) |
| Make a quiz from subtitles and compare returned cards | [Answer three questions](https://cjy-cwj.github.io/deskrelay-skills/kit/Practice.html) · [Grade the answers](https://cjy-cwj.github.io/deskrelay-skills/kit/#captions) · [Batch example](https://cjy-cwj.github.io/deskrelay-skills/kit/#batch) | [Worksheet skill](https://github.com/cjy-cwj/deskrelay-skills/releases/download/kit-v0.3.0/relay-worksheet-0.3.0.zip) · [Kit 0.3.0](https://github.com/cjy-cwj/deskrelay-skills/releases/download/kit-v0.3.0/DeskRelay-Kit-0.3.0.zip) |

## How can four downloads take 28 off the total?

Open the [sample report](https://cjy-cwj.github.io/deskrelay-skills/downloads/). Under 附件明细, choose 同名换包. An upload replaced `note-win.zip` under the same tag and filename. The old asset had 32 downloads, while the new asset ID has four. The replacement alone cuts the visible total by 28.

[![Fictional example. Start at 99, remove 32 with the old ZIP, add 4 for its replacement, 47 for a new release and 17 for existing files. End at 135.](release-example.svg)](https://cjy-cwj.github.io/deskrelay-skills/downloads/)

These **fictional snapshots** include a new release and growth on existing files. The total goes from 99 to 135, a net increase of 36. To check your own public repositories, save a JSON snapshot with 保存本次记录. Open that snapshot before the next lookup to compare asset IDs. [Counting rules and CLI examples](../downloads/README.en.md)

## Choose a package

- **Core** includes `relay-diff`, `relay-handoff` and `relay-page` for tables, handoffs and offline documents. [Checksums](https://cjy-cwj.github.io/deskrelay-skills/SHA256SUMS-0.1.2.txt)
- **Kit** adds `relay-worksheet`, `treeferry` and `studyloop`. It bundles fixed versions of TreeFerry 0.5.0 and StudyLoop 0.3.0. [Source versions](../kit/sources.mjs) · [Checksums](https://cjy-cwj.github.io/deskrelay-skills/kit/SHA256SUMS-0.3.0.txt)
- **Standalone** `relay-releases` 0.1.0 compares GitHub downloads. You can also install [TreeFerry 0.5.0](https://github.com/cjy-cwj/treeferry/releases/download/v0.5.0/treeferry-skill.zip) for ZIP filenames or [StudyLoop 0.3.0](https://github.com/cjy-cwj/studyloop/releases/download/v0.3.0/studyloop-skill.zip) to grade a quiz and compare backups. [Release tool checksums](https://cjy-cwj.github.io/deskrelay-skills/downloads/SHA256SUMS-0.1.0.txt)

For one skill, extract its directory under `.agents/skills/` in your project and start a new session. Check for an existing installation before replacing a skill. Local scripts require Node.js 22 or later. The browser demos run on their own.

```sh
# From the repository root. Use a fresh filename each time.
node downloads/relay-releases/scripts/run.mjs --sample --format html --out example.html
```

## Data and privacy

Comparisons and grading run locally. Looking up public releases sends the repository names to GitHub. Download counts can include retries and automated requests. They cannot tell you how many people use a tool. Review files before sharing them with an AI client.

[Report a small example](https://github.com/cjy-cwj/deskrelay-skills/issues/new?template=reproduce.md) using invented data. Omit personal paths, account details and private conversations. [Contributing](../CONTRIBUTING.md) · [Checks](https://github.com/cjy-cwj/deskrelay-skills/actions)
