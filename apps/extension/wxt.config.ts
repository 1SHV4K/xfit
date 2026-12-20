import { defineConfig } from "wxt";

declare const process: { env: { XFIT_RELEASE_OUTPUT?: string } };
const icons = {
  16: "icons/icon-16.png",
  32: "icons/icon-32.png",
  48: "icons/icon-48.png",
  128: "icons/icon-128.png",
};

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifestVersion: 3,
  outDir: process.env.XFIT_RELEASE_OUTPUT ?? ".output",
  zip: { name: "xfit", zipSources: false },
  manifest: ({ browser }) => ({
    ...(browser === "firefox" ? {
      browser_specific_settings: {
        gecko: {
          id: "{c8b2c507-a6e2-4e80-9738-9ae4fe45a3b7}",
          // Feed restoration relies on Navigation.currentEntry.
          strict_min_version: "147.0",
          data_collection_permissions: {
            required: ["none"],
            optional: ["websiteContent", "browsingActivity"],
          },
        },
      },
    } : {}),
    name: "Xfit — Bookmark Manager for X",
    description: "Organize X bookmarks into categories, search saved links and back up your local libraries with Xfit.",
    permissions: ["storage"],
    icons,
    action: { default_icon: icons },
  }),
});
