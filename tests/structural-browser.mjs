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
  let peak = 0, active = 0;
  await page.exposeFunction("sampleEvent", (id, start) => {
    if (start) requested.push(id);
    active += start ? 1 : -1;
    peak = Math.max(peak, active);
  });
  await page.route("https://x-bookmark-renderer.pages.dev/**", route => route.fulfill({
    contentType: "text/html",
    body: `<script>
      addEventListener("message", async ({data, origin}) => {
        if (origin !== "https://x.com") return;
        const {postId, requestId} = data;
        await sampleEvent(postId, true);
        setTimeout(async () => {
          await sampleEvent(postId, false);
          const result = postId === "995" ? {type:"unavailable"} :
            postId === "994" ? {type:"error"} : {type:"rendered",height:240};
          parent.postMessage({...result,requestId},origin);
        }, 180);
      });
    </script>`,
  }));
  await host.getByRole("button", { name: "Programming (7)" }).click();
  await host.locator("li").nth(4).waitFor();
  assert.equal(await host.locator("li").count(), 5);
  assert.equal(await host.locator("iframe").count(), 0);
  await host.getByText(/Privacy · Rich posts/).click();
  await host.getByRole("checkbox", {name:/I confirm/}).check();
  await host.locator("[data-preview=rendered]").first().waitFor();
  const first = await host.locator("iframe").first().elementHandle();
  assert.deepEqual((await first.getAttribute("sandbox")).split(" ").sort(),
    ["allow-same-origin", "allow-scripts"]);
  assert.equal(await first.getAttribute("referrerpolicy"), "no-referrer");
  await host.locator("li").nth(1).scrollIntoViewIfNeeded();
  await host.locator("li").nth(2).scrollIntoViewIfNeeded();
  await host.getByText("Preview unavailable").nth(1).waitFor();
  await host.locator("li").nth(3).scrollIntoViewIfNeeded();
  await host.locator("li").nth(6).waitFor();
  await host.locator("li").nth(6).scrollIntoViewIfNeeded();
  await host.locator("li").nth(6).locator("[data-preview=rendered]").waitFor();
  assert.equal(await host.locator("li").count(), 7);
  await page.waitForFunction(frame => !frame.isConnected, first);
  assert.equal(peak, 2);
  assert.equal(requested.includes("991"), false);
  assert.equal(new Set(requested).size, requested.length);
  const pair = host.locator("li[data-post=\"993\"], li[data-post=\"992\"]");
  await pair.first().scrollIntoViewIfNeeded();
  await pair.last().locator("[data-preview=rendered]").waitFor();
  await pair.first().locator("[data-preview=rendered]").waitFor();
  await pair.last().evaluate(el => window.scrollBy(0,el.getBoundingClientRect().top - innerHeight/2));
  await pair.evaluateAll(cards => {
    for (const card of cards) card.querySelector("iframe").focus();
  });
  assert.equal(await pair.locator("iframe:not([inert])").count(),2);
  const protectedCard = host
    .locator("li")
    .filter({ hasText: "Protected post · local reference only." });
  await protectedCard
    .getByRole("button", { name: "Remove from local library" })
    .click();
  await host.getByRole("button", { name: "Programming (6)" }).waitFor();
  assert.equal(await protectedCard.count(), 0);
  await host.locator("li").first().scrollIntoViewIfNeeded();
  await host.locator("li").first().locator("[data-preview=rendered]").waitFor();
  await page.evaluate(() => window.scrollTo(0,0));
  await host.getByRole("button", { name: "All Bookmarks", exact: true }).click();
  await host.locator("[data-preview]").first().waitFor({state:"detached"});
  assert.equal(await host.locator("[data-preview]").count(), 0);
  await host.getByRole("button", {name:"Programming (6)"}).click();
  await host.getByText("Privacy · Rich posts on").click();
  const card = host.locator(".category-posts li").first();
  await card.scrollIntoViewIfNeeded();
  await card.locator("[data-preview=rendered]").waitFor();
  const playing = await card.locator("iframe").elementHandle();
  assert.equal(await playing.evaluate(el=>el.inert), false);
  const rect = await playing.boundingBox();
  await page.mouse.click(rect.x + 40, rect.y + 60);
  await page.waitForFunction(frame => frame.getRootNode().activeElement === frame, playing);
  await host.locator(".category-posts li").last().scrollIntoViewIfNeeded();
  await page.waitForFunction(frame => !frame.isConnected, playing);
  await page.evaluate(() => window.scrollTo(0,0));
  await host.getByRole("checkbox",{name:/I confirm/}).uncheck();
  await host.getByText("Privacy · Rich posts off").waitFor();
  assert.equal(await host.locator("iframe").count(),0);
  await host.getByRole("button", { name: "All Bookmarks", exact: true }).click();
  console.log(
    "PASS isolated frame fixture, consent, concurrency, individual failures, initial batch, scroll admission and cleanup",
  );
}
