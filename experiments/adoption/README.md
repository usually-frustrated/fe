# Dispatch · extracting one report

Dispatch is a fictional order dashboard. Can the reporting team release on its own while dispatchers keep entering notes?

**Decision.** The extraction worked in both hosts. Keep the report local if separate releases have no value. Before a wider rollout, test recovery with unsaved work.

## What changed as the company grew

1. **One team.** The host lazy-loads a local revenue report. Two orders total $20.00. The dispatcher enters a note and uses Back to return to Orders.
2. **Reporting gets its own release.** Replace the local loader at one existing boundary. Leave the router and Orders implementation unchanged. Build the host once. The report now comes from a second origin.
3. **Independent update.** Publish 1.1.0 with an order count. Before selection, a new visit still shows the old total. After selection, fresh visits show “Revenue $20.00 · 2 orders”. The host file hashes stayed identical through the release drill.
4. **Add a release check.** A 1.2.0 candidate renames the required render export. Compilation and publication succeed. A browser preview rejects the candidate and the active report still works.
5. **Bypass the check.** Force 1.2.0 live. Reports fails. Orders and the note survive Back. Restore 1.1.0. A fresh visit succeeds. The broken tab keeps the failed selection until reload, which clears the unsaved note in both hosts.

## Local measurements

[CLI samples](native-results.json) · [Original pilot](results.json) · Chromium on macOS arm64 · six fresh browser contexts per case.

| Host | Delivery | First open | Next five median | Requests | Body bytes |
|---|---|---:|---:|---:|---:|
| HTML | Local | 1.1 ms | 1.0 ms | 1 | 273 |
| HTML | Extracted | 5.0 ms | 2.8 ms | 3 | 3,931 |
| Vite + React | Local | 0.9 ms | 0.9 ms | 1 | 197 |
| Vite + React | Extracted | 4.5 ms | 2.7 ms | 3 | 3,931 |

Timing runs from the route handler to synchronous DOM insertion, excluding initial shell load and paint. Requests count scripts and fetches after Orders is ready. Bytes are decoded response bodies. The remote path loads configuration, runtime and report. The compiler read two source files on the first visit and zero on subsequent visits.

Publication took 77 ms for HTML and 73 ms for Vite. Rollback through opening and checking a fresh page took 166.6 and 167.0 ms, up from 99.4 and 99.5 ms with the in-memory switch. The new measurement includes starting a CLI process and saving the selection. One recovery per host cannot isolate those costs. These small loopback samples do not predict production latency, organizational savings or incident duration.

## Where the work went

- [Host](host.ts) generates matched HTML and Vite production builds. React renders Orders in the Vite host. The report uses plain DOM in both. It already had a clean mount and cleanup contract. Untangling a coupled feature remains unmeasured.
- [Releases](releases.ts) uses the real CLI, source storage, default JIT compiler and browser runtime. The CLI now owns preview, activation, rollback and manifest serving. The helper shrank from 77 to 62 lines, counting blanks. It still serves the runtime, permits cross-origin requests on loopback and counts source reads. The CLI reads active routes and rollback history from the same `platform.json` in the serving workspace. The measurements above predate that change.
- [Runner](run.ts) opens a fresh context for each sample. The runner redirects one browser’s manifest request to the preview URL and checks the rendered result before calling `fe activate`. The CLI itself does not require that check. Open tabs cache their runtime configuration. A successful rollback for new visitors cannot establish recovery for existing tabs.

## Reproduce

From an installed checkout with Playwright Chromium available, run

```bash
bun experiments/adoption/run.ts
```

Set `CHROMIUM_PATH` for a custom executable. Bun runs Vite 7.3.1 for the temporary consumer only. Its first run may download Vite. The pilot binds loopback ports, prints JSON and removes its temporary workspaces. The compiler uses its usual temporary build cache. Timings vary. The assertions check behavior.

**Next experiment.** Start with a report that directly imports host state. Count the edits needed to extract it, then repeat rollback with a draft that must survive recovery.
