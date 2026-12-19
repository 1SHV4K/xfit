import { browser } from "wxt/browser";
import { envelope, localCommand, type Identity } from "@xbm/shared";
import { Database, StorageError, failure } from "../src/storage/database";
import { initialize, legacyKeys } from "../src/storage/migration";
import { execute, mutates } from "../src/services/library-engine";
import { exportBackup, preferences, restoreBackup } from "../src/services/backup";
import { bindAccount, linkLibrary } from "../src/services/library";
import { categoryReturn } from "../src/storage/category-return";
import { canSharePreviews, permissionSignal } from "../src/rendering/preview-permission";
import { validMessage } from "../src/storage/messages";

export default defineBackground(() => {
  const fixture = import.meta.env.MODE === "fixture";
  const db = new Database(
    fixture ? "XBookmarkManagerFixture" : "XBookmarkManager",
  );
  let ready: Promise<Identity> | undefined;
  function init() {
    return (ready ??= initialize(
      db,
      () => browser.storage.local.get(legacyKeys),
      fixture,
    ).catch((e) => {
      ready = undefined;
      throw e;
    }));
  }
  if (import.meta.env.FIREFOX) {
    // Invalidate active feeds on browser-level permission changes, including
    // revocation through about:addons while a preview is playing.
    const notify = () => void browser.storage.local.set({[permissionSignal]: crypto.randomUUID()});
    browser.permissions.onAdded.addListener(notify);
    browser.permissions.onRemoved.addListener(notify);
  }
  browser.runtime.onMessage.addListener((raw, sender, respond) => {
    if (sender.id !== browser.runtime.id || !sender.url) return;
    const extension = sender.url.startsWith(browser.runtime.getURL("/"));
    if (
      !extension &&
      (sender.frameId !== 0 || new URL(sender.url).origin !== "https://x.com")
    )
      return;
    if (!extension && raw?.type === "OPEN_LIBRARIES" &&
        typeof raw.account === "string" && /^[a-z0-9_]{1,15}$/.test(raw.account)) {
      db.settings.get("account." + raw.account).then(binding =>
        browser.tabs.create({url: browser.runtime.getURL("/library.html") +
          (binding ? "#" + encodeURIComponent(binding.value) : "")})
      ).then(() => respond(true), () => respond(false));
      return true;
    }
    if (import.meta.env.FIREFOX && raw?.type === "PREVIEW_ACCESS") {
      canSharePreviews().then(respond, () => respond(false));
      return true;
    }
    if (raw?.type === "READ_PREFERENCES") {
      init().then(() => preferences(db)).then(respond, () => respond(null));
      return true;
    }
    if (extension && raw?.type !== "DATABASE" && raw?.type !== "PING") {
      const command = localCommand.safeParse(raw);
      if (command.success) {
        const q = command.data;
        (async () => {
          const identity = await init();
          const signal:Record<string,string> = {};
          const changed = (id:string) => { signal["library.changed."+id] = crypto.randomUUID(); };
          let result;
          switch (q.type) {
            case "LOCAL_INFO": {
              const rows = await db.settings.where("key").startsWith("account.").toArray();
              return {guest:identity.ownerId.slice(0,8), preferences:await preferences(db),
                accounts:Object.fromEntries(rows.map(r => [r.value,r.key.slice(8)]))};
            }
            case "EXPORT": return exportBackup(db,identity,q.ids);
            case "SET_PREFERENCES":
              await db.settings.put({key:"preferences",value:JSON.stringify(q.preferences)});
              signal.preferencesChanged = crypto.randomUUID();
              break;
            case "LINK_LIBRARY":
              await linkLibrary(db,identity,q.libraryId,q.account);
              changed(q.libraryId);
              break;
            case "RESTORE":
              result = await restoreBackup(db,identity,q);
              if (q.confirmation) {
                result.changed.forEach(changed);
                if (q.preferences) signal.preferencesChanged = crypto.randomUUID();
              }
              break;
          }
          if (Object.keys(signal).length)
            await browser.storage.local.set(signal).catch(() => console.warn("Local change notification unavailable"));
          return result;
        })().then(data => respond({ok:true,data}), e => respond({ok:false,error:failure(e)}));
        return true;
      }
    }
    if (extension && raw?.type === "OPEN_CATEGORY" && typeof raw.libraryId === "string" &&
        (raw.category === null || typeof raw.category === "string")) {
      (async () => {
        const tab = await browser.tabs.create({url:"about:blank", active:false});
        const key = "launch." + tab.id;
        await browser.storage.session.set({[key]: {libraryId:raw.libraryId, category:raw.category}});
        await browser.tabs.update(tab.id!, {url:"https://x.com/i/history", active:true});
      })().then(() => respond(true), () => respond(false));
      return true;
    }
    if (raw?.type === "PING") {
      respond("PONG");
      return;
    }
    if (
      validMessage(raw) &&
      (raw.type === "READ_RETURN" || raw.type === "REMEMBER_RETURN") &&
      sender.tab?.id !== undefined
    ) {
      categoryReturn(raw, sender.tab.id).then(
        (v) => respond(v ?? null),
        () => respond(null),
      );
      return true;
    }
    const parsed = envelope.safeParse(raw);
    if (!parsed.success) {
      respond({
        ok: false,
        error: { code: "INVALID_INPUT", message: "Invalid library command." },
      });
      return;
    }
    async function handle() {
      const { account, confirm, operation: q } = parsed.data!;
      const identity = await init();
      if (
        !extension &&
        ["LIBRARIES", "CREATE_LIBRARY", "UPDATE_LIBRARY"].includes(q.type)
      )
        throw new StorageError(
          "ACCESS_DENIED",
          "Library management requires an extension page.",
        );
      const libraryId = extension
        ? ("libraryId" in q && q.libraryId) || identity.defaultLibraryId
        : await bindAccount(db, identity, account, !!confirm, fixture);
      if ("libraryId" in q && q.libraryId && q.libraryId !== libraryId)
        throw new StorageError("ACCESS_DENIED", "Library context changed.");
      const data = await execute(db, identity, libraryId, q);
      if (mutates(q.type) && data !== false) {
        // Invalidation only. Readers reload committed data from IndexedDB.
        await browser.storage.local
          .set({
            ["library.changed." + libraryId]: {
              nonce: crypto.randomUUID(),
              postId: "postId" in q ? q.postId : data && typeof data === "object" && "postId" in data ? data.postId : undefined,
              categoryId: q.type === "DELETE_CATEGORY" ? q.categoryId : undefined,
            },
          })
          .catch(() => {
            console.warn("Library notification unavailable");
          });
      }
      return data;
    }
    handle().then(
      (data) => respond({ ok: true, data }),
      (e) => respond({ ok: false, error: failure(e) }),
    );
    return true;
  });
});
