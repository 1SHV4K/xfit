# X Bookmark Manager

## Phase 4 category management

Use the inline category chip on a supported post or preview card to assign it, move it, or create its first category. **Manage categories** supports rename, description, color, ordering and confirmed deletion. A deleted category’s local references move to Uncategorized. New libraries start empty. See the [Phase 4 report](docs/phase-4-report.md) and [signed-in upgrade procedure](docs/manual-testing.md#phase-4-signed-in-acceptance).

Phase 2 stores local libraries in extension-owned IndexedDB. See the [database and migration reference](docs/database.md), [verification report](docs/phase-2-report.md) and [upgrade acceptance procedure](docs/manual-testing.md#phase-2-authenticated-upgrade).

Phase 1 adds adaptive category navigation to the existing local extension. Build with `pnpm build` and reload `apps/extension/.output/chrome-mv3` in Chrome. The [authenticated acceptance procedure](docs/manual-testing.md#phase-1-authenticated-navigation-acceptance) covers sticky header placement, compact switching and original video playback.

Phase 0 is a local-first browser extension experiment for organizing individual post links inside X Bookmarks. Development and production start with an empty **Local bookmarks** library on a fresh install. Paste an individual permalink copied from X to begin. Counts describe only locally recorded links. Five synthetic examples are seeded only in the fixture library.

## Phase 3 History integration

Select a category on X History to show its currently mounted native posts. The extension checks the active Bookmarks tab, feed boundary, row geometry and primary timestamp before filtering. **Use preview view** opens text previews and local management controls. In Phase 4, select the inline category control or use the timestamp picker. The picker shows an existing assignment when available.

A change in the observed X profile suspends the current view and requests confirmation. Stored assignments stay in the same extension-owned database. See the [Phase 3 report](docs/phase-3-report.md) and [signed-in acceptance steps](docs/manual-testing.md#phase-3-signed-in-acceptance).

## Direct iframe decision

X Publish supplies widget markup for the tested public posts. The official widget creates an X-hosted iframe, but a supported standalone post/video iframe interface could not be established. Production offers publisher text, local reassignment/removal and same-tab opening. Select **Protected post · keep preview local** when recording a known protected reference. [Decision matrix](docs/feasibility-report.md#authenticated-csp-and-direct-official-frames) · [Authenticated test](docs/manual-testing.md#authenticated-direct-frame-decision-check)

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

The category feed loads public X Publish blockquotes for locally assigned posts. Drop an individual post permalink onto the bar or expand **Add by link**. Live DOM compatibility, native save confirmation, full previews, complete history and verified account switching remain open. [Product overview](docs/product-overview.md) · [Feasibility report and checklist](docs/feasibility-report.md) · [Technical decisions](docs/technical-decisions.md) · [Manual testing](docs/manual-testing.md)

The corrected Phase 0 adapter recognizes legacy Bookmarks and the Bookmarks tab of History in synthetic browser tests. Likes and ambiguous History states leave the extension UI unmounted. See [History revalidation and safe diagnostics](docs/manual-testing.md#revalidate-the-history-layout-in-the-existing-chrome-profile) for the signed-in browser check.

To check the reported disappearance after X populates History, follow [Verify the loading-to-feed transition](docs/manual-testing.md#verify-the-loading-to-feed-transition). The development build includes a lifecycle trace. The browser suite reproduces spinner replacement, host removal and repeated timeline rerenders using synthetic documents.


On upgrade, the worker copies legacy references into `phase0.library.v2` and excludes the five exact shipped sample URL/ID pairs. The full v1 array remains available for recovery. The fixture build uses `phase0.fixture.v2`. **Open on X** uses the current tab. Production displays publisher text and attribution where available, and a per-post status on retrieval failure. Exclusive categories require a recognized feed boundary. Native post matching is a fixture experiment. [Genuine-link validation and media checks](docs/manual-testing.md#genuine-bookmark-validation)

## Inline media experiment

The official widget rendered genuine media on an ordinary webpage and in an isolated renderer under a controlled parent. The public X document's frame policy excludes a separate Cloudflare Pages origin. Production therefore continues to use its existing publisher text preview and same-tab media link. The isolated renderer is an undeployed static experiment. [Results and renderer decision matrix](docs/feasibility-report.md#inline-media-revalidation) · [Reproduction and deployment instructions](docs/manual-testing.md#reproduce-the-media-experiments)
