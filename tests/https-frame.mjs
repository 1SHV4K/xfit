// Browser fixture for the host and the two static HTTPS origins. Pass LIVE_MEDIA=1
// to keep all publisher traffic live. Only developer-owned test assets are fulfilled.
import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromium.executablePath(),
});
const context = await browser.newContext({
  viewport: { width: 700, height: 800 },
});
const page = await context.newPage();
const origin = "https://renderer.test";
const dir = "apps/embed-renderer/";
async function asset(route, file, type, headers = {}) {
  await route.fulfill({
    body: await readFile(file),
    contentType: type,
    headers,
  });
}
try {
  const headers = Object.fromEntries(
    (await readFile(dir + "_headers", "utf8"))
      .trim()
      .split("\n")
      .slice(1)
      .map((line) => {
        const i = line.indexOf(":");
        return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
      }),
  );
  await page.route(origin + "/", (r) =>
    asset(r, dir + "index.html", "text/html", headers),
  );
  for (const [name, type] of [
    ["styles.css", "text/css"],
    ["renderer.js", "text/javascript"],
    ["protocol.mjs", "text/javascript"],
  ])
    await page.route(origin + "/" + name, (r) => asset(r, dir + name, type));
  await page.route("https://x.com/i/history", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<!doctype html><main style="max-width:550px"></main><script type="module">import {openPublicFrame} from "/test/client.mjs"; window.openTest=(origin,request,timeout)=>{window.controller?.abort();window.results=[];window.controller=new AbortController();openPublicFrame(document.querySelector("main"),origin,request,controller.signal,s=>results.push(s),timeout);};</script>',
    }),
  );
  await page.route("https://x.com/test/client.mjs", (r) =>
    asset(r, "experiments/web-renderer/frame-client.mjs", "text/javascript"),
  );
  await page.route("https://x.com/apps/embed-renderer/protocol.mjs", (r) =>
    asset(r, dir + "protocol.mjs", "text/javascript"),
  );
  await page.goto("https://x.com/i/history");
  await page.waitForFunction(() => !!window.openTest);
  const start = (postId, theme = "light", timeout = 20000) =>
    page.evaluate(
      ([origin, postId, theme, timeout]) =>
        openTest(
          origin,
          { requestId: crypto.randomUUID(), type: "render", postId, theme },
          timeout,
        ),
      [origin, postId, theme, timeout],
    );
  if (!process.env.LIVE_MEDIA) {
    await page.route("https://platform.twitter.com/widgets.js", (r) =>
      r.fulfill({
        contentType: "text/javascript",
        body: `window.twttr={widgets:{createTweet:async(id,main)=>{if(id==='4')throw new Error('fixture'); if(id==='1')return; if(id==='2')return new Promise(()=>{}); const v=document.createElement("video");v.style.cssText="display:block;width:100%;height:220px";main.append(v);return v;}}}`,
      }),
    );
    for (const [id, state, timeout] of [
      ["1", "unavailable", 20000],
      ["4", "error", 20000],
      ["2", "timeout", 1500],
    ]) {
      await Promise.all([
        page.waitForEvent("framedetached", {
          predicate: (f) => new URL(f.url()).origin === origin,
        }),
        start(id, "light", timeout),
        page.waitForFunction((expected) => results.includes(expected), state),
      ]);
      assert.equal(page.frames().length, 1);
    }
    await start("2");
    await start("3");
    await page.waitForFunction(() => results.includes("rendered"));
    assert.equal(await page.locator("main > iframe").count(), 1);
    const videoFrame = page.frames()[1];
    assert.ok(await videoFrame.locator("video").isVisible());
    assert.equal((await page.locator("iframe").boundingBox()).height, 220);
    await page.setViewportSize({ width: 380, height: 650 });
    assert.ok((await page.locator("iframe").boundingBox()).width < 380);
    await Promise.all([
      page.waitForEvent("framedetached", {
        predicate: (f) => f === videoFrame,
      }),
      page.evaluate(() => controller.abort()),
    ]);
    assert.ok(videoFrame.isDetached());
    assert.equal(page.frames().length, 1);
    console.log(
      "PASS unavailable, timeout, category replacement, responsive sizing, video frame disposal",
    );
  } else {
    for (const [postId, kind, fragment] of [
      ["20", "text", "just setting up"],
      ["1546621144358391808", "image", "deepest"],
      ["1845442658397049011", "video", "mechazilla"],
    ]) {
      await page.setViewportSize({
        width: kind === "image" ? 700 : 380,
        height: 800,
      });
      await start(postId, kind === "image" ? "light" : "dark");
      await page.waitForFunction(() => results.length > 0, null, {
        timeout: 23000,
      });
      const result = {
        kind,
        status: await page.evaluate(() => results.at(-1)),
        text: false,
        image: false,
        player: false,
        clicked: false,
        played: false,
      };
      const end = Date.now() + 12000;
      do {
        for (const f of page.frames().slice(2)) {
          const facts = await Promise.race([
            f
              .evaluate(() => ({
                text: document.body?.innerText.toLowerCase() || "",
                image: [...document.images].some(
                  (i) =>
                    i.currentSrc.startsWith("https://pbs.twimg.com/media/") &&
                    i.naturalWidth > 200 &&
                    i.clientWidth > 150,
                ),
                video: !!document.querySelector("video")?.clientWidth,
              }))
              .catch(() => null),
            new Promise((r) => setTimeout(() => r(null), 500)),
          ]);
          if (!facts) continue;
          result.text ||= facts.text.includes(fragment);
          result.image ||= kind === "image" && facts.image;
          if (kind === "video") {
            const play = f.getByRole("button", { name: /play/i }).first();
            if (!result.clicked && (await play.isVisible()))
              result.clicked = await play.click({ timeout: 1200 }).then(
                () => true,
                () => false,
              );
            result.player ||= facts.video;
            if (facts.video)
              result.played ||=
                result.clicked &&
                (await f
                  .waitForFunction(
                    () => {
                      const v = document.querySelector("video");
                      return v && !v.paused && v.currentTime > 0.2;
                    },
                    null,
                    { timeout: 1500 },
                  )
                  .then(
                    () => true,
                    () => false,
                  ));
          }
        }
        if (result.text && (kind === "text" || result.image || result.played))
          break;
        await new Promise((r) => setTimeout(r, 200));
      } while (Date.now() < end);
      const box = await page
        .locator("main > iframe")
        .boundingBox({ timeout: 2000 })
        .catch(() => null);
      console.log(
        JSON.stringify({ ...result, box, tabs: context.pages().length }),
      );
      await page.evaluate(() => controller.abort());
    }
  }
} finally {
  await browser.close();
}
