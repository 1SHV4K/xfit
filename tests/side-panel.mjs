import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import path from "node:path";
import { readFile } from "node:fs/promises";
const dir = path.resolve("apps/extension/.output/chrome-mv3-panel-test");
const ctx = await chromium.launchPersistentContext("", {
  headless: true,
  executablePath: chromium.executablePath(),
  ignoreDefaultArgs: ["--disable-extensions"],
  args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
});
try {
  const worker =
    ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker"));
  const page = ctx.pages()[0];
  await page.route("https://x.com/i/history", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: "<!doctype html><main>History test page</main>",
    }),
  );
  const headers = Object.fromEntries(
    (await readFile("apps/embed-renderer/_headers", "utf8"))
      .trim()
      .split("\n")
      .slice(1)
      .map((s) => [
        s.slice(0, s.indexOf(":")).trim(),
        s.slice(s.indexOf(":") + 1).trim(),
      ]),
  );
  let requests = 0;
  await ctx.route("https://renderer.test/", async (r) => {
    requests++;
    await r.fulfill({
      contentType: "text/html",
      headers,
      body: await readFile("apps/embed-renderer/index.html"),
    });
  });
  await page.goto("https://x.com/i/history");
  const tabCount = () =>
    worker.evaluate(async () => (await chrome.tabs.query({})).length);
  const count = await tabCount();
  const start = await page.evaluate(() => performance.timeOrigin);
  await page.getByText("Open public media test").click();
  const deadline = Date.now() + 6000;
  let panels = [];
  while (!panels.length && Date.now() < deadline) {
    panels = await worker.evaluate(() =>
      chrome.runtime.getContexts({ contextTypes: ["SIDE_PANEL"] }),
    );
    await new Promise((r) => setTimeout(r, 100));
  }
  console.log("Browser side panel contexts", panels.length);
  assert.equal(panels.length, 1);
  // Chrome reports panel documents as "other" targets, outside Playwright's pages().
  const cdp = await ctx.newCDPSession(page);
  const targets = (await cdp.send("Target.getTargets")).targetInfos;
  const target = targets.find((info) => info.url.endsWith("/panel.html"));
  assert.ok(target, "Missing side panel DevTools target");
  const { sessionId } = await cdp.send("Target.attachToTarget", {
    targetId: target.targetId,
  });
  const pending = new Map();
  let sequence = 0;
  function call(method, params = {}) {
    const id = ++sequence;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      cdp
        .send("Target.sendMessageToTarget", {
          sessionId,
          message: JSON.stringify({ id, method, params }),
        })
        .catch(reject);
    });
  }
  const html = await readFile("apps/embed-renderer/index.html");
  let blocked = false;
  cdp.on("Target.receivedMessageFromTarget", (event) => {
    if (event.sessionId !== sessionId) return;
    const msg = JSON.parse(event.message);
    if (msg.id) {
      const req = pending.get(msg.id);
      if (req) {
        pending.delete(msg.id);
        if (msg.error) req.reject(new Error(msg.error.message));
        else req.resolve(msg.result);
      }
      return;
    }
    if (msg.method === "Fetch.requestPaused") {
      requests++;
      void call("Fetch.fulfillRequest", {
        requestId: msg.params.requestId,
        responseCode: 200,
        responseHeaders: Object.entries({
          ...headers,
          "Content-Type": "text/html",
        }).map(([name, value]) => ({ name, value })),
        body: html.toString("base64"),
      });
    }
    if (
      msg.method === "Log.entryAdded" &&
      /frame-ancestors/.test(msg.params.entry.text)
    ) {
      blocked = true;
      console.log("Chrome enforced renderer frame-ancestors");
    }
  });
  await call("Log.enable");
  await call("Fetch.enable", {
    patterns: [{ urlPattern: "https://renderer.test/" }],
  });
  const evaluate = async (expression) =>
    (
      await call("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise: true,
      })
    ).result.value;
  await worker.evaluate(() =>
    chrome.storage.local.set({
      "phase0.library.v2": [{ postId: "20", localOnly: true }],
    }),
  );
  await evaluate('document.querySelector("button").click()');
  await evaluate(
    'new Promise(r=>{const el=document.querySelector("[role=status]");if(el.textContent==="Local only") return r(); const ob=new MutationObserver(()=>{if(el.textContent==="Local only"){ob.disconnect();r();}}); ob.observe(el,{subtree:true,childList:true});})',
  );
  assert.equal(requests, 0);
  await evaluate(
    'document.querySelector("select").value="1845442658397049011";document.querySelector("button").click()',
  );
  await new Promise((r) => setTimeout(r, 5500));
  assert.equal(
    await evaluate('document.querySelector("[role=status]").textContent'),
    "timeout",
  );
  assert.equal(await evaluate('document.querySelectorAll("iframe").length'), 0);
  console.log(
    "Renderer root requests",
    requests,
    "framing violation observed",
    blocked,
  );
  assert.ok(requests > 0);
  assert.ok(blocked);
  assert.equal(await tabCount(), count);
  assert.equal(page.url(), "https://x.com/i/history");
  assert.equal(await page.evaluate(() => performance.timeOrigin), start);
  console.log("No additional tabs or History reload");
} finally {
  await ctx.close();
}
