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
  await worker.evaluate(()=>chrome.storage.local.set({"phase0.library.v2":[]}));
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
        '<div data-testid="User-Name"><a role="link" href="/example/status/' +
        id +
        '"><time>Timestamp ' +
        id +
        '</time></a></div><img alt="Fixture image"><video controls></video><div role="group"><button data-testid="reply">Reply</button></div>';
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
  await host.getByRole("button", {name: "AI (0)"}).waitFor();
  await worker.evaluate(() => {
    self.testViewReads = 0;
    chrome.runtime.onMessage.addListener(msg => {
      if (msg.type === "DATABASE" && msg.operation?.type === "VIEW") self.testViewReads++;
    });
  });
  assert.equal(await host.getByText("Native renderer diagnostics").count(), 0);
  await page.getByText("Timestamp 991").first().hover();
  await page.getByRole("button",{name:"Categorize this post",exact:true}).first().click();
  await host
    .getByRole("dialog")
    .getByRole("button", { name: "AI", exact: true })
    .click();
  const tabs = ctx.pages().length;
  const origin = await page.evaluate(() => performance.timeOrigin);
  const fullHeight = (await page.locator("#bookmarks").boundingBox()).height;
  await host.getByRole("button", { name: "AI (1)" }).click();
  await page.locator("#bookmarks article:visible").first().waitFor();
  await host.locator('[data-feed-mode="native-category"]').waitFor();
  assert.equal(
    (await page.locator("#bookmarks").boundingBox()).height,
    fullHeight,
  );
  assert.equal(await host.locator("li").count(), 0);
  assert.ok(
    await refs.evaluate(
      ({ match, video, image, other }) =>
        match.isConnected &&
        match.querySelector("video") === video &&
        match.querySelector("img") === image &&
        match.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
        !other.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
    ),
  );
  await refs.evaluate(({ link }) => (link.href = "/example/status/993"));
  await host
    .getByText("0 of 1 saved posts are currently loaded by X.")
    .waitFor();
  assert.equal(await host.locator("li").count(), 0);
  await refs.evaluate(({ link }) => (link.href = "/example/status/991"));
  await page.locator("#bookmarks article:visible").first().waitFor();
  await host.locator('[data-feed-mode="native-category"]').waitFor();
  const reads = await worker.evaluate(() => self.testViewReads);
  await refs.evaluate(async ({match}) => {
    match.append(document.createTextNode("unrelated update"));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  assert.equal(await worker.evaluate(() => self.testViewReads), reads);
  assert.equal(previews, 0);
  await host.getByText("Saved references").click();
  await host.getByRole("link", { name: "Open on X" }).waitFor();
  await host.getByText("Native posts").click();
  await page.locator("#bookmarks article:visible").first().waitFor();
  await host.locator('[data-feed-mode="native-category"]').waitFor();
  await refs.evaluate(({ other }) => (other.style.position = "absolute"));
  await host
    .getByText("This layout cannot filter posts safely.", { exact: false })
    .waitFor();
  assert.equal(await page.locator("#bookmarks > article:visible").count(), 2);
  await refs.evaluate(({ other }) => other.style.removeProperty("position"));
  await page.locator("#bookmarks article:visible").first().waitFor();
  await host.locator('[data-feed-mode="native-category"]').waitFor();
  await refs.evaluate(({ match }) => match.replaceWith(match.cloneNode(true)));
  await page.waitForFunction(() =>
    document.querySelector("#bookmarks > article").checkVisibility({ visibilityProperty: true, opacityProperty: true }),
  );
  await host
    .getByRole("button", { name: "All Bookmarks", exact: true })
    .click();
  assert.equal(await page.locator("#bookmarks > article:visible").count(), 2);
  await host.getByRole("button", { name: "Programming (0)" }).click();
  await page
    .locator("#bookmarks > article")
    .first()
    .waitFor({ state: "hidden" });
  assert.equal(await page.locator("#bookmarks > article:visible").count(), 0);
  await host
    .getByRole("button", { name: "All Bookmarks", exact: true })
    .click();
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
  // Reconstruct the reported first article's ten ancestor levels. The
  // fourth list child and the two other cell offsets were not disclosed.
  await page.goto("https://x.com/i/history");
  const virtual = await page.locator("#bookmarks").evaluateHandle((panel) => {
    const column = panel.parentElement;
    const header = column.querySelector("header");
    header
      .querySelectorAll("[aria-controls]")
      .forEach((el) => el.removeAttribute("aria-controls"));
    const wrap = (...children) => {
      const el = document.createElement("div");
      el.style.position = "relative";
      el.append(...children);
      return el;
    };
    const list = wrap();
    list.style.minHeight = "2193px";
    const cells = ["994", "991", "995"].map((id, index) => {
      const article = document.createElement("article");
      article.dataset.testid = "tweet";
      const content = wrap();
      content.innerHTML =
        '<div data-testid="User-Name"><a role="link" href="/example/status/' +
        id +
        '"><time>stamp</time></a></div><video controls></video>';
      article.append(content);
      const cell = wrap(wrap(wrap(article)));
      Object.assign(cell.style, {
        position: "absolute",
        transform: "translateY(" + index * 600 + "px)",
      });
      return cell;
    });
    list.append(...cells, wrap());
    const section = document.createElement("section");
    section.append(wrap(), wrap(list));
    const controls = wrap(wrap(), header);
    column.replaceChildren(wrap(controls, wrap(wrap(section)), wrap()));
    return { list, controls, cells, video: cells[1].querySelector("video") };
  });
  await host
    .getByRole("button", { name: "All Bookmarks", exact: true })
    .click();
  await worker.evaluate(() =>
    chrome.storage.local.set({ "integration.diagnostics": true }),
  );
  await host.getByText("Native renderer diagnostics", { exact: true }).click();
  const capture = async () => {
    await host.getByText("Capture current state", { exact: true }).click();
    return JSON.parse(await host.locator("details pre").innerText());
  };
  const initial = await capture();
  assert.equal(initial.candidateArticles, 3);
  assert.equal(initial.resolvedPrimaryIds, 3);
  assert.equal(initial.videos, 3);
  assert.equal(initial.virtualLayout, true);
  await host.getByRole("button", { name: "Programming (1)" }).click();
  await host.locator('[data-feed-mode="native-category"]').waitFor();
  const report = await capture();
  assert.deepEqual(report.beforeFiltering, {
    feedVisible: true,
    visibleArticles: 3,
  });
  assert.equal(report.matchingVideos, 1);
  assert.equal(report.stringReferenceIds, 1);
  assert.equal(report.activeRenderer, "native-category");
  assert.equal(report.ownedHiddenNodes, 2);
  assert.equal(await host.locator("li").count(), 0);
  assert.ok(
    await virtual.evaluate(
      ({ video, cells, list }) => {
        const visible = cells.filter((cell) => cell.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
        const rectangles = visible.map((cell) => cell.getBoundingClientRect());
        return (
          video.isConnected &&
          video === cells[1].querySelector("video") &&
          visible.length === 1 &&
          visible[0] === cells[1] &&
          !cells[0].checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
          !cells[2].checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
          list.offsetHeight === 2193 &&
          getComputedStyle(cells[1]).position === "absolute" &&
          getComputedStyle(cells[1]).transform.endsWith("600)") &&
          rectangles.length === 1
        );
      },
    ),
  );
  await virtual.evaluate(
    async ({ cells }) => {
      cells[1].style.transform = "translateY(810px)";
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    },
  );
  assert.ok(
    await virtual.evaluate(
      ({ cells }) =>
        cells[1].checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
        !cells[0].checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
        !cells[2].checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
        getComputedStyle(cells[1]).transform.endsWith("810)") &&
        getComputedStyle(cells[1]).position === "absolute",
    ),
  );
  await host
    .getByRole("button", { name: "All Bookmarks", exact: true })
    .click();
  assert.ok(
    await virtual.evaluate(
      ({ cells, list }) =>
        cells.every((c) => c.checkVisibility()) &&
        list.offsetHeight === 2193 &&
        getComputedStyle(cells[1]).transform.endsWith("810)"),
    ),
  );
  // Split the confirmed post branch. Discovery can still inspect all three
  // primaries, while presentation must leave the now-ambiguous branches alone.
  await virtual.evaluate(({ controls, cells }) => controls.after(cells[0]));
  await host.getByRole("button", { name: "Programming (1)" }).click();
  await host.getByText("Category view unavailable", { exact: false }).waitFor();
  const split = await capture();
  assert.equal(split.feedConnected, false);
  assert.equal(split.resolvedPrimaryIds, 3);
  assert.equal(split.matchingRows, 1);
  assert.equal(split.acceptedRows, 0);
  assert.ok(
    await virtual.evaluate(({ cells }) =>
      cells.every((c) => c.checkVisibility()),
    ),
  );
  console.log(
    "PASS reported virtual geometry, pre-filter discovery, original player, restored site offsets and discovery without isolation",
  );
  console.log(
    "PASS primary timestamp, quote exclusion, same media nodes, reuse, partial references, preview switching, virtual layout filtering, replacement and restoration",
  );
} finally {
  await ctx.close();
}
