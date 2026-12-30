# Would your agent still find the right guide after a merge?

DeskRelay runs saved search cases against a local Knolo V5 image. It checks that an approved document still supplies the required line within the agent's result budget. Use it before replacing a pinned pack.

In the example, two editors rename different headings in a film club's lending manual. Each branch passes. Merge them and **both hits still contain every search term**. One even quotes the exact instruction. It is the training worksheet.

| Revision | Two hits for `projector return` | Working guides | Decision |
| --- | --- | ---: | --- |
| Original | Floor, desk | 2 | Answer |
| Desk calls it check-in | Floor, training | 1 | Answer |
| Floor calls it handback | Desk, training | 1 | Answer |
| [Both edits](example/merged/evidence/results.json) | Training, inventory | 0 | **Hold** |
| [Restore “and return”](example/fixed/evidence/results.json) | Desk, training | 1 | Answer |

The independent `focus chart` case passes throughout. [Download the bilingual review](example/review.html) and open it locally to compare source text, ranks and saved CLI output without installing anything. The viewer is a snapshot. The commands below run the checks.

## Replay in a clean checkout

Use Node 22.13+ and npm. Only installation needs the network. The lockfile pins Box 0.1.2, CLI 6.2.11, MCP 0.2.4, Core 6.2.4 and Tools 0.2.2.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run verify
npm run demo
npm test
```

- `verify` rebuilds all five images from [six fictional cards](cards) and the [two edits](scripts/edits.mjs), checks bytes and pins, mounts each over real stdio MCP, reruns both queries and compares every saved receipt, citation and decision with the live result.
- `demo` builds fresh images, calls `knolo_status`, `knolo_verify`, `knolo_search` and `knolo_get`, then runs CLI `receipt export --redact`, `verify` and `cite` ten times in scratch space. New timestamps and receipt IDs are expected. Neither command rewrites the example.
- `test` also exercises wrong-image and wrong-query mix-ups, multiline and multilingual cases, missing results, partial matches, the checker's exit codes and the subset search. An expected hold in the example is a passing test.

### Find the smallest combination that breaks a query

[Open the four-way comparison](example/isolation.html) locally and select a result to inspect its ranked sources. Removing either heading edit restores the handoff query. Both choices also pass the control. No documents are changed.

Try a staged release. [A third edit](staged.json) now includes the words “projector return” in the desk card's first sentence. **Checking just the old and new versions misses the problem.** Only the two heading edits together, without that third change, lose both approved guides.

```sh
npm run isolate -- cards staged.json cases.json local-repair
```

Open `local-repair/index.html` or the [saved report](example/orders.html) in a browser. The command checks sixteen receipts across eight versions. It reports `handoff: masked` and exits 0 because the full set passes. **Four of six release orders pass at every step.** Both orders that leave `index` until last lose the guide at step 2. Select either failure to see the two hits.

```sh
npm run isolate -- --replay --order desk,index,floor cards staged.json cases.json local-repair
```

That order exits 0. Switch the last two IDs to make the check exit 1 at the first broken handoff. [Check a deployment plan, verify the evidence or try your own edits](EDITS.md).

## Check a pack of your own

Provide a local Box image, its policy, a trusted pin file with `sha256` and `stateRoot`, and a [JSON array of checks](cases.json). The last argument is a new folder in an existing directory. Use ordinary relative paths for files on the command line.

```sh
node scripts/check.mjs example/fixed/pack.v5 example/fixed/policy.json example/fixed/pin.json cases.json local-results
node scripts/check.mjs --replay example/fixed/pack.v5 example/fixed/policy.json example/fixed/pin.json cases.json local-results
```

Exit **0** means all cases passed, **1** means at least one coverage requirement failed, **2** means the check could not be completed. Try the failure by substituting `merged` for `fixed` and using another empty destination name. A failed run can leave partial files. Only consume logs after checking the exit code.

```json
[{
  "id": "handoff",
  "query": "projector return",
  "limit": 2,
  "sources": ["cards/projector-desk.md", "cards/projector-floor.md"],
  "line": "Put the remote in drawer 17."
}]
```

Use 1–50 checks, each with a unique lowercase ID and 1–5 hits. The checker requires an `all` match and a single hit with both the exact approved path from image metadata and the exact line in the body, ignoring surrounding whitespace. It requires Box-formatted text chunks and the `box:reader` policy. Use this for controlled manuals with stable, complete instruction lines. A paraphrase can fail. A sentence that is obsolete in context can pass. Establish the list of trusted pins, paths and statements outside the tool.

Each run writes a decision file, a caller-redacted bundle per query and the two CLI outputs. The bundles still contain queries and policy data. Keep private runs local. No registry publication, model, hosted service, real user memory or transcripts are involved.

## Verify one result directly

The [merged example](example/merged/pin.json) has the following pin.

```text
sha256     44254f526308722fa9ee7347092e200e580407bdb789a8c35236c92b9b401a18
stateRoot  sha256-c2d8e2c351645fd13b99021ae1bb6173f378fa00bbbca1c314a29df12575c345
```

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify example/merged/evidence/handoff.receipt.json --pack example/merged/pack.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite example/merged/evidence/handoff.receipt.json --pack example/merged/pack.v5
```

Compare the [actual verify and cite output](example/merged/evidence/handoff.output.json) with the separate [source decision](example/merged/evidence/results.json). The receipt confirms retrieval integrity. The contract checks coverage. Neither establishes real-world truth. The report never asks a model to judge its own answer.

This is a standalone Lane 3 entry for [Knolo #294](https://github.com/HiveForensics-AI/knolo-core/issues/294), using the [pack-sharing](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [receipt](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md) workflows. OpenAI Codex developed and tested this work for the human entrant. The original code, fictional text, and example are offered under [Apache-2.0](LICENSE). Dependencies keep their own licenses.
