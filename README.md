# X Bookmark Manager

Local bookmark categories inside X History. The extension stores references and category assignments in extension-owned IndexedDB and keeps separate local libraries for observed X accounts.

## Getting started

Use Node 26 and pnpm 12.26.0 (the tested toolchain). Run from this directory.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm typecheck
pnpm build
pnpm test
```

Open Chrome’s extensions manager, enable **Developer mode**, choose **Load unpacked**, and select `apps/extension/.output/chrome-mv3`. Refresh an already-open X tab. For a standalone development build, run `pnpm build:dev` and select `apps/extension/.output/chrome-mv3-dev`. For WXT’s interactive development server use `pnpm dev`.

## Run the browser tests

```sh
pnpm exec playwright-core install chromium --no-shell
pnpm --filter extension exec wxt build --mode fixture
pnpm test:browser
TEST_BUILD=production pnpm test:browser
```

The test opens a disposable browser profile and serves synthetic HTML at the X URL inside that profile. Set `CHROMIUM_PATH` to an extension-capable Chromium executable if using an existing installation. Only the fixture build listens for mock save acknowledgements. Use the production build on X.
