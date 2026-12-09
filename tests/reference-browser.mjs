import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
const directory = path.resolve("apps/extension/.output/chrome-mv3");
const context = await chromium.launchPersistentContext("", {
  executablePath: chromium.executablePath(),
  headless: true,
  ignoreDefaultArgs: ["--disable-extensions"],
  args: [
    `--load-extension=${directory}`,
    `--disable-extensions-except=${directory}`,
  ],
});
try {
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  const bootstrap = await context.newPage();
  await bootstrap.goto(
    worker.url().replace(/background\.js$/, "manifest.json"),
  );
  await bootstrap.evaluate(async () => {
    async function send(operation) {
      const result = await chrome.runtime.sendMessage({
        type: "DATABASE",
        account: null,
        operation,
      });
      if (!result.ok) throw Error(result.error.message);
      return result.data;
    }
    const cat = await send({ type: "CREATE_CATEGORY", name: "Research" });
    for (let n = 1; n <= 35; n++)
      await send({
        type: "SAVE",
        url: "https://x.com/example/status/" + n,
        categoryId: cat.id,
        title: "Reference " + n,
        localOnly: true,
      });
    const small = await send({type: "CREATE_CATEGORY", name: "Three"});
    for (const id of [91, 92]) await send({type: "SAVE", url: "https://x.com/example/status/" + id, categoryId: small.id, localOnly: true});
    await send({
      type: "SAVE",
      url: "https://x.com/example/status/90",
      title: "Outside",
      categoryId: small.id,
      localOnly: true,
    });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const html = await readFile("tests/fixtures/history-page.html", "utf8");
  const article = (id) =>
    `<article><div data-testid="User-Name"><a href="/example/status/${id}"><time>stamp</time></a></div><video controls></video><div role="group"><button data-testid="reply">Reply</button></div></article>`;
  await page.route("https://x.com/i/history", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: html.replace(
        "<article>Bookmark fixture post</article>",
        article(1) + article(90),
      ),
    }),
  );
  let previews = 0;
  await page.route("https://publish.x.com/**", (r) => {
    previews++;
    return r.abort();
  });
  await page.goto("https://x.com/i/history");
  const host = page.locator("x-bookmark-library"),
    button = (name) => host.getByRole("button", { name, exact: true });
  await button("Confirm local library").click();
  await button("Three (3)").click();
  await host.getByText("1 of 3 saved posts are currently loaded by X.").waitFor();
  const idle = await page.evaluateHandle(() => {
    const host = document.querySelector("x-bookmark-library").shadowRoot;
    const p = [...host.querySelectorAll("p")].find(p => p.textContent.includes("1 of 3"));
    const video = document.querySelectorAll("#bookmarks article video")[1];
    const sample = {changes: 0, resets: 0, disconnected: false};
    const observer = new MutationObserver(() => {
      if (!p.isConnected || !p.textContent.includes("1 of 3")) sample.resets++;
      if (!video.isConnected || !video.checkVisibility()) sample.disconnected = true;
      sample.changes++;
    });
    observer.observe(host, {subtree:true, childList:true, characterData:true});
    return {sample, observer};
  });
  await page.waitForTimeout(15000);
  await page.locator("#bookmarks article").first().evaluate((el, html) =>
    el.insertAdjacentHTML("afterend", html), article(999));
  await page.waitForFunction(() => !document.querySelector('a[href="/example/status/999"]').closest('article').checkVisibility({ visibilityProperty: true, opacityProperty: true }));
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  assert.deepEqual(await idle.evaluate(({sample, observer}) => {
    observer.disconnect(); return [sample.resets, sample.disconnected];
  }), [0,false]);
  await button("Research (35)").click();
  await host
    .getByText("1 of 35 saved posts are currently loaded by X.")
    .waitFor();
  const video = await page
    .locator("#bookmarks article")
    .first()
    .locator("video")
    .elementHandle();
  assert.ok(await video.evaluate((el) => el.checkVisibility()));
  const session = await context.newCDPSession(page);
  await session.send("Performance.enable");
  const metrics = async () => Object.fromEntries(
    (await session.send("Performance.getMetrics")).metrics.map(m => [m.name, m.value])
  );
  await worker.evaluate(() => {
    self.lookupSizes = [];
    chrome.runtime.onMessage.addListener(msg => {
      if (msg.operation?.type === "ASSIGNMENTS") self.lookupSizes.push(msg.operation.postIds.length);
    });
  });
  const before = await metrics();
  for (let batch = 0; batch < 6; batch++) {
    const markup = Array.from({length: 5}, (_, i) => article(100 + 5 * batch + i)).join("");
    await page.locator("#bookmarks article").first().evaluate((el, html) =>
      el.insertAdjacentHTML("afterend", html), markup);
    await page.waitForFunction(n => {
      const link = document.querySelector('a[href="/example/status/' + n + '"]');
      return !!link && !link.closest('article').checkVisibility({ visibilityProperty: true, opacityProperty: true });
    }, 104 + batch * 5);
  }
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  const after = await metrics();
  const sizes = await worker.evaluate(() => self.lookupSizes);
  console.log("Six five-row batches", {sizes, layouts: after.LayoutCount - before.LayoutCount,
    styleRecalculations: after.RecalcStyleCount - before.RecalcStyleCount});
  assert.deepEqual(sizes, Array(6).fill(5));
  assert.ok(await video.evaluate(el => el.isConnected && el.checkVisibility()));
  await button("View all 35 saved references").click();
  await host.getByText("Reference 35", { exact: true }).waitFor();
  assert.equal(await host.locator("li").count(), 5);
  await host.locator("li").nth(3).scrollIntoViewIfNeeded();
  await host.locator("li").nth(9).waitFor();
  assert.equal(await host.locator("li").count(), 10);
  while (await button("Show more posts").count()) {
    await button("Show more posts").click();
    await page.waitForTimeout(20);
  }
  await host.getByText("End of local results").waitFor();
  assert.equal(await host.locator("li").count(), 35);
  const search = host.getByRole("searchbox");
  await search.fill("absent");
  await search.fill("reference 1");
  await host.getByText("Reference 19", { exact: true }).waitFor();
  await search.fill("Outside");
  await host.getByText("No matching local references.").waitFor();
  await host.getByLabel("Search scope").selectOption("library");
  await host.getByText("Outside", { exact: true }).waitFor();
  await button("Clear search").click();
  await host
    .getByLabel("Sort saved references")
    .selectOption("discovered-oldest");
  await host
    .locator("li")
    .first()
    .getByText("Reference 1", { exact: true })
    .waitFor();
  await host
    .locator("li")
    .first()
    .getByRole("button", { name: "Locate in loaded bookmarks" })
    .click();
  assert.equal(
    await button("All Bookmarks").getAttribute("aria-pressed"),
    "true",
  );
  assert.ok(
    await video.evaluate((el) => el.isConnected && el.checkVisibility()),
  );
  assert.equal(previews, 0);
  console.log(
    "PASS membership beyond first page, availability, native video identity, 35 unique historical cards, search scopes, ordering, explicit locate and local-only privacy",
  );
} finally {
  await context.close();
}
