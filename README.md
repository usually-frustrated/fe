<div align="center">
  <img src="./assets/logo.png" width="128" height="128" alt="Symbol representing independent yet connected microfrontends" />

# fe
**Ship source. Compose natively.**
</div>

**fe** is a self-hostable micro-frontend platform for teams that publish TypeScript and compose it in the browser. The server owns compilation. ES modules and import maps connect the pieces. A developer or coding agent can inspect the dependencies recorded in the same manifest the shell build reads.

**Status** · Under development. See [VISION.md](VISION.md) for what `fe` is and [ROADMAP.md](ROADMAP.md) for where we came from and what comes next.

Ledgerline groups routes under modules in its [platform config](sandbox/alacrium-host/configs/platform.json). Its build generates the lookup used by the runtime and CLI.

Run `bun docs/verify-publish.ts` in an installed checkout to publish Invoices locally and compare two requests to the compiler.

The [adoption pilot](experiments/adoption/README.md) measures extracting one report, previewing a release and rolling back in plain HTML and Vite/React hosts.

## Start with a real decision

[Platform design and release drills](docs/site/concepts/design.html) covers what works today and what a pilot still needs to prove.

If two teams need to release different screens on their own schedules, try one shared dependency and two routes. If one team owns the entire release, ordinary modules in one application may already give you the separation you need.

- [The pilot guide](docs/site/concepts/pilot.html) gives a person and an agent the same read-only task.
- [Reference](docs/site/reference.html) covers setup, architecture and tutorials.
- [Concepts](docs/site/concepts/index.html) lets you follow a CSV export request, try tasks in Ledgerline or read the draft standards.
- [Draft standards](docs/standards/README.md) distinguish proposed agreements from the features available today.
- [The agent workflow](docs/site/concepts/agents.html) shows how to check a proposed change against repository evidence.

## Ask what depends on a module

From the repository root with Bun installed, inspect the example workspace.

```bash
bun install
cd sandbox/alacrium-host
bun ../../packages/cli/src/index.ts inspect @alacrium/fe-sdk --json
```

The demo manifest lists `@alacrium/fe-invoices` and `@alacrium/fe-reports` as consumers. Check their actual imports and run the affected screens before changing the contract. A manifest can omit a dependency or describe a version that nobody has loaded.

## Try Ledgerline

Run the **Alacrium sandbox** from the repository root with Bun.

```bash
bun install
bun run --cwd sandbox/alacrium-host start
```

Open [Ledgerline](http://127.0.0.1:4173). Click an invoice, inspect each request step, then switch to Reports. Both screens use the same browser SDK. Toggle **Simulate failure** to see a service outage and turn it off to recover.

The local host runs the real `@fe/compiler` JIT and `@fe/runtime` against workspace source. The [website demo](docs/site/demo/) uses a static export. CDN cache timings, the API, authorization and records run in the browser as a simulation. Restart the server after source changes.

## What happens at release time

Build the shell once with `fe build shell` and leave `fe serve` running. To change one route, use a second terminal in the same workspace.

```bash
fe publish summary
fe preview /report @dispatch/fe-summary@1.1.0
```

Copy the returned `id` into `fe serve 3001 --preview <id>`. Check `/report` on that port in a fresh tab. The main server still serves the previous release. Run `fe activate <id>` to switch new visits. Run `fe rollback /report` to restore just that route.

`platform.json` answers two questions. `packages` lists every published version. `routes` tells you which one a new visit will load. Activation and rollback update the route in that file. The CLI records exact shared dependencies and per-route history under `release`.

`fe inspect` shows the declared routes. `fe serve` reads the same file for each page request. Custom hosts can fetch `/_fe/active.json` for the selected modules without the release history. Static exports and open tabs keep their old configuration.

Only previews and a temporary write lock use `.fe/deployments/`. If you used the earlier local release commands, check the routes in `platform.json` before upgrading. The server ignores the old `active.json` file.

Keep the source and compiler inputs for rollback. Each local source version can be published once. A stale preview or incompatible shared dependency stops the change. Browser checks and access controls belong to your deployment process.

Keeping the source gives a platform team the option to build it again. Automated recompilation for new browser targets, NATIVES discovery and organization-wide impact analysis are proposals.

## Platform components

| Component | Responsibility |
|---|---|
| **Modules** | Own TypeScript source with `fe dev`, `fe check`, and `fe publish`. |
| **Build Server** | Compiles TypeScript source on the first request with build-profile caching (`/bundle/<profile>/<name>/<ver>/<file>`). |
| **Platform** | A `platform.json` manifest that maps routes and versions, paired with `FePlatformConfig` and `FeModuleConfig`. |
| **Browser Runtime** | Resolves the dependency graph (with semver conflict checks) and injects native import maps. |

## MFE specifier convention

`@scope/fe-name` is a bare specifier that works as a package name, an import key, and a manifest identifier. It is externalized during building and resolved by the browser at runtime. The `fe-` prefix in the name segment signals MFE identity; the storage slug currently drops the scope. Avoid overlapping short names.

Because MFEs are plain **ES modules**, they can export anything: functions, stores, API clients, or UI components.

```ts
import { createStore } from "@fe/fe-store";
import { Button } from "@shared/fe-ui";
```

## MFE contract

In cases where a microfrontend is registered as a route, it is expected to export a `render` function to mount into a container. You can read more about the [render contract](https://fe.frustrated.dev) in the documentation.

```ts
export function render(
  container: HTMLElement,
  props: Record<string, unknown>
): () => void {
  // Mount the application into the container
  // Return a cleanup function for unmounting
}
```

## CLI quick reference

```bash
fe inspect [specifier] [--json]   read manifest routes and consumers
fe new <scope/name>   scaffold a new MFE
fe dev <target>       live-reload dev server
fe check <target>     typecheck + build simulation (CI)
fe publish <target>   upload source + register version
fe preview <path> <specifier@version>   prepare a snapshot
fe activate <id>      select a preview for new visits
fe rollback <path>    restore one route
fe link <mfe> <dep>   wire a local MFE dependency
fe build shell        compile the host shell
fe serve [port] [--preview <id>]   run the JIT server
```

## Attributions

This project uses icons from [Streamline](https://streamlinehq.com). Some icons are licensed under Creative Commons 4.0 Attribution (CC BY 4.0), while others are free to use under Streamline's free license.

---

[Full documentation](https://fe.frustrated.dev) · [CONTRIBUTING.md](./CONTRIBUTING.md)

