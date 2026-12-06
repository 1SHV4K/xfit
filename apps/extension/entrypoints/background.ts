import type { ExperimentalBookmark } from "../src/types/bookmark";
import { browser } from "wxt/browser";
import { libraryKey, repository } from "../src/storage/experimental.repository";
import type { Command } from "../src/storage/messages";

export default defineBackground(() => {
  const repo = repository(
    async () =>
      (await browser.storage.local.get(libraryKey))[libraryKey] as
        ExperimentalBookmark[] | undefined,
    (rows) => browser.storage.local.set({ [libraryKey]: rows }),
  );
  browser.runtime.onMessage.addListener(
    (message: Command | { type: "PING" }, sender, respond) => {
      if (sender.id !== browser.runtime.id) return;
      if (message.type === "PING") {
        respond("PONG");
        return;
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
