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
  assert.ok(
    (await page.locator("#bookmarks").boundingBox()).height < fullHeight,
  );
  assert.equal(await host.locator("li").count(), 0);
  assert.ok(
    await refs.evaluate(
      ({ match, video, image, other }) => {
        const rect = match.getBoundingClientRect();
        return (
          match.isConnected &&
          match.querySelector("video") === video &&
          match.querySelector("img") === image &&
          rect.width > 0 &&
          rect.height > 0 &&
          rect.top >= 0 &&
          rect.bottom <= window.innerHeight &&
          match.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
          !other.checkVisibility({ visibilityProperty: true, opacityProperty: true })
        );
      },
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
  // Reconstruct the reported virtual list where the only match is NOT the first row.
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
    const makeCell = (id, y) => {
      const article = document.createElement("article");
      article.dataset.testid = "tweet";
      article.style.minHeight = "180px";
      const content = wrap();
      content.innerHTML =
        '<div data-testid="User-Name"><a role="link" href="/example/status/' +
        id +
        '"><time>stamp ' +
        id +
        '</time></a></div><video controls muted playsinline width="240" height="120"></video><div role="group" style="display:flex;flex-direction:row;flex-wrap:nowrap;width:360px;height:28px"><button data-testid="reply" style="width:60px">Reply</button></div>';
      article.append(content);
      const video = article.querySelector("video");
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 36;
      const ctx2d = canvas.getContext("2d");
      ctx2d.fillStyle = "#1d9bf0";
      ctx2d.fillRect(0, 0, 64, 36);
      if (canvas.captureStream) {
        video.srcObject = canvas.captureStream(15);
      }
      const cell = wrap(wrap(wrap(article)));
      Object.assign(cell.style, {
        position: "absolute",
        width: "100%",
        transform: "translateY(" + y + "px)",
      });
      return cell;
    };
    const list = wrap();
    list.style.minHeight = "2193px";
    const cells = [
      makeCell("994", 0),
      makeCell("996", 450),
      makeCell("997", 900),
      makeCell("991", 1800),
      makeCell("995", 2400),
    ];
    list.append(...cells, wrap());
    const loader = document.createElement("div");
    loader.setAttribute("role", "progressbar");
    loader.style.height = "36px";
    const skeleton = document.createElement("div");
    skeleton.dataset.testid = "cellInnerDiv";
    skeleton.style.height = "64px";
    const section = document.createElement("section");
    section.append(wrap(), wrap(list), loader, skeleton);
    const controls = wrap(wrap(), header);
    column.replaceChildren(wrap(controls, wrap(wrap(section)), wrap()));
    return {
      list,
      section,
      loader,
      skeleton,
      controls,
      cells,
      makeCell,
      video: cells[3].querySelector("video"),
    };
  });
  await host
    .getByRole("button", { name: "All Bookmarks", exact: true })
    .click();
  await worker.evaluate(() =>
    chrome.storage.local.set({ "integration.diagnostics": true }),
  );
  const diagnosticsToggle = host.getByText("Native renderer diagnostics", {
    exact: true,
  });
  const capture = async () => {
    await diagnosticsToggle.click();
    await host.getByText("Capture current state", { exact: true }).click();
    const data = JSON.parse(await host.locator("details pre").innerText());
    await diagnosticsToggle.click();
    return data;
  };
  const initial = await capture();
  assert.equal(initial.candidateArticles, 5);
  assert.equal(initial.resolvedPrimaryIds, 5);
  assert.equal(initial.videos, 5);
  assert.equal(initial.virtualLayout, true);
  await host.getByRole("button", { name: "Programming (1)" }).click();
  await host.locator('[data-feed-mode="native-category"]').waitFor();
  const report = await capture();
  assert.deepEqual(report.beforeFiltering, {
    feedVisible: true,
    visibleArticles: 5,
  });
  assert.equal(report.matchingVideos, 1);
  assert.equal(report.presentedRows, 1);
  assert.equal(report.viewportMatches, 1);
  assert.ok(report.leadingGapPx <= 16);
  assert.equal(report.overlappingRows, 0);
  assert.equal(report.coveredRows, 0);
  assert.equal(report.stringReferenceIds, 1);
  assert.equal(report.activeRenderer, "native-category");
  assert.equal(report.ownedHiddenNodes, 4);
  assert.equal(await host.locator("li").count(), 0);
  assert.ok(
    await virtual.evaluate(
      ({ video, cells, list }) => {
        const navBottom = document
          .querySelector("x-bookmark-library")
          .getBoundingClientRect().bottom;
        const visible = cells.filter((cell) =>
          cell.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
        );
        const rect = cells[3].getBoundingClientRect();
        const listRect = list.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = Math.min(rect.top + 24, window.innerHeight - 1);
        const hit = document.elementFromPoint(cx, cy);
        return (
          video.isConnected &&
          video === cells[3].querySelector("video") &&
          visible.length === 1 &&
          visible[0] === cells[3] &&
          cells[0].offsetHeight > 0 &&
          !cells[0].checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
          !cells[1].checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
          !cells[2].checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
          !cells[4].checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
          rect.width > 0 &&
          rect.height > 0 &&
          rect.top >= 0 &&
          rect.top < window.innerHeight &&
          rect.top - navBottom <= 40 &&
          rect.top - listRect.top <= 16 &&
          list.offsetHeight < 600 &&
          list.style.minHeight === "2193px" &&
          cells[3].style.transform === "translateY(1800px)" &&
          !!hit &&
          cells[3].contains(hit)
        );
      },
    ),
  );
  // Original native video plays and advances playback time.
  const played = await virtual.evaluate(async ({ video }) => {
    await video.play();
    const start = video.currentTime;
    await new Promise((r) => setTimeout(r, 250));
    return { paused: video.paused, start, end: video.currentTime };
  });
  assert.equal(played.paused, false);
  assert.ok(played.end > played.start);
  // Per-post category control stays available on the presented virtual post.
  await page
    .locator("article")
    .nth(3)
    .getByRole("button", { name: "Move to category · Programming", exact: true })
    .waitFor();
  // Switching between Saved references and Native posts suppresses native loaders/skeletons and restores visible native content.
  for (let i = 0; i < 3; i++) {
    await host.getByRole("button", { name: "Saved references" }).click();
    await host.getByRole("link", { name: "Open on X" }).waitFor();
    assert.ok(
      await virtual.evaluate(({ loader, skeleton, cells }) =>
        !loader.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
        !skeleton.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
        !cells[3].checkVisibility({ visibilityProperty: true, opacityProperty: true }),
      ),
    );
    await host.getByRole("button", { name: "Native posts" }).click();
    await host.locator('[data-feed-mode="native-category"]').waitFor();
    assert.ok(
      await virtual.evaluate(({ cells, loader, skeleton }) => {
        const r = cells[3].getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          r.top >= 0 &&
          r.top < window.innerHeight &&
          cells[3].checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
          loader.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
          skeleton.checkVisibility({ visibilityProperty: true, opacityProperty: true })
        );
      }),
    );
  }
  await virtual.evaluate(
    async ({ cells }) => {
      cells[3].style.transform = "translateY(2100px)";
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
    },
  );
  assert.ok(
    await virtual.evaluate(
      ({ cells, list }) => {
        const r = cells[3].getBoundingClientRect();
        return (
          cells[3].checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
          !cells[0].checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
          cells[3].style.transform === "translateY(2100px)" &&
          r.top - list.getBoundingClientRect().top <= 16 &&
          r.top < window.innerHeight
        );
      },
    ),
  );
  // Adding a new non-matching row does not reset or hide the confirmed matching post.
  await virtual.evaluate(async ({ list, cells }) => {
    const extra = cells[0].cloneNode(true);
    extra.querySelector("a").href = "/example/status/999";
    extra.style.transform = "translateY(2800px)";
    list.append(extra);
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
  assert.ok(
    await virtual.evaluate(
      ({ video, cells }) =>
        video.isConnected &&
        cells[3].checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
        cells[3].getBoundingClientRect().top < window.innerHeight,
    ),
  );
  await host
    .getByRole("button", { name: "All Bookmarks", exact: true })
    .click();
  assert.ok(
    await virtual.evaluate(
      ({ cells, list }) =>
        cells.every((c) => c.checkVisibility({ visibilityProperty: true, opacityProperty: true })) &&
        list.offsetHeight === 2193 &&
        getComputedStyle(cells[3]).transform.endsWith("2100)"),
    ),
  );

  // Multi-match virtual fixture: multiple nonmatching rows precede and separate matches.
  await virtual.evaluate(({ list }) => {
    const makeCell = (id, y) => {
      const wrap = (...children) => {
        const el = document.createElement("div");
        el.style.position = "relative";
        el.append(...children);
        return el;
      };
      const article = document.createElement("article");
      article.dataset.testid = "tweet";
      article.style.height = "160px";
      article.innerHTML =
        '<div data-testid="User-Name"><a role="link" href="/example/status/' +
        id +
        '"><time>stamp ' +
        id +
        '</time></a></div><div role="group" style="display:flex;flex-direction:row;flex-wrap:nowrap;width:360px;height:28px"><button data-testid="reply" style="width:60px">Reply</button></div>';
      const cell = wrap(wrap(wrap(article)));
      Object.assign(cell.style, {
        position: "absolute",
        width: "100%",
        transform: "translateY(" + y + "px)",
      });
      return cell;
    };
    list.style.minHeight = "3600px";
    // Intentionally insert match 702 before 701 in DOM order to verify X offset ordering.
    list.replaceChildren(
      makeCell("801", 0),
      makeCell("802", 450),
      makeCell("702", 2250),
      makeCell("803", 1350),
      makeCell("701", 900),
      makeCell("804", 1800),
      makeCell("805", 2700),
      makeCell("703", 3150),
    );
  });
  // Categorize 704 and 705 before mounting them later to test incremental scroll arrival.
  for (const id of ["701", "702", "703", "704", "705"]) {
    if (!(await host.getByLabel("Post link").isVisible()))
      await host.getByRole("button", { name: "Add by link" }).click();
    await host.getByLabel("Post link").fill("https://x.com/example/status/" + id);
    await host.getByRole("button", { name: "Categorize", exact: true }).click();
    await host.getByRole("dialog").getByRole("button", { name: "AI", exact: true }).click();
  }
  for (const cycle of [1, 2]) {
    await host.getByRole("button", { name: "AI (5)" }).click();
    await host.locator('[data-feed-mode="native-category"]').waitFor();
    assert.ok(
      await virtual.evaluate(({ list }) => {
        const articles = [...list.querySelectorAll("article")];
        const visible = articles.filter((a) =>
          a.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
        );
        const hidden = articles.filter(
          (a) => !a.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
        );
        const rects = visible
          .map((a) => ({
            id: a.querySelector("a").href.split("/").pop(),
            rect: a.getBoundingClientRect(),
          }))
          .sort((a, b) => a.rect.top - b.rect.top);
        const listTop = list.getBoundingClientRect().top;
        return (
          visible.length === 3 &&
          hidden.length === 5 &&
          rects.map((r) => r.id).join(",") === "701,702,703" &&
          rects[0].rect.top - listTop <= 16 &&
          rects[0].rect.top < window.innerHeight &&
          rects[1].rect.top >= rects[0].rect.bottom - 1 &&
          rects[1].rect.top - rects[0].rect.bottom <= 16 &&
          rects[2].rect.top >= rects[1].rect.bottom - 1 &&
          rects[2].rect.top - rects[1].rect.bottom <= 16 &&
          list.offsetHeight < 700
        );
      }),
      `multi-match layout failed on cycle ${cycle}`,
    );
    await host.getByRole("button", { name: "Programming (1)" }).click();
    await host.getByText("0 of 1 saved posts are currently loaded by X.").waitFor();
    await host.getByRole("button", { name: "All Bookmarks", exact: true }).click();
  }
  // Scroll through >3 matching posts and verify newly loaded matches append without reset.
  await host.getByRole("button", { name: "AI (5)" }).click();
  await host.locator('[data-feed-mode="native-category"]').waitFor();
  const originalFirst = await page.locator('article:has(a[href="/example/status/701"])').elementHandle();
  await virtual.evaluate(async ({ list }) => {
    const makeCell = (id, y) => {
      const wrap = (...children) => {
        const el = document.createElement("div");
        el.style.position = "relative";
        el.append(...children);
        return el;
      };
      const article = document.createElement("article");
      article.dataset.testid = "tweet";
      article.style.height = "160px";
      article.innerHTML =
        '<div data-testid="User-Name"><a role="link" href="/example/status/' +
        id +
        '"><time>stamp ' +
        id +
        '</time></a></div><div role="group" style="display:flex;flex-direction:row;flex-wrap:nowrap;width:360px;height:28px"><button data-testid="reply" style="width:60px">Reply</button></div>';
      const cell = wrap(wrap(wrap(article)));
      Object.assign(cell.style, {
        position: "absolute",
        width: "100%",
        transform: "translateY(" + y + "px)",
      });
      return cell;
    };
    list.style.minHeight = "4500px";
    list.append(makeCell("704", 3600), makeCell("806", 4050), makeCell("705", 4500));
  });
  await page.waitForFunction(() => {
    const a = document.querySelector('a[href="/example/status/705"]')?.closest("article");
    return !!a && a.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  });
  await page.locator('article:has(a[href="/example/status/705"])').scrollIntoViewIfNeeded();
  assert.ok(
    await page.evaluate((first) => {
      const ids = ["701", "702", "703", "704", "705"];
      const rects = ids.map((id) =>
        document
          .querySelector('a[href="/example/status/' + id + '"]')
          .closest("article")
          .getBoundingClientRect(),
      );
      const last = rects[4];
      return (
        first.isConnected &&
        rects.every((r) => r.width > 0 && r.height > 0) &&
        rects.every((r, i) => i === 0 || (r.top >= rects[i - 1].bottom - 1 && r.top - rects[i - 1].bottom <= 16)) &&
        last.bottom <= window.innerHeight + 1 &&
        last.top >= 0
      );
    }, originalFirst),
  );
  // Test per-post category control on a visible virtual match: move 705 to a new category.
  await page
    .locator('article:has(a[href="/example/status/705"])')
    .getByRole("button", { name: "Move to category · AI", exact: true })
    .click();
  await host.getByRole("dialog").getByText("+ Create new category").click();
  await host.getByRole("dialog").getByLabel("Category name").fill("Fresh");
  await host.getByRole("dialog").getByText("Create & assign").click();
  await host.getByRole("button", { name: "Fresh (1)" }).waitFor();
  await host.getByRole("button", { name: "AI (4)" }).waitFor();
  await host.getByRole("button", { name: "Fresh (1)" }).click();
  await page
    .locator('article:has(a[href="/example/status/705"])')
    .getByRole("button", { name: "Move to category · Fresh", exact: true })
    .waitFor();
  // Move 705 to Uncategorized and verify.
  await page
    .locator('article:has(a[href="/example/status/705"])')
    .getByRole("button", { name: "Move to category · Fresh", exact: true })
    .click();
  await host.getByRole("dialog").getByRole("button", { name: "Keep Uncategorized", exact: true }).click();
  await host.getByRole("button", { name: "Uncategorized (1)" }).waitFor();
  await host.getByRole("button", { name: "Fresh (0)" }).waitFor();
  // Split the confirmed post branch. Discovery can still inspect all rows,
  // while presentation must leave the now-ambiguous branches alone.
  await virtual.evaluate(({ controls, list }) => controls.after(list.children[0]));
  await host.getByRole("button", { name: "AI (4)" }).click();
  await host.getByText("Category view unavailable", { exact: false }).waitFor();
  const split = await capture();
  assert.equal(split.feedConnected, false);
  assert.equal(split.resolvedPrimaryIds, 11);
  assert.equal(split.matchingRows, 4);
  assert.equal(split.acceptedRows, 0);
  assert.ok(
    await virtual.evaluate(({ list }) =>
      [...list.querySelectorAll("article")].every((c) =>
        c.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
      ),
    ),
  );
  console.log(
    "PASS reported virtual geometry, viewport presentation, multi-match stacking, playable original player, mode transitions, repeated switches, restored site offsets and discovery without isolation",
  );
  console.log(
    "PASS primary timestamp, quote exclusion, same media nodes, reuse, partial references, preview switching, virtual layout filtering, replacement and restoration",
  );
} finally {
  await ctx.close();
}
