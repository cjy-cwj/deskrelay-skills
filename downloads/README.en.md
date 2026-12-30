# DeskRelay · GitHub release download counts

Open the [download history viewer](https://cjy-cwj.github.io/deskrelay-skills/downloads/trend/#en) and choose 2–60 snapshots. Inspect replacements and export CSV locally. Save all snapshots in one ZIP, then reopen it alongside new JSON files next time. [CLI examples](trend/README.md)

[Try the browser tool](https://cjy-cwj.github.io/deskrelay-skills/downloads/) · [Offline HTML](https://github.com/cjy-cwj/deskrelay-skills/releases/download/downloads-v0.1.0/Downloads.html) · [Skill ZIP](https://github.com/cjy-cwj/deskrelay-skills/releases/download/downloads-v0.1.0/relay-releases-0.1.0.zip) · [Checksums](https://cjy-cwj.github.io/deskrelay-skills/downloads/SHA256SUMS-0.1.0.txt) · [中文](README.md)

Compare uploaded release assets across two observations. The web interface and CLI messages are in Simplified Chinese. The standalone `relay-releases` skill includes machine-readable output. It is independent of the original DeskRelay and DeskRelay Kit bundles.

## A small example

Open the demo. The total goes from 99 to 135. A new release adds 47 downloads. A replacement file named `note-win.zip` adds 4. Counters on surviving IDs change by +17. The replaced ID previously accounted for 32 downloads, so the observable net change is +36. A rename keeps the original ID. A replacement starts a different counter.

## Collect and compare

Enter `owner/repo` in the browser. Select **查询下载量** to query GitHub and **保存本次记录** to save a snapshot. Next time query the same set of repositories and select **对比旧记录**. To work entirely offline, choose **打开本机记录** and open one or two saved snapshots. Times in the browser are shown in Beijing time. CSV and JSON keep the recorded offsets.

For an agent that reads project skills, extract the directory to `.agents/skills/relay-releases/` and start a new session. You can also run these commands inside the extracted skill with Node.js 22 or newer. No dependencies or credentials are needed.

```sh
node scripts/run.mjs --sample
node scripts/run.mjs --sample --format html --out example.html
node scripts/run.mjs --before assets/before.json --after assets/after.json --format json
node scripts/run.mjs --before assets/before.json --after assets/after.json --format details --out files.csv
```

For live counts, substitute the requested public repository. Repeat `--repo` for up to eight repositories under the same owner. Only this flag requests data from GitHub. Use a new output filename each time.

```sh
node scripts/run.mjs --repo owner/repo --format snapshot --out now.json
node scripts/run.mjs --after now.json --format summary --out totals.csv
node scripts/run.mjs --after now.json --format html --out downloads.html
```

Add `--before old.json` to compare an earlier snapshot. The two files must cover exactly the same repositories. The snapshot format is reusable. The JSON analysis format describes the comparison. An HTML report embeds the complete snapshots, including filenames and repository names. Review them before sharing. Older records without asset IDs use tag and filename matching and cannot prove whether a file was replaced.

## Interpretation

The tool reads [published releases](https://docs.github.com/en/rest/releases/releases#list-releases) and the [asset list](https://docs.github.com/en/rest/releases/assets#list-release-assets) without fetching the assets themselves. It includes prereleases and excludes drafts. It reports checksums, signatures and common manifests separately using filename rules. Visits, clones, Pages downloads and generated source archives are outside this measure. Retries and automation can affect counters. Unique users and total events between snapshots cannot be inferred.

Each snapshot is limited to 2 MiB. The query also limits requests, response size and item counts. Failure leaves the previous browser report intact. Records are checked for consistency, without verifying their origin. To build from the repository root, run `node --test` and `node downloads/build.mjs`. Files are written to `dist/downloads/`. [MIT license](../LICENSE).
