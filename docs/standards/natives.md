# NATIVES

## Gap

How can a request wait for authorization while tracing stays optional?

## Proposed contract

**NATIVES** describes how frontend capabilities cooperate in a single app or across micro-frontends. The seven families are Networking, Authentication and authorization, Telemetry, Internationalization and regional policy, Visuals and accessibility, Experimentation, and State management.

A new contract would let each capability work independently of package names, version policy and the host framework.

- A provider declares operations, scope and a disposal action.
- A consumer discovers available providers or requests activation on demand. A missing required provider blocks the dependent operation.
- Scopes can cover the app, a page, a flow or one operation. Choose the nearest matching scope. Report ties explicitly.
- Observers receive the current selection and subsequent changes. Detach old hooks before binding replacements.

## Example

Networking could attach tracing when Telemetry appears. After sign-out, it could still fetch public data. It must decline a protected invoice request without Auth. The service still enforces access.

## Conformance checks

1. Run without a registry or package manager. Load Telemetry twice in succession and verify one trace per request.
2. Override a language provider for one page. Leave the page and verify Visuals returns to the enclosing locale.
3. Remove Auth and verify no protected request leaves the client.

## In fe today

[Ledgerline’s SDK](../../sandbox/alacrium-sdk/src/index.ts) calls authorization directly and emits trace events.

## Features

A new optional SDK would offer `provide`, `discover`, `require` and `observe`. Adapters could connect existing libraries to these operations.
