import { defineConfig } from "wxt";
import { scopes } from "./auth";

declare const process: { env: { WXT_DRIVE_CLIENT_ID?: string } };
const client = process.env.WXT_DRIVE_CLIENT_ID;
if (client && !/^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(client))
  throw Error("Expected a public Chrome Extension OAuth client ID.");

export default defineConfig({
  manifestVersion: 3,
  outDir: "../.output",
  outDirTemplate: "drive-lab",
  manifest: {
    name: "Bookmark Drive Lab (development only)",
    version: "0.0.1",
    minimum_chrome_version: "105",
    permissions: ["identity"],
    ...(client && { oauth2: { client_id: client, scopes } }),
    host_permissions: ["https://openidconnect.googleapis.com/*", "https://www.googleapis.com/*"],
    content_security_policy: {
      extension_pages: "default-src 'none'; script-src 'self'; style-src 'self'; connect-src https://openidconnect.googleapis.com https://www.googleapis.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    },
  },
});
