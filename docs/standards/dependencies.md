# External dependency governance

## Gap

How can teams avoid conflicting libraries without waiting for central approval?

## Proposed contract

A new **shared catalog** would record one selected release per external package, its responsible team and its consumers. Participating tools use the same catalog snapshot for local development, verification and compilation.

- Record direct imports and transitive dependencies. A peer requirement asks the consumer to supply a compatible dependency. Record any need for the same runtime instance separately.
- Reuse an existing selection when compatible. Report conflicting constraints with the paths to both consumers.
- Let a team register a new package by accepting ownership and passing published checks. Route conflicts to affected owners.
- Keep version selection independent of NATIVES provider discovery.

## Example

Reports adds a CSV library. The CLI could show an existing choice, its owner and the modules that use it. If no entry exists, Reports could own the addition. A later upgrade would check Invoices too if it adopts the library.

## Conformance checks

- Resolve the same snapshot locally and in CI. Compare selected revisions, including transitive packages.
- Introduce incompatible requirements. Verify the resolver reports both paths without silently selecting a second release.
- Request a shared instance. Verify object identity across consumers.

## In fe today

[`resolveDeps`](../../packages/runtime/src/platform.ts) traverses registered dependencies and skips previously resolved specifiers. A repeated name alone gives no evidence that every incoming constraint matches.

## Features

New CLI and graph views would surface reuse, duplicate copies, affected teams and migration progress. Whether to permit temporary exceptions remains an organizational decision.
