# Module contracts

## Gap

Who owns the CSV function that Invoices and Reports share?

## Proposed contract

A new **micro-module** (MM) contract would identify a release boundary and describe its public exports. Each export declares its name, inputs, outputs, errors and any cleanup obligations. A host can supply a description alongside an existing ES module.

A **nano-module** (NM) would expose a related entry point under its parent’s ownership and release. A named export alone carries no claim of shared implementation.

## Example

Reports could expose `exportCsv` alongside `render`. An optional overlap check would divide implementation bytes reachable from both exports by the bytes reachable from `exportCsv`. Count each source span once per set. Exclude third-party code and organization-designated utilities from both sets.

If 600 of 800 eligible bytes are shared, the result is 75%. The organization chooses its threshold. Check API compatibility separately.

## Conformance checks

- Remove an export used by Invoices. A compatibility check must identify the consumer and missing export.
- Reject an NM declaration with a different release from its parent.
- When measuring overlap, report an empty denominator as unknown. Adding a shared external library must leave the result unchanged.

## In fe today

[`load`](../../packages/runtime/src/platform.ts) checks for a callable `render` on routed modules. Ledgerline imports its [SDK](../../sandbox/alacrium-sdk/src/index.ts) directly.

## Features

New contract checks would support consumer previews and help teams spot unrelated libraries bundled into an existing MM.
