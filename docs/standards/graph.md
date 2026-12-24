# The frontend graph

## Gap

Which declared dependencies did this visitor load?

## Proposed contract

The new **graph** would distinguish three kinds of evidence.

| Question | Evidence | Scope |
| --- | --- | --- |
| What was written? | Import or export declaration | Source revision |
| What was deployed? | Resolved module and asset | Release and environment |
| What executed? | Load, mount or call event | Session and time window |

Each new edge would record its endpoints, relationship, evidence kind, scope and evidence reference. Keep the direction explicit. A consumer imports a provider. A host mounts a screen. A request calls a service.

Report missing evidence as unknown. Keep simulated activity distinguishable from observed production traffic.

## Example

Invoices and Reports both import the SDK. A new graph query for a session that opened only Invoices would show both declared consumers and one observed screen mount.

## Conformance checks

- Resolve a different SDK in staging. Verify that production edges remain unchanged.
- Remove the session events. Verify that the observed mount becomes unknown.
- Follow a consumer edge back to its source revision.

## In fe today

`fe inspect --json` reports manifest declarations. The [runtime](../../packages/runtime/src/platform.ts) resolves declared dependencies. The [Ledgerline graph](../../sandbox/alacrium-host/src/graph.ts) draws fixed relationships and updates states during navigation and simulated requests.

## Features

The new graph would support impact analysis, a live visualizer and [agent discovery](agents.md).
