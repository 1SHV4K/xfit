import { checkNavigation } from "./navigation-browser.mjs";
import {
  checkReportedLayout,
  checkPreviewQueue,
} from "./structural-browser.mjs";
import { checkRendering } from "./rendering-browser.mjs";
import { checkLoading } from "./loading-browser.mjs";
import { checkHistory } from "./history-browser.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const html = await readFile("tests/fixtures/bookmarks-page.html", "utf8");
const loadingHtml = await readFile(
  "tests/fixtures/history-loading.html",
  "utf8",
);
const historyHtml = await readFile("tests/fixtures/history-page.html", "utf8");
const unsupported = await readFile("tests/fixtures/timeline.html", "utf8");
const mode = process.env.TEST_BUILD ?? "fixture";
const dir = path.resolve(
  "apps/extension/.output/chrome-mv3" +
    (mode === "production" ? "" : "-" + mode),
);
const context = await chromium.launchPersistentContext("", {
  executablePath: process.env.CHROMIUM_PATH ?? chromium.executablePath(),
  headless: true,
  viewport: { width: 680, height: 580 },
  ignoreDefaultArgs: ["--disable-extensions"],
  args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
});
try {
  // Exercise the explicit preview preference across all three builds.
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  await worker.evaluate(() =>
    chrome.storage.local.set({ "phase0.nativeValidation": false, "phase0.library.v2": [] }),
  );
  if (process.env.CHECK_CHROME_UI === "1") {
    const manager = context.pages()[0];
    await manager.goto("chrome://extensions");
    await manager.locator("#devMode").click();
    await manager.locator("#loadUnpacked").waitFor();
    await manager.getByText("X Bookmark Manager", { exact: true }).waitFor();
  }
  await context.route("**/*", (route) =>
    route.request().url().startsWith("https://x.com/") &&
    route.request().resourceType() === "document"
      ? route.fulfill({
          body: route.request().url().endsWith("?loading")
            ? loadingHtml
            : route.request().url().includes("unsupported")
              ? unsupported
              : new URL(route.request().url()).pathname === "/i/history"
                ? historyHtml
                : html,
          contentType: "text/html",
        })
      : route.abort(),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(6500);
  const errors = [];
  const layouts = [];
  page.on("console", (message) => {
    if (message.text().startsWith("[X Bookmark Manager] Layout"))
      layouts.push(message.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  const pong = page.waitForEvent("console", {
    predicate: (m) => m.text().includes("Manager] PONG"),
    timeout: 10000,
  });
  await page.goto("https://x.com/i/bookmarks");
  await pong;
  const host = page.locator("x-bookmark-library");
  const button = (name) => host.getByRole("button", { name, exact: true });
  const native = page.locator("section[aria-label^=Timeline]");
  const dialog = host.getByRole("dialog");
  if (mode !== "fixture") {
    await button("Programming (0)").waitFor();
    const samples = JSON.parse(
      await readFile("tests/fixtures/sample-bookmarks.json", "utf8"),
    );
    for (const sample of samples) {
      if (!(await host.getByLabel("Post link").isVisible()))
        await host.getByRole("button", { name: "Add by link" }).click();
      await host.getByLabel("Post link").fill(sample.url);
      await button("Categorize").click();
      const label =
        sample.categoryId === null
          ? "Keep Uncategorized"
          : { programming: "Programming", ai: "AI", startups: "Startups" }[
              sample.categoryId
            ];
      await dialog.getByRole("button", { name: label, exact: true }).click();
      await dialog.waitFor({ state: "detached" });
    }
  }
  await button("Programming (2)").click();
  await host.locator("li").nth(1).waitFor();
  assert.equal(await host.locator("li").count(), 2);
  assert.equal(await native.isVisible(), false);
  await host.getByRole("button", {name:/Move to category/}).first().click();
  await dialog.getByRole("button", {name:"AI",exact:true}).click();
  await button("AI (2)").click();
  await host.locator("li").nth(1).waitFor();
  assert.equal(await host.locator("li").count(), 2);
  await button("Programming (1)").waitFor();
  assert.equal(page.url(), "https://x.com/i/bookmarks");
  await button("All Bookmarks").click();
  assert.equal(await native.evaluate((el) => el.style.display), "grid");
  await page.reload();
  await button("AI (2)").waitFor();
  assert.equal(await native.evaluate((el) => el.style.display), "grid");
  await button("Programming (1)").click();
  await host.getByRole("button", {name:/Move to category/}).first().click();
  await dialog.getByRole("button", {name:"AI",exact:true}).click();
  await host.getByText("No bookmarks in Programming yet.").waitFor();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await host.waitFor({ state: "detached" });
  assert.equal(await native.evaluate((el) => el.style.display), "grid");
  await page.goBack();
  await button("AI (3)").waitFor();
  await page.goForward();
  await host.waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Bookmarks", exact: true }).click();
  await button("AI (3)").waitFor();
  await host.evaluate((el) => el.remove());
  await button("AI (3)").waitFor();
  assert.equal(await host.count(), 1);
  for (const dark of [false, true]) {
    await page.evaluate(
      (dark) => document.body.classList.toggle("dark", dark),
      dark,
    );
    assert.equal(
      await host
        .getByRole("heading", { name: "Categories", exact: true })
        .first()
        .evaluate((el) => getComputedStyle(el).color),
      dark ? "rgb(255, 255, 255)" : "rgb(23, 23, 23)",
    );
    assert.equal(
      await button("Add by link").evaluate(
        (el) => getComputedStyle(el).fontStyle,
      ),
      "normal",
    );
  }
  await page.setViewportSize({ width: 380, height: 420 });
  const open = async () => {
    if (!(await host.getByLabel("Post link").isVisible()))
      await button("Add by link").click();
    await host
      .getByLabel("Post link")
      .fill("https://x.com/example/status/888?ref=test");
    await button("Categorize").click();
    await dialog.waitFor();
  };
  await open();
  const box = await dialog.boundingBox();
  assert.ok(
    box.x >= 0 &&
      box.y >= 0 &&
      box.x + box.width <= 380 &&
      box.y + box.height <= 420,
  );
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await button("AI (4)").waitFor();
  await open();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  await open();
  await page.getByLabel("Search bookmarks").click();
  await dialog.waitFor({ state: "detached" });
  const mock = page.locator("[data-mock-bookmark]");
  await mock.evaluate((el) => (el.dataset.fail = "yes"));
  await mock.click();
  assert.equal(await dialog.count(), 0);
  await mock.evaluate((el) => delete el.dataset.fail);
  await mock.click();
  if (mode === "fixture") {
    await dialog.getByRole("button", { name: "Startups" }).click();
    await button("Startups (2)").waitFor();
    await mock.click();
    assert.equal(await dialog.count(), 0);
    await mock.click();
    await dialog.waitFor();
    await mock.evaluate((el) => el.remove());
    await dialog.waitFor({ state: "detached" });
  } else {
    assert.equal(await dialog.count(), 0);
  }
  const old = await native.elementHandle();
  await button("AI (4)").click();
  await native.evaluate((el) => {
    const next = el.cloneNode(true);
    next.style.display = "flex";
    el.replaceWith(next);
  });
  await button("All Bookmarks").waitFor();
  await native.waitFor({ state: "hidden" });
  assert.equal(await button("AI (4)").getAttribute("aria-pressed"), "true");
  await button("All Bookmarks").click();
  assert.equal(await old.evaluate((el) => el.style.display), "grid");
  assert.equal(await native.evaluate((el) => el.style.display), "flex");
  await native.evaluate((el) => el.removeAttribute("aria-label"));
  await page
    .locator("main")
    .evaluate((el) => el.append(document.createElement("span")));
  await button("AI (4)").click();
  await host
    .getByText(
      "Category view unavailable on this layout. Showing X’s native bookmarks.",
    )
    .waitFor();
  await page.goto("https://x.com/i/bookmarks?unsupported");
  await page.getByText("Native post").waitFor();
  assert.equal(await host.count(), 0);
  await checkHistory(page);
  await checkLoading(page, mode === "dev");
  await checkRendering(context, page, mode);
  await checkReportedLayout(page);
  await checkPreviewQueue(page);
  await checkNavigation(page);
  assert.equal(layouts.length > 0, mode === "dev");
  assert.deepEqual(errors, []);
  console.log(
    "PASS",
    mode,
    "unpacked extension, worker PONG, storage, category counts, lifecycle, styles, picker and fallback",
  );
} finally {
  await context.close();
}
