// Live, opt-in. Never run with a personal browser profile. No mocked network responses.
import { chromium } from "playwright-core";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
const posts = [
  ["text", "20", "jack", "just setting up"],
  ["image", "1546621144358391808", "NASA", "deepest"],
  ["video", "1845442658397049011", "SpaceX", "Mechazilla"],
];
const dir = await mkdtemp(path.join(tmpdir(), "x-embed-probe-"));
let context;
try {
  await cp("apps/extension/.output/chrome-mv3", dir, { recursive: true });
  await cp("tests/embed-probe", dir, { recursive: true });
  const manifest = JSON.parse(await readFile(path.join(dir, "manifest.json")));
  manifest.sandbox = { pages: ["sandbox.html"] };
  manifest.content_security_policy = {
    sandbox:
      "sandbox allow-scripts; default-src 'none'; script-src 'self' https://platform.twitter.com; frame-src https://platform.twitter.com; style-src 'unsafe-inline';",
  };
  manifest.web_accessible_resources = [
    { resources: ["sandbox.html"], matches: ["https://x.com/*"] },
  ];
  await writeFile(path.join(dir, "manifest.json"), JSON.stringify(manifest));
  context = await chromium.launchPersistentContext("", {
    executablePath: chromium.executablePath(),
    headless: true,
    ignoreDefaultArgs: ["--disable-extensions"],
    args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
  });
  context.setDefaultTimeout(3500);
  context.setDefaultNavigationTimeout(8000);
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker", { timeout: 10000 }));
  const base = "chrome-extension://" + new URL(worker.url()).host;
  for (const [kind, id, author, fragment] of posts.filter(
    ([kind]) => !process.env.POST_KIND || kind === process.env.POST_KIND,
  )) {
    console.log("Testing", kind);
    const page = context.pages()[0] ?? (await context.newPage());
    const issues = new Set();
    page.on("response", (r) => {
      if (new URL(r.url()).pathname === "/widgets.js")
        console.log("Official script", r.status());
    });
    page.on("console", (m) => {
      if (
        m.type() === "error" &&
        /CORS|Content Security Policy/.test(m.text())
      ) {
        const url = m.location().url;
        console.log(
          "Widget diagnostic",
          url ? new URL(url).pathname : "(unknown source)",
          m
            .text()
            .replace(/\?[^ '"]+/g, "")
            .slice(0, 480),
        );
      }
    });

    page.on("console", (msg) => {
      if (msg.type() === "error")
        issues.add(
          msg
            .text()
            .replace(/https?:\/\/[^ '"]+/g, "[URL]")
            .slice(0, 230),
        );
    });
    page.on("requestfailed", (req) =>
      issues.add(new URL(req.url()).hostname + " " + req.failure()?.errorText),
    );
    for (const theme of ["light", "dark"]) {
      const markup = theme === "light" ? "1" : "0";
      await page.goto(
        base +
          "/probe.html?" +
          theme +
          "#" +
          new URLSearchParams({ id, theme, markup }),
        { waitUntil: "domcontentloaded" },
      );
      await page
        .waitForFunction(() => document.documentElement.dataset.result, null, {
          timeout: 14000,
        })
        .catch(() => {});
      // Wait for actual visible content even if the factory returned a frame shell.
      const deadline = Date.now() + 2000;
      let authorSeen = false,
        textSeen = false,
        imageSeen = false,
        videoSeen = false,
        played = false;
      do {
        for (const f of page.frames().slice(2)) {
          // A blocked widget can leave an uninitialized child execution context.
          // Bound inspection separately from the publisher's own initialization.
          const facts = await Promise.race([
            f
              .evaluate(() => ({
                text: document.body?.innerText ?? "",
                image: [...document.images].some(
                  (i) =>
                    i.naturalWidth > 200 &&
                    i.getBoundingClientRect().width > 150,
                ),
                video: !!document
                  .querySelector("video")
                  ?.getBoundingClientRect().width,
              }))
              .catch(() => null),
            new Promise((resolve) => setTimeout(() => resolve(null), 500)),
          ]);
          if (!facts) continue;
          authorSeen ||= facts.text
            .toLowerCase()
            .includes(author.toLowerCase());
          textSeen ||= facts.text
            .toLowerCase()
            .includes(fragment.toLowerCase());
          imageSeen ||= kind === "image" && facts.image;
          if (kind === "video" && facts.video) {
            videoSeen = true;
            await f
              .locator("video")
              .first()
              .click({ timeout: 1000 })
              .catch(() => {});
            played ||= await f
              .waitForFunction(
                () => {
                  const v = document.querySelector("video");
                  return v && !v.paused && v.currentTime > 0.2;
                },
                null,
                { timeout: 2500 },
              )
              .then(
                () => true,
                () => false,
              );
          }
        }
        if (textSeen && (kind === "text" || imageSeen || played)) break;
        await new Promise((r) => setTimeout(r, 200));
      } while (Date.now() < deadline);
      const isolated = page.frames()[1];
      console.log(
        JSON.stringify({
          kind,
          id,
          theme,
          markup,
          result: await page.locator("html").getAttribute("data-result"),
          authorSeen,
          textSeen,
          imageSeen,
          videoSeen,
          played,
          frames: page.frames().length,
          sandbox: await isolated?.evaluate(() => ({
            origin: self.origin,
            extensionApi: !!globalThis.chrome?.runtime?.id,
          })),
          issues: [...issues].slice(0, 12),
          tabs: context.pages().length,
        }),
      );
      issues.clear();
    }
    // Context cleanup closes all probe tabs.
  }
  const guest = await context.newPage();
  await guest
    .goto("https://x.com/i/history", {
      waitUntil: "domcontentloaded",
      timeout: 20000,
    })
    .catch(() => {});
  console.log(
    "Guest History",
    new URL(guest.url()).pathname,
    await guest.title(),
  );
  if (new URL(guest.url()).origin === "https://x.com") {
    await guest.evaluate((src) => {
      const frame = document.createElement("iframe");
      frame.sandbox = "allow-scripts";
      frame.src = src;
      document.body.append(frame);
    }, base + "/sandbox.html");
    await new Promise((r) => setTimeout(r, 1500));
    console.log(
      "Guest frame placed",
      guest.frames().some((f) => f.url() === base + "/sandbox.html"),
    );
  }
} finally {
  await context?.close();
  await rm(dir, { recursive: true, force: true });
}
