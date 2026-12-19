import { browser } from "wxt/browser";

// The Navigation API entry key survives Back without adding state to X's own history.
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
  ids: string[];
  cursor: string | null;
  heights: Record<string,number>;
  postId: string;
  offset: number;
};
export const FeedSnapshot = createContext<Omit<FeedState,"postId"|"offset"|"heights"> & {category:string|null} | null>(null);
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

// X replaces the History header during startup. The session read must outlive
// both a pending first mount and every replacement root in this document.
type ReturnSelection = { category: string | null; libraryId?: string; feed?: FeedState };
let pending: {key: string; result: Promise<ReturnSelection | null>} | undefined;

export function forgetReturn() {
  pending = undefined;
}

export function readReturn(account: string, libraryId: string) {
  const entry = historyEntryKey();
  if (!entry) return Promise.resolve(null);
  const key = JSON.stringify([entry, account, libraryId]);
  if (pending?.key !== key) {
    pending = {
      key,
      result: browser.runtime.sendMessage({type:"READ_RETURN", entry, account})
        .catch(() => null),
    };
  }
  return pending.result;
}
