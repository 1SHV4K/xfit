import { defineConfig } from "wxt";
import base from "./wxt.config";

// Keep the normal Chrome output path and its path-based development ID intact.
export default defineConfig({
  ...base,
  outDirTemplate: "chrome-mv3-unpacked",
  zip: { ...base.zip, artifactTemplate: "xfit-{{version}}-chrome-unpacked.zip" },
  manifest: async env => {
    if (env.browser !== "chrome" || typeof base.manifest !== "function")
      throw new Error("The unpacked release requires the shared Chromium manifest.");
    return {
      ...await base.manifest(env),
      // Public SPKI for a stable unpacked ID only. No signing key retained.
      key: "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAi9UgG4GhbDwFPRR5eVL+153+B/S3gf0g/myEkDyYdCm7ryL1kk5kXf4+LmjqOhzranILark8iuv8tGlRcL9DC5a9yFORg/o4Pyc6flD/TTKFGwSxi3loZhGAFsySmrqog5MhWqbzJZtGt2aTdMl1FaMRsVAZS4XK880b6hylhVnCzu3d28/zieGLk+1aDdw69RKYf+5On4YJPK8WNmVHwkhvee70owqCYhcVnYScKEZHCQEbGoca8mWhZVPdnYi3eLbjL8RZuYndvKHj4f7t+Yx0ZKfCa1+QUAYCo50U8infOmylWDMVJdhZeaF0G6TtwSJcaZ0sdk+FaZQDMBFkEQIDAQAB",
    };
  },
});
