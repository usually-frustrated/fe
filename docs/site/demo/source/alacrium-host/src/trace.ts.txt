import { sourceUrl } from "./source";
type TraceEvent = { id: string; stage: string; message: string; ms: number; error?: boolean };

const steps = [
  ["sdk", "Browser SDK", "index", "M8 6 2 12l6 6m8-12 6 6-6 6M14 4l-4 16"],
  ["gateway", "API gateway", "gateway", "M3 6h18v12H3zM7 10v4m5-4v4m5-4v4"],
  ["auth", "Auth", "auth", "M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM9 12l2 2 4-4"],
  ["service", "Domain service", "service", "M3 3h18v7H3zM3 14h18v7H3zM6 6h2m-2 11h2"],
  ["database", "Database", "database", "M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0"],
];

export function mountTrace(container: HTMLElement): () => void {
  const panel = document.createElement("section");
  panel.className = "fe-trace";
  panel.innerHTML = `
    <header><strong>Request trace</strong><output>Waiting</output></header>
    <ol>${steps.map(([key, label, file, path]) => `
      <li data-step="${key}">
        <a href="${sourceUrl("sdk", file)}" target="_blank" rel="noopener"
           title="View ${file}.ts" aria-label="Open ${label} source in a new tab">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg>
          ${label}<small></small><span aria-hidden="true">↗</span>
        </a>
      </li>`).join("")}</ol>
    <header><strong>Event log</strong><button type="button" disabled>Clear</button></header>
    <div role="log" aria-label="Simulation events" tabindex="0"></div>`;
  container.append(panel);
  const log = panel.querySelector<HTMLElement>("[role=log]")!;
  const status = panel.querySelector("output")!;
  const clear = panel.querySelector("button")!;
  const nodes = Array.from(panel.querySelectorAll("li"));
  let current = "";
  function reset() {
    current = "";
    status.value = "Waiting";
    status.className = "";
    nodes.forEach(node => {
      node.className = "";
      node.querySelector("small")!.textContent = "";
    });
  }
  clear.onclick = () => {
    log.replaceChildren();
    clear.disabled = true;
    reset();
  };
  function receive(event: Event) {
    const { id, stage, message, ms, error } = (event as CustomEvent<TraceEvent>).detail;
    if (stage === "sdk" || !current) {
      reset();
      current = id;
    }
    const elapsed = Math.round(ms) + " ms";
    if (current === id) {
      const node = nodes.find(item => item.dataset.step === stage);
      if (node) {
        node.className = error ? "failed" : "visited";
        node.querySelector("small")!.textContent = elapsed;
      }
      status.value = error ? "Failed" : stage === "done" ? elapsed : "Running";
      status.className = error ? "failed" : "visited";
    }
    const row = document.createElement("div");
    row.className = error ? "failed" : "";
    const tag = document.createElement("b");
    tag.textContent = stage;
    row.append(tag, message);
    row.title = id + " · " + elapsed;
    log.prepend(row);
    if (log.childElementCount > 80) log.lastElementChild?.remove();
    clear.disabled = false;
  }
  window.addEventListener("alacrium:trace", receive);
  return () => {
    window.removeEventListener("alacrium:trace", receive);
    panel.remove();
  };
}
