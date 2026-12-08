import assert from "node:assert/strict";

export async function checkHistory(page) {
  const url = "https://x.com/i/history";
  await page.goto(url);
  const host = page.locator("x-bookmark-library");
  const bookmarks = page.getByRole("tab", { name: "Bookmarks" });
  const likes = page.getByRole("tab", { name: "Likes" });
  const feed = page.locator("#bookmarks");
  const cards = host.getByRole("button", { name: "AI (4)", exact: true });
  await cards.waitFor();
  const timeOrigin = await page.evaluate(() => performance.timeOrigin);
  assert.ok(
    await host.evaluate(
      (el) =>
        el.previousElementSibling.tagName === "HEADER" &&
        el.nextElementSibling.id === "bookmarks",
    ),
  );
  await cards.click();
  await host.locator("li").nth(3).waitFor();
  assert.equal(await host.locator("li").count(), 4);
  assert.equal(await feed.isVisible(), false);
  assert.equal(await likes.isVisible(), true);
  await host.getByRole("button", { name: "All Bookmarks", exact: true }).click();
  assert.equal(await feed.isVisible(), true);
  await cards.click();
  if (!(await host.getByLabel("Post link").isVisible()))
    await host.getByRole("button", { name: "Add by link" }).click();
  await host.getByLabel("Post link").fill("https://x.com/example/status/222");
  await host.getByRole("button", { name: "Categorize", exact: true }).click();
  await host.getByRole("dialog").waitFor();
  for (let i = 0; i < 3; i++) {
    await likes.click();
    await host.waitFor({ state: "detached" });
    assert.equal(await feed.evaluate((el) => el.style.display), "grid");
    assert.equal(await page.locator("#likes").isVisible(), true);
    await bookmarks.click();
    await cards.waitFor();
    assert.equal(await host.count(), 1);
    assert.equal(await host.getByRole("dialog").count(), 0);
  }
  assert.equal(page.url(), url);
  assert.equal(await page.evaluate(() => performance.timeOrigin), timeOrigin);
  await likes.click();
  await page.getByRole("button", { name: "Native action" }).click();
  await page.getByRole("button", { name: "Clicked" }).waitFor();
  await bookmarks.click();
  await cards.click();
  const old = await feed.elementHandle();
  await feed.evaluate((el) => {
    const next = el.cloneNode(true);
    next.style.display = "flex";
    el.replaceWith(next);
  });
  await feed.waitFor({ state: "hidden" });
  await page.waitForFunction((el) => el.style.display === "grid", old);
  assert.equal(await old.evaluate((el) => el.style.display), "grid");
  await host.evaluate((el) => el.remove());
  await cards.waitFor();

  await bookmarks.evaluate((el) => el.setAttribute("aria-selected", "false"));
  await host.waitFor({ state: "detached" });
  await bookmarks.click();
  await cards.waitFor();
  await likes.evaluate((el) => el.setAttribute("aria-selected", "true"));
  await host.waitFor({ state: "detached" });
  await bookmarks.click();
  await cards.waitFor();
  await bookmarks.evaluate((el) => (el.textContent = "Marcadores"));
  await likes.evaluate((el) => (el.textContent = "Me gusta"));
  await host.evaluate((el) => el.remove());
  await cards.waitFor();
  await page
    .getByRole("tab", { name: "Marcadores" })
    .evaluate((el) => el.removeAttribute("aria-controls"));
  await host.waitFor({ state: "detached" });
  await page.reload();
  await cards.waitFor();
  const previousHost = await host.elementHandle();
  await bookmarks.evaluate((el) => el.removeAttribute("aria-controls"));
  assert.ok(await previousHost.evaluate((el) => el.isConnected));
  await host.getByRole("button", { name: "AI (4)" }).click();
  await host
    .getByText(
      "Category view unavailable on this layout. Showing X’s native bookmarks.",
    )
    .waitFor();
  assert.ok(await feed.isVisible());
  await page.getByRole("button", { name: "Home" }).click();
  await host.waitFor({ state: "detached" });
  await page.goBack();
  await cards.waitFor();
  await page.goForward();
  await host.waitFor({ state: "detached" });
  await page.goBack();
  await cards.waitFor();
  await page
    .locator("header")
    .evaluate((el) => el.append(document.createElement("article")));
  await host.waitFor({ state: "detached" });
  assert.ok(await feed.isVisible());
  console.log(
    "PASS History context, placement, category views, same-URL tabs, restoration, rerender, ambiguity, persistence and navigation",
  );
}
