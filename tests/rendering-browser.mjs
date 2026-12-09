import assert from "node:assert/strict";

export async function checkRendering(context, page, mode) {
  await page.goto("https://x.com/i/history");
  const panel = page.locator("#bookmarks");
  await panel.evaluate((el) => {
    el.setAttribute("data-fixture-native", "");
    const cell = (id, label) => {
      const article = document.createElement("article");
      const link = document.createElement("a");
      link.href = "https://x.com/example/status/" + id;
      link.setAttribute("data-fixture-permalink", "");
      link.textContent = label;
      const button = document.createElement("button");
      button.textContent = "Fixture action";
      button.onclick = () => (button.textContent = "Action received");
      article.append(link, button);
      return article;
    };
    el.replaceChildren(
      cell("888", "Matching synthetic post"),
      cell("404", "Unrelated synthetic post"),
    );
  });
  const originals = await panel
    .locator("article")
    .first()
    .evaluateHandle((article) => {
      const image = document.createElement("img");
      const video = document.createElement("video");
      article.append(image, video);
      return { article, image, video };
    });
  const host = page.locator("x-bookmark-library");
  const count = context.pages().length;
  await host.getByRole("button", { name: "AI (4)", exact: true }).click();
  if (mode === "fixture") {
    await host.getByText("1 of 4 local references", { exact: false }).waitFor();
    assert.equal(await host.locator("li").count(), 3);
    assert.ok(
      await originals.evaluate(
        ({ article, image, video }) =>
          article.isConnected &&
          article.querySelector("img") === image &&
          article.querySelector("video") === video,
      ),
    );
    assert.equal(
      await panel.getByText("Unrelated synthetic post").isVisible(),
      false,
    );
    await panel.getByText("Fixture action", { exact: true }).first().click();
    await panel.getByText("Action received").waitFor();
    await panel
      .locator("a")
      .first()
      .evaluate((el) => (el.href = "https://x.com/example/status/404"));
    await host.getByText("0 of 4 local references", { exact: false }).waitFor();
    assert.equal(await host.locator("li").count(), 4);
    await panel
      .locator("a")
      .last()
      .evaluate((el) => (el.href = "https://x.com/example/status/888"));
    await host.getByText("1 of 4 local references", { exact: false }).waitFor();
  } else {
    await panel.waitFor({ state: "hidden" });
    await host.locator("li").nth(3).waitFor();
    assert.equal(await host.locator("li").count(), 4);
  }
  await host.getByRole("button", { name: "All Bookmarks", exact: true }).click();
  assert.ok(await panel.getByText("Unrelated synthetic post").isVisible());

  // Test the alternative safe sibling boundary without a linked panel.
  await page
    .getByRole("tab", { name: "Bookmarks" })
    .evaluate((el) => el.removeAttribute("aria-controls"));
  await panel.evaluate((el) => {
    el.removeAttribute("role");
    el.setAttribute("aria-label", "Timeline: Bookmarks");
    el.removeAttribute("data-fixture-native");
  });
  await host.getByRole("button", { name: "AI (4)", exact: true }).click();
  await panel.waitFor({ state: "hidden" });
  const link = host.getByRole("link", { name: "Open on X" }).first();
  const href = await link.getAttribute("href");
  assert.equal(page.url(), "https://x.com/i/history");
  assert.equal(context.pages().length, count);
  await link.click();
  await page.waitForURL(href);
  await page.goBack();
  await page.waitForFunction(() =>
    document
      .querySelector("x-bookmark-library")
      ?.shadowRoot?.querySelector('[aria-pressed="true"]')
      ?.textContent.includes("AI (4)"),
  );
  assert.equal(context.pages().length, count);
  console.log(
    "PASS renderer gating, current-tab fallback navigation and named History boundary",
  );
}
