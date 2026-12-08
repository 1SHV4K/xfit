import { browser } from "wxt/browser";

// Chrome's history entry key survives Back without adding state to X's own history.
export function historyEntryKey() {
  return (
    window as Window & { navigation?: { currentEntry?: { key: string } } }
  ).navigation?.currentEntry?.key;
}
export type ReturnMessage =
  | {
      type: "REMEMBER_RETURN";
      entry: string;
      account: string;
      category: string | null;
    }
  | { type: "READ_RETURN"; entry: string; account: string };

export async function categoryReturn(message: ReturnMessage, tabId: number) {
  const key = "phase0.return." + tabId + "." + message.account;
  if (message.type === "REMEMBER_RETURN") {
    await browser.storage.session.set({
      [key]: { entry: message.entry, category: message.category },
    });
    return;
  }
  const value = (await browser.storage.session.get(key))[key] as
    { entry: string; category: string | null } | undefined;
  if (value?.entry !== message.entry) return null;
  await browser.storage.session.remove(key);
  return { category: value.category };
}
