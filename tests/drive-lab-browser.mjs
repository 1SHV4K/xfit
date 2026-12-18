// Run only against a lab build with the placeholder client. No Google network traffic.
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { chromium } from "playwright-core";

const dir=path.resolve("apps/extension/.output/drive-lab");
const manifest=JSON.parse(await readFile(path.join(dir,"manifest.json"),"utf8"));
assert.equal(manifest.oauth2?.client_id,"123456789-test.apps.googleusercontent.com");
assert.deepEqual(manifest.permissions,["identity"]);
assert.ok(!manifest.content_scripts && !manifest.externally_connectable);
const id=createHash("sha256").update(dir).digest("hex").slice(0,32)
  .replace(/./g,s=>String.fromCharCode(97+parseInt(s,16)));
const root=await mkdtemp(path.join(tmpdir(),"drive-lab-"));
const files=new Map();
const contexts=new Set();
async function open(profile){
  const ctx=await chromium.launchPersistentContext(path.join(root,profile),{
    headless:true,executablePath:chromium.executablePath(),ignoreDefaultArgs:["--disable-extensions"],
    args:[`--load-extension=${dir}`,`--disable-extensions-except=${dir}`,"--disable-sync"],
  });
  contexts.add(ctx);
  const page=await ctx.newPage();
  page.setDefaultTimeout(4500);
  await ctx.route("https://**",route=>route.abort());
  await page.addInitScript(()=>{
    if(!location.href.startsWith("chrome-extension://"))return;
    window.person="one";
    window.fetch=async (url,init)=>{
      if(window.person==="offline") throw Error();
      const {status=200,json,body}=await window.fakeDrive(url,init.method,init.body,init.headers.get("Authorization"));
      return new Response(json ? JSON.stringify(json) : (body ?? null),{status});
    };
    const identity=(globalThis.browser?.runtime?.id ? globalThis.browser : chrome).identity;
    identity.getAuthToken=async options=>{
      if(window.person==="cancel") throw Error();
      return {token:window.person,grantedScopes:options.scopes};
    };
    identity.clearAllCachedAuthTokens=async()=>{};
  });
  await page.exposeFunction("fakeDrive",(address,method,content,bearer)=>{
    const url=new URL(address);
    assert.equal(url.origin,url.pathname==="/v1/userinfo" ? "https://openidconnect.googleapis.com" : "https://www.googleapis.com");
    const subject=bearer.slice(7);
    assert.ok(["one","two"].includes(subject));
    const file=files.get(subject);
    if(url.pathname==="/v1/userinfo")
      return ({json:{sub:subject,email:subject+"@example.invalid",email_verified:true}});
    if(method==="POST"){
      assert.equal(url.searchParams.get("uploadType"),"multipart");
      const parts=content.split("\r\n");
      const meta={...JSON.parse(parts[3]),id:"demo",size:String(parts[7].length)};
      assert.deepEqual(meta.parents,["appDataFolder"]);
      files.set(subject,{meta,body:parts[7]});
      return ({json:meta});
    }
    if(url.searchParams.get("spaces")==="appDataFolder")
      return ({json:{files:file?[file.meta]:[]}});
    if(!file || !url.pathname.endsWith("/demo"))return ({status:404});
    if(method==="PATCH"){
      file.body=content;
      return ({json:{}});
    }
    if(method==="DELETE"){
      files.delete(subject);
      return ({status:204});
    }
    return ({body:file.body});
  });
  await page.goto("chrome-extension://"+id+"/options.html");
  await page.locator("#login:enabled").waitFor();
  return page;
}
async function act(page,action,expected){
  await page.locator("#"+action).click();
  await page.locator("#status").filter({hasText:expected}).waitFor();
}
async function connect(page){
  await act(page,"login","Verify your account");
  assert.ok(await page.locator("#create").isDisabled());
  await act(page,"consent","authorized");
}
try {
  const a=await open("a");
  await a.evaluate(()=>window.person="cancel");
  await act(a,"login","cancelled");
  await a.evaluate(()=>window.person="offline");
  await act(a,"login","Network unavailable");
  await a.evaluate(()=>window.person="one");
  await connect(a);
  await act(a,"generate","Save the key");
  const key=await a.locator("#secret").inputValue();
  await act(a,"create","verified revision 1");
  assert.ok(!files.get("one").body.includes(key));
  const b=await open("b");
  await connect(b);
  await act(b,"list","1 test files");
  await act(b,"generate","Save the key");
  b.once("dialog",d=>d.accept());
  await act(b,"remove","Operation failed");
  assert.equal(files.size,1);
  await b.locator("#secret").fill(key);
  await act(b,"read","revision 1");
  await act(b,"update","revision 2");
  assert.ok(!files.get("one").body.includes(key));
  await act(b,"logout","Signed out");
  assert.equal(await b.locator("#secret").inputValue(),"");
  await b.evaluate(()=>window.person="two");
  await connect(b);
  await act(b,"list","0 test files");
  await a.context().close();
  const restarted=await open("a");
  assert.equal(await restarted.locator("#secret").inputValue(),"");
  assert.equal(await restarted.locator("#status").innerText(),"Signed out");
  await connect(restarted);
  await act(restarted,"list","1 test files");
  await restarted.locator("#secret").fill(key);
  await act(restarted,"read","revision 2");
  restarted.once("dialog",d=>d.accept());
  await act(restarted,"remove","verified absence");
  assert.equal(files.size,0);
  console.log("PASS isolated lab",id,"two profiles, restart, cancellation, synthetic encrypted CRUD and account isolation (mock Identity and Drive)");
}finally{
  for(const ctx of contexts) await ctx.close();
  await rm(root,{recursive:true,force:true});
}
