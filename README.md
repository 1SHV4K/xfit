# X Bookmark Manager

Phase 0 is a local-first browser extension experiment for organizing individual post links inside X Bookmarks. The five synthetic links belong to one shared **Local test library** in the browser profile. Counts describe that library only.

## Getting started

Use Node 26 and pnpm 12.26.0 (the tested toolchain). Run from this directory.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm typecheck
pnpm build
pnpm test
```

Open Chrome’s extensions manager, enable **Developer mode**, choose **Load unpacked**, and select `apps/extension/.output/chrome-mv3`. Refresh an already-open X tab. For a standalone development build, run `pnpm build:dev` and select `apps/extension/.output/chrome-mv3-dev`. For WXT’s interactive development server use `pnpm dev`.

## Reproduce the browser experiments

```sh
pnpm exec playwright-core install chromium --no-shell
pnpm --filter extension exec wxt build --mode fixture
pnpm test:browser
TEST_BUILD=production pnpm test:browser
```

The test opens a disposable browser profile and serves synthetic HTML at the X URL inside that profile. Set `CHROMIUM_PATH` to an extension-capable Chromium executable if using an existing installation. Only the fixture build listens for mock save acknowledgements. Use the production build on X.

## Implementation

WXT, Manifest V3, React, strict TypeScript, Shadow DOM, Floating UI and extension local storage. Vitest covers repository and URL behavior. Playwright exercises the built extension with a real browser and worker. The normal build requests storage and matches only HTTPS x.com pages.

The baseline supports local cards, reassignment and manual link entry. Live DOM compatibility, native save confirmation, full previews, complete history and verified account switching remain open. Category creation is a disabled mock control. [Product overview](docs/product-overview.md) · [Feasibility report and checklist](docs/feasibility-report.md) · [Technical decisions](docs/technical-decisions.md) · [Manual testing](docs/manual-testing.md)
