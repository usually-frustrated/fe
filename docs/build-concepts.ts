import { chapters } from "./concepts";
import { join } from "node:path";

const docs = import.meta.dir;
const output = join(docs, "site/concepts");
const escape = Bun.escapeHTML;
const number = (i: number) => String(i + 1).padStart(2, "0");
const link = (id: string) => "./" + id + ".html";
const topics = [
  ["Module names", "Find a screen", "Select platform.json in the graph. Find /invoices, then open View source.", "Route → Package → Screen", "contracts#build"],
  ["Exports", "Read an interface", "In Invoices, open View source. Find render and the cleanup function it returns.", "Host → render → Cleanup", "composition#build"],
  ["Composition", "Trace an import", "Select Import map. Switch to Reports and compare the module URLs.", "Name → Import map → URL", "dependencies#standard"],
  ["Trust", "Check access", "Open the API log, then an invoice. Find the permission check before the read.", "Request → Permission → Data", "instrumentation#build"],
  ["Dependencies", "Find shared code", "Compare the two consumer ranges in the JSON report below.", "Invoices → SDK ← Reports", "agents#build"],
  ["NATIVES", "Share a filter", "Choose Paid in Invoices. Clear it in Reports, then return to Invoices.", "Invoices → Shared state → Reports", "contracts#standard"],
  ["Source delivery", "Run the build check", "The interactive demo uses simulated CDN timings. The check above runs the real compiler.", "Source → Server build → Browser", "composition#build"],
  ["Module graph", "Check a connection", "Open Reports, then return to Invoices. Which screen says Loaded? Which says Rendered?", "Declared → Loaded → Rendered", "instrumentation#build"],
  ["Tracing", "Trace a failure", "Simulate a failure in the API log. Find the failed step, then turn the failure off.", "SDK → Gateway → Service", "trust#standard"],
  ["Coding agents", "Inspect consumers", "Ask an agent which screens use the API client. Check its answer below.", "Question → Evidence → Test", "graph#standard"],
] as const;
const { modules } = await Bun.file(join(docs, "../sandbox/alacrium-host/configs/platform.json")).json();
const invoice = "@alacrium/fe-invoices";
const examples = [
  ["Ledgerline keeps each route’s title and layout with its module.", JSON.stringify({ modules: { [invoice]: modules[invoice] } }, null, 2)],
  ["Invoices imports a function from its API client.", "import { request } from \"@alacrium/fe-sdk\"\nconst invoices = await request(\"/invoices\")"],
  ["The host loads Reports and keeps its cleanup function.", "import { load } from \"@fe/runtime\"\nconst screen = await load(\"/reports\")\nconst close = screen.render(document.querySelector(\"main\")!, {})"],
  ["Ledgerline simulates an API permission check. Module approval is separate.", "const tenant = authorize(target.domain)\nconst rows = read(tenant, target.id)"],
  ["Invoices and Reports declare the same client in package.json.", "{ \"devDependencies\": { \"@alacrium/fe-sdk\": \"workspace:*\" } }"],
  ["The demo shares a filter through an explicit import. NATIVES would add discovery.", "import { filters } from \"@alacrium/fe-sdk\"\nfilters.status = \"Paid\""],
  ["Run this in an installed fe checkout. It publishes the client and Invoices in a temporary workspace, then requests the same bundle twice.", "bun docs/verify-publish.ts"],
  ["Loading Reports and displaying it are separate steps.", "import { load } from \"@fe/runtime\"\nconst reports = await load(\"/reports\")\nconst close = reports.render(document.querySelector(\"main\")!, {})"],
  ["Listen for API events in the demo window.", "window.addEventListener(\"alacrium:trace\", event => {\n  console.log((event as CustomEvent).detail)\n})"],
  ["Find consumers before changing the shared client.", ""],
] as const;
const depths = ["Understand", "Build", "Explore internals"];
const hashes = ["", "#build", "#standard"];

function page(title: string, body: string, footer: string) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape(title)} · fe concepts</title>
  <link rel="icon" href="../logo.svg">
  <link rel="stylesheet" href="../style.css">
  <link rel="stylesheet" href="./concepts.css">
</head>
<body>
  <header><nav aria-label="Site">
    <a href="../"><img src="../logo.svg" width="34" height="34" alt="">fe</a>
    <a href="./">Concepts</a><a href="../demo/">Ledgerline ↗</a>
  </nav></header>
  ${body}
  <footer><nav aria-label="Reading order">${footer}</nav></footer>
</body>
</html>
`;
}

await Bun.write(join(output, "inspect.ts.txt"), Bun.file(join(docs, "../packages/cli/src/plugins/inspect.ts")));

const report = Bun.spawnSync([process.execPath, "../../packages/cli/src/index.ts", "inspect", "@alacrium/fe-sdk", "--json"], {
  cwd: join(docs, "../sandbox/alacrium-host"),
});
if (report.exitCode !== 0) throw new Error(report.stderr.toString());
const snapshot = JSON.parse(report.stdout.toString());
await Bun.write(join(output, "consumers.json"), JSON.stringify(snapshot, null, 2) + "\n");

const cli = `<h2>Check the manifest</h2>
<p>Run this at the repo root after installing dependencies.</p>
<pre><code>cd sandbox/alacrium-host
bun ../../packages/cli/src/index.ts inspect @alacrium/fe-sdk --json</code></pre>
<p>The <a href="./consumers.json">report</a> lists Invoices and Reports. Check actual use in a browser. <a href="pilot.html#check">Try a change →</a></p>`;

for (const [i, [id, title, question, lead, problem, proposal, today]] of chapters.entries()) {
  const md = await Bun.file(join(docs, "standards", id + ".md")).text();
  const [heading, ...lines] = md.trim().split("\n");
  const standard = heading!.replace(/^# /, "");
  const [topic, action, exercise, flow, related] = topics[i]!;
  const spec = Bun.markdown.html(lines.join("\n"))
    .replace(/href="([a-z]+)\.md"/g, 'href="./$1.html#standard"')
    .replaceAll('href="../../sandbox/', 'href="../demo/source/')
    .replace(/href="(\.\.\/demo\/source\/[^"]+\.ts)"/g, 'href="$1.txt"')
    .replaceAll('href="../../packages/cli/src/plugins/inspect.ts"', 'href="./inspect.ts.txt"')
    .replaceAll('href="../../packages/', 'href="https://github.com/usually-frustrated/fe/blob/main/packages/');
  const lists = hashes.map(hash => `<div>${chapters.map(([key], j) =>
    `<a href="${link(key)}${hash}"${key === id ? ' aria-current="page"' : ""}><i>${number(j)}</i>${topics[j]![0]}</a>`).join("")}</div>`).join("");
  const [other, level] = related.split("#");
  const target = topics[chapters.findIndex(([key]) => key === other)]!;
  const [context, code] = examples[i]!;
  const body = `<main class="reader">
  <aside aria-label="Topics">${lists}</aside>
  <article>
    <span id="understand"></span><span id="build"></span><span id="standard"></span>
    <a class="tag" href="./">Concepts</a> / ${topic}
    <h1>${topic}</h1>
    <div class="depth">${depths.map((d,k) => `<a href="${hashes[k] || "#understand"}">${d}</a>`).join("")}</div>
    <div class="flow">${flow}</div>
    <div class="understand">
      <h2>${escape(question)}</h2><p class="lead">${escape(lead)}</p>
      <p>${escape(problem)}</p><p>${escape(proposal)}</p>
      <div class="today"><strong>In fe today</strong>${escape(today)}</div>
    </div>
    <div class="build">
      <h2>${action}</h2><p>${context}</p>
      ${code ? "<pre><code>" + escape(code) + "</code></pre>" : ""}
      ${id === "source" ? `<h3>From the publish log</h3>
      <pre><code>Published @alacrium/fe-invoices<wbr>@1.0.0
Source stored at: sources/invoices/1.0.0
Bundle route:     /bundle/invoices/1.0.0/index.ts
Deps: @alacrium/fe-sdk</code></pre>
      <p>The stored TypeScript matches the <a href="../demo/source/alacrium-invoices/src/index.ts.txt">Invoices source</a>. No page route was added.</p>
      <h3>Two requests to the same compiler</h3>
      <table><thead><tr><th>Request</th><th>Files read from source storage</th><th>Response</th></tr></thead>
      <tbody><tr><td>First</td><td>2</td><td>JavaScript</td></tr>
      <tr><td>Repeat</td><td>0</td><td>Identical JavaScript</td></tr></tbody></table>
      <p>The second request used the server’s in-memory cache.</p>` : ""}
      <a href="../demo/" target="_blank" rel="noopener">Try Ledgerline, an accounting demo ↗</a><p>${exercise}</p>
      ${id === "agents" || id === "dependencies" ? cli : ""}
    </div>
    <div class="standard"><h3>Draft standard · ${escape(standard)}</h3>${spec}</div>
    <p class="related">Related · <a href="${link(other!)}#${level}">${target[0]} / ${level === "build" ? target[1] : "Explore internals"} ↗</a></p>
  </article>
</main>`;
  const prev = chapters[i - 1];
  const next = chapters[i + 1];
  const navigation = [
    prev ? `<a href="${link(prev[0])}">← ${escape(prev[1])}</a>` : '<a href="./">← All concepts</a>',
    next ? `<a href="${link(next[0])}">${escape(next[1])} →</a>` : '<a href="../demo/">Try Ledgerline →</a>',
  ].join("");
  await Bun.write(join(output, id + ".html"), page(title, body, navigation));
}

const rows = chapters.map(([id,,question], i) => {
  const [topic,action,,flow] = topics[i]!;
  return `<div class="row"><strong><i>${number(i)}</i> ${topic}</strong>
    <a href="${link(id)}">${escape(question)}</a>
    <a href="${link(id)}#build">${action}</a>
    <a href="${link(id)}#standard">${flow}</a></div>`;
}).join("");
const home = `<section><div>
  <span class="tag">fe · Concepts</span>
  <h1>How teams share code</h1>
  <p>Pick a question, try a task or read a draft standard.</p>
  <a href="pilot.html">Considering micro-frontends? Plan a pilot →</a> &nbsp; <a href="design.html">Platform design →</a>
</div></section>
<main class="matrix"><div class="head"><span>Topic</span>${depths.map(d => `<span>${d}</span>`).join("")}</div>${rows}</main>`;
await Bun.write(join(output, "index.html"), page("Concepts", home,
  '<a href="../">← Back to fe</a><a href="../demo/">Try Ledgerline →</a>'));
