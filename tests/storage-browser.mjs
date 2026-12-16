import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir, cpus, platform } from "node:os";
import path from "node:path";
const profile = await mkdtemp(path.join(tmpdir(), "xbm-db-test-")),
  dir = path.resolve("apps/extension/.output/chrome-mv3");
const launch = () =>
  chromium.launchPersistentContext(profile, {
    executablePath: chromium.executablePath(),
    headless: true,
    ignoreDefaultArgs: ["--disable-extensions"],
    args: [`--load-extension=${dir}`, `--disable-extensions-except=${dir}`],
  });
let ctx = await launch();
try {
  const worker =
    ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker"));
  const origin = new URL(worker.url()).origin.replace(
    /^null$/,
    worker.url().split("/").slice(0, 3).join("/"),
  );
  const legacy = [
    {
      postId: "19000000000000001234",
      originalUrl: "https://x.com/example/status/19000000000000001234?s=2",
      normalizedUrl: "https://x.com/example/status/19000000000000001234",
      source: "manual",
      discoveredAt: 51,
      localOnly: true,
      categoryId: "ai",
    },
  ];
  await worker.evaluate(
    (rows) => chrome.storage.local.set({ "phase0.library.v2": rows }),
    legacy,
  );
  const bootstrap = await ctx.newPage();
  await bootstrap.goto(origin + "/manifest.json");
  const initialization = await bootstrap.evaluate(async () => {
    const start = performance.now(),
      r = await chrome.runtime.sendMessage({
        type: "DATABASE",
        account: null,
        operation: { type: "ACTIVE" },
      });
    if (!r.ok) throw Error(r.error.message);
    return performance.now() - start;
  });
  console.log(
    "Cold initialization including one-row migration (ms)",
    initialization,
  );
  await bootstrap.close();
  const html = await readFile("tests/fixtures/history-page.html", "utf8");
  await ctx.route("https://x.com/i/history", (r) =>
    r.fulfill({ body: html, contentType: "text/html" }),
  );
  const a = await ctx.newPage(),
    b = await ctx.newPage();
  await a.goto("https://x.com/i/history");
  await a.getByRole("button", { name: "Confirm local library" }).click();
  await b.goto("https://x.com/i/history");
  await b.getByRole("button", { name: "AI (1)" }).click();
  await a.getByRole("button", { name: "AI (1)" }).click();
  await a.getByRole("button",{name:/Move to category/}).click();
  await a.getByRole("dialog").getByRole("button",{name:"Programming",exact:true}).click();
  await b.getByRole("button", { name: "Programming (1)" }).waitFor();
  await b.reload();
  await b.getByRole("button", { name: "Programming (1)" }).waitFor();
  assert.deepEqual(
    await worker.evaluate(
      async () =>
        (await chrome.storage.local.get("phase0.library.v2"))[
          "phase0.library.v2"
        ],
    ),
    legacy,
  );
  assert.ok(
    await worker.evaluate(async () =>
      (await indexedDB.databases()).some((d) => d.name === "XBookmarkManager"),
    ),
  );
  assert.ok(
    !(await a.evaluate(async () =>
      (await indexedDB.databases()).some((d) => d.name === "XBookmarkManager"),
    )),
  );
  const api = await ctx.newPage();
  await api.goto(origin + "/manifest.json");
  const send = (op) =>
    api.evaluate(async (op) => {
      const result = await chrome.runtime.sendMessage({
        type: "DATABASE",
        account: null,
        operation: op,
      });
      if (!result.ok) throw Error(JSON.stringify(result.error));
      return result.data;
    }, op);
  const revision = () =>
    worker.evaluate(async () =>
      Object.entries(await chrome.storage.local.get()).filter(([key]) =>
        key.startsWith("library.changed."),
      ),
    );
  const before = await revision();
  await assert.rejects(
    send({ type: "MOVE", postId: legacy[0].postId, categoryId: "bad" }),
  );
  assert.deepEqual(await revision(), before);
  await b
    .locator('[data-testid="AppTabBar_Profile_Link"]')
    .evaluate((el) => (el.href = "/anotheruser"));
  await b.getByRole("button", { name: "Confirm local library" }).waitFor();
  assert.equal(
    await b.getByRole("button", { name: "Programming (1)" }).count(),
    0,
  );
  await b.getByRole("button", { name: "Confirm local library" }).click();
  await b.getByRole("button", { name: "Uncategorized (0)" }).waitFor();
  assert.equal(await b.getByRole("button", { name: /Programming/ }).count(), 0);
  await a.getByRole("button", { name: "Programming (1)" }).waitFor();
  const hint = b.locator('[data-testid="AppTabBar_Profile_Link"]');
  await hint.evaluate((el) => el.removeAttribute("data-testid"));
  await b.getByText("Waiting for an identifiable X profile.").waitFor();
  await b
    .locator("a")
    .filter({ hasText: "Profile" })
    .evaluate((el) => (el.dataset.testid = "loginButton"));
  await b.getByText("Sign in to X to use your local library.").waitFor();
  assert.equal(await b.getByRole("button", { name: "AI (0)" }).count(), 0);
  const lib = await send({ type: "ACTIVE" });
  const popup = await ctx.newPage();
  popup.setDefaultTimeout(5000);
  await popup.goto(origin+"/popup.html#backup");
  await popup.getByRole("button",{name:"Settings"}).click();
  const guest = await popup.getByText(/^Guest · /).innerText();
  await popup.getByRole("combobox",{name:"Appearance"}).selectOption("dark");
  await a.locator('x-bookmark-library[data-appearance="dark"]').waitFor();
  await b.locator('x-bookmark-library[data-appearance="dark"]').waitFor();
  await popup.getByRole("button",{name:"Backup"}).click();
  const downloading = popup.waitForEvent("download");
  await popup.getByText("Download JSON").click();
  const file = await (await downloading).path();
  const data = JSON.parse(await readFile(file,"utf8"));
  assert.equal(data.libraries.length,1);
  assert.equal(data.libraries[0].bookmarks[0].categoryId,"programming");
  await popup.getByLabel("Backup file").setInputFiles(file);
  await popup.getByText("Preview backup").click();
  await popup.getByText("Confirm restore").waitFor();
  assert.equal((await send({type:"LIBRARIES"})).length,2);
  await popup.getByText("Confirm restore").click();
  await popup.getByText(/Libraries written: 1/).waitFor();
  await popup.getByText("Preview backup").click();
  await popup.getByText(/Already restored/).waitFor();
  assert.equal((await send({type:"LIBRARIES"})).length,3);
  await popup.getByRole("button",{name:"Settings"}).click();
  await popup.getByLabel("Library name").fill("Offline");
  await popup.getByText("Create library",{exact:true}).click();
  await popup.getByText("Local guest",{exact:true}).waitFor();
  await popup.getByLabel("Library name").fill("Offline reading");
  await popup.getByText("Rename",{exact:true}).click();
  await popup.locator("header option:checked").filter({hasText:"Offline reading"}).waitFor({state:"attached"});
  await popup.getByLabel("X handle").fill("bookworm");
  popup.once("dialog",dialog=>dialog.accept());
  await popup.getByText("Link this library").click();
  await popup.getByText("Linked to @bookworm").waitFor();
  await popup.goto(origin+"/library.html");
  await popup.getByText(/0 distinct post IDs absent/).waitFor();
  await popup.getByText(/Offline reading .*@bookworm/).waitFor();
  await popup.close();
  const cdp = await ctx.newCDPSession(api);
  const versionStatus = (status) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        cdp.off("ServiceWorker.workerVersionUpdated", onVersion);
        reject(Error("Worker did not reach " + status));
      }, 8000);
      function onVersion({ versions }) {
        const v = versions.find(
          (v) => v.scriptURL === worker.url() && v.runningStatus === status,
        );
        if (v) {
          clearTimeout(timer);
          cdp.off("ServiceWorker.workerVersionUpdated", onVersion);
          resolve(v.versionId);
        }
      }
      cdp.on("ServiceWorker.workerVersionUpdated", onVersion);
    });
  const running = versionStatus("running");
  await cdp.send("ServiceWorker.enable");
  const versionId = await running,
    stopped = versionStatus("stopped");
  await cdp.send("ServiceWorker.stopWorker", { versionId });
  await stopped;
  assert.equal((await send({ type: "ACTIVE" })).id, lib.id);
  assert.equal(
    (await send({ type: "GET", postId: legacy[0].postId })).previewPolicy,
    "local-only",
  );
  console.log(
    "PASS extension-origin migration, retained legacy source, two-tab update, refresh, worker stop and restart",
  );
  console.log(
    "Benchmark",
    platform(),
    cpus()[0].model,
    ctx.browser()?.version(),
  );
  for (const [n, k] of [
    [100, 5],
    [1000, 20],
    [5000, 50],
    [20000, 100],
  ]) {
    const result = await api.evaluate(
      async ({ n, k }) => {
        const clock = () => performance.now();
        async function op(q) {
          const r = await chrome.runtime.sendMessage({
            type: "DATABASE",
            account: null,
            operation: q,
          });
          if (!r.ok) throw Error(r.error.message);
          return r.data;
        }
        const start = clock(),
          library = await op({
            type: "CREATE_LIBRARY",
            name: "Isolated benchmark",
          }),
          init = clock() - start,
          libraryId = library.id;
        const cats = [];
        for (let i = 0; i < k; i++)
          cats.push(
            (
              await op({
                type: "CREATE_CATEGORY",
                libraryId,
                name: "Category " + i,
              })
            ).id,
          );
        const db = await new Promise((resolve) => {
          const r = indexedDB.open("XBookmarkManager");
          r.onsuccess = () => resolve(r.result);
        });
        await new Promise((resolve, reject) => {
          const tx = db.transaction("bookmarks", "readwrite");
          tx.oncomplete = resolve;
          tx.onerror = reject;
          for (let i = 1; i <= n; i++) {
            const postId = String(i),
              url = "https://x.com/example/status/" + postId;
            tx.objectStore("bookmarks").add({
              libraryId,
              postId,
              categoryId: cats[i % k],
              originalUrl: url,
              normalizedUrl: url,
              savedAt: null,
              savedOrder: -1,
              createdAt: 1,
              updatedAt: 1,
              discoveredAt: i,
              source: "import",
              previewPolicy: "local-only",
            });
          }
        });
        db.close();
        const result = { n, k, createLibraryMs: init };
        async function measure(key, q) {
          const t = clock(),
            v = await op({ ...q, libraryId });
          result[key] = Math.round((clock() - t) * 10) / 10;
          return v;
        }
        await measure("categories", { type: "CATEGORIES" });
        await measure("get", { type: "GET", postId: "1" });
        await measure("counts", { type: "COUNTS" });
        const p = await measure("firstPage", { type: "PAGE", limit: 25 });
        await measure("nextPage", {
          type: "PAGE",
          limit: 25,
          cursor: p.cursor,
        });
        await measure("categoryPage", {
          type: "PAGE",
          limit: 25,
          categoryId: cats[0],
        });
        await measure("membership32",{type:"ASSIGNMENTS",postIds:Array.from({length:32},(_,i)=>String(i+1))});
        await measure("search",{type:"PAGE",limit:30,search:"@example"});
        await measure("searchMiss",{type:"PAGE",limit:30,search:"nonexistent phrase"});
        await measure("view", { type: "VIEW", categoryId: "__all__" });
        await measure("move", {
          type: "MOVE",
          postId: "1",
          categoryId: cats[0],
        });
        const afterMove = await measure("viewAfterMove", {
          type: "VIEW",
          categoryId: cats[0],
        });
        if (afterMove.counts.byCategory[cats[0]] !== n / k + 1)
          throw Error("Stale count after move");
        await measure("repeatView", { type: "VIEW", categoryId: "__all__" });
        await measure("deleteCategory", {
          type: "DELETE_CATEGORY",
          categoryId: cats[0],
        });
        return result;
      },
      { n, k },
    );
    console.log(JSON.stringify(result));
  }
  await ctx.close();
  ctx = await launch();
  const reopened = await ctx.newPage();
  await reopened.goto(origin + "/manifest.json");
  const result = await reopened.evaluate(async () =>
    chrome.runtime.sendMessage({
      type: "DATABASE",
      account: null,
      operation: { type: "COUNTS" },
    }),
  );
  assert.equal(result.data.byCategory.programming, 1);
  await reopened.goto(origin+"/popup.html");
  await reopened.getByRole("button",{name:"Settings"}).click();
  await reopened.getByText("Linked to @bookworm").waitFor({timeout:5000});
  assert.equal(await reopened.getByLabel("Library name").inputValue(),"Offline reading");
  assert.equal(await reopened.getByRole("combobox",{name:"Appearance"}).inputValue(),"dark");
  assert.equal(await reopened.getByText(/^Guest · /).innerText(),guest);
  console.log("PASS backup download, preview, restore, duplicate check, settings sync, guest and linked selection after browser restart");
} finally {
  await ctx.close();
  await rm(profile, { recursive: true, force: true });
}
