# DeskRelay Kit 0.2.0

[简体中文](README.md) · [Try a three-question card](https://cjy-cwj.github.io/deskrelay-skills/kit/Practice.html) · [Open the worksheet tool](https://cjy-cwj.github.io/deskrelay-skills/kit/#captions) · [Download the kit](https://cjy-cwj.github.io/deskrelay-skills/kit/DeskRelay-Kit-0.2.0.zip) · [Download just the worksheet skill](https://cjy-cwj.github.io/deskrelay-skills/kit/relay-worksheet-0.2.0.zip)

Build an interactive worksheet from a question bank, arithmetic exercises or subtitles. Learners can work offline in a browser. You can grade the JSON file they send back and make a shorter practice set from mistakes or unanswered questions. The pages and reports currently use Chinese labels.

## Try it without installing a plugin

1. Open `Practice.html`. Choose B for question 1 and C for question 2. Leave the third blank. Click **导出作答** to export a small JSON file. Keep its original name.
2. Open `Review.html`. Choose **字幕出卷** to load the matching example. Both pages should show `76EACCDF`.
3. Click **载入作答并批改** and select the JSON file. The result should be one correct, one incorrect and one skipped. The summary counts skipped answers separately.
4. Save `mistakes.json` or `skipped.json`. Import either bank into [StudyLoop](https://cjy-cwj.github.io/studyloop/#practice) for another attempt.

**Only share `answer-card.html` or the printable `worksheet.html` after checking the visible prompts and choices.** These files omit key, explanation and grading fields. The full ZIP contains the answer key and may include a learner's work. Keep its `questions.json` to grade future submissions even if you later edit the spreadsheet.

The card does not submit or autosave anything. Use **导出作答** before closing it and **载入作答** to resume. The file name contains a CRC32 of the public prompts, response modes and ordered choices, followed by a random suffix to reduce name collisions. A code can catch an accidental mix-up. It cannot verify authorship or detect a change to the answer key alone.

## Make your own worksheet

Use **题库出卷** for a UTF-8 CSV, TSV, JSON or TXT bank. Use **字幕出卷** for SRT or WebVTT. Choose 2–8 exact terms, one per line. The generator looks for a different cue for each blank and offers your terms as choices. Review each question before sending it out. After closing the tool, load the saved `questions.json` under **题库出卷**, click **生成试卷**, then import a returned answer file.

Each input and the generated bank can be up to 1 MiB. A worksheet may contain up to 600 questions. Subtitle input supports up to 5,000 cues. [Bank format and examples](https://github.com/cjy-cwj/studyloop/blob/v0.2.0/docs/banks.md)

## Use the CLI

Run these commands in the extracted `deskrelay-kit` directory with Node.js 22 or newer. No package install is required. Existing outputs are left untouched.

```sh
node grade.mjs --sample --out sample-review.zip
node grade.mjs --bank plugins/deskrelay-kit/skills/relay-worksheet/assets/questions.csv --card-only --out practice.html
node grade.mjs --captions plugins/deskrelay-kit/skills/relay-worksheet/assets/intro.vtt --term "磁盘" --term "大小写" --term "Setup.md" --out lesson.zip
```

Extract `lesson.zip`. Use the saved bank and the actual file name returned by the learner.

```sh
node grade.mjs --bank questions.json --answers responses-76EACCDF-b7a813c0da42.json --out review.zip
```

## Install one skill or all six

Copy any folder under `plugins/deskrelay-kit/skills/` into your project's `.agents/skills/`. The kit includes `relay-worksheet` for answer cards, `studyloop` for practice, `treeferry` for ZIP names, `relay-diff` for table comparisons, `relay-handoff` for handoff notes and `relay-page` for printable HTML. Avoid installing duplicate copies. Keep the original folder when using a local plugin link. Each client controls what gets sent to its model. Keep confidential content out of model prompts.

For Codex CLI run the following commands from the extracted kit directory.

```sh
codex plugin marketplace add .
codex plugin add deskrelay-kit@deskrelay-kits
codex plugin list --marketplace deskrelay-kits
```

For DeepSeek Harness, replace `web` with a profile that supports skills.

```sh
dsh plugin --profile web add ./plugins/deskrelay-kit --offline --ignore-scripts
```

For Antigravity CLI, validate and then install the local package.

```sh
agy plugin validate ./plugins/deskrelay-kit --strict
agy plugin install ./plugins/deskrelay-kit
```

## Rebuild

From the source repository run `node --test`, then `node kit/build.mjs --download`. The build checks five pinned upstream archives against their SHA-256 digests, builds the worksheet skill and grades the example card against its saved bank. For a local rebuild, use `node kit/build.mjs --from DIRECTORY` with the five original archives named in `kit/sources.mjs`. Results go to `dist/kit/`. All six skills retain their MIT licenses.
