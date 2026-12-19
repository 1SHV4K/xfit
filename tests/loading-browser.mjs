import assert from "node:assert/strict";

export async function checkLoading(page, development) {
  const events = [];
  const record = (message) => {
    if (message.text().startsWith("[X Bookmark Manager]"))
      events.push(message.text());
  };
  page.on("console", record);
  const count = (event) =>
    events.filter((line) => line.startsWith("[X Bookmark Manager] " + event))
      .length;
  const settle = () =>
    page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
  try {
    await page.goto("https://x.com/i/history?loading");
    const host = page.locator("x-bookmark-library");
    const cards = host.getByRole("button", { name: "AI (4)", exact: true });
    await cards.waitFor();
    const original = await host.elementHandle();
    await page.locator("#loading").evaluate((el) => {
      const section = document.createElement("section");
      section.id = "timeline";
      section.innerHTML = "<article>Synthetic post</article>";
      el.replaceWith(section);
    });
    await settle();
    assert.equal(
      await original.evaluate(
        (el) =>
          el.isConnected && el.previousElementSibling.tagName === "HEADER",
      ),
      true,
    );
    await cards.click();
    await host
      .getByText(
        "X’s native bookmarks remain below this category on this layout.",
      )
      .waitFor();

    // Associate a real fixture panel after the fallback has rendered.
    await page.locator("#timeline").evaluate((el) => {
      el.id = "bookmarks";
      el.setAttribute("role", "tabpanel");
      el.style.display = "grid";
    });
    const feed = page.locator("#bookmarks");
    await feed.waitFor({ state: "hidden" });
    assert.ok(await original.evaluate((el) => el.isConnected));
    if (!(await host.getByLabel("Post link").isVisible()))
      await host.getByRole("button", { name: "Add by link" }).click();
    await host.getByLabel("Post link").fill("https://x.com/example/status/222");
    await host.getByRole("button", { name: "Categorize", exact: true }).click();
    await host.getByRole("dialog").waitFor();

    const initialMounts = count("React root mounted");
    const initialUnmounts = count("React root unmounted");
    for (let i = 0; i < 4; i++) {
      const oldFeed = await feed.elementHandle();
      await page.evaluate(() => {
        const previous = document.querySelector("#bookmarks");
        const next = previous.cloneNode(true);
        next.style.display = "grid";
        previous.replaceWith(next);
        document.querySelector("x-bookmark-library").remove();
      });
      await feed.waitFor({ state: "hidden" });
      await cards.waitFor();
      assert.equal(await cards.getAttribute("aria-pressed"), "true");
      assert.equal(await oldFeed.evaluate((el) => el.style.display), "grid");
      // The navigation chips mount before the asynchronous IndexedDB page resolves.
      await host.locator("li").nth(3).waitFor({ state: "attached" });
      assert.equal(await host.locator("li").count(), 4);
      assert.equal(await host.getByRole("dialog").count(), 0);
      assert.equal(await host.count(), 1);
    }
    if (development) {
      assert.equal(count("React root mounted") - initialMounts, 4);
      assert.equal(count("React root unmounted") - initialUnmounts, 4);
    }

    // Replace the observed column and all ancestors below body, including a copied host shell.
    await page.locator("main").evaluate((el) => {
      const next = el.cloneNode(true);
      next.querySelector("#bookmarks").style.display = "grid";
      el.replaceWith(next);
    });
    await cards.waitFor();
    await feed.waitFor({ state: "hidden" });
    assert.equal(await host.count(), 1);
    assert.equal(
      await host.evaluate((el) => el.previousElementSibling.tagName),
      "HEADER",
    );
    const tab = page.getByRole("tab", { name: "Bookmarks" });
    await tab.evaluate((el) => el.removeAttribute("aria-selected"));
    await host.waitFor({ state: "detached" });
    assert.equal(await feed.evaluate((el) => el.style.display), "grid");
    await tab.click();
    await feed.waitFor({ state: "hidden" });
    await cards.waitFor();
    assert.equal(await cards.getAttribute("aria-pressed"), "true");

    await settle();
    const quiet = events.length;
    await feed.locator("article").evaluate((el) => {
      for (let i = 0; i < 20; i++) el.append(document.createElement("span"));
    });
    await settle();
    assert.equal(events.length, quiet);
    if (development) {
      await host.evaluate((el) => (el.style.visibility = "hidden"));
      await settle();
      assert.ok(count("Extension host hidden") >= 1);
      await host.evaluate((el) => el.style.removeProperty("visibility"));
    }

    await page.evaluate(() => {
      const el = document.querySelector("#bookmarks");
      const next = el.cloneNode(true);
      next.style.display = "grid";
      el.replaceWith(next);
      document.querySelector("x-bookmark-library").remove();
      document.querySelector('[aria-controls="likes"]').click();
    });
    await settle();
    assert.equal(await host.count(), 0);
    assert.ok(await page.locator("#likes").isVisible());
    await tab.click();
    await cards.waitFor();
    assert.ok(await feed.isVisible());
    await page.evaluate(() => {
      document.querySelector("x-bookmark-library").remove();
      history.pushState({}, "", "/home");
    });
    await settle();
    assert.equal(await host.count(), 0);
    if (development) {
      // One observer binding and one React root were active on entry from the prior History test.
      assert.equal(count("React root mounted"), count("React root unmounted"));
      assert.ok(
        count("MutationObserver attached") <=
          count("MutationObserver disconnected"),
      );
    }
    console.log(
      "PASS loading transition, disconnected hosts, copied layout, observer rebinding, category recovery, idle mutations and route cancellation",
    );
  } finally {
    page.off("console", record);
  }
}
