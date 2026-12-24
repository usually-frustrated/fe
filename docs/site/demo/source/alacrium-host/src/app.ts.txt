import { mountGraph } from "./graph";
import { sourceUrl } from "./source";
import { load } from "@fe/runtime";
import { mountTrace } from "./trace";

if (window.frameElement?.tagName === "IFRAME" && new URLSearchParams(location.search).has("embed")) {
  const frame = window.frameElement as HTMLIFrameElement;
  document.body.classList.add("embedded");
  new ResizeObserver(() => {
    frame.height = String(Math.ceil(document.body.getBoundingClientRect().height));
  }).observe(document.body);
}

const platform = JSON.parse(document.getElementById("__platform__")!.textContent!);
const graph = mountGraph(document.querySelector("#graph")!);
document.querySelector<HTMLAnchorElement>("#host-source")!.href = sourceUrl("host");
const main = document.querySelector("main")!;
const source = document.querySelector<HTMLAnchorElement>("#source")!;
const toggle = document.querySelector<HTMLInputElement>(".tools input")!;
const links = document.querySelectorAll<HTMLButtonElement>("nav button");
mountTrace(document.querySelector("#trace")!);
let cleanup: (() => void) | undefined;
let generation = 0;

let route = "/invoices";

async function show() {
  const current = ++generation;
  cleanup?.();
  cleanup = undefined;
  main.replaceChildren();
  for (const link of links) {
    if (link.dataset.route === route) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  source.href = sourceUrl(route.slice(1));
  document.querySelector("#path")!.textContent = route;
  try {
    const ref = platform.routes[route];
    const name = ref.slice(0, ref.lastIndexOf("@"));
    const page = platform.modules[name].routes[route];
    const { title, layout } = page;
    document.title = title;
    main.dataset.layout = layout;
    document.querySelector("#page-title")!.textContent = title;
    main.textContent = "Loading " + route.slice(1) + "…";
    await graph.visit(route);
    if (current !== generation) return;
    const screen = await load(route);
    const sdk = await import("@alacrium/fe-sdk");
    if (current !== generation) return;
    toggle.disabled = false;
    sdk.setFailure(toggle.checked);
    main.replaceChildren();
    cleanup = screen.render(main, {});
    graph.rendered(route);
    const imports = Object.assign({}, ...Array.from(document.querySelectorAll('script[type="importmap"]'),
      script => JSON.parse(script.textContent!).imports));
    window.frameElement?.dispatchEvent(new CustomEvent("ledgerline:render", { detail: {
      route, modules: { [name]: platform.modules[name] }, page: document.title, imports: { [name]: imports[name], "@alacrium/fe-sdk": imports["@alacrium/fe-sdk"] },
      exports: Object.keys(screen),
    } }));
  } catch (error) {
    if (current !== generation) return;
    graph.failed();
    console.error(error);
    const retry = document.createElement("button");
    retry.textContent = "Reload";
    retry.onclick = show;
    main.replaceChildren("Couldn’t load this screen. ", retry);
  }
}

for (const link of links) {
  link.onclick = () => {
    route = link.dataset.route!;
    void show();
  };
}
toggle.onchange = show;
void show();
