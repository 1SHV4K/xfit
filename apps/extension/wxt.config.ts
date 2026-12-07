import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifestVersion: 3,
  manifest: { name: "X Bookmark Manager", permissions: ["storage"] },
});
