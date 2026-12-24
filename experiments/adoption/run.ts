import { chromium, type Browser, type Page } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildHost, report, serveHost } from "./host";
import { releases } from "./releases";

const original = "Revenue $20.00";
const changed = "Revenue $20.00 · 2 orders";
const temp = await mkdtemp(join(tmpdir(), "dispatch-"));
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
const round = (value: number) => Math.round(value * 10) / 10;

async function visit(browser: Browser, url: string) {
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  await page.goto(url);
  await page.getByText("2 orders", { exact: true }).waitFor();
  await page.locator("input").fill("Fragile");
  return page;
}

async function openReport(page: Page, expected: string) {
  await page.getByText("Report", { exact: true }).click();
  await page.getByText(expected, { exact: true }).waitFor();
  assert.equal(await page.locator("output").count(), 1);
  assert.equal(await page.locator("input").inputValue(), "Fragile");
}

async function back(page: Page) {
  await page.goBack();
  await page.getByText("2 orders", { exact: true }).waitFor();
  assert.equal(await page.locator("output").count(), 0);
  assert.equal(await page.locator("input").inputValue(), "Fragile");
}

async function trial(browser: Browser, kind: "html" | "vite", split: boolean) {
  const dir = await mkdtemp(join(temp, "trial-"));
  const remote = await releases(dir);
  const output = await buildHost(dir, kind, split ? remote.origin : undefined).catch(error => {
    remote.stop();
    throw error;
  });
  const host = serveHost(output);
  const url = host.server.url.href;
  const fingerprint = async () => {
    const hash = new Bun.CryptoHasher("sha256");
    for (const path of [...host.files].sort()) hash.update(await Bun.file(join(output, path)).arrayBuffer());
    return hash.digest("hex");
  };
  try {
    const before = await fingerprint();
    const times: number[] = [];
    const requests: number[] = [];
    const bytes: number[] = [];
    const reads: number[] = [];
    if (split) {
      await remote.publish("1.0.0", report);
      remote.activate(remote.preview("1.0.0").id);
    }
    for (let i = 0; i < 6; i++) {
      const page = await visit(browser, url);
      const count = remote.reads();
      const pending: Promise<number>[] = [];
      page.on("response", res => {
        if (["fetch", "script"].includes(res.request().resourceType())) pending.push(res.body().then(b => b.length));
      });
      await openReport(page, original);
      times.push(round(Number(await page.locator("main").getAttribute("data-duration"))));
      reads.push(remote.reads() - count);
      requests.push(pending.length);
      bytes.push((await Promise.all(pending)).reduce((a, b) => a + b, 0));
      await back(page);
      await openReport(page, original);
      await page.close();
    }
    const measurements = { kind, split, firstMs: times[0], repeatMedianMs: median(times.slice(1)), times, requests, bytes, reads };
    if (!split) return measurements;
    assert.ok(reads[0]! > 0 && reads.slice(1).every(n => n === 0));
    const old = await visit(browser, url);
    await openReport(old, original);
    const publishMs = await remote.publish("1.1.0", report.replace("toFixed(2)", 'toFixed(2) + " · " + orders.length + " orders"'));
    const check = async (expected: string) => {
      const page = await visit(browser, url);
      await openReport(page, expected);
      await page.close();
    };
    await check(original);
    async function promote(version: string, expected: string) {
      const candidate = remote.preview(version);
      const preview = await visit(browser, url);
      try {
        await preview.route(remote.origin + "/_fe/active.json", route =>
          route.continue({ url: remote.origin + candidate.url }));
        await preview.getByText("Report", { exact: true }).click();
        await preview.waitForFunction(() => location.hash === "#report" &&
          !!document.querySelector("main")?.textContent?.match(/Revenue|does not export render/));
        const result = await preview.locator("main").innerText();
        if (result !== expected) return result;
        await back(preview);
        remote.activate(candidate.id);
        return "activated";
      } finally {
        await preview.close();
      }
    }
    assert.equal(await promote("1.1.0", changed), "activated");
    await check(changed);
    await back(old);
    await openReport(old, original);
    await old.close();
    await remote.publish("1.2.0", report.replace("function render", "function summary"));
    const error = "@dispatch/fe-summary@1.2.0 does not export render";
    const rejected = await promote("1.2.0", changed);
    assert.equal(rejected, error);
    await check(changed);
    // Bypass the pilot check to measure a failed release and rollback.
    remote.activate(remote.preview("1.2.0").id);
    const broken = await visit(browser, url);
    await broken.getByText("Report", { exact: true }).click();
    await broken.getByText(error, { exact: true }).waitFor();
    await back(broken);
    const start = performance.now();
    remote.rollback();
    await check(changed);
    const recoveryMs = round(performance.now() - start);
    await broken.getByText("Report", { exact: true }).click();
    await broken.getByText(error, { exact: true }).waitFor();
    await broken.reload();
    await broken.getByText(changed, { exact: true }).waitFor();
    const draftAfterReload = await broken.locator("input").inputValue();
    await broken.close();
    assert.equal(await fingerprint(), before);
    return { ...measurements, rejected, publishMs, recoveryMs, hostUnchanged: true, oldTab: original,
      brokenTabAfterRollback: error, draftAfterReload };
  } finally {
    host.server.stop(true);
    remote.stop();
  }
}

try {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const runs = [];
    for (const kind of ["html", "vite"] as const) {
      for (const split of [false, true]) runs.push(await trial(browser, kind, split));
    }
    console.log(JSON.stringify({ bun: Bun.version, chromium: browser.version(), vite: "7.3.1", platform: process.platform, arch: process.arch, runs }, null, 2));
  } finally {
    await browser.close();
  }
} finally {
  await rm(temp, { recursive: true, force: true });
}
