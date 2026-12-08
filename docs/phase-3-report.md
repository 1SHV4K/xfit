# Phase 3 production X integration

**PHASE 3 REQUIRES LIVE VALIDATION**

## Architecture and audit

| Responsibility | Implementation and evidence |
|---|---|
| Page and lifecycle | The existing History adapter resolves the selected tab using labels, linked panels and supported hrefs. Legacy Bookmarks uses its own recognized header and feed. Ambiguous History tabs suspend the interface. The route observer and UI lifecycle own mount, observer rebinding, root disposal and placement recovery. |
| Navigation | The existing layout module locates the sticky header and scroll container. Expanded and compact controls share selection and counts. Resize, theme and popup cleanup remain scoped to their shadow roots. |
| Renderer | The primary timestamp resolver excludes nested and quoted posts, while accepting a timestamp anchor with its own link role. Row discovery and virtual presentation operate on the mounted window. Native capabilities summarize current-context, boundary and identity evidence. Rejected or failed scans restore the native feed. No background retrieval fills gaps. |
| Local storage | The existing worker, validated messages, Dexie repositories, migration and memory-only counts remain authoritative. There is no schema upgrade. Back-navigation selection is transient and now scoped by observed account in addition to tab and history entry. |
| Account context | The global profile link is an optional observed handle. Signed-out and unknown contexts withhold the library. A change in the mounted context disposes its React subtree and asks before opening the next binding. An existing populated, unbound library uses the Phase 2 confirmation flow. A separate newly confirmed library starts with Uncategorized. |
| Direct action | Point at the article or focus its timestamp to expose one extension-owned action anchored beside the primary timestamp. The picker looks up the current assignment on demand. It revalidates the timestamp on save. Add by link and drop remain available. |
| UI and failures | Initial database loading keeps X visible. An empty category names the category. A partial match reports loaded and total counts. An unsafe layout leaves native browsing available. Database load failures offer retry. Production hides detailed diagnostics unless explicitly enabled. |
| Preview path | Static publisher markup is sanitized and packaged code renders it. The existing bounded queue cancels old category work. Protected references stay local. |

## Verification

The frozen install, strict TypeScript and all 38 unit tests passed, including the 30 existing tests. Development, production and fixture builds succeeded. The unpacked browser suites cover navigation, responsive placement, popup keyboard and dismissal, SPA cleanup, direct actions and preview fallback. The production native suite uses the default automatic behavior. The storage suite exercises account isolation, genuine IndexedDB transactions in a disposable profile, retained legacy data, cross-tab notifications and restarts. Synthetic profile observations exercise missing hints, signed-out controls and explicit confirmation. No production user data was seeded.

Executed from the project root:

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm typecheck
pnpm test
pnpm build
pnpm build:dev
pnpm --filter extension exec wxt build --mode fixture
CHECK_CHROME_UI=1 TEST_BUILD=production pnpm test:browser
CHECK_CHROME_UI=1 TEST_BUILD=dev pnpm test:browser
CHECK_CHROME_UI=1 TEST_BUILD=fixture pnpm test:browser
node tests/native-validation.mjs
node tests/storage-browser.mjs
git diff --check
```

One isolated 20,000-row run measured 9.9 ms for a warm category view, 8.4 ms for a subsequent switch, 4.7 ms for a move and 201.5 ms for the first view after that move. Phase 2 measured 13.7 ms warm. Rebuilding counts after a write remains the slow case. Times include the worker round trip and exclude paint. No long-duration heap profile was performed.

Production output is `/home/ishvak/Projects/xfit/x-bookmark-manager/apps/extension/.output/chrome-mv3`. Its manifest declares storage permission and one content-script match for https://x.com/*. It has no paid X API dependency. See the [platform review](technical-decisions.md#phase-3-production-selection).

## Changed files

New source modules are `integration/x/account-context.ts` and `integration/x/capabilities.ts`. The integration changes touch BookmarkPage, BookmarkPreview, NativeCategorizeButton, CategoryNavigation, CategoryPicker, native-category, use-bookmark-renderer, storage/client, storage/messages and storage/category-return. The new capability test complements updated browser, native-validation, storage-browser and structural-browser tests. All three packaged worker and content bundles were rebuilt. README, technical decisions, feasibility and manual testing include the production behavior.

## Authenticated acceptance

The owner confirmed the successful production database upgrade and Phase 2 baseline. The previous signed-in run measured playback advancing from 44.28 to 49.66 seconds and restored AI (1), Programming (0), Startups (0) and Uncategorized (0). These results predate the Phase 3 bundles. The current build still needs a signed-in reload, original-player playback, reversible direct reassignment and navigation checks. Genuine multi-account switching also remains pending. The [manual procedure](manual-testing.md#phase-3-signed-in-acceptance) separates these from the automated results.

The signed-in History tab was refreshed after building. It still showed the previous build's disabled Manage Categories button, with AI (1) and Programming (0). Reloading the existing unpacked extension in Chrome's extensions manager is the outstanding activation step. No genuine assignment was changed in this run.
