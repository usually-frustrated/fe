// ../../../../../../private/tmp/fe-jit/alacrium-invoices/1.0.0/index.ts
import { request, filters } from "@alacrium/fe-sdk";
var money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
function render(container, _props) {
  const root = document.createElement("section");
  root.className = "ll-invoices";
  root.innerHTML = `<style>
    .ll-invoices {color:#18181b;font-size:14px;line-height:1.5;container-type:inline-size}
    .ll-invoices h2 {font-size:24px;font-weight:600;letter-spacing:-.045em;margin:0 0 18px}
    .ll-invoices :is(button,select,input) {font:inherit;font-size:14px;border:1px solid #e4e4e7;background:white;color:inherit;border-radius:7px;min-height:36px;padding:6px 12px;box-shadow:0 1px 2px #00000008}
    .ll-invoices :is(button,select) {cursor:pointer}
    .ll-invoices button:hover {background:#f4f4f5}
    .ll-invoices aside {color:#71717a;padding:12px 0}
    .ll-invoices .frame {border:1px solid #e4e4e7;border-radius:10px;overflow:auto}
    .ll-invoices strong {font-weight:600;font-variant-numeric:tabular-nums}
    .ll-invoices .filters {display:flex;gap:8px;margin-bottom:14px}
    .ll-invoices input {min-width:0;flex:1}
    .ll-invoices table {width:100%;white-space:nowrap;border-collapse:collapse;font-size:14px;text-align:left}
    .ll-invoices :is(th,td) {padding:13px;border-bottom:1px solid #eee}
    .ll-invoices th {font-size:13px;font-weight:500;color:#52525b;background:#fafafa}
    .ll-invoices :is(th,td):last-child {text-align:right}
    .ll-invoices tbody tr {cursor:pointer}
    .ll-invoices tbody tr:is(:hover,:focus-within) {background:#fafafa}
    .ll-invoices tbody tr:last-child td {border:0}
    .ll-invoices td button {border:none;padding:0;min-height:auto;box-shadow:none;font-weight:500;background:transparent}
    .ll-invoices small {display:block;color:#71717a;font-size:12px}
    .ll-invoices span {display:inline-block;font-size:12px;font-weight:500;border-radius:20px;padding:2px 9px;background:#f4f4f5}
    .ll-invoices [data-status=Paid] {background:#ecfdf5;color:#047857}
    .ll-invoices [data-status=Overdue] {background:#fef2f2;color:#b91c1c}
    .ll-invoices dialog {border:1px solid #e4e4e7;box-shadow:0 16px 48px #0002;border-radius:14px;padding:24px;width:min(340px,80vw);color:inherit}
    .ll-invoices dialog::backdrop {background:#09090b66}
    .ll-invoices dialog button {width:100%;background:#18181b;color:white}
    .ll-invoices dialog button:hover {background:#333}
    .ll-invoices dialog p {white-space:pre-line;line-height:2}
    @container(max-width:470px){.ll-invoices :is(td,th){padding:10px 6px;font-size:12px}.ll-invoices td button{font-size:12px}.ll-invoices span{padding:2px 5px;font-size:11px}}
  </style>
  <h2>Invoices</h2>
  <div class="filters"><input type="search" aria-label="Search invoices" placeholder="Search invoices…">
  <select aria-label="Invoice status"><option value="">All statuses</option><option>Paid</option><option>Pending</option><option>Overdue</option></select></div>
  <div class="frame"><table><thead><tr><th>Customer</th><th>Status</th><th>Amount</th></tr></thead><tbody></tbody></table></div>
  <aside role="status">Loading invoices…</aside>
  <dialog aria-label="Invoice details"><h2></h2><p role="status"></p><button>Close</button></dialog>`;
  container.append(root);
  const search = root.querySelector("input");
  const status = root.querySelector("select");
  const body = root.querySelector("tbody");
  const note = root.querySelector("aside");
  const dialog = root.querySelector("dialog");
  dialog.querySelector("button").onclick = () => dialog.close();
  let sequence = 0;
  async function open(id) {
    const current = ++sequence;
    const details = dialog.querySelector("p");
    dialog.querySelector("h2").textContent = id;
    details.textContent = "Loading invoice…";
    dialog.showModal();
    try {
      const [item] = await request("/invoices/" + encodeURIComponent(id));
      if (current !== sequence)
        return;
      details.textContent = item ? [item.customer, item.date, item.status, money.format(item.amount)].join(`
`) : "Invoice unavailable.";
    } catch {
      if (current === sequence)
        details.textContent = "Could not load invoice. Close and try again.";
    }
  }
  async function load() {
    note.textContent = "Loading invoices…";
    const items = await request("/invoices");
    status.value = filters.status;
    function update() {
      filters.status = status.value;
      body.replaceChildren();
      const query = search.value.trim().toLowerCase();
      for (const item of items) {
        if (status.value && item.status !== status.value)
          continue;
        if (!(item.customer + " " + item.id).toLowerCase().includes(query))
          continue;
        const row = body.insertRow();
        const button = document.createElement("button");
        button.textContent = item.customer;
        button.setAttribute("aria-label", "View invoice " + item.id + " for " + item.customer);
        const sub = document.createElement("small");
        sub.textContent = item.id + " · " + item.date;
        row.insertCell().append(button, sub);
        const badge = document.createElement("span");
        badge.textContent = badge.dataset.status = item.status;
        row.insertCell().append(badge);
        const amount = document.createElement("strong");
        amount.textContent = money.format(item.amount);
        row.insertCell().append(amount);
        row.onclick = () => open(item.id);
      }
      note.textContent = body.rows.length ? body.rows.length + " of " + items.length + " invoices" : "No matching invoices.";
    }
    search.oninput = status.onchange = update;
    update();
  }
  function retry() {
    load().catch(() => {
      const button = document.createElement("button");
      button.textContent = "Retry";
      button.onclick = retry;
      note.replaceChildren("Could not load invoices. ", button);
    });
  }
  retry();
  return () => {
    dialog.close();
    root.remove();
  };
}
export {
  render
};
