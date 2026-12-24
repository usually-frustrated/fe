import { symlink } from "node:fs/promises";
import { join } from "node:path";

export const report = `export function render(root, { orders }) {
  const total = orders.reduce((sum, row) => sum + row.cents, 0)
  const output = document.createElement("output")
  output.textContent = "Revenue $" + (total / 100).toFixed(2)
  root.append(output)
  return () => output.remove()
}`

const page = `<!doctype html><html lang="en"><title>Dispatch</title>
<nav><a href="#orders">Orders</a> <a href="#report">Report</a></nav>
<label>Dispatch note <input></label><main></main>
<script type="module" src="./app.js"></script></html>`;

const router = `import { ordersView } from "./orders.js"
import { getReport } from "./boundary.js"
const orders = [{ cents: 1250 }, { cents: 750 }]
const root = document.querySelector("main")
let dispose, generation = 0
async function route() {
  const turn = ++generation
  dispose?.()
  dispose = undefined
  root.replaceChildren()
  if (location.hash !== "#report") {
    dispose = ordersView(root, orders)
    return
  }
  const start = performance.now()
  try {
    const screen = await getReport()
    if (turn !== generation) return
    dispose = screen.render(root, { orders })
    root.dataset.duration = String(performance.now() - start)
  } catch (error) {
    if (turn === generation) root.textContent = error.message
  }
}
window.addEventListener("hashchange", route)
route()`;

const react = `import { createElement } from "react"
import { createRoot } from "react-dom/client"
export function ordersView(root, orders) {
  const app = createRoot(root)
  app.render(createElement("h1", null, orders.length + " orders"))
  return () => app.unmount()
}`;

const plain = `export function ordersView(root, orders) {
  root.textContent = orders.length + " orders"
  return () => root.replaceChildren()
}`;

function remote(origin: string) {
  return `let runtime
async function connect() {
  const response = await fetch("${origin}/_fe/active.json", { cache: "no-store" })
  if (!response.ok) throw Error("Report configuration unavailable")
  const config = document.createElement("script")
  config.type = "application/json"
  config.id = "__platform__"
  config.textContent = JSON.stringify(await response.json())
  document.head.append(config)
  return import("${origin}/runtime.js")
}
export async function getReport() {
  runtime ??= connect()
  return (await runtime).load("/report")
}`;
}

export async function buildHost(temp: string, kind: "html" | "vite", origin?: string) {
  const dir = join(temp, kind + (origin ? "-split" : "-local"));
  await Bun.write(join(dir, "index.html"), page);
  await Bun.write(join(dir, "orders.js"), kind === "html" ? plain : react);
  await Bun.write(join(dir, "app.js"), router);
  if (!origin) await Bun.write(join(dir, "report.js"), report);
  await Bun.write(join(dir, "boundary.js"), origin ? remote(origin) :
    'export const getReport = () => import("./report.js")');
  if (kind === "html") return dir;
  const modules = join(import.meta.dir, "../../sandbox/mfe-a/node_modules");
  await symlink(modules, join(dir, "node_modules"), "dir");
  const build = Bun.spawnSync([process.execPath, "x", "--bun", "vite@7.3.1", "build"], { cwd: dir });
  if (build.exitCode) throw Error(build.stderr.toString());
  return join(dir, "dist");
}

export function serveHost(dir: string) {
  const files = new Set(new Bun.Glob("**/*").scanSync({ cwd: dir, onlyFiles: true }));
  const server = Bun.serve({
    port: 0, hostname: "127.0.0.1",
    fetch(request) {
      const path = new URL(request.url).pathname.slice(1) || "index.html";
      if (!files.has(path)) return new Response(null, { status: 404 });
      return new Response(Bun.file(join(dir, path)));
    },
  });
  return { server, files };
}
