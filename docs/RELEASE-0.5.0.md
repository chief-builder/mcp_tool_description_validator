# MCP Tool Description Validator 0.5.0

Capture a catalog once, validate it on another machine and compare results without reconnecting to the original server. Snapshot v1 and report v1 are separate JSON formats. The two supported MCP revisions remain 2025-11-25 and 2026-07-28.

## Install and verify

Keep your old package, source catalog and trusted policy. Download the package tarball, source ZIP and SHA256SUMS.txt from the same GitHub release into an empty directory. On macOS, run the following with Node 22.18+ or 24. On Linux, use `sha256sum -c SHA256SUMS.txt` for the checksum step.

```sh
shasum -a 256 -c SHA256SUMS.txt
npm install ./mcp-tool-description-validator-0.5.0.tgz
npx --no-install mcp-validate --version
```

Expect 0.5.0. Restart any service using the new build and confirm the version in GET /health and result metadata. Existing files, policies, CLI output formats and POST /validate still work. Upgrade readers before sending snapshots to POST /validate-snapshot. The new endpoint accepts an object with a snapshot and optional config. Only the host supplies the operator policy.

## Try a controlled change

In a fresh working directory under the installed project, run the following once. The snapshot command refuses to replace a destination. Shell redirection can overwrite reports.

```sh
npx --no-install mcp-validate snapshot node_modules/mcp-tool-description-validator/examples/polished-tools.json --out tools.snapshot.json
npx --no-install mcp-validate --snapshot tools.snapshot.json --report > before.json
npx --no-install mcp-validate --snapshot tools.snapshot.json --report --profile compliance > after.json
npx --no-install mcp-validate compare before.json after.json
```

Expect an unchanged input and a profile difference. The two evaluations have different settings, so `comparable` is false even if the findings match. A completed comparison exits 0. Use fresh validation with `--ci` and your trusted policy for admission. Recheck exception expiry on the evaluating host. A historical decision cannot grant access.

## Sharing and rollback

- Inspect snapshots before sharing. Raw tool definitions and extensions can contain private data. Integrity hashes detect edits but cannot authenticate the sender. Reports exclude raw tools and private reasons, though fingerprints can link observations.
- Local snapshots and reports have an 8 MiB limit. A large report can exceed the limit even if its input fits. HTTP requests have a smaller 1 MiB limit including the wrapper. Prefer local validation for larger catalogs.
- To return to 0.4.0, stop snapshot and report jobs, restore the previous binary and ordinary inputs with their matching trusted policy, then recheck a known passing and blocked case. Keep jobs stopped if the original inputs or required enforcement are unavailable. Never strip the snapshot envelope to bypass a rejection.
- For earlier versions, review [0.4.0 policy compatibility](RELEASE-0.4.0.md) and [0.3.0 scoring changes](RELEASE-0.3.0.md). Versions before 0.4.0 cannot enforce operator locks. Static checks do not measure agent behavior.
