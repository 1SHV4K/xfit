import { browser } from "wxt/browser";

// Chrome's history entry key survives Back without adding state to X's own history.
export function historyEntryKey() {
  return (
    window as Window & { navigation?: { currentEntry?: { key: string } } }
  ).navigation?.currentEntry?.key;
}
import type { PageQuery } from "@xbm/shared";
import { createContext } from "react";
export type FeedState = {
  libraryId: string;
  search: string;
  sort: PageQuery["sort"];
  libraryWide: boolean;
  count: number;
  postId: string;
  offset: number;
};
export const FeedSnapshot = createContext<Omit<FeedState,"postId"|"offset"> & {category:string|null} | null>(null);
export type ReturnMessage =
  | {
      type: "REMEMBER_RETURN";
      entry: string;
      account: string;
      feed?: FeedState;
      category: string | null;
    }
  | { type: "READ_RETURN"; entry: string; account: string };

export async function categoryReturn(message: ReturnMessage, tabId: number) {
  const key = "phase0.return." + tabId + "." + message.account;
  if (message.type === "REMEMBER_RETURN") {
    await browser.storage.session.set({
      [key]: { entry: message.entry, category: message.category, feed: message.feed },
    });
    return;
  }
  const launch = "launch." + tabId;
  const selection = (await browser.storage.session.get(launch))[launch];
  if (selection) {
    await browser.storage.session.remove(launch);
    return selection;
  }
  const value = (await browser.storage.session.get(key))[key] as
    { entry: string; category: string | null; feed?: FeedState } | undefined;
  if (value?.entry !== message.entry) return null;
  await browser.storage.session.remove(key);
  return { category: value.category, feed: value.feed };
}
