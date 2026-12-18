import type { browser } from "wxt/browser";

export const scopes = ["openid","https://www.googleapis.com/auth/userinfo.email","https://www.googleapis.com/auth/userinfo.profile"];
export const appData = "https://www.googleapis.com/auth/drive.appdata";
type Identity = Pick<typeof browser.identity,"getAuthToken"|"removeCachedAuthToken"|"clearAllCachedAuthTokens">;
export type Profile = {sub:string;email:string;name:string};
export class LabError extends Error {}

export class GoogleSession {
  private current?: Readonly<Profile>;
  private allowed=false;
  private generation=0;
  get profile() { return this.current; }
  get enabled() { return this.allowed; }
  constructor(private identity:Identity, private transport:typeof fetch=globalThis.fetch.bind(globalThis)) {}

  private checkSession(generation:number) {
    if(generation!==this.generation) throw new LabError("Google session changed.");
  }

  async signOut() {
    ++this.generation;
    this.current=undefined;
    this.allowed=false;
    await this.identity.clearAllCachedAuthTokens();
  }

  async signIn(accountId?:string) {
    const generation=++this.generation;
    this.current=undefined;
    this.allowed=false;
    const profile=await this.authorize(false,true,accountId,async (_,profile)=>profile);
    this.checkSession(generation);
    this.current=Object.freeze(profile);
    return this.profile;
  }

  async consent() {
    if(!this.profile) throw new LabError("Sign in first.");
    this.allowed=false;
    const generation=this.generation;
    await this.authorize(true,true,this.profile.sub,async ()=>undefined);
    this.checkSession(generation);
    this.allowed=true;
  }

  async drive(path:string,init?:RequestInit) {
    if(!this.enabled || !this.profile) throw new LabError("Connect the test folder first.");
    if(!/^\/(upload\/)?drive\/v3\/files(?:\/[\w-]{1,256})?(?:\?[^#]*)?$/.test(path)) throw Error();
    return this.authorize(true,false,this.profile.sub,async request=>request(path,init));
  }

  private async authorize<T>(drive:boolean,interactive:boolean,expected:string|undefined,
    use:(request:(path:string,init?:RequestInit)=>Promise<Response>,profile:Profile)=>Promise<T>):Promise<T> {
    const generation=this.generation;
    const requested=drive?[...scopes,appData]:[...scopes];
    for(let attempt=0;attempt<2;attempt++){
      this.checkSession(generation);
      const grant=await this.identity.getAuthToken({
        interactive:interactive && attempt===0, scopes:requested,enableGranularPermissions:true,
        ...(expected && {account:{id:expected}}),
      }).catch(()=>undefined);
      this.checkSession(generation);
      if(!grant?.token || (drive && !grant.grantedScopes?.includes(appData))) {
        this.allowed=false;
        if(!interactive || attempt>0) this.current=undefined;
        throw new LabError("Access unavailable or cancelled. Check Chrome sign-in, client registration and consent.");
      }
      const token=grant.token;
      const unauthorized=Symbol();
      const request=async(path:string,init?:RequestInit)=>{
        this.checkSession(generation);
        const headers=new Headers(init?.headers);
        headers.set("Authorization","Bearer "+token);
        const endpoint=path==="/v1/userinfo" ? "https://openidconnect.googleapis.com" : "https://www.googleapis.com";
        const response=await this.transport(endpoint+path,{
          ...init,headers,credentials:"omit",redirect:"error",cache:"no-store",
          referrerPolicy:"no-referrer",signal:AbortSignal.timeout(15000),
        }).catch((error:unknown)=>{
          const stage=path==="/v1/userinfo" ? "Google profile lookup" : "Drive request";
          const reason=error instanceof DOMException && error.name==="TimeoutError" ? "timed out" : "failed before a response";
          throw new LabError(stage+" "+reason+". Check connectivity and extension site access.");
        });
        this.checkSession(generation);
        if(response.status===401) throw unauthorized;
        if(response.status===403) this.allowed=false;
        if(!response.ok) throw new LabError("Google returned HTTP "+response.status+". Check grants and quota.");
        return response;
      };
      try {
        const user=await (await request("/v1/userinfo")).json();
        this.checkSession(generation);
        if(typeof user.sub!=="string" || !user.sub || typeof user.email!=="string" ||
           user.email_verified!==true || (expected && expected!==user.sub)) {
          this.allowed=false;
          throw new LabError("Account mismatch or unverified identity. Sign out and choose again.");
        }
        return await use(request,{sub:user.sub,email:user.email,name:typeof user.name==="string"?user.name:""});
      } catch(error) {
        if(error!==unauthorized) throw error;
        await this.identity.removeCachedAuthToken({token});
      }
    }
    this.checkSession(generation);
    this.allowed=false;
    this.current=undefined;
    throw new LabError("Authorization expired or revoked. Sign in again.");
  }
}
