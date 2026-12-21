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

### Stage 1 — Finish wiring what is already designed (sequential)

1. **Wire `--platform`, `--target`, and `--profile` into `@fe/cli`.** Connect `parsePlatformUri`, `resolveTargetProfile`, and `createProvenance` into `bootstrap()`, `preview`, `activate`, `rollback`, and `serve`.
2. **Record `Provenance` on every output.** Store `{ platform, configHash, inputHash, target, profile, actor }` on published versions, previews, releases, and JIT bundle metadata.
3. **Add `github:` `ConfigProvider` adapter.** Read `FePlatformConfig` from a protected GitHub / GHE repo with no local copy inside app repos.
4. **Enforce `fe.config.json` separation.** Split platform config (strict, centrally owned) from `FeModuleConfig` (local developer metadata only).

### Stage 2 — Streamline the developer workflow (parallel with Stage 1 once #1 lands)

- **Remove `fe build`, `fe new` templates, and `fe link` from core.** Keep "write and serve"; move compilation into `jitPlugins`.
- **Make `fe check` the setup validator.** Verify any existing TypeScript module satisfies the `fe` contract and org plugin rules.
- **Types-only `.d.ts` cache in `fe dev`.** Fetch `.d.ts` files for consumed modules into a live cache folder so editors and LSPs work without sibling repos or `file:` devDependencies.
- **Highlight `fe dev` / `fe serve` parity.** One JIT server path for local dev and production.

### Stage 3 — Production proof (parallel tracks)

- **Second source store adapter.** Implement a GitHub tags or S3 `SourceStorage` adapter so storage is proven pluggable beyond local `sources/`.
- **Server-side auth & per-target access control.** Plug in `AuthProvider` (GitHub App, Auth0, Microsoft Identity, AWS, or custom) so publish, preview, activate, and rollback permissions are enforced on the server.
- **Gradual rollout `activate` plugin.** Ship one real example plugin integrating `activate` with a feature-flag / experimentation platform.
- **Real multi-repo pilot.** Two separate team repos plus one shared SDK running end-to-end, validating cold cache, source maps, rollback, and debugging.

### Stage 4 — Innovate beyond the core (open, after Stage 3)

- **Richer deploy target extensions.** Standardize per-target overrides for **telemetry**, **CDN** rules, **domain/origin**, **storage**, and **JIT plugins**.
- **NATIVES.** Turn the optional capability-sharing layer (`docs/standards/natives.md`) into small, testable examples once two real modules need swappable sign-in, telemetry, or feature flags.
- **Cross-repo contract checks & observability.** Automated breaking-change checks across declared consumers and per-module runtime timing/error attribution.

## How we decide to move an item

Check [VISION.md](VISION.md) before starting work:

- Keep `packages/*` Bun-only with zero framework dependencies.
- Keep `platform.json` routes authoritative (`publish` never moves a live route).
- Only add features when a real trigger exists; remove anything that adds a second place to maintain the same state.
