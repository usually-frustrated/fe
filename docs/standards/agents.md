# Agent discovery

## Gap

How can an agent find a CSV exporter in another repository?

## Proposed contract

A new **discovery interface** would let developers, agents and pipelines ask the same questions through a CLI. Its first operations would search by capability, inspect a module and list consumers.

Each new read-only query would accept an explicit environment and revision or release. Structured output would include a schema version, scope, matches, evidence references and coverage. Each match would identify the module, relevant export and owner when known.

A successful search with no matches returns an empty list. Invalid input, access denial and unavailable data require distinguishable errors and nonzero exit codes. Apply the caller's access rights before returning results.

## Example

A new query for CSV export in Ledgerline would show an accessible Reports export if one existed. Partial coverage would warn the agent that other implementations might exist.

## Conformance checks

- Repeat a query against a fixed snapshot. Compare identifiers and ordering.
- Distinguish a complete empty result from an inaccessible registry.
- Verify that a restricted module's name stays private.

## In fe today

[`fe inspect [specifier] --json`](../../packages/cli/src/plugins/inspect.ts) reports configured routes, package versions, declared dependencies and direct consumers. The output identifies the manifest as evidence. Capability search, source analysis, environment selection and runtime queries remain proposals.

## Features

New CLI queries would support reuse suggestions and pre-change impact checks against the [graph](graph.md). MCP remains deferred until a client needs access without a shell.
