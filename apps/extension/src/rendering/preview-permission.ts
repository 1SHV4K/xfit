import { browser } from "wxt/browser";

// Firefox data collection is separate from both host access and category consent.
// WXT's shared Permissions type currently only describes Chromium fields.
const previewData = ["websiteContent", "browsingActivity"];
export const permissionSignal = "previewPermissionChanged";

export async function canSharePreviews() {
  if (!import.meta.env.FIREFOX) return true;
  const permissions: { data_collection?: string[]; origins?: string[] } =
    await browser.permissions.getAll();
  return previewData.every(type => permissions.data_collection?.includes(type));
}

export function requestPreviewAccess() {
  const permissions = { data_collection: previewData, origins: [] };
  return browser.permissions.request(permissions);
}
