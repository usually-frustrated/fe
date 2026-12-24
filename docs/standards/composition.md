# Browser composition and interoperability

## Gap

How does a host display an ES module after importing it?

## Proposed contract

A new **composition** standard would describe two independent operations.

1. **Import** resolves a requested entry and its dependencies to browser-compatible ES modules. Preserve the public export names. Report unresolved imports and conflicts before activation.
2. **Mount** supplies a container and props to a UI entry. Accept a cleanup function. Run cleanup once before replacing the mounted screen. An adapter may provide this interface for an existing component.

A utility needs only the first operation. A component can use any framework.

## Example

Reports could import a formatter from unpkg. A new Native Federation adapter would read a remote’s `remoteEntry.json`, translate its exposed entries and check shared requirements before mapping URLs. A framework component might still need a mount adapter.

## Conformance checks

- Import a utility with no `render` export. A mount attempt must explain the missing UI contract.
- Switch from Invoices to Reports. Verify that Invoices releases its listeners exactly once.
- For a federation adapter, reject an incompatible shared requirement and identify the remote and dependency.

## In fe today

[The runtime](../../packages/runtime/src/platform.ts) resolves dependencies, injects import maps and imports a routed module. [Ledgerline](../../sandbox/alacrium-host/src/app.ts) invokes its cleanup function. Native Federation interoperability remains unverified.

## Features

New adapters would let teams introduce existing modules incrementally and test each integration independently.
