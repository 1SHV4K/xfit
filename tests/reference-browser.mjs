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
  await page.route("https://x-bookmark-renderer.pages.dev/**", (r) => {
    previews++;
    return r.abort();
  });
  await page.goto("https://x.com/i/history");
  const host = page.locator("x-bookmark-library"),
    button = (name) => host.getByRole("button", { name, exact: true });
  await button("Confirm local library").click();
  await button("Three (3)").click();
  await host.locator("li").nth(2).waitFor();
  const video = await page.locator("#bookmarks article video").first().elementHandle();
  assert.equal(await page.locator("#bookmarks").isVisible(), false);
  await host.getByText(/Privacy · Rich posts/).click();
  await host.getByRole("checkbox").check();
  assert.equal(await host.locator("iframe").count(), 0);
  await button("Research (35)").click();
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
  await page.route("https://x.com/example/status/*", r => r.fulfill({contentType:"text/html",body:"Post"}));
  await button("Research (35)").click();
  await search.fill("Reference");
  await page.waitForTimeout(300); // Let the search debounce commit before paging.
  await host.getByLabel("Sort saved references").selectOption("discovered-oldest");
  await host.getByText("Reference 1", {exact:true}).waitFor();
  await host.locator("li").nth(3).scrollIntoViewIfNeeded();
  await host.locator("li").nth(8).scrollIntoViewIfNeeded();
  await host.locator("li").nth(14).waitFor();
  for (const [post, total] of [[13,15],[13,15],[27,30],[27,30]]) {
    while (await host.locator("li").count() < total) {
      const n = await host.locator("li").count();
      await button("Show more posts").evaluate(el=>el.click());
      await host.locator("li").nth(n).waitFor();
    }
    const anchor = host.locator("li").nth(post-1).getByRole("link",{name:"Read full post"});
    // Capture the click before intersection delivery admits the next batch.
    const before = await anchor.evaluate(el => {
      el.scrollIntoView({block:"center"});
      const y = el.getBoundingClientRect().top;
      el.click();
      return y;
    });
    await page.waitForURL("**/status/"+post);
    await page.goBack();
    await host.locator("li").nth(total-1).waitFor();
    // Reproduce the signed-in header remount after the session was consumed.
    await page.locator("header").evaluate(header => {
      header.replaceWith(header.cloneNode(true));
      window.scrollTo(0, 0);
    });
    await host.locator("li").nth(total-1).waitFor();
    await page.evaluate(() => window.scrollTo(0,0));
    await page.waitForTimeout(600);
    assert.equal(await search.inputValue(),"Reference");
    assert.equal(await host.getByLabel("Sort saved references").inputValue(),"discovered-oldest");
    const drift = Math.abs((await anchor.boundingBox()).y-before);
    console.log({post,total,drift,loaded:await host.locator("li").count()});
    assert.ok(drift<=16);
    assert.equal(await host.locator("li").count(),total);
  }
  const popup = await context.newPage();
  popup.setDefaultTimeout(4000);
  await popup.goto(worker.url().replace(/background\.js$/, "popup.html"));
  await popup.getByText("＋ New").click();
  await popup.getByLabel("Category name").fill("Ideas");
  await popup.getByText("💡",{exact:true}).click();
  await popup.getByRole("button",{name:"Create category"}).click();
  await host.getByText(/Ideas \(0\)/).first().waitFor();
  await context.route("https://x.com/i/history", r => r.fulfill({contentType:"text/html",body:html}));
  const opened = context.waitForEvent("page");
  await popup.getByRole("button",{name:/Ideas 0/}).click();
  const launched = await opened;
  await launched.getByText("Ideas · 0 saved").waitFor({timeout:5000});
  console.log("PASS post 13 Back, search, order, anchor and popup synchronization");
  assert.equal(previews, 0);
  console.log(
    "PASS membership beyond first page, availability, native video identity, 35 unique historical cards, search scopes, ordering, explicit locate and local-only privacy",
  );
} finally {
  await context.close();
}
