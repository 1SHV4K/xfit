// Synthetic placement, genuine X Publish responses, fresh browser profile.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
const dir = path.resolve("apps/extension/.output/chrome-mv3");
const context = await chromium.launchPersistentContext("", {
  executablePath: chromium.executablePath(),
  headless: true,
  ignoreDefaultArgs: ["--disable-extensions"],
  args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
});
try {
  const shell = await readFile("tests/fixtures/history-page.html", "utf8");
  await context.route("https://x.com/i/history", (r) =>
    r.fulfill({ contentType: "text/html", body: shell }),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(16000);
  await page.goto("https://x.com/i/history", { waitUntil: "domcontentloaded" });
  const host = page.locator("x-bookmark-library");
  const tabs = context.pages().length;
  const samples = [
    ["jack", "20", "just setting up"],
    ["NASA", "1546621144358391808", "deepest"],
    ["SpaceX", "1845442658397049011", "Mechazilla"],
  ];
  await host.getByRole("button", { name: "Add by link" }).click();
  for (const [author, id] of samples) {
    await host
      .getByLabel("Post link")
      .fill(`https://x.com/${author}/status/${id}`);
    await host.getByRole("button", { name: "Categorize", exact: true }).click();
    await host
      .getByRole("dialog")
      .getByRole("button", { name: "Programming", exact: true })
      .click();
  }
  await host.getByRole("button", { name: "Programming (3)" }).click();
  for (const [author, id, fragment] of samples) {
    const item = host
      .locator("li")
      .filter({ has: page.locator(`a[href$="/status/${id}"]`) });
    await item
      .locator(
        "[data-preview]:not([data-preview=pending]):not([data-preview=loading])",
      )
      .waitFor({ timeout: 30000 });
    const quote = await item.locator("[data-preview]").innerText();
    console.log(
      JSON.stringify({
        id,
        author,
        state: await item
          .locator("[data-preview]")
          .getAttribute("data-preview"),
        authorVisible: quote.toLowerCase().includes(author.toLowerCase()),
        textVisible: quote.toLowerCase().includes(fragment.toLowerCase()),
        images: await item.locator("img").count(),
        videos: await item.locator("video").count(),
      }),
    );
  }
  await page.setViewportSize({ width: 380, height: 650 });
  await page.evaluate(() => {
    document.body.style.color = "white";
    document.body.style.backgroundColor = "black";
  });
  console.log(
    "Dark narrow publisher quotes",
    await host
      .locator("blockquote")
      .evaluateAll((nodes) =>
        nodes.map((el) => ({
          width: el.getBoundingClientRect().width,
          fits:
            el.getBoundingClientRect().right <= innerWidth &&
            el.scrollWidth <= el.clientWidth,
          color: getComputedStyle(el).color,
        })),
      ),
    "new tabs",
    context.pages().length - tabs,
  );
} finally {
  await context.close();
}
