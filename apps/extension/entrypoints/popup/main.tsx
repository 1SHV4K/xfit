import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import type { Library, Operation, OperationResults, View } from "@xbm/shared";
import { ALL_BOOKMARKS_VIEW, UNCATEGORIZED_ID } from "@xbm/shared/constants";
import { LibraryCategories } from "../../src/components/LibraryCategories";
import { CategoryManagement } from "../../src/components/categories/CategoryManagement";
import { CategoryDot } from "../../src/components/categories/PostCategoryControl";
import "./style.css";

async function query<O extends Operation>(operation: O): Promise<OperationResults[O["type"]]> {
  const result = await browser.runtime.sendMessage({type:"DATABASE", account:null, operation});
  if (!result?.ok) throw Error(result?.error?.message ?? "Library unavailable");
  return result.data;
}

function Popup() {
  const [data, setData] = useState<{libraries: Library[], accounts: Record<string,string>, view:View, prefs:Record<string,unknown>}>();
  const [mode, manage] = useState<"manage"|"create">();
  const [error, fail] = useState("");
  const [revision, reload] = useState(0);
  useEffect(() => {
    let live = true;
    const refresh = () => reload(n => n+1);
    browser.storage.local.onChanged.addListener(refresh);
    (async () => {
      const libraries = await query({type:"LIBRARIES"});
      const accounts = await browser.runtime.sendMessage({type:"LOCAL_ACCOUNTS"});
      if (!accounts) throw Error("Could not read linked accounts.");
      const {popupLibrary} = await browser.storage.local.get("popupLibrary");
      const libraryId = libraries.find(l => l.id === popupLibrary)?.id;
      const view = await query({type:"VIEW", libraryId, categoryId: ALL_BOOKMARKS_VIEW});
      const prefs = await browser.storage.local.get([UNCATEGORIZED_ID, ...view.categories.map(c => c.id)]
        .map(id => "rich." + view.libraryId + "." + id));
      if (live) setData({libraries, accounts, view, prefs});
    })().catch(e => { if (live) fail(String(e)); });
    return () => { live = false; browser.storage.local.onChanged.removeListener(refresh); };
  }, [revision]);
  const alert = error && <p role="alert">{error} <button onClick={() => {fail(""); reload(n=>n+1)}}>Retry</button></p>;
  if (!data) return alert || <p role="status">Opening library…</p>;
  const {libraries, accounts, view, prefs} = data;
  const {libraryId, categories, counts} = view;
  const items = [...categories, {id:UNCATEGORIZED_ID, name:"Uncategorized", icon:"", color:""}];
  const overview = () => void browser.tabs.create({url:browser.runtime.getURL("/library.html")+"#"+encodeURIComponent(libraryId)});
  async function open(category: string|null) {
    const ok = await browser.runtime.sendMessage({type:"OPEN_CATEGORY", libraryId, category}).catch(() => false);
    if (!ok) fail("Could not open X History.");
  }
  return <LibraryCategories.Provider value={view}>
    <header><small>● &nbsp; LOCAL LIBRARY</small><b>{accounts[libraryId] ? "@"+accounts[libraryId] : "Local guest"}</b>
      <select aria-label="Active library" value={libraryId} onChange={e => {
        manage(undefined);
        browser.storage.local.set({popupLibrary:e.target.value}).catch(() => fail("Could not select library."));
      }}>{libraries.map((l,i) => <option key={l.id} value={l.id}>{l.name} · {accounts[l.id] ? "@"+accounts[l.id] : "Local "+(i+1)}</option>)}</select>
      <div>{counts.total} saved · {categories.length} categories · {libraries.length} {libraries.length===1?"library":"libraries"}</div>
    </header>
    {alert}
    <nav><strong>Categories</strong><button onClick={()=>manage("manage")}>Manage</button>
      <button className="primary" onClick={()=>manage("create")}>＋ New</button></nav>
    <section>{items.map(c => <button className="row" key={c.id} title="Open in X History"
      onClick={()=>void open(c.id===UNCATEGORIZED_ID?null:c.id)}>
      <CategoryDot icon={c.icon} color={c.color}/><strong>{c.name}</strong>{counts.byCategory[c.id] ?? 0}　↗</button>)}</section>
    <details><summary>Settings &amp; privacy</summary>
      <p>Enable rich posts only for public categories. Preview IDs are shared with x-bookmark-renderer.pages.dev and X when viewed, including future additions. Keep protected posts local-only. Uncheck to revoke.</p>
      {items.map(c => {
        const key = "rich."+libraryId+"."+c.id;
        return <label key={key}><input type="checkbox" checked={prefs[key]===true}
          onChange={e=>void browser.storage.local.set({[key]:e.target.checked}).catch(()=>fail("Preference could not be saved."))}/> {c.name}</label>;
      })}
      <button onClick={overview}>View local libraries</button>
    </details>
    <details><summary>Backup</summary><p>Bookmarks and categories are stored only in this Chrome profile. No cloud backup is active.</p></details>
    {mode && <CategoryManagement key={libraryId} initial={mode} overview={overview}
      close={()=>manage(undefined)} commit={op=>query({...op,libraryId} as Operation)}/>}
  </LibraryCategories.Provider>;
}
createRoot(document.querySelector("main")!).render(<Popup/>);
