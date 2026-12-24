# Contributing

## Ledgerline smoke test

After installing dependencies, use **Ledgerline** to exercise the JIT compiler, runtime, import maps and shared SDK. The browser test starts its own loopback server. Install Chromium for Playwright or set `CHROMIUM_PATH` to an existing Chromium executable.

```bash
bun test sandbox/alacrium-sdk
bun run --cwd sandbox/alacrium-host typecheck
bun run --cwd sandbox/alacrium-host site
bun run --cwd sandbox/alacrium-host smoke
```

## Concepts and standards

For compiler or runtime changes, the [adoption pilot](experiments/adoption/README.md) exercises a real consumer release. Keep comparison results separate from automated pass criteria.

Record design changes in `docs/site/concepts/design.html` with a decision, evidence and an open question. Link to the changed section for review.

Check sample CLI output against a real run. The homepage publish excerpt is verified by `bun docs/verify-publish.ts`.

Assume each link is the reader’s first visit. Give each Ledgerline example a local task, the relevant code and an outcome. Keep examples independent. Preview a single change with `bun docs/preview.ts` and refresh the direct page before running the full checks. A preview needs no commit.

Write one user problem per chapter in `docs/concepts.ts`. Add its matching row in `docs/build-concepts.ts` with a demo task, a short diagram and a related link. Pair it with a [draft standard](docs/standards/README.md) and document the behavior a reader can verify today. Regenerate the static pages before committing, including after changes to `inspect.ts`. The concepts build runs the CLI against the demo manifest snapshot. Regenerate Ledgerline first after changing its module declarations or dependencies. Edit `sandbox/alacrium-host/configs/platform.json`, never its generated `runtime.json`. CI checks the resulting concepts pages for drift. Keep long guides in `docs/site/reference.html` and its fragments. The browser check uses the website’s external ES modules and needs network access.

```bash
bun docs/build-concepts.ts
bun test packages/cli/tests
bun docs/smoke.ts
bun docs/preview.ts
```

## Toolchain

**Bun only.** No Node, npm, webpack, Vite, or Rollup. Install [Bun](https://bun.sh) before anything else.

## Setup

```bash
# Install all workspace dependencies from repo root
bun install
```

## Building and serving the full stack

> Note: For the following examples, assume you work for the **Conqueso** company/org.

```bash
fe publish sandbox/mfe-a
fe publish sandbox/mfe-b
fe build toolkit/devtools
fe admin upload toolkit/devtools
# edit sandbox/configs/platform.json "routes" if needed
fe build shell
fe serve
```

`fe publish` uploads raw source and `package.json` and registers a JIT bundle URL. `fe build` is not required
before `fe publish`; the pre-flight check inside `publish` is sufficient.

Devtools uses the legacy artifact path (`fe build + fe admin upload`) because the sandbox
`fe.config.json` does not configure `jitPlugins` for Solid.js JIT compilation.

## Developing an MFE in isolation

```bash
fe dev sandbox/mfe-a     # sandbox at http://localhost:3000
```

Edit `src/`: Bun rebuilds, SSE notifies the browser, module swaps in-place. No page reload.

> **Note:** `dev` mode only maps the target MFE in its import map. If the MFE imports other MFE packages (e.g. `mfe-b` importing `mfe-a`), those deps won't resolve in the sandbox. Build and upload them first, then use `serve` instead.

## Publishing a new MFE version

With the built shell running under `fe serve`, publish a fresh package version. From the same workspace, use the name and version printed by `fe publish`. This example assumes version `1.1.0`.

```bash
fe publish sandbox/mfe-a
fe preview / @conqueso/fe-mfe-a@1.1.0
fe serve 3001 --preview <id>
```

Replace `<id>` with the preview ID. Test the screen and its cleanup on port 3001, then stop the preview server. Activate the same ID and check a fresh tab on the main server.

```bash
fe activate <id>
```

For a recovery drill, run `fe rollback /`. Check `platform.json` before and after. The CLI updates `routes` and `release` together and retains the published packages. Only previews and the temporary write lock use `.fe/deployments/`. Recreate and check the preview if another deployment landed first.

Run `bun test packages/cli/tests` for local release checks. The [Dispatch pilot](experiments/adoption/README.md) tests two browser hosts and a deliberately broken release.

## Linking a new MFE dependency

The `link` command adds the dep as a `devDependency` with a `file:` URI and runs `bun install`, so TypeScript resolves the import directly via `node_modules` without any `tsconfig` path config:

```bash
fe link sandbox/mfe-b sandbox/mfe-a
```

For packages in separate repositories, replace `file:../mfe-a` with a git URI manually; nothing else changes:

```json
"@conqueso/fe-mfe-a": "git+https://github.com/org/mfe-a#v1.0.0"
```

## CLI config (`sandbox/configs/fe.config.json`)

The CLI reads its own config through the `ConfigProvider` adapter (`ctx.adapters.config`). The default implementation reads `configs/fe.config.json` relative to the workspace root. All fields are optional:

```json
{
  "plugins":      [],
  "manifestPath": "configs/platform.json",
  "uploadsDir":   "uploads",
  "shellDir":     "host-app"
}
```

To extend the CLI (e.g. swap local artifact storage for S3), add a plugin package name to `plugins` and install it. Plugins swap `ctx.adapters.*` in their `setup()` function. Inside a plugin, always read config via `ctx.adapters.config.get()`; never read the file directly.

## How MFE externalization works

`helpers.ts:readFeDepKeys` reads `devDependencies` from the target's `package.json` and passes any key matching `isMfeSpecifier(key)` to `Bun.build`'s `external` option. The naming convention itself is the build signal; no extra config needed.

## Hot reload internals

1. Bun file watcher detects a change in `src/`
2. Bun rebuilds (typically <100ms)
3. SSE (`/__dev`) pushes `{ t: timestamp }`
4. Browser: `unmount()` tears down the current render; `import("/index.js?t=<timestamp>")` loads the fresh module under a new URL (bypasses native module registry cache); `render()` mounts the new version

`pendingTs` on the server holds the latest completed rebuild timestamp. New SSE connections drain it immediately — reconnecting tabs never miss a build.

## Code guidelines

- Source files: max 180 lines, split immediately when exceeded
- No comments unless logic is genuinely non-obvious; no section headers or doc comments
- Prefer functions over classes
- No stubs, mocks, or temporary workarounds: production-ready code only
- MFE packages must go in `devDependencies`, not `dependencies`: `helpers.ts:readFeDepKeys` filters on devDeps using `isMfeSpecifier`
- CLI plugins access config via `ctx.adapters.config.get()`; never import from CLI internals directly

## Pre-PR checklist

Before opening a pull request, update all of the following to reflect the current state:

- [ ] All affected `AGENTS.md` files
- [ ] All affected `README.md` files (root and any relevant subpackage)
- [ ] `CONTRIBUTING.md`: if any workflow, setup step, or development pattern changed
- [ ] [Documentation wiki](https://deepwiki.com/fe-platform/fe): verify any affected concepts are still accurate
