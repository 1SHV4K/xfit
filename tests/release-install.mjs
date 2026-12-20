import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const [dir, id, version] = process.argv.slice(2);
const root = path.dirname(dir);
const manifest = path.join(dir, "manifest.json");
const original = await readFile(manifest);
const url = "chrome-extension://" + id + "/popup.html";

async function launch(profile, expected, task) {
  const browser = await chromium.launchPersistentContext(path.join(root, profile), {
    executablePath: process.env.CHROMIUM_PATH || chromium.executablePath(),
    headless: true,
    ignoreDefaultArgs: ["--disable-extensions"],
    args: ["--load-extension=" + dir, "--disable-extensions-except=" + dir],
  });
  try {
    const popup = await browser.newPage();
    await popup.goto(url);
    assert.deepEqual(await popup.evaluate(() =>
      [chrome.runtime.id, chrome.runtime.getManifest().version]), [id, expected]);
    await popup.getByText("Local guest", {exact:true}).waitFor({timeout:8000});
    return await task(popup);
  } finally {
    await browser.close();
  }
}

async function query(page, operation) {
  const reply = await page.evaluate(operation => chrome.runtime.sendMessage({
    type:"DATABASE", account:null, operation,
  }), operation);
  assert.equal(reply.ok, true);
  return reply.data;
}

// Use a separate profile for a clean install of the exact packaged bytes.
await launch("clean", version, async page => {
  const view = await query(page, {type:"VIEW", categoryId:"__all__"});
  assert.equal(view.categories.length, 0);
  assert.equal(view.counts.total, 0);
});

// Simulate a previous version in the disposable install, never the real output.
const previous = version.split(".").map(Number);
const index = previous.findLastIndex(n => n > 0);
previous[index]--;
const lower = previous.join(".");
let category;
try {
  await writeFile(manifest, JSON.stringify({...JSON.parse(original), version:lower}));
  category = await launch("upgrade", lower, async page => {
    const row = await query(page, {type:"CREATE_CATEGORY", name:"Upgrade fixture"});
    await query(page, {type:"SAVE", url:"https://x.com/example/status/123",
      categoryId:row.id, localOnly:true});
    return row;
  });
} finally {
  await writeFile(manifest, original);
}
await launch("upgrade", version, async page => {
  const post = await query(page, {type:"GET", postId:"123"});
  assert.equal(post.categoryId, category.id);
  assert.equal(post.libraryId, category.libraryId);
  await page.getByRole("button", {name:/Upgrade fixture 1/}).waitFor({timeout:5000});
});
console.log("PASS Chromium clean install, stable ID and same-directory upgrade",lower,"→",version);
