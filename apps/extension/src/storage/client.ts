import { useSyncExternalStore } from "react";
import { browser } from "wxt/browser";
import type { Operation, OperationResults, ServiceResponse } from "@xbm/shared";
import {
  accountHint,
  accountSnapshot,
  profileSelector,
  loginSelector,
} from "../integration/x/account-context";
const profile = [profileSelector, loginSelector].join(",");
function subscribe(notify: () => void) {
  const observer = new MutationObserver((records) => {
    if (
      records.some((r) =>
        r.type === "attributes"
          ? r.target instanceof Element &&
            (r.target.matches(profile) ||
              ["AppTabBar_Profile_Link", "loginButton", "Profile"].includes(
                r.oldValue ?? "",
              ))
          : [...r.addedNodes, ...r.removedNodes].some(
              (n) =>
                n instanceof Element &&
                (n.matches(profile + ',a[aria-label="Profile"]') || n.querySelector(profile + ',a[aria-label="Profile"]')),
            ),
      )
    )
      notify();
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributeFilter: ["href", "data-testid", "aria-label"],
    attributeOldValue: true,
  });
  return () => observer.disconnect();
}
export function useAccount() {
  return useSyncExternalStore(subscribe, accountSnapshot);
}
export async function call<O extends Operation>(
  account: string,
  operation: O,
  confirm = false,
): Promise<OperationResults[O["type"]]> {
  if (account !== accountHint(document))
    throw Error("X account changed. Reopen the local library.");
  const result: ServiceResponse<OperationResults[O["type"]]> =
    await browser.runtime.sendMessage({
      type: "DATABASE",
      account,
      operation,
      confirm,
    });
  if (account !== accountHint(document))
    throw Error("X account context changed.");
  if (!result?.ok)
    throw Object.assign(
      Error(result?.error?.message ?? "Local database unavailable."),
      { code: result?.error?.code },
    );
  return result.data;
}
