import { useSyncExternalStore } from "react";
import { browser } from "wxt/browser";
import type { Operation, OperationResults, ServiceResponse } from "@xbm/shared";
const profile = 'a[data-testid="AppTabBar_Profile_Link"]';
function activeAccount() {
  const links = document.querySelectorAll<HTMLAnchorElement>(profile);
  if (links.length !== 1) return null;
  const url = new URL(links[0]!.href);
  return url.origin === "https://x.com"
    ? (/^\/([a-z0-9_]{1,15})\/?$/i.exec(url.pathname)?.[1]?.toLowerCase() ??
        null)
    : null;
}
function subscribe(notify: () => void) {
  const observer = new MutationObserver((records) => {
    if (
      records.some((r) =>
        r.type === "attributes"
          ? r.target instanceof Element &&
            (r.target.matches(profile) ||
              r.oldValue === "AppTabBar_Profile_Link")
          : [...r.addedNodes, ...r.removedNodes].some(
              (n) =>
                n instanceof Element &&
                (n.matches(profile) || n.querySelector(profile)),
            ),
      )
    )
      notify();
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributeFilter: ["href", "data-testid"],
    attributeOldValue: true,
  });
  return () => observer.disconnect();
}
export function useAccount() {
  return useSyncExternalStore(subscribe, activeAccount);
}
export async function call<O extends Operation>(
  account: string,
  operation: O,
  confirm = false,
): Promise<OperationResults[O["type"]]> {
  if (account !== activeAccount())
    throw Error("X account changed. Reopen the local library.");
  const result: ServiceResponse<OperationResults[O["type"]]> =
    await browser.runtime.sendMessage({
      type: "DATABASE",
      account,
      operation,
      confirm,
    });
  if (!result?.ok)
    throw Object.assign(
      Error(result?.error?.message ?? "Local database unavailable."),
      { code: result?.error?.code },
    );
  return result.data;
}
