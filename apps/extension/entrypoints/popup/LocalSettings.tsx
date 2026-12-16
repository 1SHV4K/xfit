import { useState, useEffect } from "react";
import { browser } from "wxt/browser";
import type { Library, LocalCommand, Preferences } from "@xbm/shared";
import type { restoreBackup } from "../../src/services/backup";

export type LocalInfo = {guest:string, accounts:Record<string,string>, preferences:Preferences};
export async function local<T = void>(command:LocalCommand):Promise<T> {
  const reply = await browser.runtime.sendMessage(command);
  if (!reply?.ok) throw Error(reply?.error?.message ?? "Local storage unavailable.");
  return reply.data;
}

export function Settings({library,info,save}:{
  library:Library, info:LocalInfo, save:(name:string,create:boolean)=>Promise<void>
}) {
  const [name,rename] = useState(library.name);
  const [handle,account] = useState(library.xUsername ?? "");
  const [message,status] = useState("");
  const [busy,working] = useState(false);
  const [{picker,appearance},setPreferences] = useState(info.preferences);
  useEffect(()=>setPreferences(info.preferences),[info.preferences.picker,info.preferences.appearance]);
  useEffect(()=>rename(library.name),[library.name]);
  function update(preferences:Preferences) {
    setPreferences(preferences);
    void commit(async ()=>{
      try { await local({type:"SET_PREFERENCES",preferences}); }
      catch (error) { setPreferences(info.preferences); throw error; }
    });
  }
  async function commit(task:()=>Promise<void>) {
    working(true);
    status("");
    try { await task(); status("Saved locally."); }
    catch (e) { status((e as Error).message); }
    finally { working(false); }
  }
  return <fieldset disabled={busy}>
    <legend>Guest · {info.guest}</legend>
    <p>This device only. Linking uses an X handle to select a library. It does not sign you in.</p>
    <label>Library name<input value={name} maxLength={80} onChange={e=>rename(e.target.value)}/></label>
    <div className="manage-row">
      <button disabled={!name.trim() || name.trim()===library.name}
        onClick={()=>void commit(()=>save(name.trim(),false))}>Rename</button>
      <button disabled={!name.trim()} onClick={()=>void commit(()=>save(name.trim(),true))}>Create library</button>
    </div>
    {info.accounts[library.id] ? <p>Linked to @{info.accounts[library.id]}</p> : <>
      <label>X handle<input placeholder="username" value={handle} maxLength={16}
        onChange={e=>account(e.target.value.replace(/^@/,""))}/></label>
      <button disabled={!/^[a-z0-9_]{1,15}$/i.test(handle)} onClick={()=>{
        if (confirm("Show all records in “"+library.name+"” to @"+handle+" in X History? Existing links cannot be replaced."))
          void commit(()=>local({type:"LINK_LIBRARY",libraryId:library.id,account:handle,confirm:true}));
      }}>Link this library</button>
    </>}
    <h3>Extension preferences</h3>
    <label><input type="checkbox" checked={picker} onChange={e=>{
      const preferences={picker:e.target.checked,appearance};
      update(preferences);
    }}/> Automatic category picker</label>
    <label>Appearance<select value={appearance} onChange={e=>{
      const preferences={picker, appearance:e.target.value as Preferences["appearance"]};
      update(preferences);
    }}><option value="auto">Follow X and system</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
    <div role="status">{message}</div>
  </fieldset>;
}

type Preview = Awaited<ReturnType<typeof restoreBackup>>;
export function BackupPanel({libraries,library,accounts}:{
  libraries:Library[], library:Library, accounts:LocalInfo["accounts"]
}) {
  const [ids,select] = useState([library.id]);
  const [merge,setMerge] = useState(false);
  const [prefs,setPrefs] = useState(false);
  const [file,choose] = useState<File>();
  const [review,preview] = useState<{json:string, result:Preview}>();
  const [message,status] = useState("");
  const [busy,working] = useState(false);
  const label = (l:Library) => l.name+" · "+(accounts[l.id] ? "@"+accounts[l.id] : l.id.slice(0,8));
  async function run(task:()=>Promise<string>) {
    working(true);
    status("");
    try { status(await task()); }
    catch (e) { preview(undefined); status((e as Error).message); }
    finally { working(false); }
  }
  async function download() {
    const json = await local<string>({type:"EXPORT", ids});
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([json],{type:"application/json"}));
    link.download = "bookmarks-"+new Date().toISOString().slice(0,10)+".json";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    return "Download requested.";
  }
  async function restore() {
    if (!file || file.size > 16000000) throw Error("Choose a JSON backup up to 16 MB.");
    const json = review?.json ?? await file.text();
    const result = await local<Preview>({type:"RESTORE",json,target:merge?library.id:null,
      preferences:prefs,confirmation:review?.result.token});
    if (!review) {
      preview({json,result});
      return "Preview only. Review before confirming.";
    }
    preview(undefined);
    return "Restore finished. Libraries written: "+result.changed.length+".";
  }
  return <fieldset disabled={busy}>
    <legend>Export JSON</legend>
    <p>Unencrypted. Includes account labels, categories, post links, assignments, appearance and picker settings. Keep this file private. No login data, posts, media or rich consent.</p>
    <label><input type="checkbox" checked={ids.length===libraries.length}
      onChange={e=>select(e.target.checked ? libraries.map(l=>l.id) : [])}/> All libraries</label>
    {libraries.map(l=><label key={l.id}><input type="checkbox" checked={ids.includes(l.id)}
      onChange={e=>select(e.target.checked ? [...ids,l.id] : ids.filter(id=>id!==l.id))}/> {label(l)}</label>)}
    <button disabled={!ids.length} onClick={()=>void run(download)}>Download JSON</button>
    <h3>Restore a backup</h3>
    <input aria-label="Backup file" type="file" accept=".json,application/json" onChange={e=>{
      choose(e.target.files?.[0]);preview(undefined);status("");
    }}/>
    <label>Restore mode<select value={merge?"merge":"separate"} onChange={e=>{
      setMerge(e.target.value==="merge");preview(undefined);status("");
    }}><option value="separate">Separate unlinked libraries</option>
      <option value="merge">Merge into {label(library)}</option></select></label>
    <label><input type="checkbox" checked={prefs} onChange={e=>{
      setPrefs(e.target.checked);preview(undefined);status("");
    }}/> Replace picker and appearance settings</label>
    {review && <div className="review">
      {review.result.summaries.map((s,i)=><p key={i}><strong>{s.name} {s.account && "@"+s.account}</strong><br/>
        {s.categories} categories · {s.posts} posts<br/>
        {s.skipped ? "Already restored. Skipping this library." :
          s.reused+" matching categories · "+s.duplicates+" duplicate posts · "+s.conflicts+" assignment conflicts"}
      </p>)}
      <p>{merge ? "Keep existing categories and assignments in "+label(library)+". Existing rich consent applies to public additions." :
        "No accounts will be linked. Rich posts stay off."}</p>
      {prefs && <p>Picker {review.result.preferences.picker?"on":"off"} · {review.result.preferences.appearance} appearance</p>}
    </div>}
    <button className="primary" disabled={!file} onClick={()=>void run(restore)}>
      {review ? (merge?"Confirm merge":"Confirm restore") : "Preview backup"}</button>
    {review && <button onClick={()=>{preview(undefined);status("");}}>Cancel</button>}
    <p role="status">{busy ? "Working…" : message}</p>
  </fieldset>;
}
