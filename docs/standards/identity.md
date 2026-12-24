# Module identity and discovery

## Gap

Can a module change hosts without breaking imports?

## Proposed contract

A new **discovery record** would separate the name consumers use from the location a resolver fetches.

- Preserve the full name, including any organization scope.
- Record the origin, resolved revision and browser entry URL when known. Mark unavailable information as unknown.
- Accept any browser-compatible ES module by URL. For source repositories and packages, resolve a browser entry before offering it for import.
- Return metadata without running the module. Report ambiguous names and unresolved entries explicitly.

## Example

A community catalog could list `csv-writer` at a jsDelivr URL. Alacrium could point the same name at its own copy while retaining the upstream package and revision. A GitHub source URL alone would leave the browser entry unresolved.

## Conformance checks

1. Register `@a/format` and `@b/format`. Look up both and verify distinct results.
2. Change a module's delivery URL. Query the original name and verify the origin survives.
3. Discover a module with a top-level side effect. Confirm that discovery leaves the side effect untouched.

## In fe today

[`resolveDeps`](../../packages/runtime/src/platform.ts) looks up registered specifiers and versions in the host configuration.

## Features

A new catalog search would let a developer or agent compare community and internal modules before adding another implementation.
