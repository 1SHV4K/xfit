import { browser } from "wxt/browser";
import { envelope, type Identity } from "@xbm/shared";
import { Database, StorageError, failure } from "../src/storage/database";
import { initialize, legacyKeys } from "../src/storage/migration";
import { execute, mutates } from "../src/services/library-engine";
import { bindAccount } from "../src/services/library";
import { categoryReturn } from "../src/storage/category-return";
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
      if (mutates(q.type)) {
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
