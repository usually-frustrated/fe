// ../../../../../../private/tmp/fe-jit/alacrium-reports/1.0.0/index.ts
import { request, filters } from "@alacrium/fe-sdk";
var money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
function render(container, _props) {
  const root = document.createElement("section");
  root.className = "ll-reports";
  root.innerHTML = `<style>
    .ll-reports {color:#18181b;font-size:14px;line-height:1.5;container-type:inline-size}
    .ll-reports h2 {font-size:24px;font-weight:600;letter-spacing:-.045em;margin:0 0 18px}
    .ll-reports :is(button,select,input) {font:inherit;font-size:14px;border:1px solid #e4e4e7;background:white;color:inherit;border-radius:7px;min-height:36px;padding:6px 12px;box-shadow:0 1px 2px #00000008}
    .ll-reports :is(button,select) {cursor:pointer}
    .ll-reports button:hover {background:#f4f4f5}
    .ll-reports aside {color:#71717a;padding:12px 0}
    .ll-reports .frame {border:1px solid #e4e4e7;border-radius:10px;overflow:auto}
    .ll-reports strong {font-weight:600;font-variant-numeric:tabular-nums}
    .ll-reports header,.ll-reports .pair {display:flex;justify-content:space-between;align-items:center;gap:8px}
    .ll-reports header {margin-bottom:18px}
    .ll-reports h2 {margin:0}
    .ll-reports .frame {padding:20px;margin-bottom:16px}
    .ll-reports h3 {font-size:15px;font-weight:600;margin:0 0 12px}
    .ll-reports output {display:block;font-size:30px;letter-spacing:-.045em;font-weight:600}
    .ll-reports .bar {height:10px;background:#f4f4f5;border-radius:5px;display:flex;margin:18px 0;overflow:hidden}
    .ll-reports .pair {margin:10px 0}
    .ll-reports .pair:last-child {margin-bottom:0}
    .ll-reports i {display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:8px}
    .ll-reports .customer {border-bottom:1px solid #eee;padding-bottom:10px}
    .ll-reports .customer:last-child {border:0;padding-bottom:0}
  </style>
  <header><h2>Reports</h2><button>Refresh</button></header>
  <div class="frame"><h3>Total invoiced</h3><output>—</output><div class="bar"></div><div class="statuses"></div></div>
  <div class="frame"><h3>Top customers by payments received</h3><div class="customers"></div></div>
  <aside role="status"></aside>`;
  container.append(root);
  function pair(name, cents, color) {
    const line = document.createElement("div");
    line.className = color ? "pair" : "pair customer";
    const label = document.createElement("div");
    if (color) {
      const dot = document.createElement("i");
      dot.style.background = color;
      label.append(dot);
    }
    label.append(name);
    const amount = document.createElement("strong");
    amount.textContent = money.format(cents / 100);
    line.append(label, amount);
    return line;
  }
  const refresh = root.querySelector("button");
  const note = root.querySelector("aside");
  async function update() {
    refresh.disabled = true;
    note.textContent = "Loading transactions…";
    try {
      const rows = (await request("/transactions")).filter((row) => !filters.status || row.status === filters.status);
      const totals = { Paid: 0, Pending: 0, Overdue: 0 };
      const customers = new Map;
      for (const row of rows) {
        const cents = Math.round(row.amount * 100);
        totals[row.status] += cents;
        if (row.status === "Paid")
          customers.set(row.customer, (customers.get(row.customer) ?? 0) + cents);
      }
      const sum = totals.Paid + totals.Pending + totals.Overdue;
      root.querySelector("output").value = money.format(sum / 100);
      const bar = root.querySelector(".bar");
      const statuses = root.querySelector(".statuses");
      bar.replaceChildren();
      statuses.replaceChildren();
      const colors = { Paid: "#059669", Pending: "#a1a1aa", Overdue: "#ef4444" };
      for (const status of ["Paid", "Pending", "Overdue"]) {
        const segment = document.createElement("div");
        segment.style.background = colors[status];
        segment.style.width = (sum ? 100 * totals[status] / sum : 0) + "%";
        bar.append(segment);
        statuses.append(pair(status, totals[status], colors[status]));
      }
      const ranked = Array.from(customers).sort((a, b) => b[1] - a[1]).slice(0, 5);
      root.querySelector(".customers").replaceChildren(...ranked.map(([name, value]) => pair(name, value)));
      note.textContent = rows.length ? rows.length + " transactions" : "No transactions yet.";
      if (filters.status) {
        const clear = document.createElement("button");
        clear.textContent = "Clear " + filters.status + " filter";
        clear.onclick = () => {
          filters.status = "";
          update();
        };
        note.append(" · ", clear);
      }
    } catch {
      note.textContent = "Could not load transactions. Refresh to retry.";
    } finally {
      refresh.disabled = false;
    }
  }
  refresh.onclick = update;
  update();
  return () => root.remove();
}
export {
  render
};
