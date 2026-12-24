# Advanced Guide: Splitting and Adding Config Sections

`fe` splits configuration along **authority boundaries** rather than file formats. Every config file exists because it has a distinct owner, change cadence, and blast radius.

## The built-in split

| File / Store | Owner | Cadence | Blast radius | Schema |
| --- | --- | --- | --- | --- |
| `platform.json` | Platform team | Rare | Whole platform (plugins, profiles, targets, auth) | `@fe/core/schemas/platform.schema.json` |
| `fe.json` | Module team | Per repo | One module's dev metadata and `platform` pointer | `@fe/core/schemas/module.schema.json` |
| `deps.json` | Platform team | Deliberate lockstep | External 3p npm versions (one-version policy; global or experimentation-backed) | `@fe/core/schemas/deps.schema.json` |
| `live.json` | Release / rollout owner | Frequent | Per-target live `@scope/fe-*` versions and routes (`fe liven` / `fe rollback`) | `@fe/core/schemas/live.schema.json` |
| `SourceStorage` | Storage adapter | On `fe publish` | Immutable source + per-version BOM (`pending` -> `complete`) + retention | Adapter-owned |

Every JSON config ships with a JSON Schema in `@fe/core/schemas/`. Reference it at the top of your file with `"$schema"` for editor validation and autocompletion:

```json
{
  "$schema": "https://fe.frustrated.dev/schemas/v1/live.schema.json",
  "target": "prod",
  "routes": {
    "/invoices": "@alacrium/fe-invoices@1.2.0"
  }
}
```

## When to introduce a new config section

Add a new config section (or separate file) when a concern has at least one of these traits:

1. **A different owner.** Security owns CSP allowlists; product owns feature flags; platform owns build profiles. Putting all three in `platform.json` turns one file into a PR bottleneck.
2. **A different approval gate.** A live route change (`fe liven`) needs fast rollback and automated checks. A 3p dependency upgrade (`deps.json`) needs cross-team verification.
3. **An external system of record.** If GrowthBook, LaunchDarkly, or a company policy service already owns a decision, give it its own adapter instead of mirroring its state into `platform.json`.

Do not add a new file if it duplicates state that already lives elsewhere (for example, `SourceStorage` already knows which versions exist, so `fe` does not keep a separate `catalog.json`).

## How to add a custom config section

1. **Define a JSON Schema** for your section so teams get validation where they author it. Publish it alongside your org plugin package.
2. **Create a CLI/server plugin** that reads your config section via a dedicated adapter (or remote service) and registers any hooks it needs (such as `release:before` to block invalid releases).
3. **Register the plugin in `platform.json`** under `plugins` (and `requiredPlugins` if every developer and CI job must enforce it).

```json
{
  "$schema": "https://fe.frustrated.dev/schemas/v1/platform.schema.json",
  "plugins": ["@your-org/fe-plugin-security-policy"],
  "requiredPlugins": ["@your-org/fe-plugin-security-policy"]
}
```

Keep `platform.json` small and boring. When a new operational concern grows its own owner or lifecycle, promote it to its own schema and plugin adapter.
