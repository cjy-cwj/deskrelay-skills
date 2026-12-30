# Isolate an edit interaction

A reviewer has a few proposed changes to a shared guide. Which combinations preserve every saved query? Which edits could be held back for the next release? This command uses the same Knolo Box build, stdio MCP queries, result checks and redacted CLI receipts as [the five-release example](README.md).

## Lose a guide

From the repository root after installing the pinned dependencies, run this command on its own.

```sh
npm run isolate -- cards merge.json cases.json local-merge
```

**Exit 1 is expected.** The last subset fails the handoff query. Open `local-merge/index.html` and select the failed result. The workshop note contains the target line, but the lending desk and floor guides are both absent. Either one-edit rollback passes every check. The command records those alternatives and leaves the source files alone.

```text
4 images, 8 verified receipts
handoff: regression | minimal failures: desk + floor
control: stable
All checks pass without floor (subset-1)
All checks pass without desk (subset-2)
Final version: HOLD
```

To check the evidence again, use the same inputs and existing output folder.

```sh
npm run isolate -- --replay cards merge.json cases.json local-merge
```

The replay rebuilds each image, checks bytes, policy and pins, runs fresh searches, verifies the existing receipts with the CLI and compares the saved decisions and report. Expect exit 1 again.

## The endpoint check that misses it

```sh
npm run isolate -- cards staged.json cases.json local-repair
```

Here `desk` and `floor` change the headings. The edit called `index` adds the search phrase to the first sentence of the desk guide. The original, the final release and all three individual edits pass. Seven of eight versions pass both queries. Shipping the two heading edits first would still break the handoff. The run exits 0 with a `masked` warning. Ship all three together or apply the sentence change first if those are the versions you reviewed.

## Use your own cards

```text
node scripts/isolate.mjs [--replay] CARD_DIRECTORY PLAN.json CASES.json OUTPUT_DIRECTORY
```

1. Use a small set of redistributable Markdown files under a common license. Start from [merge.json](merge.json). Set `license` to the existing SPDX identifier for your files. This value is passed to the local Box export check. The tool cannot determine your rights.
2. List the exact filenames in `cards`. Supply 1–32 regular UTF-8 files of up to 64 KiB each, named with lowercase ASCII slugs ending in `.md`. No subfolders or file discovery. CRLF is normalized to LF.
3. Supply 1–4 independent edits. Each has a unique `id`, a listed `card`, one complete original line in `from` and its replacement in `to`. The original line must occur exactly once in that file. Different edits can affect different lines of one file. Locations are resolved against the original before applying any changes.
4. Supply [query checks](cases.json) using the `cards/filename.md` source paths. Keep the cases fixed. A passing hit must satisfy the [source and line requirements](README.md#check-a-pack-of-your-own) to count. Up to 64 case evaluations per run are supported. Three edits allow eight checks and four edits allow four.
5. Use a new output folder with an existing parent. Standard runs refuse to overwrite it. Replay requires the original cards, plan, cases and the complete results directory.

## Interpret the result

With *n* edits and *q* cases the tool builds 2ⁿ images and checks *q* × 2ⁿ receipts. A subset number is a bit mask. The first edit has weight 1, the second 2, then 4 and 8. Subset 0 is the baseline. Look in `subset-N/evidence/` for the exact query, hits, CLI results and receipt for each case. Fresh runs normally generate different receipt IDs and times.

| Case status | Meaning |
| --- | --- |
| `stable` | All subsets pass. |
| `regression` | The baseline passes and the full change fails. |
| `masked` | The baseline and full change pass. At least one intermediate subset fails. |
| `preexisting` | The baseline and final version both fail. |
| `recovered` | The baseline fails and the final version passes. |

For a passing baseline, `decision.review[].minimal` in `diagnosis.json` lists each failing subset whose **every proper subset passes**. A failure can disappear when an edit is added and reappear after another edit. The tool checks every smaller subset explicitly. For a failing baseline it makes no new attribution.

When the full version fails, `decision.rollback` lists every tested option that satisfies **all** cases while removing the fewest edits. It is empty when no tested option passes or the full set already passes. These are measured alternatives for the supplied contracts. Editorial quality, facts and untested queries still need review.

Exit 0 means the final combination passed. Exit 1 means at least one final check failed. Exit 2 means the run is incomplete or inconsistent. Discard partial results after exit 2. Only use a diagnosis from a completed run. CI for staged rollouts can also reject nonempty `failures` arrays.

Output includes complete image copies, local policy, queries, proposed edits and the required text. Keep your own runs local. Caller redaction does not remove the content. The tool invokes no hosted search, model or publication service.
