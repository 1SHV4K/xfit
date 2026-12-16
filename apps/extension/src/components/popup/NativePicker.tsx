import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import type { View } from "@xbm/shared";
import { ALL_BOOKMARKS_VIEW } from "@xbm/shared/constants";
import { call } from "../../storage/client";
import { extractPostId } from "../../utils/post-url";
import type { NativeSave } from "../../integration/x/native-bookmark";
import { applyShadowStyles } from "../../integration/x/theme-adapter";
import { LibraryCategories } from "../LibraryCategories";
import { CategoryPicker } from "./CategoryPicker";
import { usePopupAnchor } from "./PopupAnchor";

function Notice({save, message, change}: {save:NativeSave; message:string; change?:()=>void}) {
  const ref = usePopupAnchor(save.anchor,save.close,false);
  useEffect(() => {
    const timer = window.setTimeout(save.close,6000);
    return () => clearTimeout(timer);
  }, [save]);
  return <div ref={ref} className="picker picker-title" role="status">
    {message}{change && <button onClick={change}>Change</button>}
  </div>;
}

function ConfirmLibrary({save, prompt, confirm}: {save:NativeSave; prompt:string; confirm:()=>void}) {
  const ref = usePopupAnchor(save.anchor,save.close);
  return <div className="picker assignment" ref={ref} role="dialog" aria-label="Local library">
    {prompt}
    <button onClick={confirm}>Confirm local library</button>
    <button onClick={save.close}>Skip</button>
  </div>;
}

function NativePicker({save}: {save: NativeSave}) {
  const {account, url, anchor, valid, close} = save;
  const [view,setView] = useState<View>();
  const [current,setCurrent] = useState<string>();
  const [message,setMessage] = useState("");
  const [refresh,update] = useState(0);
  const [prompt,ask] = useState("");
  const [confirmed,confirm] = useState(false);
  const [error,fail] = useState("");
  useEffect(() => {
    let live = true;
    let libraryId: string | undefined;
    async function load() {
      const data = await call(account,{type:"VIEW",categoryId:ALL_BOOKMARKS_VIEW},confirmed);
      libraryId=data.libraryId;
      const row = await call(account,{type:"GET",libraryId:data.libraryId,postId:extractPostId(url)});
      if (!live || !valid()) return;
      setView(data);
      setCurrent(row?.categoryId);
    }
    void load().catch(e => {
      if (live && e.code === "CONFIRM_LIBRARY") return ask(e.message);
      if (live) fail("Saved on X. Open History to check your local library.");
    });
    const changed = (changes:Record<string,unknown>) => {
      if (libraryId && Object.hasOwn(changes,"library.changed."+libraryId)) update(n=>n+1);
    };
    browser.storage.local.onChanged.addListener(changed);
    return () => { live=false; browser.storage.local.onChanged.removeListener(changed); };
  }, [account,url,valid,refresh,confirmed]);
  if (prompt) return <ConfirmLibrary save={save} prompt={prompt} confirm={()=>{
    if (!valid()) return close();
    ask("");
    confirm(true);
  }}/>;
  if (error) return <Notice save={save} message={error}/>;
  if (message) return <Notice save={save} message={message} change={()=>{update(n=>n+1);setMessage("");}}/>;
  if (!view) return null;
  return <LibraryCategories.Provider value={view}>
    <CategoryPicker automatic anchor={anchor} currentCategory={current} close={close}
      choose={async (categoryId,localOnly,create) => {
        if (!valid()) return close();
        const common = {libraryId:view.libraryId, url, localOnly, native:true as const};
        const row = create
          ? await call(account,{...common,type:"CREATE_AND_ASSIGN",...create})
          : await call(account,{...common,type:"SAVE",categoryId});
        if (!valid()) return;
        setCurrent(row.categoryId);
        setMessage("Saved in " + (create?.name ?? view.categories.find(c=>c.id===row.categoryId)?.name ?? "Uncategorized"));
        anchor.focus({preventScroll:true});
      }}/>
  </LibraryCategories.Provider>;
}

export function showNativePicker(save: NativeSave, css:string) {
  const host = document.createElement("x-bookmark-picker");
  const shadow = host.attachShadow({mode:"open"});
  applyShadowStyles(shadow,css);
  const container = document.createElement("div");
  shadow.append(container);
  // Use the page background so Canvas follows X even with a different OS theme.
  const rgb = getComputedStyle(document.body).backgroundColor.match(/\d+/g)?.map(Number);
  if (rgb && rgb.length === 3) {
    host.style.colorScheme = rgb[0]!*.299 + rgb[1]!*.587 + rgb[2]!*.114 < 128 ? "dark" : "light";
  }
  document.body.append(host);
  const root = createRoot(container);
  root.render(<NativePicker save={save}/>);
  return () => { root.unmount(); host.remove(); };
}
