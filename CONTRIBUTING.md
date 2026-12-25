# 参与 DeskRelay

欢迎用中文或英文反馈。请给出客户端、安装方式、Node.js 版本、最小示例、预期和实际结果。只用合成数据。不要贴真实聊天、密钥、私有文件或业务导出表。

One regression test with a small synthetic input is especially helpful. Examples include reordered exports, a literal spreadsheet cell, or Markdown whose text changes after conversion. Keep each skill usable by itself.

```sh
node --test
node scripts/build.mjs
```

- The plugin root is `plugins/deskrelay/`. Each skill has its own instructions, runnable script and sample assets. Changes to CLI behavior should also update the example and browser behavior.
- The browser shares pure modules from the skills. Keep file access in `run.mjs`. The browser build accepts top-level named exports from self-contained modules.
- Use `node scripts/build.mjs --preview` for a local HTML preview. Test at narrow widths, check keyboard access and verify an export using the finished file.
- For releases, update the version in the package manifests, download examples and documentation. The build includes only explicitly listed files. Verify the ZIPs in a separate folder before publishing. Never include local profiles, keys, private fixtures or generated user reports.
- Preserve versioned download URLs on the Pages branch. Before a version bump, append the outgoing checksums to `site/previous-checksums.txt`. The build emits a current version file and an aggregate manifest for older download links.
- No credentials or model calls are needed to run the test suite. Use an isolated profile to test installs. Report the client and which installation steps you verified.
