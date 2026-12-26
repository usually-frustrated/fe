# fe · vision

This file explains what `fe` is, what it does today, and what is planned. Point any agent here before making a change. If a change disagrees with this file, update one of them and add a line to the log at the end.

## What `fe` is

`fe` helps multiple teams ship separate parts of one web app without bundling them together.

- **Teams publish source code.** A team uploads TypeScript source instead of a pre-built bundle.
- **The server compiles on request.** The first request compiles the module to JavaScript. CDN and browser caching serve repeat requests.
- **The browser resolves modules directly.** The host app uses standard ES modules and `<script type="importmap">`. No custom loader is needed.
- **Publishing does not change the live site.** Moving a route to a new version is a separate step.
- **Teams can extend the CLI and server with plugins.** Storage, build settings, rollout logic, and checks can be replaced through plugins.

## Clear responsibilities (split by authority boundary)

Each concern has a different owner, cadence, and blast radius, so each can be replaced by a plugin on its own:

1. **Platform rules** (`platform.json`) — central rules owned by the platform team: plugins, `requiredPlugins`, `jitPlugins`, build profiles, targets, and auth. (Each module repo has its own `fe.json` for dev metadata and a pointer to `platform.json`.)
2. **External dependency policy** (`deps.json`) — strict **one-version policy** for external 3p npm dependencies (one global file across targets by default, or delivered via an experimentation platform / adapter).
3. **Live internal versions & routes** (`live.json`) — per-target mapping of which `@scope/fe-*` module versions and routes are live, written by `fe liven` / `fe rollback`. Cleanly swappable for an experimentation platform (GrowthBook, LaunchDarkly, Statsig).
4. **Published source & BOM** (`SourceStorage`) — immutable published versions with per-version BOMs (`status: "pending"` → files → `status: "complete"`) stored alongside the source. Storage owns inventory and retention/pruning (no separate `catalog.json`).

## Parts of `fe`

These seven plain parts make up the system:

| Part | What it is | What it does | What it does not do |
| --- | --- | --- | --- |
| **Module** (`@scope/fe-*`) | One team's screen or shared library | Publishes TypeScript source. Exports `render()` (for UI) or functions and types (for a library). Lists other modules in `devDependencies`. | Does not bundle other modules or change live routes |
| **Host app** | The main web page | Reads `platform.json`, adds an import map, loads the module for the URL, and calls `render()`. | Does not contain feature code |
| **Platform** (`platform.json`) | The list of modules and routes | Lists published module versions (`url`, `deps`) and which version each route loads. | Does not store source files |
| **Source store** (`SourceStorage`) | Where published files are saved | Keeps each published version unchanged (`sources/` on disk today; GitHub tags or S3 can be added as adapters). | Does not decide what is live |
| **Build server** (JIT + CDN) | Compiles code when requested | Turns TypeScript source into browser JavaScript on the first request and caches it. Supports build profiles (dev, minified, source maps). | Does not require a local build before publishing |
| **CLI** (`fe`) | Commands for developers and CI | `publish` saves source, `preview` prepares a route change, `activate` updates a route (can be replaced by a gradual-rollout plugin), `rollback` restores the previous version, `inspect` reads `platform.json`. | Does not overwrite published versions or change unrelated routes |
| **Config and plugins** | Rules shared across teams | Both the CLI and server accept plugins for storage, builds, rollout, and required checks. | Does not require a specific cloud or UI framework in core |

**Three basic rules:**

1. Publishing a version does not make it live. Only `activate` changes a route.
2. Code imports module names like `@scope/fe-invoices`; the browser maps them to URLs using an import map.
3. Published versions do not change. Rolling back points a route at an older version.

**NATIVES** is an optional layer on top of `fe`, not part of the seven core parts. It is an idea for sharing common app services (sign-in, telemetry, feature flags) in a way that can be swapped out instead of locking teams into one fixed utility library.

## Two configs, one CLI

Everyone installs the same `@fe/cli`. There is no need to maintain a company-specific wrapper CLI.

- **Platform config (`FePlatformConfig`):** owned by the platform team. Holds `plugins`, `requiredPlugins`, `jitPlugins`, `buildProfiles`, `targets`, and optional per-module settings. It does not need to be saved inside app repos.
- **Module config (`FeModuleConfig`):** owned by the app team inside its repo. Holds developer details only (description, screenshots, local mocks, tags). It cannot change platform rules.

**How the CLI finds the platform config (`--platform`):**

- Local file: `./configs/fe.config.json` (default, no server needed).
- Git repo: `github:owner/repo` or `github:gheserver.com/owner/repo` (uses normal PR review and git auth).
- HTTP URL: `https://example.com/platform` (or `FE_PLATFORM_URL`).
- Sign-in: `fe login` / `fe auth` stores a token or API key in `~/.fe/`, using a swappable `AuthProvider` (GitHub App, Auth0, Microsoft Identity, AWS, or custom). Access checks happen on the server, not only on a developer's laptop.

**Record of what produced each output (`Provenance`):** `{ platform, configHash, inputHash, target, profile, actor }`. `inputHash` combines the source (or git SHA), platform config hash, `jitPlugins`, and build profile so outputs can be traced and reproduced.

## Build profiles and deploy targets

"How code is compiled" and "where it is deployed" are two separate settings.

- **Build profile (`buildProfiles`):** controls how the build server compiles code (`dev`, `prod-maps`, `prod-brotli`). The profile is part of the bundle URL (`/bundle/<profile>/<name>/<version>/<file>`) so cached outputs never mix.
- **Deploy target (`targets`):** names a destination (`pr-preview`, `staging`, `prod`).
  - **Required fields:** `registry` (its route list) and `defaultProfile`.
  - **Optional overrides:** `origin` (domain/URL), `storage` (separate source store), `auth` (who can deploy here), `rollout` (how `activate` rolls out), `telemetry`, `cdn`, and `jitPlugins`. These are good areas to expand as real needs show up.

## How teams usually build micro-frontends

| Approach | How it works | Good fit | Main trade-off |
| --- | --- | --- | --- |
| **Plain monorepo (Nx/Turborepo)** | Shared build-time packages | 1 to ~50 devs releasing together | Shared CI and deploys |
| **Module Federation 2.0** | Bundler runtime (Webpack/Rspack/Vite) | Teams standardized on one bundler | Bundler config and runtime overhead |
| **Native Federation** | ES modules + import maps | Teams avoiding bundler lock-in | You manage registry and version checks |
| **single-spa** | Lifecycle router in the browser | Gradual migrations across frameworks | Extra orchestration layer |
| **1fe (DocuSign OSS)** | Sandboxed shell, server, and CLI | Large enterprise standardization | Larger opinionated platform |
| **SSR / Islands (Astro, ESI)** | Server/edge HTML composition | Content and storefront sites | Less client-side sharing |
| **`fe`** | Source publish + build server + import maps | Teams with separate release cycles wanting low lock-in | Bun build server to operate; small adoption history so far |

## What works today and what does not

| Feature | Status | Details |
| --- | --- | --- |
| Import-map module loading | **Works today** | `packages/runtime` injects import maps on demand |
| No framework deps in core | **Works today** | `packages/*` has no React, Vue, or Solid dependency |
| Separate publish and route activation | **Works today** | `preview`, `activate`, and `rollback` are tested in CLI |
| Publish source + compile on request | **Works today** | `bun docs/verify-publish.ts` (`cold: 2`, `repeat: 0`) |
| Semver conflict checks | **Works today** | `resolveDependencyGraph` throws when two modules need incompatible versions |
| Release gate hook (`release:before`) | **Works today** | Runs before writing `platform.json`; throwing cancels the release |
| Required plugin check | **Works today** | `requiredPlugins` stops `bootstrap()` if a plugin is missing |
| Core schemas & URI/provenance helpers | **Works today** | `FePlatformConfig`, `FeModuleConfig`, `Provenance`, `AuthProvider`, `parsePlatformUri`, `createProvenance`, `resolveTargetProfile` |
| Profile-separated build cache | **Works today** | `/bundle/<profile>/<name>/<ver>/<file>` tested in `platform-schema.test.ts` |
| `--platform` URI & `.fe/platform.json` cache | **Works today** | `fe --platform <uri> init` writes gitignored `.fe/platform.json`; revalidates via `ETag`/`If-None-Match` (`304`) |
| CLI flags for `--target` and `--profile` | **Not wired yet** | Helpers exist and are tested; command flags are next |
| Second source store (GitHub tags, S3) | **Not built yet** | Only local `sources/` exists today |
| Server-side auth & access control | **Not built yet** | `AuthProvider` interface exists; no server enforcement yet |
| Types-only `.d.ts` cache in `fe dev` | **Not built yet** | Idea is agreed; `fe link` is currently still in repo |
| Cross-repo SDKs & NATIVES | **Proposal** | Written as drafts in `docs/standards/` |

### Honest questions a team lead will ask

- **Why not a monorepo?** If one team ships everything together, use a monorepo. It is simpler.
- **Who runs the build server?** The platform team, behind a CDN. A cold cache, a Bun upgrade, or bad TypeScript happens on the server. Static-only hosts need pre-built uploads (`fe admin upload`).
- **What happens if two modules need different versions?** `resolveDependencyGraph` checks every dependency range against the resolved version and throws on a conflict before injecting the import map.
- **How easy is production debugging?** Still early. Source maps and logging need more real-world testing before heavy production traffic.

## Docs goals

Keep pages easy to read without making readers follow a long sequence from start to finish. Use plain words. **If something takes too many words to explain, simplify the design instead.**

| Reader | What they need first | Best format |
| --- | --- | --- |
| **New to MFEs** | The basic flow: source → build server → import map | Small 3-step visual comparison |
| **Platform engineer** | Core rules and where plugins plug in | Simple diagram of CLI and server steps |
| **Team lead** | What works today, costs, and when to skip `fe` | Short honest table + adoption table |
| **Coding agent** | When to recommend `fe`, rules, and test commands | Compact `llms.txt` and `AGENTS.md` |

## When to use `fe`

| Team size | Sign you need it | What to do |
| --- | --- | --- |
| **1 team (3–8 devs)** | Everyone releases together | Skip `fe`. Use a normal app or monorepo. |
| **2–4 teams (10–30 devs)** | One team's PRs block another team's releases | Start with core: runtime, build server, `fe serve`, `fe publish`. |
| **5–15 teams (30–100 devs)** | Separate repos and risky route changes | Add `preview`, `activate`, `rollback`, and devtools. |
| **15+ teams (100+ devs)** | Custom storage, approvals, gradual rollouts | Add org plugins, `requiredPlugins`, rollout hooks, and shared services. |

## Core rules

- Bun toolchain only inside `packages/*`.
- No framework dependencies in `packages/*`.
- Self-hostable: no required cloud service.
- `platform.json` routes decide what is live; `fe publish` never moves a route.
- Required org plugins and checks must not be skippable.
- Prefer deleting complexity over adding a second place to keep the same state.
- Evolve shared modules backwards-compatibly (expand-and-contract); never break a live contract to wash your hands of old consumers — if a true rewrite is needed, publish a new module name and retire the old one through module phases.

## Decision log

- #1–#3: Keep claims verifiable in the repo; check all dimensions together; log decisions so we do not re-argue them.
- #4: Source storage is pluggable (local `sources/` today; GitHub tags or S3 as future adapters).
- #5: Docs should be easy to scan, honest about what works today, and clear on when to skip `fe`.
- #6–#7: Define the system as 7 simple parts with NATIVES as an optional layer on top.
- #8–#9: Both the CLI and server are plugin-based; `activate` can be replaced by a gradual-rollout plugin; required checks must be enforced.
- #10: Implemented `resolveDependencyGraph`, `release:before`, and `requiredPlugins` with tests and passing typecheck.
- #11–#14: Split config into `FePlatformConfig` and `FeModuleConfig` (no org-wrapped CLI); locate platform config with `--platform` (`file`, `github:`, `https:`) + `AuthProvider`; record `Provenance` with `inputHash`; split `buildProfiles` from `targets`; keep `fe build`, `fe new` templates, and `fe link` out of the long-term core.
- #15: Rewrote `VISION.md` and docs in plain technical English, removing jargon (`Registry` → `Platform`, `Vault` → `Source store`, slogans removed) and stating clearly what works today vs what is not built yet.
- #16: Split `platform.json` conceptually into four separate responsibilities: **platform rules** (`fe.config.json`), **global one-version dependency policy** (`deps.json`, no escape hatch), **catalog + BOM** (`catalog.json`, pending → files → complete), and **selection / activation** (`selection.json`, swappable for an experimentation platform).
- #17: Strict **one-version policy** applies to both external 3p dependencies **and** internal `@scope/fe-*` modules (no escape hatch; shared SDKs evolve with backwards compatibility).
- #18: Keep bundle URLs clean (`/bundle/<profile>/<slug>/<ver>/<file>`). When Bun or `jitPlugins` change, prove the change in an earlier target with e2e tests and **purge/burst the cache** explicitly; record `bunVersion` + `jitPlugins` in `Provenance`/logs for auditability.
- #19: Cap concurrent compiles across *different* cold files on the build server (in addition to existing in-flight dedup for the *same* file).
- #20: Shared 3p deps live in `deps.json` and stay external via the import map. Eliminate waterfalls using **HTTP `Link: <url>; rel=modulepreload` / `103 Early Hints`** from the build server (reading the BOM) plus route-level `<link rel="modulepreload">` — no `fe.import()` rewriting or custom loader. Automatic BOM-driven vendor chunking stays a later build-server optimization.
- #21: Browser cache note (general knowledge, recorded explicitly): serve clean bundle URLs with short browser `max-age` + `ETag` (`bunVersion + jitPlugins + sourceHash`) and long CDN `s-maxage`, so purges reach browsers while the CDN absorbs traffic. Strict one-version lockstep pain is deliberate: system enforcement replaces drift and Jira-ticket accountability.
- #22: Single evaluated instance (benefit of one-version + canonical URLs): native ES modules evaluate once per exact URL. Because `fe` enforces one version per dependency and emits canonical URLs (same profile, no query-string drift) in the import map, every shared dep evaluates once with no custom module loader.
- #23: Reporting (open dimension, not fleshed out yet): surface non-blocking visibility across the platform, such as duplicate transitive dependency versions (which top-level packages pull each version and estimated extra bytes).
- #24: Dependency & delivery lock-in: strict one-version policy on top-level deps and matching `peerDependencies` (conflicting peers fail loudly, including during `incubation` — no deferring until graduation). Internal transitive helpers stay inside each top-level library's ESM bundle. Import maps use explicit subpath entries (no trailing-slash wildcards, avoiding deep imports). Vendor bundling is pluggable and per-chunk/boundary (avoiding a giant shared bundle), paired with `103 Early Hints` + matching `200 OK` `Link: rel=modulepreload` headers, plus an opt-in deploy-target adapter (`es-module-shims` or classic fallback) for locked-down environments lacking native import maps. Module phases (`incubation`, `stable`, `deprecating`, `obsolete`) change real platform behavior (separate vendor bundle for new experimental deps, consumer blocks, activation blocks).
- #25: Responsibility & naming simplification: drop `catalog.json` (each published version keeps its own `pending` → `complete` BOM inside `SourceStorage`, which owns inventory and retention); rename central platform config from `fe.config.json` to `platform.json` (keeping `fe.json` for per-module repo metadata); scope `deps.json` strictly to external 3p npm packages (global by default, swappable via experimentation/adapter); rename `selection.json` to per-target `live.json` (live internal `@scope/fe-*` versions + routes) and rename `fe activate` to `fe liven`.
- #26: Backwards-compatible evolution by ergonomics: strict one-version means shared `@scope/fe-*` modules evolve in place (expand-and-contract) rather than publishing breaking versions and abandoning old consumers. True rewrites use a new module name and retire the old one via `deprecating` → `obsolete`.
- #27: Bring back opaque `fe:<id>` specifiers (not coupled to GitHub `org/repo`) and drop npm as a module storage backend in favor of `SourceStorage` (GitHub repos/releases, S3/R2, local). `platform.json` controls resolution and security via `allowedSources` (each source lists the exact `allow`ed `fe:` specifiers, with an explicit `dangerouslyAllowAll: true` opt-in). Ship a universal `declare module "fe:*"` fallback stub in `@fe/core` that directs devs to run `fe dev` / `fe types` to fetch `contract.d.ts` into `.fe/types/`.
- #28: Dependency onboarding & two-level reporting: net-new 3p deps enter `deps.json` on ship (after local prototyping in `fe dev` with immediate peer-dep checks) so no dep is ever hidden. When a second module adds an existing dep, `fe dev` surfaces the platform's current version and consumers (`fe inspect <dep>`) so teams stay unblocked or coordinate an upgrade. No built-in escape hatches in `deps.json`; instead, first-class reporting at both the platform level and individual module (leaf) level makes duplicate bytes, workarounds, and drift visible to everyone.
- #29: Compatibility-checked rollbacks & release/pre-release deploy targets: rollbacks check which `deps.json`, config, and internal modules were validated together (`Provenance`) rather than blindly rewinding one module across an incompatible boundary. `DeployTarget` adds `prerelease?: boolean` (omitted/`false` defaults to a full live **release** target, safe by default; `true` marks a **pre-release** target like `dev`/`staging` for observing breaking 3p upgrades early) and optional `promotesFrom?: string`.
- #30: Contracts & server graph checks: every module declares its public surface in `contract.ts` using **only `export type`** (zero runtime code, zero custom keywords). `contract.ts` allows **only** `import type` from `deps.json` packages (plus TS/DOM globals) and inline custom types — no relative imports, no `fe:*` imports, and no value imports. There is no separate `requires` block in `contract.ts`: dependencies on other modules are normal `import`s in `src/` (statically read by `fe`), and runtime arguments live in `exports` types. Type delivery and `tsconfig.json` wiring (auto-adding `".fe/types"` to `include` when present) is a built-in, swappable `fe` plugin. The `fe` server (which holds raw TS for every live module on a target) runs whole-graph typechecks: **reporting** broken callers in `prerelease` targets and **gating** promotion/liven on `release` targets.
- #31: Single-module `fe liven` with optimistic concurrency (CAS): `fe liven` stays strictly single-module (enforcing independent deployability; coordinated feature launches always use feature flags; bulk air-gapped syncs are target snapshot promotion, not `fe liven`). `live.json` carries a monotonic `revision` (or storage ETag) so concurrent `fe liven` writes fail with conflict instead of silently clobbering each other.
- #32: Multi-target `deps.json` overrides & target-scoped `allowedSources`: `deps.json` is global by default, with optional per-target overrides for staged major upgrades (e.g. React 18 → 19 across `staging`, `prod-us`, `prod-gov`). Per-target overrides require first-class cross-target dep reporting (`fe inspect deps` matrix flagging any target off the global default immediately). `allowedSources` entries in `platform.json` support optional `targets?: string[]` scoping (defaulting to all targets).
- #33: Target-explicit `fe dev` & per-target graph checks: `fe dev --target <name>` explicitly names the target whose live graph and contracts are synced locally (defaulting to the dev/prerelease target). Because the `fe` server runs whole-graph typechecks per target (Decision #30), promoting or livening to a release target always validates against that target's actual live versions.
