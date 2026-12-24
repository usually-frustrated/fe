// ../../../../../../private/tmp/fe-jit/alacrium-sdk/1.0.0/gateway.ts
function route(path) {
  const match = /^\/(invoices|transactions)(?:\/(INV-\d+))?$/.exec(path);
  if (!match || match[1] === "transactions" && match[2])
    throw new Error("404 Unknown route");
  return { domain: match[1], id: match[2] };
}

// ../../../../../../private/tmp/fe-jit/alacrium-sdk/1.0.0/auth.ts
var session = { tenant: "acme", scopes: ["invoices.read", "transactions.read"] };
function authorize(domain) {
  if (!session.scopes.includes(domain + ".read"))
    throw new Error("403 Missing read access");
  return session.tenant;
}

// ../../../../../../private/tmp/fe-jit/alacrium-sdk/1.0.0/database.ts
var invoices = [
  { tenant: "acme", id: "INV-1048", customer: "Forma Studio", date: "2026-12-16", amount: 3250, status: "Pending" },
  { tenant: "acme", id: "INV-1047", customer: "Northwind Labs", date: "2026-12-14", amount: 4800, status: "Paid" },
  { tenant: "acme", id: "INV-1046", customer: "Cedar Supply", date: "2026-12-11", amount: 1275.5, status: "Paid" },
  { tenant: "acme", id: "INV-1045", customer: "Alloy Works", date: "2026-12-09", amount: 7200, status: "Pending" },
  { tenant: "acme", id: "INV-1044", customer: "Linear Coffee", date: "2026-12-04", amount: 945, status: "Paid" },
  { tenant: "acme", id: "INV-1043", customer: "Summit Design", date: "2026-11-25", amount: 3600, status: "Overdue" },
  { tenant: "acme", id: "INV-1042", customer: "Lumen Press", date: "2026-11-19", amount: 2250, status: "Paid" },
  { tenant: "acme", id: "INV-1041", customer: "Vale Interiors", date: "2026-11-12", amount: 1625, status: "Overdue" },
  { tenant: "other", id: "INV-1040", customer: "Quartz", date: "2026-11-03", amount: 400, status: "Paid" }
];
function select(tenant, id) {
  return invoices.filter((row) => row.tenant === tenant && (!id || row.id === id)).map(({ tenant, ...row }) => row);
}

// ../../../../../../private/tmp/fe-jit/alacrium-sdk/1.0.0/service.ts
function read(tenant, id) {
  const rows = select(tenant, id);
  if (id && !rows.length)
    throw new Error("404 Invoice not found");
  return rows;
}

// ../../../../../../private/tmp/fe-jit/alacrium-sdk/1.0.0/index.ts
var filters = { status: "" };
var fail = false;
var sequence = 0;
function setFailure(value) {
  fail = value;
}
async function request(path) {
  const id = "req-" + ++sequence;
  const start = performance.now();
  const unavailable = fail;
  function trace(stage, message, error = false) {
    const detail = { id, stage, message, ms: Math.round(performance.now() - start), error };
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("alacrium:trace", { detail }));
    }
  }
  try {
    trace("sdk", "GET " + path);
    await delay();
    trace("gateway", "Route " + path);
    const target = route(path);
    await delay();
    trace("auth", "Check " + target.domain + ".read");
    const tenant = authorize(target.domain);
    await delay();
    trace("service", "Read " + target.domain);
    await delay();
    if (unavailable)
      throw new Error("503 Service unavailable");
    trace("database", "Select " + (target.id ?? "rows") + " for " + tenant);
    const rows = read(tenant, target.id);
    await delay();
    trace("done", "200 OK · " + rows.length + (rows.length === 1 ? " row" : " rows"));
    return rows;
  } catch (error) {
    trace("done", error instanceof Error ? error.message : "Request failed", true);
    throw error;
  }
}
function delay() {
  return new Promise((resolve) => setTimeout(resolve, 85));
}
export {
  filters,
  request,
  setFailure
};
