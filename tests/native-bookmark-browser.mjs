import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "playwright-core";
const directory = path.resolve("apps/extension/.output/chrome-mv3");
const context = await chromium.launchPersistentContext("", {
  executablePath: chromium.executablePath(),
  headless: true,
  ignoreDefaultArgs: ["--disable-extensions"],
  args: [
    `--load-extension=${directory}`,
    `--disable-extensions-except=${directory}`,
  ],
});
try {
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  const bootstrap = await context.newPage();
  await bootstrap.goto(
    worker.url().replace(/background\.js$/, "manifest.json"),
  );
  const db = operation => bootstrap.evaluate(async operation => {
    const result = await chrome.runtime.sendMessage({type:"DATABASE", account:"tester", operation, confirm:true});
    if (!result.ok) throw Error(result.error.message);
    return result.data;
  },operation);
  await db({type:"ACTIVE"});
  const cat = await db({type:"CREATE_CATEGORY",name:"Reading",icon:"📚"});
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  await page.route("https://x.com/**",r=>r.fulfill({contentType:"text/html",body:`
    <nav><a aria-label="Profile" href="/tester">Profile</a></nav>
    <div role="article"><article><a id="outer-time" href="/author/status/123">1h</a>
    <blockquote><a id="quote-time" href="/other/status/456">quote</a></blockquote>
    <button aria-label="Bookmark" aria-pressed="false">Save</button></article></div>
    <script>
    const button=document.querySelector("button");
    button.onclick=()=>{
      if(button.dataset.menu) return;
      const next=button.ariaPressed!=="true";
      button.ariaPressed=String(next);
      button.ariaLabel=next?"Remove bookmark":"Bookmark";
    };
    </script>`}));
  await page.goto("https://x.com/home");
  const control=page.locator("article button"), picker=page.getByRole("dialog",{name:"Save to category"});
  const toast=async text=>page.evaluate(text=>{
    const el=document.createElement("div");
    el.setAttribute("data-content","");
    const action = text.startsWith("Added") ? "<button>Add to Folder</button>" : "";
    el.innerHTML="<div data-title><div><span>"+text+"</span></div>"+action+"</div>";
    document.body.append(el);
  },text);
  const added=()=>toast("Added to your Bookmarks"), removed=()=>toast("Removed from your Bookmarks");
  const get=()=>db({type:"GET",postId:"123"});
  await control.evaluate(b=>b.dataset.menu="true");
  await control.click();
  await toast("Add to Bookmarks");
  assert.equal(await picker.count(),0);
  await control.evaluate(b=>delete b.dataset.menu);
  await control.click();
  await toast("Could not save");
  await control.evaluate(b=>{b.ariaPressed="false"; b.ariaLabel="Bookmark"});
  assert.equal(await get(),null);
  await control.click();
  assert.equal(await picker.count(),0);
  await added();
  await page.getByText("Confirm local library").click();
  await picker.waitFor();
  assert.equal(await picker.count(),1);
  const bounds = await picker.boundingBox(), buttonBounds = await control.boundingBox();
  assert.ok(bounds.width > 0 && bounds.height > 0 && bounds.y >= buttonBounds.y + buttonBounds.height);
  assert.ok(bounds.y + bounds.height <= page.viewportSize().height);
  await picker.getByRole("searchbox").fill("read");
  await picker.getByRole("searchbox").press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.getByText(/Saved in Reading/).waitFor();
  assert.equal((await get()).categoryId,cat.id);
  assert.equal(await db({type:"GET",postId:"456"}),null);
  const popup = await context.newPage();
  await popup.goto(worker.url().replace(/background\.js$/, "popup.html"));
  await popup.getByRole("button",{name:/Reading 1/}).waitFor({timeout:4000});
  await page.bringToFront();
  await page.getByText("Change").click();
  assert.equal(await picker.getByRole("button",{name:"Reading"}).getAttribute("aria-pressed"),"true");
  await picker.getByText("+ Create new category").click();
  await picker.getByLabel("Category name").fill("Work");
  await picker.getByText("Create & assign").click();
  await page.getByText("Saved in Work").waitFor();
  await popup.getByRole("button",{name:/Work 1/}).waitFor({timeout:4000});
  assert.equal((await db({type:"COUNTS"})).total,1);
  await control.click();
  await removed();
  await bootstrap.waitForFunction(async()=>!(await chrome.runtime.sendMessage({type:"DATABASE",account:"tester",operation:{type:"GET",postId:"123"}})).data);
  assert.equal((await db({type:"CATEGORIES"})).length,2);
  await control.click();
  await added();
  await picker.getByText("Skip").click();
  assert.equal(await control.getAttribute("aria-pressed"),"true");
  assert.equal(await get(),null);
  await db({type:"SAVE",url:"https://x.com/author/status/123",categoryId:cat.id});
  await control.click();
  await removed();
  await control.click();
  await added();
  await picker.waitFor();
  await page.keyboard.press("Escape");
  await picker.waitFor({state:"detached"});
  assert.equal((await get()).categoryId,cat.id);
  for (const path of ["/search?q=test","/author","/author/status/123","/i/history"]) {
    await page.goto("https://x.com"+path);
    if(path.includes("status")) await page.locator("#outer-time").evaluate(a=>{
      a.removeAttribute("id"); a.setAttribute("aria-current","page");
      document.querySelector("button").ariaLabel="19 Bookmarks. Bookmark";
    });
    await control.click();
    if (path === "/author") {
      await page.locator("article").evaluate(el => el.replaceWith(el.cloneNode(true)));
      assert.equal(await picker.count(),0);
    }
    if (path.includes("status")) {
      await control.evaluate(b => b.ariaLabel="20 Bookmarks. Bookmarked");
    }
    await added();
    await picker.waitFor();
    if(path.startsWith("/search")) await page.locator("nav a").evaluate(a=>a.href="/other");
    else if(path==="/author") await page.locator("#outer-time").evaluate(a=>a.href="/author/status/555");
    else if(path.includes("status")) await page.evaluate(()=>history.pushState({},"","/home"));
    else await page.mouse.click(900,400);
    await picker.waitFor({state:"detached"});
  }
  await page.goto("https://x.com/home");
  await control.click(); await control.click(); await added(); await removed();
  assert.equal(await picker.count(),0);
  assert.equal((await get()).categoryId,cat.id);
  await popup.getByRole("button",{name:"Settings"}).click();
  await popup.getByLabel("Automatic category picker").uncheck();
  await popup.getByRole("combobox",{name:"Appearance"}).selectOption("dark");
  await popup.waitForSelector('[data-theme="dark"]');
  await control.click(); await added();
  await page.waitForTimeout(300);
  assert.equal(await picker.count(),0);
  await control.click(); await removed();
  await popup.getByLabel("Automatic category picker").check();
  await popup.getByRole("checkbox",{name:"Automatic category picker",checked:true}).waitFor();
  await control.click(); await added();
  await picker.waitFor();
  assert.equal(await page.locator("x-bookmark-picker").getAttribute("data-appearance"),"dark");
  console.log("PASS native signals, menu, rollback, save, change, create, unsave, skip, account and route changes, row recycling, rapid clicks and manual preservation");
} finally {await context.close()}
