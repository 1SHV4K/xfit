import { DriveLab } from "../apps/extension/drive-lab/drive";
import { it, expect, vi } from "vitest";
import { GoogleSession, appData, scopes } from "../apps/extension/drive-lab/auth";
import { recoveryKey, restore, seal } from "../apps/extension/drive-lab/crypto";

it("authenticates ciphertext, version, Google subject and run with a separate recovery key", async()=>{
  const key=recoveryKey();
  const file=await seal(key,"alice","test",1);
  expect(file).not.toContain(key);
  expect(file).not.toContain("Demo");
  expect(await seal(key,"alice","test",1)).not.toBe(file);
  expect(await restore(key,"alice","test",file)).toBe(1);
  const tampered=JSON.parse(file);
  tampered.body=(tampered.body[0]==="A"?"B":"A")+tampered.body.slice(1);
  await expect(restore(key,"alice","test",JSON.stringify(tampered))).rejects.toThrow();
  await expect(restore(key,"alice","test",file.replace('"v":1','"v":2'))).rejects.toThrow();
  await expect(restore(recoveryKey(),"alice","test",file)).rejects.toThrow();
  await expect(restore(key,"bob","test",file)).rejects.toThrow();
  await expect(restore(key,"alice","other",file)).rejects.toThrow();
});

function mockGoogle(){
  const identity={
    getAuthToken:vi.fn(async (options:{scopes?:string[]})=>({token:crypto.randomUUID(),grantedScopes:options.scopes})),
    removeCachedAuthToken:vi.fn(async()=>{}),
    clearAllCachedAuthTokens:vi.fn(async()=>{}),
  };
  const transport=vi.fn<typeof fetch>(async()=>Response.json({sub:"alice",email:"alice@example.invalid",email_verified:true}));
  return {identity,transport,session:new GoogleSession(identity,transport)};
}
it("separates consent, refuses a partial grant, blocks a different subject and clears local login",async()=>{
  const {identity,transport,session}=mockGoogle();
  await session.signIn();
  expect(identity.getAuthToken).toHaveBeenCalledWith(expect.objectContaining({scopes,interactive:true}));
  await expect(session.drive("/drive/v3/files")).rejects.toThrow();
  identity.getAuthToken.mockResolvedValueOnce({token:crypto.randomUUID(),grantedScopes:scopes});
  await expect(session.consent()).rejects.toThrow();
  expect(session.enabled).toBe(false);
  await session.consent();
  expect(identity.getAuthToken).toHaveBeenLastCalledWith(expect.objectContaining({
    scopes:[...scopes,appData],interactive:true,account:{id:"alice"},
  }));
  transport.mockResolvedValueOnce(Response.json({sub:"bob",email:"bob@example.invalid",email_verified:true}));
  await expect(session.drive("/drive/v3/files")).rejects.toThrow(/mismatch/);
  expect(transport.mock.calls.every(([url])=>String(url).endsWith("/userinfo"))).toBe(true);
  await session.signOut();
  expect(identity.clearAllCachedAuthTokens).toHaveBeenCalledOnce();
  expect(session.profile).toBeUndefined();
});
it("handles cancellation, offline, expired tokens and revocation without interactive retries",async()=>{
  const {identity,transport,session}=mockGoogle();
  identity.getAuthToken.mockRejectedValueOnce(Error("cancelled"));
  await expect(session.signIn()).rejects.toThrow(/cancelled/);
  expect(session.profile).toBeUndefined();
  transport.mockRejectedValueOnce(Error("offline"));
  await expect(session.signIn()).rejects.toThrow(/Google profile lookup failed/);
  await session.signIn();
  await session.consent();
  transport.mockResolvedValueOnce(new Response(null,{status:401}));
  await session.drive("/drive/v3/files");
  expect(identity.removeCachedAuthToken).toHaveBeenCalledOnce();
  expect(identity.getAuthToken).toHaveBeenLastCalledWith(expect.objectContaining({interactive:false}));
  transport.mockResolvedValueOnce(new Response(null,{status:401})).mockResolvedValueOnce(new Response(null,{status:401}));
  await expect(session.drive("/drive/v3/files")).rejects.toThrow(/revoked/);
  expect(session.enabled).toBe(false);
  expect(session.profile).toBeUndefined();
});

it("rejects stale sign-in and consent results after sign-out",async()=>{
  const {session}=mockGoogle();
  const login=session.signIn();
  await session.signOut();
  await expect(login).rejects.toThrow(/session changed/);
  expect(session.profile).toBeUndefined();
  await session.signIn();
  const consent=session.consent();
  await session.signOut();
  await expect(consent).rejects.toThrow(/session changed/);
  expect(session.enabled).toBe(false);
});

it("keeps synthetic Drive writes scoped and requires authenticated recovery before deletion",async()=>{
  const {identity}=mockGoogle();
  const key=recoveryKey();
  let file: {meta:Record<string,unknown>; body:string}|undefined;
  const writes:string[]=[];
  // Preserve the browser fetch receiver check which caught the live sign-in failure.
  vi.stubGlobal("fetch",async function(this:unknown,address:string,init:RequestInit){
    if(this!==globalThis) throw Error("Illegal invocation");
    const url=new URL(address);
    if(url.href==="https://openidconnect.googleapis.com/v1/userinfo")
      return Response.json({sub:"alice",email:"alice@example.invalid",email_verified:true});
    if(url.origin!=="https://www.googleapis.com") throw Error();
    if(init.method) writes.push(init.method);
    if(init.method==="POST"){
      const parts=String(init.body).split("\r\n");
      const body=parts[7]!;
      const meta={...JSON.parse(parts[3]!),id:"fixture",size:String(body.length)};
      file={body,meta};
      return Response.json(meta);
    }
    if(url.searchParams.get("spaces")==="appDataFolder")
      return Response.json({files:file?[file.meta]:[]});
    if(!file || !url.pathname.endsWith("/fixture")) return new Response(null,{status:404});
    if(init.method==="PATCH"){
      file.body=String(init.body);
      return Response.json({});
    }
    if(init.method==="DELETE"){
      file=undefined;
      return new Response(null,{status:204});
    }
    return new Response(file.body);
  });
  try {
    async function connect(){
      const session=new GoogleSession(identity);
      await session.signIn();
      await session.consent();
      return new DriveLab(session);
    }
    const first=await connect();
    const {run}=await first.create(key);
    expect(file?.meta.parents).toEqual(["appDataFolder"]);
    expect(JSON.stringify(file)).not.toContain(key);
    const second=await connect();
    await expect(second.remove(run,recoveryKey())).rejects.toThrow();
    expect(writes).toEqual(["POST"]);
    expect(await second.download(run,key)).toBe(1);
    await second.update(run,key);
    expect(await first.download(run,key)).toBe(2);
    await first.remove(run,key);
    expect(writes).toEqual(["POST","PATCH","DELETE"]);
    expect(file).toBeUndefined();
  } finally {vi.unstubAllGlobals();}
});
