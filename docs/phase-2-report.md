# Phase 2 verification report

**PHASE 2 REQUIRES LIVE VALIDATION**

Production storage now uses Dexie 4.4.7 in the extension service worker. The migration, repository contracts, database structure and file responsibilities are documented in the [database reference](database.md). The existing renderer, category layout and native-validation flag remain in use.

## Automated verification

| Command | Observed result |
|---|---|
| `pnpm install --frozen-lockfile --ignore-scripts` | Workspace and lockfile validated |
| `pnpm typecheck` | WXT preparation and strict TypeScript passed |
| `pnpm test` | Four files, 30 tests passed, including the existing 20 |
| `pnpm build:dev`, `pnpm build`, `pnpm --filter extension exec wxt build --mode fixture` | All three builds succeeded |
| `CHECK_CHROME_UI=1 TEST_BUILD=<mode> pnpm test:browser` | Passed for dev, production and fixture |
| `node tests/native-validation.mjs` | Same original image/video elements, native matching, virtualization, reference recycling and restoration passed |
| `node tests/storage-browser.mjs` | Chrome-origin migration, original source retention, refresh, two-tab delivery, failed-write notification check, account-switch gate, worker stop/reactivation and browser restart passed |
| `git diff --check` | Passed; project has no separate lint script |

The production manifest has one permission, storage, and one content-script match, https://x.com/*. WXT packaged the JavaScript locally. IndexedDB was present in the extension origin and absent from the fixture X origin. Tests used disposable profiles. No test inserted benchmark records into the user's library.

## Local benchmark

Linux, Intel Core i5-1240P, Chrome for Testing 159.0.8154.6. Each entry is one measured worker-message round trip in milliseconds. The test seeded isolated libraries directly, then measured normal service operations. Other browser suites ran concurrently. Cold database initialization including a one-row migration took 32 ms.

| Bookmarks / categories | Create library | Categories | Get bookmark | All counts | First page | Next page | Category page | Category view incl. counts | Move | Delete category |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 100 / 5 | 11.8 | 6.3 | 4.6 | 6.6 | 5.5 | 5.6 | 5.1 | 8.4 | 11.8 | 18.3 |
| 1,000 / 20 | 10.8 | 7.3 | 4.3 | 29.0 | 6.3 | 8.0 | 8.5 | 34.4 | 13.3 | 31.2 |
| 5,000 / 50 | 6.2 | 7.0 | 3.2 | 69.7 | 5.1 | 4.3 | 5.1 | 47.4 | 8.1 | 27.8 |
| 20,000 / 100 | 6.5 | 7.1 | 3.5 | 451.2 | 4.3 | 3.7 | 7.0 | 339.1 | 7.7 | 149.0 |

The normal dataset met the movement and category query targets. Computing all counts and transferring a complete category view exceeded 200 ms at stress size. These measurements exclude React paint and public preview networking.

## Acceptance boundary

Database identity, owner and library isolation, migration, category deletion rollback, deduplication, privacy retention, cursor ordering and reactive UI integration passed automated checks. The signed-in checks below cover the reloaded extension. Direct comparison of the genuine records and the stable migration marker still requires the extension service worker inspector.

Local data can describe a post that X has unloaded. The native player remains available only for mounted posts. The native save-category popup, full management dialogs, authentication and synchronization remain deferred.

## Authenticated acceptance run, December 8

| Signed-in History state | AI | Programming | Startups | Uncategorized |
|---|---:|---:|---:|---:|
| Initial | 1 | 0 | 0 | 0 |
| Moved, in both tabs | 0 | 1 | 0 | 0 |
| Both tabs refreshed | 0 | 1 | 0 | 0 |
| Restored, in both tabs | 1 | 0 | 0 | 0 |

The All Bookmarks diagnostic showed three visible native articles. In AI it showed one matching row, one video, zero missing references and the same original video connected inside the matching row. The native Play control changed to Pause. In AI, two direct readings of the visible video showed 44.281 and 49.656 seconds with playback active. The extension host had zero publisher iframes. X still showed Bookmarked after the round trip. Category switching retained History, preserved the captured element and left the observed tab count unchanged.

The expanded section ended at the first article's top (352.92 CSS pixels). Scrolling revealed the compact selector. Its popup opened with the restored counts. Escape and scroll-to-top returned to the expanded controls. Likes removed the category controls, Bookmarks restored them, and Home followed by Back returned one category interface.

### Count-query remeasurement

Isolated Chrome benchmark, same dataset dimensions and machine as above. Times are single worker round trips in milliseconds. A cold all-counts request precedes the first measured view. The move invalidates the cache before the next view.

| Bookmarks | Previous view | New warm view | Cold counts | First view after move | Next category switch |
|---:|---:|---:|---:|---:|---:|
| 100 | 8.4 | 5.5 | 5.4 | 7.3 | 4.5 |
| 1,000 | 34.4 | 9.2 | 17.1 | 25.1 | 5.9 |
| 5,000 | 47.4 | 8.1 | 95.6 | 84.9 | 6.8 |
| 20,000 | 339.1 | 13.7 | 359.7 | 203.6 | 10.8 |

Reran typecheck, all 30 unit tests, the three builds, all three unpacked browser modes, native-validation and storage-browser. All passed. The benchmark asserted the committed move was reflected in the rebuilt count. Production declares only storage permission and its X content-script match. No API integration was added.

### Open acceptance evidence

UI counts and successful moves establish the genuine assignment and persistence. The [read-only comparison](manual-testing.md#read-only-migration-comparison-in-the-signed-in-profile) checks stored identity, marker, legacy retention, string ID, original URL, discovery time, privacy preference and duplicates. A matching second report after reloading the same extension establishes marker stability. These direct checks are pending in the signed-in profile.
