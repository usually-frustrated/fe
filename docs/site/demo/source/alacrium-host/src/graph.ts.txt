import { sourceUrl } from "./source";

const nodes = [
  ["runtime", "Resolver", 126, 46, "runtime"],
  ["map", "Import map", 296, 46, "runtime"],
  ["host", "Host", 60, 145, "host"],
  ["config", "platform.json", 178, 145, "host"],
  ["cdn", "CDN", 296, 145, "graph"],
  ["sdk", "Shared SDK", 178, 226, "sdk"],
  ["invoices", "Invoices", 74, 333, "invoices"],
  ["reports", "Reports", 286, 333, "reports"],
] as const;

export function mountGraph(container: HTMLElement) {
  const cache = new Set<string>();
  const loaded = new Set<string>();
  container.innerHTML = `
    <svg viewBox="-32 0 400 390" aria-label="Select a module to inspect it" role="group">
      <path class="boundary" d="M-32 86H368M-32 268H368M0 0V390"/>
      <g text-anchor="middle" aria-label="Module owners">
        <text class="owner" transform="translate(-12 43) rotate(-90)">fe</text>
        <text class="owner" transform="translate(-12 177) rotate(-90)">Alacrium · Platform team</text>
        <text class="owner" transform="translate(-12 329) rotate(-90)">Product teams</text>
      </g>
      <g class="edges" id="paths">
        <path d="M60 145C-6 145 0 46 126 46"/><path d="M126 46C110 58 68 50 68 78S104 145 178 145"/>
        <path d="M126 46H296C380 46 380 145 296 145"/>
        <path data-to="invoices" d="M296 145C234 145 263 191 185 191S16 192 16 270Q16 333 74 333"/>
        <path data-to="reports" d="M296 145C366 145 383 333 286 333"/>
        <path data-from="invoices" d="M74 333C160 333 69 226 178 226"/>
        <path data-from="reports" d="M286 333C200 333 287 226 178 226"/>
      </g>
      <g class="activity" aria-hidden="true"></g>
      ${nodes.map(([id,label,x,y]) => `
        <g id="node-${id}" transform="translate(${x} ${y})" role="button" tabindex="0" aria-label="Inspect ${label}">
          <circle r="10"/>
          <text y="-17">${label}</text>
          <text y="27" class="state">Idle</text>
        </g>`).join("")}
    </svg>
    <div class="delivery" aria-live="polite"></div>
    <div class="inspect" aria-live="polite"><strong></strong><p></p><a target="_blank" rel="noopener">View source ↗</a></div>`;
  for (const path of container.querySelectorAll("#paths path")) {
    container.querySelector(".activity")!.append(path.cloneNode());
  }
  const config = JSON.parse(document.getElementById("__platform__")!.textContent!);
  const configUrl = URL.createObjectURL(new Blob([JSON.stringify({ modules: config.modules }, null, 2)], { type: "application/json" }));
  const panel = container.querySelector(".inspect")!;
  let selected = "config";
  function inspect() {
    const [id,label,,,file] = nodes.find(([key]) => key === selected)!;
    const path = "/" + (["reports","invoices"].includes(id) ? id : latest);
    const ref = config.routes[path];
    const name = ref.slice(0, ref.lastIndexOf("@"));
    const entry = config.packages[name].versions[ref.slice(name.length + 1)];
    const maps = Array.from(document.querySelectorAll('script[type="importmap"]'), el => JSON.parse(el.textContent!).imports);
    const url = maps.find(map => map?.[name])?.[name];
    const info: Record<string,string> = {
      host: "The host calls load(“" + path + "”) and mounts the screen.",
      config: path + " → " + name + " · " + config.modules[name].routes[path].title,
      runtime: ref + " declares " + Object.keys(entry.deps).join(", ") + ". fe resolves both.",
      map: name + " → " + (url ?? "waiting for the browser mapping"),
      cdn: "First visit 480 ms. Repeat visit 25 ms. Reload to reset.",
      sdk: "Both screens import request and filters from @alacrium/fe-sdk.",
    };
    panel.querySelector("strong")!.textContent = label;
    panel.querySelector("p")!.textContent = info[id] ?? name + " exports render and imports " + Object.keys(entry.deps).join(", ") + ".";
    panel.querySelector("a")!.href = id === "config" ? configUrl : sourceUrl(file);
    for (const [key] of nodes) container.querySelector("#node-" + key)!.setAttribute("aria-pressed", String(key === id));
  }
  for (const [id] of nodes) {
    const node = container.querySelector<SVGGElement>("#node-" + id)!;
    node.onclick = () => { selected = id; inspect(); };
    node.onkeydown = e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selected = id; inspect(); }
    };
  }
  function state(id: string, text: string, active = true) {
    const node = container.querySelector("#node-" + id)!;
    node.querySelector(".state")!.textContent = text;
    node.classList.toggle("on", active);
  }
  const delivery = container.querySelector<HTMLElement>(".delivery")!;
  let latest = "";
  let request = "";
  window.addEventListener("alacrium:trace", event => {
    const { id, stage, error } = (event as CustomEvent).detail;
    if (stage === "sdk") request = id;
    if (id !== request) return;
    state("sdk", error ? "API failed" : stage === "done" ? "Ready" : "Calling " + stage);
    container.classList.toggle("busy", stage !== "done");
  });
  return {
    async visit(route: string) {
      const key = route.slice(1);
      latest = key;
      request = "";
      inspect();
      state("config", "Route");
      state("map", "Resolving");
      container.classList.remove("busy");
      container.classList.add("loading");
      const hit = cache.has(key);
      const delay = hit ? 25 : 480;
      state("host", route);
      state("runtime", "Resolving");
      state("cdn", hit ? "Cache hit" : "Cache miss");
      state("sdk", loaded.size ? "Ready" : "Idle", false);
      for (const screen of ["invoices", "reports"]) {
        state(screen, screen === key ? "Loading" : loaded.has(screen) ? "Loaded" : "Idle", screen === key);
      }
      for (const edge of container.querySelectorAll<SVGPathElement>("[data-to],[data-from]")) {
        edge.classList.toggle("active", (edge.dataset.to ?? edge.dataset.from) === key);
      }
      delivery.textContent = `Simulated CDN · ${key}.js · ${hit ? "hit" : "miss"} · ${delay} ms`;
      await new Promise(resolve => setTimeout(resolve, delay));
    },
    rendered(route: string) {
      const key = route.slice(1);
      if (key !== latest) return;
      inspect();
      container.classList.remove("loading");
      state("map", "Installed");
      cache.add(key);
      loaded.add(key);
      state("runtime", "Module loaded");
      state(key, "Rendered");
    },
    failed() {
      container.classList.remove("loading");
      state("map", "Stopped");
      state(latest, "Failed");
      state("runtime", "Load failed");
    },
  };
}
