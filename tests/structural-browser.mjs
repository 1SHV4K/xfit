import assert from "node:assert/strict";

export async function checkReportedLayout(page) {
  await page.goto("https://x.com/i/history");
  await page.locator("#bookmarks").evaluate((panel) => {
    const column = panel.parentElement;
    const wrapper = document.createElement("div");
    const controls = document.createElement("div");
    const header = column.querySelector("header");
    for (const tab of header.querySelectorAll("[role=tab]"))
      tab.removeAttribute("aria-controls");
    controls.append(document.createElement("div"), header);
    panel.removeAttribute("role");
    panel.innerHTML =
      "<article>One</article><article>Two</article><article>Three</article>";
    wrapper.append(controls, panel);
    column.replaceChildren(wrapper);
  });
  const host = page.locator("x-bookmark-library");
  await host.getByRole("button", { name: "Programming (0)" }).click();
  await host.getByText("No bookmarks in Programming yet.").waitFor();
  const rows = page.locator("#bookmarks article");
  await rows.first().waitFor({ state: "hidden" });
  assert.equal(await page.locator("#bookmarks article:visible").count(), 0);
  assert.equal(
    await host.evaluate(
      (h) => h.parentElement.children.length === 3 && !h.nextElementSibling,
    ),
    true,
  );
  await page.getByRole("tab", { name: "Likes" }).waitFor();
  await rows.first().evaluate((el) => {
    const next = document.createElement("article");
    next.textContent = "Replacement";
    el.replaceWith(next);
  });
  await rows.first().waitFor({ state: "hidden" });
  await page.locator("#bookmarks").evaluate((panel) => {
    const extra = document.createElement("article");
    extra.textContent = "New unrelated bookmark";
    panel.append(extra);
  });
  await rows.last().waitFor({ state: "hidden" });
  assert.equal(await rows.count(), 4);
  await host.getByRole("button", { name: "Return to All Bookmarks" }).click();
  assert.equal(await page.locator("#bookmarks article:visible").count(), 4);
  await host.getByText("Drop a post link here").evaluate((el) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.setData("text/uri-list", "https://x.com/example/status/987");
    el.dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer }));
  });
  await host
    .getByRole("dialog")
    .getByRole("button", { name: "Programming", exact: true })
    .click();
  await host.getByRole("button", { name: "Programming (1)" }).waitFor();
  console.log(
    "PASS reported History topology, row restoration, replacement and dropped permalink",
  );
}

export async function checkPreviewQueue(page) {
  const host = page.locator("x-bookmark-library");
  await host.getByRole("button", { name: "Add by link" }).click();
  for (let id = 991; id <= 996; id++) {
    await host
      .getByLabel("Post link")
      .fill("https://x.com/example/status/" + id);
    await host.getByRole("button", { name: "Categorize", exact: true }).click();
    if (id === 991)
      await host.getByRole("checkbox", { name: /Protected post/ }).check();
    await host
      .getByRole("dialog")
      .getByRole("button", { name: "Programming", exact: true })
      .click();
  }
  const requested = [];
  let count = 0;
  await page.route("https://publish.x.com/oembed?**", async (route) => {
    const url = new URL(route.request().url()).searchParams.get("url");
    const id = url.split("/").pop();
    count++;
    requested.push(id);
    const html =
      '<blockquote class="twitter-tweet"><p lang="en">Fixture post ' +
      id +
      "</p> Example author</blockquote>";
    await route.fulfill({
      status: id === "994" ? 403 : id === "995" ? 404 : 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "https://x.com" },
      body: JSON.stringify({
        url,
        type: "rich",
        html:
          id === "993"
            ? '<iframe src="https://platform.twitter.com/"></iframe>'
            : id === "992"
              ? '<iframe src="https://renderer.invalid/"></iframe>'
              : html,
      }),
    });
  });
  await host.getByRole("button", { name: "Programming (7)" }).click();
  await host.locator("[data-preview=rendered]").first().waitFor();
  await host.getByText("X Publish denied access to this preview.").waitFor();
  await host.getByText("X Publish has no preview for this post.").waitFor();
  assert.equal(await host.locator("li").count(), 5);
  assert.equal(count, 5);
  await host
    .getByRole("button", { name: "Show more posts" })
    .scrollIntoViewIfNeeded();
  await host.getByText("Fixture post 987").waitFor();
  assert.equal(await host.locator("li").count(), 7);
  await host.getByText("Protected post · local reference only.").waitFor();
  assert.equal(requested.includes("991"), false);
  assert.equal(await host.locator("[data-preview=unsupported]").count(), 2);
  assert.equal(await host.locator("iframe").count(), 0);
  const protectedCard = host
    .locator("li")
    .filter({ hasText: "Protected post · local reference only." });
  await protectedCard
    .getByRole("button", { name: "Remove from local library" })
    .click();
  await host.getByRole("button", { name: "Programming (6)" }).waitFor();
  assert.equal(await protectedCard.count(), 0);
  await host.getByRole("button", { name: "All Bookmarks", exact: true }).click();
  assert.equal(await host.locator("[data-preview]").count(), 0);
  console.log(
    "PASS public-markup fixture, individual 403/404, initial batch, scroll admission and cleanup",
  );
}
