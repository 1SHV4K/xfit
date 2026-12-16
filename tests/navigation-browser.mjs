import assert from "node:assert/strict";
export async function checkNavigation(page) {
  await page.goto("https://x.com/i/history");
  const host = page.locator("x-bookmark-library");
  await host.waitFor();
  await page.locator("header").evaluate((header) => {
    const column = header.parentElement;
    const root = document.createElement("div");
    Object.assign(root.style, { height: "360px", overflowY: "auto" });
    column.before(root);
    root.append(column);
    const shell = document.createElement("div");
    Object.assign(shell.style, {
      position: "sticky",
      top: "0",
      zIndex: "2",
      background: "Canvas",
    });
    header.before(shell);
    shell.append(header);
    const feed = column.querySelector("#bookmarks");
    // X reserves a long scroll range and positions its mounted window inside it.
    Object.assign(feed.style, { position: "relative", minHeight: "4400px" });
    feed.querySelector("article").style.position = "absolute";
    root.dataset.testScroll = "";
  });
  const scroll = page.locator("[data-test-scroll]");
  const firstPost = page.locator("#bookmarks article").first();
  const fits = async () =>
    assert.ok(
      (await host.boundingBox()).y + (await host.boundingBox()).height <=
        (await firstPost.boundingBox()).y + 1,
    );
  await fits();
  await host.getByRole("button", { name: "Add by link" }).click();
  await fits();
  await host.getByRole("button", { name: "Add by link" }).click();
  const origin = await page.evaluate(() => performance.timeOrigin);
  const switcher = page.getByRole("button", { name: "Switch category" });
  const popup = page.getByRole("dialog", { name: "Switch category" });
  const down = () => scroll.evaluate((el) => (el.scrollTop = 850));
  await down();
  await switcher.waitFor();
  // Keep the OS scheme constant while X switches Default, Dim and Lights Out.
  for (const [background,color] of [["#fff","#0f1419"],["#15202b","#f7f9f9"],["#000","#e7e9ea"]]) {
    await page.evaluate(({background,color})=>{
      Object.assign(document.body.style,{background,color});
    },{background,color});
    for (const logo of [host.locator(".category-heading svg"), switcher.locator("svg")]) {
      assert.ok(await logo.evaluate(svg=>{
        const ink=getComputedStyle(document.body).color;
        return svg.getAttribute("aria-hidden")==="true" &&
          getComputedStyle(svg.firstElementChild).stroke===ink &&
          getComputedStyle(svg.lastElementChild).fill===ink;
      }));
    }
  }
  await page.evaluate(()=>{
    document.body.style.removeProperty("background");
    document.body.style.removeProperty("color");
  });
  const tabs = page.getByRole("tablist");
  assert.ok(
    (await switcher.boundingBox()).y >=
      (await tabs.boundingBox()).y + (await tabs.boundingBox()).height - 1,
  );
  await switcher.click();
  await popup.waitFor();
  // Stress the shared popup layout without adding artificial library records.
  await popup.evaluate((el) => {
    const sample = el.querySelector("button");
    for (let i = 0; i < 40; i++) {
      const row = sample.cloneNode(true);
      row.textContent = "Test category " + i;
      el.append(row);
    }
  });
  assert.ok(
    await popup.evaluate(
      (el) =>
        el.scrollHeight > el.clientHeight &&
        getComputedStyle(el).overflowY === "auto",
    ),
  );
  await popup.getByRole("button", { name: "Test category 39" }).focus();
  assert.ok(await popup.evaluate((el) => el.scrollTop > 0));
  await page.keyboard.press("Escape");
  await popup.waitFor({ state: "detached" });
  await switcher.click();
  await tabs.click({ position: { x: 1, y: 1 } });
  await popup.waitFor({ state: "detached" });
  await switcher.click();
  await popup.getByRole("button", { name: "All Bookmarks", exact: true }).focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await popup.waitFor({ state: "detached" });
  assert.equal(
    await host
      .getByRole("button", { name: /^Uncategorized/ })
      .getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(await page.evaluate(() => performance.timeOrigin), origin);
  await host.getByRole("button", { name: "All Bookmarks", exact: true }).click();
  await down();
  await page.getByRole("button", { name: "Scroll to top" }).click();
  await switcher.waitFor({ state: "hidden" });
  assert.equal(await scroll.evaluate((el) => el.scrollTop), 0);
  await page.setViewportSize({ width: 355, height: 600 });
  await page.emulateMedia({ colorScheme: "dark" });
  await fits();
  await scroll.evaluate((el) => {
    const replacement = el.cloneNode(true);
    el.replaceWith(replacement);
  });
  await down();
  await switcher.waitFor();
  assert.equal(await page.locator("x-bookmark-dock").count(), 1);
  assert.equal(await host.count(), 1);
  await switcher.click();
  await page.getByRole("tab", { name: "Likes" }).click();
  await popup.waitFor({ state: "detached" });
  assert.equal(await page.locator("x-bookmark-dock").count(), 0);
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 680, height: 580 });
  console.log(
    "PASS sticky header separation, nested scroll, resizing, popup dismissal and keyboard switching, top, replacement and cleanup",
  );
}
