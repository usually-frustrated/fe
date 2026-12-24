# Runtime instrumentation

## Gap

The screen opened. Did its data arrive?

## Proposed contract

A new **runtime event** would identify its producer, module release, environment, operation, phase, timestamp and trace ID. A span ID pairs start and finish events. A parent span ID connects nested work.

Record success, failure or cancellation at completion. Measure elapsed time with a local monotonic clock. Mark simulated operations explicitly. Omit credentials, request bodies and personal records.

Emitters must tolerate an absent or failing collector. Missing completion events leave the outcome unknown.

## Example

The new Ledgerline trace would record a successful Invoices mount and a separate failed SDK request. Its simulated CDN timing would stay out of measured network latency.

## Conformance checks

- Interleave two requests. Pair their events by trace and span IDs.
- Drop a completion event. Verify that the collector reports an incomplete span.
- Disconnect the collector. Verify that navigation still works.
- Include a token in a request. Verify that exported events omit it.

## In fe today

The [demo SDK](../../sandbox/alacrium-sdk/src/index.ts) emits `alacrium:trace` browser events with request IDs, stages and elapsed times. The [trace panel](../../sandbox/alacrium-host/src/trace.ts) displays those events locally.

## Features

The new events would connect request traces, error attribution and [runtime graph](graph.md) updates.
