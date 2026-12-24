# Trust and provenance

## Gap

Who published a module, and which inputs produced it?

## Proposed contract

A new **provenance record** would bind a module identity, publisher, immutable input reference and output digest to an authenticated statement. For compiled modules, include the [build inputs](source.md). For external assets, record the resolved origin and digest. Mark unknown source explicitly.

A host defines which publishers and origins it accepts. Verify the statement and the publisher's authority for the module before activation. Verify bytes against the trusted digest before execution. An origin or a matching hash alone cannot establish publisher authority.

## Example

A new Ledgerline policy would allow the Reports team to publish Reports. A valid statement from that team for the host shell would still fail authorization.

## Conformance checks

- Change one byte of an approved asset. Verify that execution stops.
- Substitute a publisher outside the allowed scope. Verify that activation fails.
- Supply a CDN asset without build evidence. Verify that its source remains unknown.

## In fe today

The [manifest types](../../packages/core/src/types.ts) describe module URLs and dependencies. The [runtime](../../packages/runtime/src/platform.ts) constructs import maps without checking publisher statements.

## Features

The new records would support release audits, external module admission and investigation of unexpected changes.
