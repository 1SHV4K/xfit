import { defineConfig } from "wxt";

const icons = {
  16: "icons/icon-16.png",
  32: "icons/icon-32.png",
  48: "icons/icon-48.png",
  128: "icons/icon-128.png",
};

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifestVersion: 3,
  manifest: {
    name: "Xfit — Bookmark Manager for X",
    description: "Organize X bookmarks into categories, search saved links and back up your local libraries with Xfit.",
    permissions: ["storage"],
    icons,
    action: { default_icon: icons },
  },
});
