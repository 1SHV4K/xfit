import { canSharePreviews, requestPreviewAccess } from "../../src/rendering/preview-permission";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import type { Library, Operation, OperationResults, View } from "@xbm/shared";
import { ALL_BOOKMARKS_VIEW, UNCATEGORIZED_ID } from "@xbm/shared/constants";
import { BookmarkLogo } from "../../src/components/BookmarkLogo";
import { LibraryCategories } from "../../src/components/LibraryCategories";
import { CategoryManagement } from "../../src/components/categories/CategoryManagement";
import { CategoryDot } from "../../src/components/categories/PostCategoryControl";
import { local, Settings, BackupPanel, type LocalInfo } from "./LocalSettings";
import "./style.css";

async function query<O extends Operation>(operation: O): Promise<OperationResults[O["type"]]> {
  const result = await browser.runtime.sendMessage({type:"DATABASE", account:null, operation});
  if (!result?.ok) throw Error(result?.error?.message ?? "Library unavailable");
  return result.data;
}

const sections = ["Library", "Backup", "Settings"] as const;
const paths = {
  Library: "M4 4v16M9 4v16M14 5l6 14",
  Backup: "M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4",
  Settings: "M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m6 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  folder: "M3 6a1 1 0 0 1 1-1h6l2 2h8a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z",
  edit: "M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4",
  open: "M6 18 18 6M7 6h11v11",
};
function Icon({name}:{name:keyof typeof paths}) {
  return <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

function Popup() {
  const [section, navigate] = useState<typeof sections[number]>(location.hash === "#backup" ? "Backup" : "Library");
  const [editing, edit] = useState<string>();
  const scroll = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<{libraries: Library[], info: LocalInfo, usage:number, previewAccess:boolean, view:View, prefs:Record<string,unknown>}>();
  const [mode, manage] = useState<"manage"|"create">();
  const [error, fail] = useState("");
  const [revision, reload] = useState(0);
  useEffect(() => {
    let live = true;
    const refresh = () => reload(n => n+1);
    browser.storage.local.onChanged.addListener(refresh);
    (async () => {
      const libraries = await query({type:"LIBRARIES"});
      const info = await local<LocalInfo>({type:"LOCAL_INFO"});
      const {usage=0} = await navigator.storage.estimate().catch(() => ({usage:0}));
      const previewAccess = await canSharePreviews().catch(() => false);
      const {popupLibrary} = await browser.storage.local.get("popupLibrary");
      const libraryId = libraries.find(l => l.id === popupLibrary)?.id;
      const view = await query({type:"VIEW", libraryId, categoryId: ALL_BOOKMARKS_VIEW});
      if (!libraries.some(l => l.id === view.libraryId)) return;
      const prefs = await browser.storage.local.get([UNCATEGORIZED_ID, ...view.categories.map(c => c.id)]
        .map(id => "rich." + view.libraryId + "." + id));
      if (live) setData({libraries, info, usage, previewAccess, view, prefs});
    })().catch(e => { if (live) fail(String(e)); });
    return () => { live = false; browser.storage.local.onChanged.removeListener(refresh); };
  }, [revision]);
  const alert = error && <p role="alert">{error} <button onClick={() => {fail(""); reload(n=>n+1)}}>Retry</button></p>;
  if (!data) return alert || <p role="status">Opening library…</p>;
  const {libraries, info, usage, view, prefs} = data;
  const {accounts} = info;
  const {libraryId, categories, counts} = view;
  const library = libraries.find(l => l.id === libraryId)!;
  const names = new Set<string>();
  const duplicates = new Set<string>();
  for (const l of libraries) {
    if (names.has(l.name)) duplicates.add(l.name);
    names.add(l.name);
  }
  const items = [...categories, {id:UNCATEGORIZED_ID, name:"Uncategorized", icon:"", color:""}];
  const overview = () => void browser.tabs.create({url:browser.runtime.getURL("/library.html")+"#"+encodeURIComponent(libraryId)});
  async function open(category: string|null) {
    const ok = await browser.runtime.sendMessage({type:"OPEN_CATEGORY", libraryId, category}).catch(() => false);
    if (!ok) fail("Could not open X History.");
  }
  function closeDialog() {
    manage(undefined);
    edit(undefined);
  }
  return <LibraryCategories.Provider value={view}>
    <div className="dashboard" data-theme={info.preferences.appearance}>
    <header>
      <div className="brand"><BookmarkLogo size={28}/>Xfit
        <small>{accounts[libraryId] ? "@"+accounts[libraryId] : "Local guest"}</small>
      </div>
      <select aria-label="Active library" value={libraryId} onChange={e => {
        closeDialog();
        browser.storage.local.set({popupLibrary:e.target.value}).catch(() => fail("Could not select library."));
      }}>{libraries.map(l => <option key={l.id} value={l.id}>{l.name}{duplicates.has(l.name) && " · "+(accounts[l.id] ? "@"+accounts[l.id] : l.id.slice(0,8))}</option>)}</select>
      <div className="stats">
        <span><b>{counts.total}</b> saved</span>
        <span><b>{categories.length}</b> {categories.length===1?"category":"categories"}</span>
        <span><b>{libraries.length}</b> {libraries.length===1?"library":"libraries"}</span>
      </div>
    </header>
    <nav aria-label="Dashboard">
      {sections.map(name=><button key={name} aria-current={section===name?"page":undefined}
        onClick={()=>{navigate(name); scroll.current?.scrollTo(0,0);}}><Icon name={name}/>{name}</button>)}
    </nav>
    {alert}
    <div className="content" ref={scroll} key={libraryId}>
      <section hidden={section!=="Library"} aria-label="Library">
        <div className="toolbar"><h2>Categories</h2>
          <button disabled={!categories.length} onClick={()=>manage("manage")}>Manage</button>
          <button className="primary" onClick={()=>manage("create")}>＋ New</button>
        </div>
        {!categories.length && <p>Welcome to Xfit. Create a category to organize your bookmarks.</p>}
        {items.map(c => <div key={c.id} className="row">
          <button title={c.name+" · Open in X History"} onClick={()=>void open(c.id===UNCATEGORIZED_ID?null:c.id)}>
            <span className="symbol">{c.icon || c.color ? <CategoryDot icon={c.icon} color={c.color}/> : <Icon name="folder"/>}</span>
            <span className="name">{c.name}</span><span className="count">{counts.byCategory[c.id] ?? 0}</span>
          </button>
          {c.id!==UNCATEGORIZED_ID && <button aria-label={"Edit "+c.name} onClick={()=>{edit(c.id);manage("manage");}}>
            <Icon name="edit"/></button>}
        </div>)}
      </section>
      <section hidden={section!=="Backup"} aria-label="Backup">
        {location.hash!=="#backup" && <button className="link" onClick={()=>void browser.tabs.create({url:location.href+"#backup"})}>Open backup in a tab <Icon name="open"/></button>}
        <BackupPanel libraries={libraries} library={library} accounts={accounts}/>
      </section>
      <section hidden={section!=="Settings"} aria-label="Settings">
        <p>Estimated extension storage · {Math.ceil(usage/1024).toLocaleString()} KiB</p>
      <Settings library={library} info={info} save={async (name,create)=>{
        if (create) {
          const created = await query({type:"CREATE_LIBRARY",name});
          await browser.storage.local.set({popupLibrary:created.id});
        } else await query({type:"UPDATE_LIBRARY",libraryId,name});
      }}/>
      <h3>Rich posts</h3>
      <p>Enable rich posts only for public categories. Preview IDs are shared with x-bookmark-renderer.pages.dev and X when viewed, including future additions. Keep protected posts local-only. Uncheck to revoke.</p>
      {import.meta.env.FIREFOX && !data.previewAccess &&
        <button onClick={() => void requestPreviewAccess().then(granted => {
          if (granted) reload(n => n+1);
          else fail("Firefox access declined. Rich posts remain off.");
        }).catch(() => fail("Check Xfit permissions in Firefox Add-ons."))}>
          Allow preview access in Firefox
        </button>}
      {items.map(c => {
        const key = "rich."+libraryId+"."+c.id;
        return <label key={key}><input type="checkbox" disabled={!data.previewAccess && prefs[key]!==true} checked={prefs[key]===true}
          onChange={e=>void browser.storage.local.set({[key]:e.target.checked}).catch(()=>fail("Preference could not be saved."))}/> {c.name}</label>;
      })}
      <button onClick={overview}>View local libraries</button>
      </section>
    </div>
    <footer><a href="https://x.com/i/history" target="_blank" rel="noopener noreferrer">
      Open X Bookmarks <Icon name="open"/>
    </a></footer>
    {mode && <CategoryManagement key={"dialog-"+libraryId} initial={mode} editing={editing} overview={overview}
      close={closeDialog} commit={op=>query({...op,libraryId} as Operation)}/>}
    </div>
  </LibraryCategories.Provider>;
}
createRoot(document.querySelector("main")!).render(<Popup/>);
