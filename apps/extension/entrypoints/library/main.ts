import { UNCATEGORIZED_ID } from "@xbm/shared/constants";
import { browser } from "wxt/browser";
import type { Category, Library } from "@xbm/shared";
import { legacyKeys } from "../../src/storage/legacy-keys";

const main = document.querySelector("main")!;
function line(parent: Element, tag: string, value: string) {
  const node = document.createElement(tag);
  node.textContent = value;
  parent.append(node);
}
function read<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function inspect() {
  const name = "XBookmarkManager";
  const legacy = await browser.storage.local.get(legacyKeys.slice(0, 2));
  const request = indexedDB.open(name);
  // Never create, upgrade or initialize a library from the overview.
  request.onupgradeneeded = () => request.transaction?.abort();
  const db = await read(request);
  try {
    const tx = db.transaction(["metadata","libraries","settings","categories","bookmarks"], "readonly");
    const [meta, libraries, bindings, categories, ids] = await Promise.all([
      read(tx.objectStore("metadata").get("legacy-v1")),
      read(tx.objectStore("libraries").getAll()) as Promise<Library[]>,
      read(tx.objectStore("settings").getAll()) as Promise<{key:string;value:string}[]>,
      read(tx.objectStore("categories").getAll()) as Promise<Category[]>,
      read(tx.objectStore("bookmarks").getAllKeys()),
    ]);
    main.replaceChildren();
    line(main, "small", browser.runtime.id + " · " + name + " · IndexedDB version " + db.version);
    line(main, "p", meta ? `Legacy migration complete · ${meta.imported} imported · ${meta.reassigned} reassigned` : "No migration marker");
    const savedIds = new Set(ids.flatMap(key => Array.isArray(key) ? [key[1]] : []));
    for (const [key, rows] of Object.entries(legacy)) {
      if (!Array.isArray(rows)) continue;
      const retained = new Set(rows.map(row => row?.postId).filter(id => typeof id === "string"));
      const missing = [...retained].filter(id => !savedIds.has(id)).length;
      line(main, "p", key + " · " + rows.length + " retained rows · " + missing +
        " distinct post IDs absent from current libraries (may include intentionally removed items)");
    }
    const accounts = bindings.filter(item => item.key.startsWith("account."));
    const orphanCategories = categories.filter(c => !libraries.some(lib => lib.id === c.libraryId));
    if (orphanCategories.length) line(main,"p", "Categories without a library: "+orphanCategories.map(c => c.name).join(", "));
    for (const lib of libraries) {
      const section = document.createElement("section");
      const linked = accounts.filter(a => a.value === lib.id).map(a => "@" + a.key.slice(8));
      const current = location.hash.slice(1) === lib.id;
      const labels = [current && "Active at opening", meta?.identity.defaultLibraryId === lib.id && "Default", linked.join(", ") || "Unlinked"];
      line(section, "h2", [lib.name, lib.id.slice(0,8), ...labels].filter(Boolean).join(" · "));
      const own = categories.filter(c => c.libraryId === lib.id);
      const total = ids.filter(key => Array.isArray(key) && key[0] === lib.id).length;
      line(section, "p", `${own.length} categories · ${total} saved · created ${new Date(lib.createdAt).toLocaleDateString()}`);
      if (lib.ownerId !== meta?.identity.ownerId) {
        line(section,"p","Different guest identity. Records are isolated.");
        main.append(section);
        continue;
      }
      if (lib.xUsername && !linked.length) line(section,"p","Unlinked account hint · @"+lib.xUsername);
      else if (lib.xUsername && !linked.includes("@" + lib.xUsername))
        line(section, "p", "Original account hint differs from current binding.");
      const index = tx.objectStore("bookmarks").index("[libraryId+categoryId]");
      const counts = await Promise.all([...own, {id:UNCATEGORIZED_ID,name:"Uncategorized"}].map(async c =>
        ({name:c.name,count:await read(index.count([lib.id,c.id]))})));
      line(section, "p", counts.map(c => c.name + " (" + c.count + ")").join(" · "));
      const unmatched = total - counts.reduce((sum,c) => sum+c.count,0);
      if (unmatched) line(section, "p", unmatched + " assignments without a matching category");
      main.append(section);
    }
    if (accounts.some(a => !libraries.some(lib => lib.id === a.value)))
      line(main,"p","An account points to a missing library.");
    if (ids.some(key => Array.isArray(key) && !libraries.some(lib => lib.id === key[0])))
      line(main,"p","Some records reference a missing library.");
  } finally { db.close(); }
}
void inspect().catch(() => {
  main.textContent = "Unable to read the existing library. No records were changed.";
});
