# Source distribution and recompilation

## Gap

Who can rebuild an old release for new browsers?

## Proposed contract

The new **source release** would identify a module, an immutable source snapshot, an entry point and a dependency selection. A distributor could store the snapshot anywhere a compiler can retrieve and verify it.

Each new **build** would record the release, compiler, ordered plugins, options and browser target. Any change to those inputs would require a new cache key. A published asset URL must keep returning the same bytes.

A browser-ready module can participate in composition without supplying source. Recompilation requires source access.

## Example

A new Ledgerline build would target newer browsers using the same Invoices source. The previous build would remain available to open tabs.

## Conformance checks

- Change just the browser target. Verify that the build key changes.
- Corrupt a source file. Verify that compilation stops before plugins run.
- Request the previous URL after promotion. Compare the bytes with the original response.

## In fe today

[`fe publish`](../../packages/cli/src/plugins/publish.ts) uploads source and package metadata. The [JIT compiler](../../packages/compiler/src/index.ts) compiles on request and caches by slug, version and path. Its cache key omits compiler settings.

## Features

The new record would support fleet-wide rebuilds, CDN caching and rollback. [Provenance](trust.md) connects each output to its inputs.
