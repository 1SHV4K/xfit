// Exercise the same article nodes and page through every library confirmation.
import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "playwright-core";

const dir = path.resolve("apps/extension/.output/chrome-mv3");
const context = await chromium.launchPersistentContext("", {
  headless: true,
  executablePath: chromium.executablePath(),
  viewport: { width: 355, height: 620 },
  ignoreDefaultArgs: ["--disable-extensions"],
  args: [`--load-extension=${dir}`, `--disable-extensions-except=${dir}`],
});
try {
  const page = await context.newPage();
  page.setDefaultTimeout(4500);
  await page.route("https://x.com/i/history", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: `
    <a data-testid="AppTabBar_Profile_Link" href="/alice">Profile</a>
    <main><div data-testid="primaryColumn"><div><div><header><h2>History</h2><nav><div role="tablist"><button role="tab" aria-selected="true">Bookmarks</button><button role="tab" aria-selected="false">Likes</button></div></nav></header><div></div></div>
    <div><section role="region"><h1>Bookmarks</h1><div aria-label="Timeline: Bookmarks"><div id="rows"></div></div></section></div></div></div></main>`,
    }),
  );
  // Keep an actual assignment read pending on the extension database while the
  // DOM changes accounts. Only the disposable test profile is addressed.
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  await page.goto("https://x.com/i/history");
  const host = page.locator("x-bookmark-library"),
    button = (name) => host.getByRole("button", { name, exact: true });
  const picker = host.getByRole("dialog", { name: "Save to category" });
  const profile = page.getByTestId("AppTabBar_Profile_Link");
  const switchTo = async (name) => {
    await profile.evaluate((el, name) => (el.href = "/" + name), name);
    await button("Confirm local library").waitFor();
    assert.equal(await page.locator("x-bookmark-action").count(), 0);
    await button("Confirm local library").click();
    await button("All Bookmarks").waitFor();
  };
  await button("All Bookmarks").waitFor();
  const row = await page.locator("#rows").evaluateHandle((el) => {
    const a = document.createElement("article");
    a.innerHTML =
      '<div data-testid="User-Name"><a href="/person/status/901"><time>Timestamp</time></a></div><video controls width="180"></video><div role="group"><button data-testid="reply">Reply</button><button data-testid="removeBookmark">Bookmarked</button></div>';
    el.append(a);
    return { article: a, video: a.querySelector("video") };
  });
  const chip = (name) =>
    page.locator("article").getByRole("button", { name, exact: true });
  async function createAssign(name) {
    await picker.getByText("+ Create new category").click();
    await picker.getByLabel("Category name").fill(name);
    await picker.getByText("Create & assign").click();
    await chip("Move to category · " + name).waitFor();
    await button(name + " (1)").waitFor();
  }
  await chip("Categorize this post").click();
  await createAssign("First");
  await profile.evaluate((el) => (el.href = "/bob"));
  await button("Confirm local library").waitFor();
  // A media carousel (not page chrome) arrives before confirmation.
  await row.evaluate(({ article }) => {
    const tabs = document.createElement("div");
    tabs.setAttribute("role", "tablist");
    article.prepend(tabs);
    const cells = article.parentElement;
    const replacement = cells.cloneNode(false);
    cells.replaceWith(replacement);
    replacement.append(article);
  });
  await button("Confirm local library").click();
  await button("Uncategorized (0)").waitFor();
  await chip("Categorize this post").click();
  await picker.getByText("No custom categories yet.").waitFor();
  await createAssign("Second");
  await button("Second (1)").click();
  await button("Move to category · Second").waitFor();
  await switchTo("alice");
  await chip("Move to category · First").waitFor();
  assert.equal(await button("Second (1)").count(), 0);
  await switchTo("carol");
  await chip("Categorize this post").waitFor();
  await button("Manage categories").click();
  const manage = host.getByRole("dialog", { name: "Manage categories" });
  await manage.getByRole("button", { name: "+ Create category" }).click();
  await manage.getByLabel("Category name").fill("Independent");
  await manage
    .getByRole("button", { name: "Create category", exact: true })
    .click();
  await manage.getByText("Close").click();
  await button("Independent (0)").waitFor();
  await chip("Categorize this post").click();
  await picker
    .getByRole("button", { name: "Independent", exact: true })
    .click();
  await chip("Move to category · Independent").waitFor();
  await switchTo("bob");
  await chip("Move to category · Second").waitFor();
  await switchTo("alice");
  await chip("Move to category · First").waitFor();
  await worker.evaluate(async () => {
    const db = await new Promise((resolve) => {
      const r = indexedDB.open("XBookmarkManager");
      r.onsuccess = () => resolve(r.result);
    });
    const tx = db.transaction("bookmarks", "readwrite"),
      store = tx.objectStore("bookmarks");
    let hold = true;
    const keep = () => {
      if (hold) store.count().onsuccess = keep;
    };
    keep();
    tx.oncomplete = () => db.close();
    globalThis.releaseLookup = () => {
      hold = false;
    };
    globalThis.lookupStarted = new Promise((resolve) => {
      function listen(message) {
        if (message.operation?.type === "ASSIGNMENTS") {
          chrome.runtime.onMessage.removeListener(listen);
          resolve();
        }
      }
      chrome.runtime.onMessage.addListener(listen);
    });
  });
  await row.evaluate(
    ({ article }) =>
      (article.querySelector("time").parentElement.href = "/person/status/902"),
  );
  await worker.evaluate(() => globalThis.lookupStarted);
  await profile.evaluate((el) => (el.href = "/bob"));
  await button("Confirm local library").waitFor();
  await row.evaluate(
    ({ article }) =>
      (article.querySelector("time").parentElement.href = "/person/status/901"),
  );
  await worker.evaluate(() => globalThis.releaseLookup());
  await button("Confirm local library").click();
  await chip("Move to category · Second").waitFor();
  await switchTo("alice");
  await chip("Move to category · First").waitFor();
  assert.equal(await page.locator("x-bookmark-action").count(), 1);
  assert.ok(
    await row.evaluate(
      ({ article, video }) =>
        article.isConnected &&
        video === article.querySelector("video") &&
        !!article.querySelector('[data-testid="removeBookmark"]'),
    ),
  );
  await button("Manage categories").click();
  const opened = context.waitForEvent("page", {timeout: 5000});
  await button("View local libraries").click();
  const overview = await opened;
  overview.setDefaultTimeout(5000);
  await overview.getByText(/Active at opening.*@alice/).waitFor();
  assert.equal(await overview.locator("section").count(), 3);
  for (const name of ["First", "Second", "Independent"])
    assert.ok((await overview.locator("main").innerText()).includes(name + " (1)"));
  await overview.close();
  console.log(
    "PASS delayed feed, reused native rows, nested media tablist, three account bindings, confirmation, inline and independent creation, repeat switch and isolated indicators without refresh",
  );
} finally {
  await context.close();
}
