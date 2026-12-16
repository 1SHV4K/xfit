import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import path from "node:path";

const dir = path.resolve("apps/extension/.output/chrome-mv3");
for (const [width,height,scale,zoom,theme] of [
  [800,600,1,1,"dark"], [1440,900,1,1.5,"light"],
  [1366,768,1.25,1.25,"light"], [1920,1080,2,0.8,"auto"],
]) {
  const context = await chromium.launchPersistentContext("",{
    executablePath:chromium.executablePath(),headless:true,ignoreDefaultArgs:["--disable-extensions"],
    args:[`--screen-info={${width}x${height}}`,`--window-size=${width},${height}`,
      `--force-device-scale-factor=${scale}`,`--load-extension=${dir}`,`--disable-extensions-except=${dir}`]
  });
  try {
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    const page = await context.newPage();
    page.setDefaultTimeout(4000);
    await page.goto(worker.url().replace("background.js","manifest.json"));
    if (width===800) {
      const {icons,action} = await worker.evaluate(()=>chrome.runtime.getManifest());
      assert.deepEqual(action.default_icon,icons);
      assert.deepEqual(Object.keys(icons),["16","32","48","128"]);
      for (const [size,file] of Object.entries(icons)) {
        const dimensions=await page.evaluate(async file=>{
          const icon=new Image();
          icon.src=chrome.runtime.getURL(file);
          await icon.decode();
          const canvas=document.createElement("canvas");
          canvas.width=icon.naturalWidth;
          canvas.height=icon.naturalHeight;
          const ctx=canvas.getContext("2d");
          ctx.drawImage(icon,0,0);
          return [canvas.width,canvas.height,ctx.getImageData(0,0,1,1).data[3]];
        },file);
        assert.deepEqual(dimensions,[Number(size),Number(size),0]);
      }
    }
    await page.evaluate(async ({zoom,theme})=>{
      await chrome.tabs.setZoom(zoom);
      const send=async message=>{
        const r=await chrome.runtime.sendMessage(message);
        if (!r.ok) throw Error(r.error.message);
        return r.data;
      };
      await send({type:"SET_PREFERENCES",preferences:{picker:true,appearance:theme}});
      for (let i=0;i<30;i++) {
        await send({type:"DATABASE",account:null,operation:{
          type:"CREATE_CATEGORY",name:i===2?"W".repeat(80):"Research "+i,icon:"📚"
        }});
      }
    },{zoom,theme});
    // Inspect Chrome's actual action view. A regular extension tab does not auto-size.
    await worker.evaluate(()=>chrome.action.openPopup());
    await page.waitForFunction(()=>chrome.extension.getViews({type:"popup"})[0]?.document.querySelector(".row"));
    const check = async (panel) => {
      await page.waitForFunction(panel=>{
        const w=chrome.extension.getViews({type:"popup"})[0];
        return w?.document.querySelector(panel)?.getClientRects().length;
      },panel);
      const metrics = await page.evaluate(async ()=>{
        const w=chrome.extension.getViews({type:"popup"})[0], d=w.document;
        const scroller=d.querySelector(".content");
        const horizontal=[...d.querySelectorAll(".dashboard,header,nav,.row,.content,fieldset,dialog,.manage-row,footer")]
          .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.tagName);
        const vertical=[...d.querySelectorAll("*")].filter(el=>el.scrollHeight>el.clientHeight+1 &&
          ["auto","scroll"].includes(w.getComputedStyle(el).overflowY)).map(el=>el.tagName);
        scroller.scrollTop=scroller.scrollHeight;
        return {width:w.innerWidth,height:w.innerHeight,dpr:w.devicePixelRatio,zoom:await chrome.tabs.getZoom(),
          horizontal,vertical,footer:d.querySelector("footer").getBoundingClientRect().bottom,
          background:w.getComputedStyle(d.documentElement).backgroundColor};
      });
      assert.deepEqual(metrics.horizontal,[]);
      assert.ok(metrics.vertical.length<=1,JSON.stringify(metrics));
      assert.ok(metrics.width>=360 && metrics.width<=400 && metrics.height<=560,JSON.stringify(metrics));
      assert.ok(metrics.footer<=metrics.height+1);
      return metrics;
    };
    const box=await check(".row");
    assert.ok(await page.evaluate(()=>{
      const w=chrome.extension.getViews({type:"popup"})[0];
      const brand=w.document.querySelector(".brand");
      const mark=brand.querySelector('svg[aria-hidden="true"]');
      return mark && w.getComputedStyle(mark.lastElementChild).fill===w.getComputedStyle(brand).color;
    }));
    assert.equal(box.dpr,scale);
    assert.ok(Math.abs(box.zoom-zoom)<0.01);
    if(theme!=="auto") assert.equal(box.background,theme==="dark"?"rgb(15, 17, 23)":"rgb(247, 248, 252)");
    const click=selector=>page.evaluate(selector=>chrome.extension.getViews({type:"popup"})[0].document.querySelector(selector).click(),selector);
    for(const i of [2,3,1]){
      await click("nav button:nth-child("+i+")");
      await check("section:nth-child("+i+")");
    }
    await click(".row button[aria-label]");
    await check("dialog form");
    await click("dialog form button[type=button]:last-child");
    await click(".toolbar button");
    await check("dialog .manage-row");
    console.log("PASS action popup",width,height,scale,zoom,theme,box.width,box.height);
    await page.evaluate(()=>chrome.extension.getViews({type:"popup"})[0].close());
    if (width!==800) continue;
    // The action view is separate from Playwright's pages. Exercise real keystrokes in the same document.
    await page.goto(worker.url().replace("background.js","popup.html"));
    await page.setViewportSize({width:360,height:420});
    await page.locator("header").waitFor();
    const edit=page.getByRole("button",{name:"Edit Research 0",exact:true});
    await edit.focus();
    await page.keyboard.press("Enter");
    const name=page.getByLabel("Category name");
    await name.waitFor();
    await page.keyboard.press("Escape");
    await name.waitFor({state:"hidden"});
    assert.ok(await edit.evaluate(el=>el===document.activeElement));
    await edit.click();
    await name.fill("Travel");
    await page.getByLabel("Color",{exact:true}).selectOption({label:"Blue"});
    await page.getByText("✈",{exact:true}).click();
    await page.getByRole("button",{name:"Save changes"}).click();
    await page.getByRole("button",{name:"Edit Travel"}).waitFor();
    await page.getByText("Manage",{exact:true}).click();
    await page.getByRole("button",{name:"Move Travel down"}).press("Enter");
    const rows=page.locator("dialog .manage-row");
    await rows.nth(1).getByText(/Travel/).waitFor();
    await rows.nth(1).getByText("Delete").click();
    await page.getByRole("button",{name:"Delete category"}).click();
    await page.getByText("Close",{exact:true}).click();
    await page.getByRole("button",{name:"Edit Travel"}).waitFor({state:"detached"});
    await context.route("https://x.com/i/history",r=>r.fulfill({contentType:"text/html",body:"History"}));
    const opened=context.waitForEvent("page",{timeout:5000});
    await page.getByText("Open X Bookmarks").click();
    const history = await opened;
    await history.getByText("History",{exact:true}).waitFor({timeout:5000});
    assert.equal(history.url(),"https://x.com/i/history");
  } finally {await context.close()}
}
