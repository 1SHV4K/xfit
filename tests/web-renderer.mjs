// Only the two local static assets are fulfilled. Every widget request is live.
import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({
  executablePath: chromium.executablePath(),
});
const origin = process.env.RENDERER_ORIGIN || "https://renderer.test";
const cases = [
  ["text", "just setting up", "jack"],
  ["image", "deepest", "nasa"],
  ["video", "mechazilla", "spacex"],
];
try {
  for (const [post, fragment, author] of cases) {
    for (const [method, theme, width] of [
      ["markup", "light", 700],
      ["factory", "dark", 380],
    ]) {
      const inspect = process.env.INSPECT_WIDGET_FRAME === "1";
      if (inspect && (post !== "video" || method !== "factory")) continue;
      const context = await browser.newContext({
        viewport: { width, height: 800 },
      });
      if (!process.env.RENDERER_ORIGIN) {
        for (const file of ["index.html", "renderer.js"]) {
          const body = await readFile("experiments/web-renderer/" + file);
          await context.route(
            (u) => u.origin === origin && u.pathname === "/" + file,
            (r) =>
              r.fulfill({
                contentType: file.endsWith("js")
                  ? "text/javascript"
                  : "text/html",
                body,
              }),
          );
        }
      }
      const page = await context.newPage();
      const issues = new Set();
      const framePolicies = [];
      if (inspect)
        page.on("response", async (response) => {
          if (
            response.request().resourceType() !== "document" ||
            new URL(response.url()).origin === origin
          )
            return;
          const csp = await response.headerValue("content-security-policy");
          framePolicies.push({
            origin: new URL(response.url()).origin,
            status: response.status(),
            ancestors:
              csp
                ?.split(";")
                .map((s) => s.trim())
                .find((s) => s.startsWith("frame-ancestors ")) ?? null,
            xFrameOptions: await response.headerValue("x-frame-options"),
          });
        });
      function endpoint(url) {
        const u = new URL(url);
        return u.origin + u.pathname;
      }
      page.on("requestfailed", (r) =>
        issues.add(endpoint(r.url()) + " " + r.failure()?.errorText),
      );
      page.on("response", (r) => {
        if (r.status() >= 400)
          issues.add(endpoint(r.url()) + " HTTP " + r.status());
      });
      page.on("console", (m) => {
        if (m.type() === "error")
          issues.add(
            m
              .text()
              .replace(/\?[^ '"]+/g, "")
              .slice(0, 430),
          );
      });
      await page.goto(
        origin + "/index.html?" + new URLSearchParams({ post, method, theme }),
        { waitUntil: "domcontentloaded", timeout: 20000 },
      );
      await page.waitForFunction(
        () =>
          !document
            .querySelector("[role=status]")
            .textContent.startsWith("Loading"),
        null,
        { timeout: 23000 },
      );
      const result = {
        post,
        method,
        theme,
        width,
        initialization: await page.getByRole("status").innerText(),
        author: false,
        text: false,
        image: false,
        player: false,
        clicked: false,
        played: false,
        fit: null,
      };
      const end = Date.now() + 6000;
      do {
        for (const f of page.frames().slice(1)) {
          const facts = await Promise.race([
            f
              .evaluate(() => ({
                text: document.body?.innerText?.toLowerCase() ?? "",
                image: [...document.images].some(
                  (i) =>
                    i.currentSrc.startsWith("https://pbs.twimg.com/media/") &&
                    i.naturalWidth > 200 &&
                    i.getBoundingClientRect().width > 150,
                ),
                player: !!document
                  .querySelector("video")
                  ?.getBoundingClientRect().width,
              }))
              .catch(() => null),
            new Promise((r) => setTimeout(() => r(null), 400)),
          ]);
          if (!facts) continue;
          result.author ||= facts.text.includes(author);
          result.text ||= facts.text.includes(fragment);
          result.image ||= post === "image" && facts.image;
          if (post === "video") {
            const play = f.getByRole("button", { name: /play/i }).first();
            if (!result.clicked && (await play.isVisible().catch(() => false)))
              result.clicked = await play.click({ timeout: 1000 }).then(
                () => true,
                () => false,
              );
            if (facts.player) {
              result.player = true;
              result.played ||=
                result.clicked &&
                (await f
                  .waitForFunction(
                    () => {
                      const v = document.querySelector("video");
                      return v && !v.paused && v.currentTime > 0.2;
                    },
                    null,
                    { timeout: 1200 },
                  )
                  .then(
                    () => true,
                    () => false,
                  ));
            }
          }
        }
        if (result.text && (post === "text" || result.image || result.played))
          break;
        await new Promise((r) => setTimeout(r, 200));
      } while (Date.now() < end);
      if (result.text)
        result.fit = await page
          .locator("#post iframe")
          .first()
          .evaluate((el) => el.getBoundingClientRect().right <= innerWidth);
      console.log(
        JSON.stringify({
          ...result,
          tabs: context.pages().length,
          ...(inspect
            ? {
                widgetFrames: await page
                  .locator("#post iframe")
                  .evaluateAll((frames) =>
                    frames.map((f) => ({
                      origin: new URL(f.src).origin,
                      title: f.title,
                    })),
                  ),
                framePolicies,
              }
            : {}),
          issues: [...issues],
        }),
      );
      await context.close();
    }
  }
} finally {
  await browser.close();
}
