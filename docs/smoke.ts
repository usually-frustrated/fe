import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { chapters } from "./concepts";
import { preview } from "./preview";

const server = preview(0);
const url = (path: string) => new URL(path, server.url).href;
try {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("requestfailed", req => console.error(req.url(), req.failure()?.errorText));
    const paths = new Set<string>();
    for (const width of [1360, 390]) {
      await page.setViewportSize({ width, height: 880 });
      await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light" });
      await page.goto(url("concepts/design.html#route"));
      await page.locator("#route:target").waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "design");
      for (const anchor of await page.locator("article a, aside a").all()) {
        const href = (await anchor.getAttribute("href"))!;
        if (href.startsWith("#")) assert.equal(await page.locator(href).count(), 1);
        else if (href.startsWith("https://github.com/")) assert.match(href, /^https:\/\/github.com\/Alacrium-Technologies\/alacrium-[a-z-]+$/);
        else paths.add(new URL(href, page.url()).href);
      }
      await page.goto(url("concepts/pilot.html"));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "pilot");
      const evidence = await (await page.request.get(url("concepts/consumers.json"))).json();
      assert.equal(evidence.evidence, "manifest");
      assert.deepEqual(evidence.packages[0].consumers.map((entry: {specifier: string}) => entry.specifier),
        ["@alacrium/fe-invoices", "@alacrium/fe-reports"]);
      await page.goto(url("concepts/"));
      assert.equal(await page.locator(".matrix .row a").count(), 3 * chapters.length);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "grid");
      if (process.env.PREVIEW) await page.screenshot({ path: process.env.PREVIEW + width + "-grid.png" });
      await page.locator(".matrix .row a").first().click();
      for (const [id] of chapters) {
        await page.waitForURL(url("concepts/" + id + ".html"));
        await page.locator('.depth a[href="#build"]').click();
        await page.locator(".build").waitFor();
        assert(await page.locator(".build pre code").count() > 0, id);
        await page.locator('.depth a[href="#standard"]').click();
        await page.locator(".standard").waitFor();
        await page.goBack();
        await page.locator(".build").waitFor();
        assert.equal(await page.locator(".standard h2").count(), 6);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id);
        for (const address of await page.locator("a").evaluateAll(links => links.map(a => (a as HTMLAnchorElement).href))) {
          if (address.startsWith(server.url.href)) paths.add(address);
        }
        if (process.env.PREVIEW && id === "agents") {
          await page.screenshot({ path: process.env.PREVIEW + width + "-chapter.png" });
        }
        await page.locator("footer a").last().click();
      }
      await page.locator("main").getByText("Forma Studio", { exact: true }).waitFor();
      await page.goto(url(""));
      await page.locator(".hero-left h1").waitFor();
      await page.waitForFunction(() => getComputedStyle(document.querySelector("#loader")!).opacity === "0");
      if (process.env.PREVIEW) await page.screenshot({ path: process.env.PREVIEW + width + ".png" });
      const heading = await page.locator(".hero-left h1 strong").boundingBox();
      assert(heading && heading.x + heading.width <= width, "hero title must fit");
      const frame = page.frameLocator(".live-demo iframe");
      await page.locator('.hero-intro a[href="#demo"]').click();
      await page.waitForURL(url("#demo"));
      await page.locator(".live-demo").scrollIntoViewIfNeeded();
      await frame.getByText("Forma Studio", { exact: true }).waitFor();
      assert(await frame.locator("body").evaluate(body => body.classList.contains("embedded")));
      await page.locator("[data-config]").getByText(/fe-invoices/).waitFor();
      await frame.getByRole("button", { name: "Reports", exact: true }).click();
      await frame.locator("main output").getByText(/24,945.50/).waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "homepage");
      assert.match(await page.locator("[data-result]").innerText(), /Reports · Ledgerline/);
      assert.match(await page.locator("[data-result]").innerText(), /alacrium-reports.js/);
      const config = JSON.parse(await page.locator("[data-config]").innerText());
      assert.deepEqual(config.modules["@alacrium/fe-reports"].routes["/reports"],
        { title: "Reports · Ledgerline", layout: "dashboard" });
      assert.deepEqual(Object.keys(config), ["modules"]);
      assert.deepEqual(await page.locator(".examples").evaluateAll(groups =>
        groups.map(group => group.querySelectorAll("figure").length)), [2, 2]);
      for (const consumer of evidence.packages[0].consumers) {
        assert((await page.locator(".examples").last().innerText()).includes(consumer.specifier));
      }
      if (process.env.PREVIEW) await page.screenshot({ path: process.env.PREVIEW + width + "-full.png", fullPage:true });
      await page.locator(".hero-left a[href='concepts/']").click();
      await page.waitForURL(url("concepts/"));
      await page.goto(url("concepts/dependencies.html#build"));
      await page.locator(".build pre").first().waitFor();
      for (const [anchor, article] of [["platform", "poc"], ["product", "product"], ["tutorials", "tutorials"], ["arch", "arch"]]) {
        await page.goto(url("reference.html#nav-" + anchor));
        await page.locator("#content-" + article + " h2").waitFor();
      }
    }
    for (const path of paths) assert.equal((await page.request.get(path)).status(), 200, path);
    assert.deepEqual(errors, []);
    console.log("Homepage, embedded demo and all concept chapters passed on desktop and mobile");
  } finally {
    await browser.close();
  }
} finally {
  server.stop(true);
}
