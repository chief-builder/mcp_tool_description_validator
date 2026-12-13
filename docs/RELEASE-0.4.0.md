# MCP Tool Description Validator 0.4.0

A team can now lock the settings used to validate a catalog and accept a temporary local exception without changing the measured quality of the tool. Existing unversioned configurations remain supported. No additional service or model key is needed.

## Reading a result

| Question | Field | What to check |
|---|---|---|
| Did the implemented MCP checks pass? | `specificationStatus` | Require `pass` for a strict protocol gate. Empty catalogs are incomplete. |
| Did validation produce any effective errors? | `valid` | False if any remain, even when accepted by an exception. |
| May a locked job proceed? | `policyDecision.allowed` | True when no unexcepted error remains. This field is absent on unlocked runs. |

A matching exception can leave `valid: false`, the original error and a score of 91 in the report while allowing CI to proceed. SARIF consumers still see the error. Check both decisions when the pipeline requires both.

## Upgrade from 0.3.0

1. Keep copies of the current package, ordinary configuration and request templates. Upgrade the readers and HTTP service first. Use Node 22.18+ or Node 24. Install the supplied archive locally with `npm install ./mcp-tool-description-validator-0.4.0.tgz` in your consumer project.
2. Run existing inputs unchanged. Check version 0.4.0 in the CLI, HTTP health response and result metadata. Compare findings and scores for a known passing and failing catalog. The optional numeric field `policyVersion: 1` selects the configuration grammar independently of `specVersion`. Version 0.3.0 rejects that field.
3. To lock validation, create a protected local JSON file containing `{"policyVersion":1,"lock":true}`. Supply it through `--policy` or the trusted host option `operatorPolicy`. Locked runs skip ambient discovery. Explicit files, flags and request settings must each agree with the locked settings. A conflicting configuration exits 2 or returns HTTP 400. HTTP requests cannot supply operator settings, including at the request root.
4. Review a locked report before granting an exception. Copy its catalog digest, specify the exact unique tool name, registered local rule, ID, reason and UTC expiry. Follow the [operator example](../README.md#temporary-exceptions). The digest binds the evaluated catalog and target revision. It does not authenticate the source. Changes to order can require renewed review. Protect the launcher and the policy file and keep the host clock accurate.
5. Check a permitted run and a rejected override. Restart a running service after operator changes. Exceptions stop applying at the expiry instant. Specification findings, incomplete checks and rule execution failures remain ineligible.

### Smoke test from the source tree

Run `npm ci` and `npm run build` first. From the project root, use a disposable policy file.

```sh
policy=$(mktemp)
printf '%s\n' '{"policyVersion":1,"lock":true}' > "$policy"
node bin/mcp-validate.js --version
node bin/mcp-validate.js examples/polished-tools.json --policy "$policy" --format json --ci
node bin/mcp-validate.js examples/polished-tools.json --policy "$policy" --profile compliance --ci
echo "$?"
rm -f "$policy"
```

Expect 0.4.0, a successful locked evaluation and a profile conflict with exit 2. The final validation deliberately fails. Run it in a shell that continues after a nonzero exit.

### TypeScript consumer

```ts
import { validate, type OperatorPolicy, type ToolDefinition } from 'mcp-tool-description-validator';

export async function allowCatalog(tools: ToolDefinition[]): Promise<boolean> {
  const operatorPolicy: OperatorPolicy = { policyVersion: 1, lock: true };
  const result = await validate(tools, { operatorPolicy });
  return result.specificationStatus === 'pass' &&
    result.policyDecision?.allowed === true;
}
```

## Rollback and limitations

For ordinary jobs, restore the previously verified unversioned configuration and request templates, then restore the previous package and rerun the same catalog. For protected jobs, stop execution before downgrading. Version 0.3.0 cannot enforce the lock. Keep protected jobs stopped until a compatible reviewed binary and policy are available. To revoke one exception without a downgrade, remove its record, restart the service and confirm the error blocks again.

For an upgrade from 0.2.0, also review the [0.3.0 changes](RELEASE-0.3.0.md), especially nullable maturity scores, empty catalogs and discovery limits. This release keeps the two existing MCP targets. Rule examples are sampled evidence. Static validation cannot establish how often a model will choose a tool.
