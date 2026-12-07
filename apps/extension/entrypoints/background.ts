import {
  categoryReturn,
  type ReturnMessage,
} from "../src/storage/category-return";
import type { ExperimentalBookmark } from "../src/types/bookmark";
import { browser } from "wxt/browser";
import {
  libraryKey,
  repository,
  legacyKey,
  migrateLegacy,
  fixtureMode,
  fixtureRecords,
  type LegacyBookmark,
} from "../src/storage/experimental.repository";
import { validMessage, type Command } from "../src/storage/messages";

export default defineBackground(() => {
  const repo = repository(
    async () =>
      (await browser.storage.local.get(libraryKey))[libraryKey] as
        ExperimentalBookmark[] | undefined,
    (rows) => browser.storage.local.set({ [libraryKey]: rows }),
    async () =>
      fixtureMode
        ? fixtureRecords()
        : migrateLegacy(
            ((await browser.storage.local.get(legacyKey))[legacyKey] ??
              []) as LegacyBookmark[],
          ),
  );
  browser.runtime.onMessage.addListener(
    (message: Command | ReturnMessage | { type: "PING" }, sender, respond) => {
      if (sender.id !== browser.runtime.id) return;
      if (!validMessage(message)) {
        respond({ error: "Invalid extension command." });
        return;
      }
      if (message.type === "PING") {
        respond("PONG");
        return;
      }
      if (
        message.type === "REMEMBER_RETURN" ||
        message.type === "READ_RETURN"
      ) {
        if (sender.tab?.id === undefined) return;
        categoryReturn(message, sender.tab.id).then(
          (value) => respond(value ?? null),
          () => respond(null),
        );
        return true;
      }
      const operation = (() => {
        switch (message.type) {
          case "LIST":
            return repo.getBookmarks();
          case "SAVE":
            return repo.saveBookmark(
              message.url,
              message.categoryId,
              message.title,
              message.localOnly,
            );
          case "MOVE":
            return repo.moveBookmark(message.postId, message.categoryId);
          case "REMOVE":
            return repo.removeBookmark(message.postId);
        }
      })();
      if (!operation) return;
      operation.then(
        (rows) => respond({ rows }),
        (error) => respond({ error: String(error) }),
      );
      return true;
    },
  );
});
