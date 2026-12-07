import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
const dir = path.resolve("apps/extension/.output/chrome-mv3");
const ctx = await chromium.launchPersistentContext("", {
  headless: true,
  executablePath: chromium.executablePath(),
  ignoreDefaultArgs: ["--disable-extensions"],
  args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
});
try {
  const worker =
    ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker"));
  await worker.evaluate(() =>
    chrome.storage.local.set({ "phase0.nativeValidation": true }),
  );
  const html = await readFile("tests/fixtures/history-page.html", "utf8");
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  await page.route("https://x.com/i/history", (r) =>
    r.fulfill({ body: html, contentType: "text/html" }),
  );
  let previews = 0;
  await page.route("https://publish.x.com/**", (r) => {
    previews++;
    return r.abort();
  });
  await page.goto("https://x.com/i/history");
  const refs = await page.locator("#bookmarks").evaluateHandle((panel) => {
    const row = (id) => {
      const a = document.createElement("article");
      a.dataset.testid = "tweet";
      a.innerHTML =
        '<div data-testid="User-Name"><a href="/example/status/' +
        id +
        '"><time>Timestamp ' +
        id +
        '</time></a></div><img alt="Fixture image"><video controls></video>';
      return a;
    };
    const match = row("991");
    const other = row("992");
    const quote = row("991");
    const card = document.createElement("div");
    card.setAttribute("role", "link");
    card.append(quote);
    other.append(card);
    panel.replaceChildren(match, other);
    return {
      match,
      other,
      link: match.querySelector("a"),
      video: match.querySelector("video"),
      image: match.querySelector("img"),
    };
  });
  const host = page.locator("x-bookmark-library");
  await page.getByText("Timestamp 991").first().hover();
  await host.getByText("Categorize this post").click();
  await host
    .getByRole("dialog")
    .getByRole("button", { name: "AI", exact: true })
    .click();
  const tabs = ctx.pages().length;
  const origin = await page.evaluate(() => performance.timeOrigin);
  const fullHeight = (await page.locator("#bookmarks").boundingBox()).height;
  await host.getByRole("button", { name: "AI (1)" }).click();
  await host.getByText("1 native post available", { exact: false }).waitFor();
  assert.ok(
    (await page.locator("#bookmarks").boundingBox()).height < fullHeight,
  );
  assert.equal(await host.locator("li").count(), 0);
  assert.ok(
    await refs.evaluate(
      ({ match, video, image, other }) =>
        match.isConnected &&
        match.querySelector("video") === video &&
        match.querySelector("img") === image &&
        match.checkVisibility() &&
        !other.checkVisibility(),
    ),
  );
  await refs.evaluate(({ link }) => (link.href = "/example/status/993"));
  await host.getByText("0 native posts available", { exact: false }).waitFor();
  assert.equal(await host.locator("li").count(), 0);
  await refs.evaluate(({ link }) => (link.href = "/example/status/991"));
  await host.getByText("1 native post available", { exact: false }).waitFor();
  assert.equal(previews, 0);
  await host.getByText("Use preview view").click();
  await host.getByRole("link", { name: "Open on X" }).waitFor();
  await host.getByText("Use native view").click();
  await host.getByText("1 native post available", { exact: false }).waitFor();
  await refs.evaluate(({ other }) => (other.style.position = "absolute"));
  await host
    .getByText("Native row layout unavailable", { exact: false })
    .waitFor();
  await refs.evaluate(({ other }) => other.style.removeProperty("position"));
  await host.getByText("1 native post available", { exact: false }).waitFor();
  await refs.evaluate(({ match }) => match.replaceWith(match.cloneNode(true)));
  await page.waitForFunction(() =>
    document.querySelector("#bookmarks > article").checkVisibility(),
  );
  await host.getByRole("button", { name: "All Bookmarks", exact: true }).click();
  assert.equal(await page.locator("#bookmarks > article:visible").count(), 2);
  await host.getByRole("button", { name: "Programming (0)" }).click();
  assert.equal(await page.locator("#bookmarks > article:visible").count(), 0);
  await host.getByRole("button", { name: "All Bookmarks", exact: true }).click();
  await host.getByRole("button", { name: "Categorize a native post" }).click();
  await page.getByText("Timestamp 991").first().click();
  await host
    .getByRole("dialog")
    .getByRole("button", { name: "Programming", exact: true })
    .click();
  await host.getByRole("button", { name: "Programming (1)" }).waitFor();
  await host.getByRole("button", { name: "AI (0)" }).waitFor();
  assert.equal(ctx.pages().length, tabs);
  await page.getByRole("tab", { name: "Likes" }).click();
  await host.waitFor({ state: "detached" });
  assert.equal(await page.evaluate(() => performance.timeOrigin), origin);
  console.log(
    "PASS primary timestamp, quote exclusion, same media nodes, reuse, partial references, preview switching, virtual layout rejection, replacement and restoration",
  );
} finally {
  await ctx.close();
}
