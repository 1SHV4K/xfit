import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
const dir = path.resolve("apps/extension/.output/chrome-mv3");
const ctx = await chromium.launchPersistentContext("", {
  headless: true,
  executablePath: chromium.executablePath(),
  viewport: { width: 355, height: 620 },
  ignoreDefaultArgs: ["--disable-extensions"],
  args: [`--load-extension=${dir}`, `--disable-extensions-except=${dir}`],
});
try {
  const fixture = await readFile("tests/fixtures/history-page.html", "utf8");
  const article = (id) =>
    `<article><div data-testid="User-Name"><a href="/person/status/${id}"><time>Post ${id}</time></a></div><video controls width="180"></video><div role="group"><button data-testid="reply">Reply</button><button data-testid="removeBookmark">Bookmarked</button></div></article>`;
  await ctx.route("https://x.com/i/history", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: fixture.replace(
        "<article>Bookmark fixture post</article>",
        article("891") + article("892"),
      ),
    }),
  );
  const p = await ctx.newPage();
  p.setDefaultTimeout(6000);
  await p.goto("https://x.com/i/history");
  const posts = p.locator("#bookmarks > article"),
    first = posts.first(),
    host = p.locator("x-bookmark-library");
  const chip = first.locator("x-bookmark-action button"),
    picker = host.getByRole("dialog", { name: "Save to category" });
  const button = (name) => host.getByRole("button", { name, exact: true });
  await chip.click();
  await picker.getByText("No custom categories yet.").waitFor();
  await picker.getByText("+ Create new category").click();
  await picker.getByLabel("Category name").fill("Anime");
  await picker
    .getByLabel("Color", { exact: true })
    .selectOption({ label: "Purple" });
  await picker.getByText("Create & assign").click();
  await button("Anime (1)").waitFor();
  await first
    .getByRole("button", { name: "Move to category · Anime" })
    .waitFor();
  assert.equal(await posts.locator("x-bookmark-action").count(), 2);
  const box = await chip.boundingBox(),
    bar = await first.getByRole("group").boundingBox(),
    second = await posts.nth(1).boundingBox();
  assert.ok(
    box.x >= 0 &&
      box.x + box.width <= 355 &&
      box.y >= bar.y + bar.height &&
      box.y + box.height <= second.y + 1,
  );
  const video = await first.locator("video").elementHandle();
  await button("Anime (1)").click();
  await button("Move to category · Anime").click();
  assert.equal(
    await picker
      .getByRole("button", { name: "Anime", exact: true, pressed: true })
      .count(),
    1,
  );
  await picker.getByRole("button", { name: "Keep Uncategorized" }).click();
  await host.getByText("No bookmarks in Anime yet.").waitFor();
  await button("Uncategorized (1)").click();
  await button("Move to category · Uncategorized").click();
  await picker.getByRole("button", { name: "Anime", exact: true }).click();
  await button("Anime (1)").click();
  assert.ok(await video.evaluate((el) => el.isConnected));
  await button("+ Create category").click();
  const manage = host.getByRole("dialog", { name: "Manage categories" });
  await manage.getByLabel("Category name").fill("Notes");
  await manage
    .getByRole("button", { name: "Create category", exact: true })
    .click();
  await button("Notes (0)").waitFor();
  await button("Manage categories").click();
  await manage.getByRole("button", { name: "Move Notes up" }).press("Enter");
  await manage.getByRole("button", { name: "Move Notes down" }).waitFor();
  const anime = manage.locator(".manage-row").filter({ hasText: "Anime" });
  await anime.getByText("Edit").click();
  await manage.getByLabel("Category name").fill("Animation");
  await manage.getByRole("button", { name: "Save changes" }).click();
  await manage
    .locator(".manage-row")
    .filter({ hasText: "Animation" })
    .getByText("Delete")
    .click();
  await manage
    .getByRole("button", { name: "Delete category", exact: true })
    .click();
  await manage.getByText("Close").click();
  await button("Uncategorized (1)").waitFor();
  assert.equal(
    await button("All Bookmarks").getAttribute("aria-pressed"),
    "true",
  );
  await chip.click();
  await first
    .locator("time")
    .evaluate((time) => (time.parentElement.href = "/person/status/893"));
  await picker.waitFor({ state: "detached" });
  await first.getByRole("button", { name: "Categorize this post" }).waitFor();
  assert.equal(await first.getByTestId("removeBookmark").count(), 1);
  // Simulate an absolute native window with a flex action bar and fixed row offsets.
  const geometry = await posts.evaluateAll((articles) => {
    const panel = articles[0].parentElement;
    Object.assign(panel.style, { position: "relative", height: "600px" });
    return articles.map((article, i) => {
      Object.assign(article.style, {
        position: "absolute",
        transform: "translateY(" + i * 280 + "px)",
        width: "100%",
      });
      const actions = article.querySelector('[role="group"]');
      Object.assign(actions.style, {
        display: "flex",
        height: "28px",
        justifyContent: "space-between",
      });
      return {
        actions: actions.getBoundingClientRect().height,
        top:
          article.getBoundingClientRect().top -
          panel.getBoundingClientRect().top,
      };
    });
  });
  await first.locator('[role="group"] x-bookmark-action button').waitFor();
  assert.deepEqual(
    await posts.evaluateAll((articles) =>
      articles.map((article) => ({
        actions: article.querySelector('[role="group"]').getBoundingClientRect()
          .height,
        top:
          article.getBoundingClientRect().top -
          article.parentElement.getBoundingClientRect().top,
      })),
    ),
    geometry,
  );
  await first
    .locator('[role="group"]')
    .evaluate((el) => (el.style.width = "90px"));
  await first.locator("x-bookmark-action").waitFor({ state: "detached" });
  await posts.nth(1).locator("x-bookmark-action button").click();
  await picker.getByText("+ Create new category").click();
  await picker.getByLabel("Category name").fill("Unsubmitted");
  await p
    .getByTestId("AppTabBar_Profile_Link")
    .evaluate((el) => (el.href = "/seconduser"));
  await picker.waitFor({ state: "detached" });
  await button("Confirm local library").click();
  await button("Uncategorized (0)").waitFor();
  assert.equal(await button("Notes (0)").count(), 0);
  assert.equal(await button("Unsubmitted (0)").count(), 0);
  await p.getByRole("tab", { name: "Likes" }).click();
  await host.waitFor({ state: "detached" });
  assert.equal(await posts.locator("x-bookmark-action").count(), 0);
  console.log(
    "PASS fresh library, inline create and assign, narrow row bounds, native category movement, original video node, management, keyboard reorder, active deletion, row reuse and Likes cleanup",
  );
} finally {
  await ctx.close();
}
