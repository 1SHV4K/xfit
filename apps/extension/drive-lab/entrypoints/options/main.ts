import { browser } from "wxt/browser";
import { GoogleSession, LabError } from "../../auth";
import { DriveLab } from "../../drive";
import { recoveryKey } from "../../crypto";

const session=new GoogleSession(browser.identity);
const drive=new DriveLab(session);
const byId=(id:string)=>document.getElementById(id)!;
const account=byId("account") as HTMLSelectElement;
const runs=byId("runs") as HTMLSelectElement;
const secret=byId("secret") as HTMLInputElement;
const configured=!!browser.runtime.getManifest().oauth2?.client_id;
byId("registration").textContent=browser.runtime.id+(configured?" · OAuth configured":" · Rebuild with WXT_DRIVE_CLIENT_ID to enable OAuth.");
function reset(){
  runs.replaceChildren();
  secret.value="";
  secret.type="password";
  byId("reveal").textContent="Show key";
}
function render(){
  const profile=session.profile;
  byId("profile").textContent=profile ? profile.name+" · "+profile.email : "";
  account.disabled=!!profile;
  (byId("login") as HTMLButtonElement).disabled=!configured || !!profile;
  (byId("consent") as HTMLButtonElement).disabled=!profile || session.enabled;
  (byId("tests") as HTMLFieldSetElement).disabled=!session.enabled;
}
async function list(selected=runs.value){
  const items=await drive.list();
  runs.replaceChildren(...items.map(item=>new Option(item.run,item.run)));
  if(items.some(item=>item.run===selected)) runs.value=selected;
  return items.length+" test files found.";
}
const actions:Record<string,()=>Promise<string>>={
  async login(){
    reset();
    const user=await session.signIn(account.value || undefined);
    if(!Array.from(account.options).some(o=>o.value===user.sub)) account.add(new Option(user.email,user.sub));
    account.value=user.sub;
    return "Verify your account before allowing Drive access.";
  },
  async logout(){
    reset();
    account.value="";
    await session.signOut();
    return "Signed out locally. Google grants remain until revoked.";
  },
  async consent(){
    await session.consent();
    return "Drive app folder authorized.";
  },
  async generate(){
    if(!secret.value || confirm("Replace the current recovery key?")) secret.value=recoveryKey();
    return "Save the key separately before creating a test.";
  },
  async reveal(){
    secret.type=secret.type==="password"?"text":"password";
    byId("reveal").textContent=secret.type==="text"?"Hide key":"Show key";
    return "Keep your recovery key private.";
  },
  async create(){
    const item=await drive.create(secret.value);
    await list(item.run);
    if(await drive.download(item.run,secret.value)!==1) throw Error();
    return "Created, listed and verified revision 1.";
  },
  list:()=>list(),
  read:async()=>"Verified synthetic revision "+await drive.download(runs.value,secret.value)+".",
  async update(){
    await drive.update(runs.value,secret.value);
    return "Updated and verified revision 2.";
  },
  async remove(){
    if(!runs.value || !confirm("Permanently delete this encrypted test run? "+runs.value)) return "Cancelled.";
    await drive.remove(runs.value,secret.value);
    await list();
    return "Deleted test and verified absence.";
  },
};
for(const [id,action] of Object.entries(actions)){
  byId(id).onclick=async()=>{
    const fields=document.querySelectorAll("fieldset");
    fields.forEach(field=>field.disabled=true);
    byId("status").textContent="Working…";
    try { byId("status").textContent=await action(); }
    catch(e){
      byId("status").textContent=e instanceof LabError ? e.message : "Operation failed. Check the key, test file and access.";
    } finally {
      fields.forEach(field=>field.disabled=false);
      if(!session.enabled) reset();
      render();
    }
  };
}
window.addEventListener("pagehide",reset);
render();
