# fe · roadmap

No dates or time estimates here. This document records where `fe` came from, where it is today, and what to build next (in order or in parallel).

## Where we came from

1. **Monorepo foundation (`b1e6d55` → `1370079`).** Started from an empty repo, set up Bun workspaces, Nx, and strict TypeScript boundaries.
2. **Core runtime packages (`5e018b9`).** Built `@fe/core`, `@fe/specifier`, `@fe/runtime`, `@fe/compiler`, `@fe/cli`, and `@fe/jit-plugin-solid`.
3. **Pruning dead code (`a77e887` → `a2a74a7`).** Removed unused scaffolding and no-op packages, moved typecheck to `tsgo` under Nx 23, and reconciled agent docs.
4. **Source-first release safety & sandbox.** Added `preview` / `activate` / `rollback`, `fe inspect`, the Ledgerline sandbox, concept pages, and draft standards.
5. **Vision reset & core hardening (`e33e2e3`).**
   - Distilled `VISION.md` in plain technical English (7 parts, 3 rules, two separate configs, build profiles vs deploy targets, NATIVES as an optional layer on top).
   - Added semver conflict detection (`resolveDependencyGraph`), atomic release gating (`release:before`), and required plugin checks (`requiredPlugins`).
   - Added core schemas and helpers (`FePlatformConfig`, `FeModuleConfig`, `Provenance`, `AuthProvider`, `parsePlatformUri`, `createProvenance`, `resolveTargetProfile`) and profile-separated JIT cache keys (`/bundle/<profile>/<name>/<ver>/<file>`).
   - Simplified and published the docs homepage live at [fe.frustrated.dev](https://fe.frustrated.dev) with `llms.txt` and Cloudflare caching headers.

## Where we go from here

Work is grouped into **sequential** steps (each unlocks the next) and **parallel** tracks (can happen independently once the sequence reaches them).

### Stage 1 — Finish wiring what is already designed (DONE)

1. ~~**Wire `--platform` and `fe --platform <uri> init`.**~~ Done: `.fe/platform.json` cache (gitignored) with `ETag` / `If-None-Match` (`304`) revalidation and `github:` / `http(s)` / local file support.
2. ~~**Wire `--target` and `--profile` flags into `preview`, `activate`, `rollback`, and `serve`.**~~ Done (`09d683f`, `cf1bfaf`).
3. ~~**Record `Provenance` on every output.**~~ Done on publish/preview/activate/rollback (`cf1bfaf`) + `ETag`/`304`/`Link: rel=modulepreload` + `X-Fe-Bun-Version`/`X-Fe-Jit-Plugins` headers in `@fe/compiler`.
4. ~~**Enforce `fe.config.json` separation.**~~ Done: `@fe/core` JSON Schemas (`platform.schema.json`, `module.schema.json`), `fe.json` auto-loader, and publish BOM skipping `.env`/`.env.*`/`node_modules` (`86800a0`, `cf1bfaf`).

### Stage 2 — Streamline the developer workflow (in progress)

- ~~**Remove `fe new` templates and `fe link` from core.**~~ Done (`418c851`). `sandbox/` removed after extracting `Alacrium-Technologies/alacrium-sdk` (`c8b705a`).
- **Remove `fe build` once host app serves source-first.** Have `fe serve` serve/compile the host app directly (initial import map burned into HTML, CORS, CSP nonces) so `dist/` goes away.
- **Make `fe check` the setup validator.** Verify any existing TypeScript module satisfies the `fe` contract and org plugin rules.
- **Types-only `.d.ts` cache in `fe dev`.** Fetch `.d.ts` files for consumed modules into a live cache folder so editors and LSPs work without sibling repos or `file:` devDependencies.
- **Highlight `fe dev` / `fe serve` parity.** One JIT server path for local dev and production.

### Stage 3 — Production proof (parallel tracks)

- **Second source store adapter.** Implement a GitHub tags or S3 `SourceStorage` adapter so storage is proven pluggable beyond local `sources/`.
- **Server-side auth & per-target access control.** Plug in `AuthProvider` (GitHub App, Auth0, Microsoft Identity, AWS, or custom) so publish, preview, activate, and rollback permissions are enforced on the server.
- **Gradual rollout `activate` plugin.** Ship one real example plugin integrating `activate` with a feature-flag / experimentation platform.
- **Real multi-repo pilot.** Two separate team repos plus one shared SDK running end-to-end, validating cold cache, source maps, rollback, and debugging.

### Stage 4 — Innovate beyond the core (open, after Stage 3)

- **Module phases & pluggable per-chunk vendor bundler (`VISION.md` `#24`).** Enforce `incubation`, `stable`, `deprecating`, `obsolete` (with one-version checks on top-level + matching `peerDependencies` even in `incubation`, explicit subpath entries, `103` + `200` `Link: rel=modulepreload`, and opt-in legacy import-map-less target adapter).
- **Reporting (`VISION.md` `#23`).** Non-blocking duplicate transitive dependency analysis (who pulls what version and estimated extra bytes).
- **Richer deploy target extensions.** Standardize per-target overrides for **telemetry**, **CDN** rules, **domain/origin**, **storage**, and **JIT plugins**.
- **NATIVES.** Turn the optional capability-sharing layer (`docs/standards/natives.md`) into small, testable examples once two real modules need swappable sign-in, telemetry, or feature flags.
- **Cross-repo contract checks & observability.** Automated breaking-change checks across declared consumers and per-module runtime timing/error attribution.

## Open items (verdicts)

- **CSS & global leakage (#1):** baseline guidance only; teams solve fully at platform level (e.g., CSS-in-JS).
- **Runtime error isolation (#2):** document only; framework-specific handling stays in community plugins.
- **Open-tab version skew (#3):** raise as a backwards-compatibility guideline; migrate versions when no sessions are active.
- **Rollback reproducibility (#4):** call out that upgrading Bun is a commitment; fall forward until measured as needing a `fe`-level fix.
- ~~**Build-server amplification (#5):**~~ Done in `@fe/compiler` — shares an ongoing compile across waiting requests and checks optional `allowedVersions(slug, version)`.
- **Raw source publish leaks (#6):** enforce a strict file allowlist in `fe publish` so secrets or unused files are never uploaded.
- **Distributed `fe serve` at the edge:** run `fe serve` across edge workers backed by a shared source store (e.g., S3/R2/GitHub).
- **External source maps in production (#7):** stay out of the way — pass `sourcemap` through; teams handle exposure however they already do.
- **Private `github:` repos & GHE auth (#8):** reuse whatever git auth the developer or CI already uses.
- **Types-only `.d.ts` cache + `tsconfig.json`:** wire `typeRoots`/`paths` so editors pick up `.fe/types/` automatically.
- **Server-side `Provenance` verification:** verify `configHash` and `inputHash` on the server rather than trusting CLI-supplied values.

## How we decide to move an item

Check [VISION.md](VISION.md) before starting work:

- Keep `packages/*` Bun-only with zero framework dependencies.
- Keep `platform.json` routes authoritative (`publish` never moves a live route).
- Only add features when a real trigger exists; remove anything that adds a second place to maintain the same state.
