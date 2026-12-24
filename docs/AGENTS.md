# ⚯ fe-platform · docs · agent-ref

Ledgerline examples: `modules[name].routes[path]` owns title + layout. `sandbox/alacrium-host/configs/platform.json` → site build → generated `configs/runtime.json` for CLI. Core runtime still consumes route strings.

## Platform design reviews

Applies to platform design changes. Keep one hand-authored record in `site/concepts/design.html`. Update affected sections and `#log`. Share a verified tunnel deep link and the delta. Separate current behavior from proposals and unrun drills.

## Documentation philosophy

Applies to every new or revised docs page, including demos and generated chapters.

Open with the reader’s problem and one concrete benefit. Show the action and result nearby. Label future designs where readers encounter them. Keep the homepage transcript checked by `docs/verify-publish.ts`. Every page is a first page. Give each paragraph one job. Remove repeated explanations before cutting examples, caveats or checks. Each depth, paragraph, demo and code sample must make sense when linked directly. Introduce the local task and needed inputs where they appear. Reuse Ledgerline (Invoices, Reports, shared SDK, Alacrium host) without assuming readers know the app. Show an observable result. Mark hypothetical features explicitly. Keep production conventions distinct from demo extensions.

Review loop: change one small example → check the direct URL in the working tree → share a verified tunnel link → iterate. No commit or deployment needed. Run broader checks before delivery.

Start with one thing the reader wants to do. Name the problem in plain language and show the smallest useful result. A single module is a complete starting point. Introduce more complexity only when the reader needs it.

**One module → two modules → two teams → many teams → one organization.** Readers can stop anywhere. Each step should solve a problem of its own.

### Three depths on the same page

Grid rows = topics in chapter order. Columns = normal links to the chapter, `#build`, `#standard`. Keep sidebar links at the active depth via CSS. Related links may change both topic and depth.

Use the same example across depths. Default to **Understand**. Let readers jump directly to any depth and return without losing their place or resetting the demo.

- **Understand** → What problem does this solve? Show the outcome before naming the mechanism. Assume no prior knowledge of `fe`.
- **Build** → How do I try it? Give the smallest working example, prerequisites, commands and an observable result. State what the demo simulates.
- **Explore internals** → How does it work? Follow the example through the relevant configuration, contracts and runtime. Explain tradeoffs, failure cases and sources of evidence. Link the draft standard where applicable.

Keep the first answer short. Move optional detail deeper. Label proposals explicitly and describe what a new feature would do. Only working behavior belongs in runnable instructions.

### Visual review for every page

Ask which question a reader could answer faster by seeing it. Include a visual when it clarifies a relationship, sequence, state change or ownership boundary. A short example or a single command can stand alone.

- Use a small node graph for dependencies, a sequence for order, or an interactive example for changes over time. Use Mermaid fenced blocks for Markdown diagrams.
- Reveal detail with the reading depth. For Ledgerline, first show a route opening Invoices. Then show the route mapping. Finally trace resolution through the import map to the SDK shared with Reports.
- Keep positions stable during interaction. Highlight the active path and fade unrelated details. Distinguish configured, loaded, rendered and simulated activity.
- Add a short text equivalent. Check phone layouts, both color schemes and keyboard access. Preserve meaning without color or motion.

Before publishing, verify that a newcomer can explain the result, a builder can reproduce it and an experienced reader can trace it to evidence.

## topology

```
docs/site/
├─ concepts/           chapter HTML + index.html + consumers.json + inspect.ts.txt generated ← docs/concepts.ts + docs/standards/*.md + CLI inspect.ts · bun docs/build-concepts.ts · concepts.css + pilot.html + design.html hand-authored
├─ demo/               generated ← sandbox/alacrium-* · regenerate via bun run --cwd sandbox/alacrium-host site · no manual edits
├─ fragments/          content sections · fetched on demand
│  ├─ header.html      sticky top bar · logo
│  ├─ hero.html        hero section · nav cards
│  ├─ architecture.html
│  ├─ product-eng.html
│  ├─ platform-eng.html
│  └─ tutorials.html
├─ _headers            cloudflare cache optimization rules
├─ index.html          homepage · home.css · compact Ledgerline embed
├─ reference.html      full guides · nav-* anchors · shell-layout.css
└─ favicon.png / logo.png  assets
```

## custom element system (all inlined in `index.html` · `<script type="module">`)

define order is invariant — MUST match this sequence:

```
customElements.define("html-include", HTMLInclude)   // 1st
customElements.define("fe-component", FEComponent)   // 2nd
customElements.define("fe-code",      FECode)        // 3rd
customElements.define("fe-compose",   FECompose)     // 4th ← runs LAST; html-include already upgraded by then
```

All four run synchronously. Fetch responses cannot arrive until after all four `connectedCallback`s complete. No timing races between define order and fetch resolution.

---

### `html-include` · lazy/eager content loader

```
attr: href="fragments/header"   extensionless · component strips .html if present
attr: loading="eager"           bypasses viewport check · adds self to _eagerPending
attr: state="loaded"            set after successful fetch · guards against double-load
```

- **lazy** ⟿ `connectedCallback` checks `getBoundingClientRect`; if off-screen → `IntersectionObserver` (rootMargin: 400px)
- **eager** ⟿ adds self to static `_eagerPending: Set` + calls `_load` immediately
- **`disconnectedCallback`** ⟿ cleans up observer only; fetch in-flight continues
- **body.ready** ⟿ `document.body.classList.add("ready")` fires when `_eagerPending.size === 0`; fragments-ready event also dispatched.
- **double-connectedCallback** ⟿ `fe-compose` disconnects + reconnects html-include elements during its own `connectedCallback`; two guards prevent double-load: `_fetching` (in-flight flag, reset in `finally`) prevents concurrent fetches; state check before `_eagerPending.add` prevents re-adding an already-loaded eager element (which would leave it in the set forever). `_eagerPending.delete` is called in `finally` to ensure set is cleared even on failure.

---

### `fe-component` · CSS scoping via selector rewriting (NOT shadow DOM)

```
attr: name="ComponentName"   used as scope key (NOT id — avoids duplicate-ID issues)
```

- **visibility** ⟿ `opacity: 0` by default; `opacity: 1` when `body.ready` (transition: 0.5s)
- **`connectedCallback`** ⟿ iterates `querySelectorAll("style")` · rewrites every selector to `[data-fe-id="ComponentName"] <selector>`
 · moves each `<style>` to `document.head` · then snapshots remaining child nodes into `this._snapshot`
  - skips selectors starting with `@` or containing `:root`
  - idempotent: skips rewrite if `[data-fe-id]` already present in CSS
- **`get content()`** ⟿ returns a fresh `DocumentFragment` cloned from `_snapshot` each call · supports multiple `fe-compose` elements referencing the same component (e.g. a card used four times)
- **`get content()`** ⟿ returns a fresh `DocumentFragment` — deep clone of all childNodes EXCEPT `<style>` elements
- element is `display:none` (root CSS); its `<style>` children are live in the document and apply globally after scoping

---

### `fe-compose` · slot-based composition (Light DOM)

```
attr: name="ComponentName"   must match a <fe-component name="ComponentName"> in the document
```

- **visibility** ⟿ `opacity: 0` by default; `opacity: 1` when `body.ready` (transition: 0.5s)
- **`connectedCallback`** ⟿ synchronous; runs after html-include and fe-component are already upgraded
  1. `getTarget(document, name)` → finds `<fe-component name="ComponentName">`; returns early if not found or wrong tag
  2. `this.setAttribute("data-fe-id", name)` ← set BEFORE DOM manipulation so scoped CSS applies to newly inserted children
  3. snapshots `children = Array.from(this.childNodes)` (includes html-include elements with `slot` attrs)
  4. `this.innerHTML = ""` → triggers `disconnectedCallback` on each child (observer cleanup)
  5. `target.content` → fresh `DocumentFragment` cloned from the component's snapshot (structural nodes only; styles are already in `<head>`)
  6. `content.querySelectorAll("slot")` → for each named slot, inserts matching children before it then removes slot
  7. `this.appendChild(content)` → children reconnected → `html-include.connectedCallback` fires again

---

### `fe-code` · inline syntax highlighting

```
attr: lang="ts|js|..."   maps to <pre class="lang-...">
child: <template>        if present, innerHTML used as source; otherwise textContent
```

- **`connectedCallback`** ⟿ async; dynamically imports `highlight` from `@feo/fe-syntax-highlighter`
- renders into `<pre>` then calls `highlight(this)`

---

## CSS scoping mechanism

`<fe-component id="ShellLayout">` contains a `<style>` with ALL layout + html-include rules. After `FEComponent.connectedCallback` runs, every selector is prefixed with `[data-fe-id="ShellLayout"]`. `<fe-compose id="ShellLayout">` receives `data-fe-id="ShellLayout"` and becomes the scoped root. No shadow DOM. Global CSS tokens (variables) reach through naturally.

### CSS variables (in `<style id="root-styles">` in `<head>`)

```
--bg, --ink, --mid, --accent, --rule, --dot
--card-a (Amber), --card-b (Blue), --card-c (Emerald), --card-d (Rose)
--code-bg, --code-text, --code-rule
--article-bg, --article-text, --header-height
```

Dark mode via `@media (prefers-color-scheme: dark)`.

---

## fragment authoring rules

- wrap content in `<fe-component>` for CSS scoping
- inline all `<style>` tags inside the fragment file
- use `var(--name)` for theming; variables come from root styles in `index.html`
- `@keyframes` must be top-level in a `<style>` (not nested inside another rule)
- no emojis · UTF-8 symbols ok: ✦ ❖ ◎ ➤ ⎔ ⧉ ۞ ✺
- assume `width: 100%` from host

## performance & caching

- **zero waterfalls** ⟿ all CSS and JS INLINED in `index.html`; no external `.css` or `.js` files
- **preloading** ⟿ critical fragments (`header`, `hero`) declared as `<link rel="preload" as="fetch" crossorigin="anonymous">` in `<head>`
- **esm only** ⟿ `<script type="module">`; no IIFEs
- **import maps** ⟿ `@feo/fe-syntax-highlighter` resolved via `importmap`; keep pinned to `@latest`
- **edge caching** ⟿ `_headers` sets 1-hour browser / 1-day edge cache for HTML+fragments with background revalidation

## ✗ maintenance invariants

- `index.html` is the source of truth · do not externalize its logic
- fragment filenames are extensionless in `href` attrs (`.html` stripped at fetch time)
- `customElements.define` order must stay: html-include → fe-component → fe-code → fe-compose
- `data-fe-id` must be set on `fe-compose` BEFORE `innerHTML = ""` in `FECompose.connectedCallback`
- eager html-include elements must only be added to `_eagerPending` when `_load` will execute past the state guard
