# Phase 2 local storage

The MV3 worker opens Dexie database `XBookmarkManager` in the extension origin. The dedicated fixture build uses `XBookmarkManagerFixture`. Content scripts pass validated operations to the worker. They never open this database in X's origin. The extension keeps the same production directory, HTTPS X match and storage permission. [Chrome storage boundaries](https://developer.chrome.com/docs/extensions/develop/concepts/storage-and-cookies)

## Schema version 1

| Store | Key | Other indexes and purpose |
|---|---|---|
| libraries | id | ownerId lists the guest's collections |
| categories | [libraryId, id] | Unique [libraryId, normalizedName] enforces per-library names |
| bookmarks | [libraryId, postId] | [libraryId, categoryId] filters and counts. For each of discoveredAt and savedOrder there is a [libraryId, field, postId] index and a [libraryId, categoryId, field, postId] index |
| settings | key | Local account-to-library bindings and default-library binding status |
| metadata | key | Migration marker, persistent installation and owner UUIDs, default library UUID, imported record and unresolved-assignment counts |

A library belongs to the local guest. Each category and bookmark belongs to exactly one library. Category names are trimmed, normalized with NFKC and lowercased for uniqueness. Names allow 1–80 characters, descriptions up to 500, and colors six-digit hex. New custom IDs use UUIDs. Renaming preserves associations. Deleting a category moves its bookmarks to the indexed system assignment `__uncategorized__` and deletes the category in the same transaction. `__all__` selects the native collection. Local totals count only recorded references. IndexedDB omits null from compound indexes, which is why the system assignment uses a string. [Dexie schema syntax](https://dexie.org/docs/Version/Version.stores%28%29) · [Compound indexes](https://dexie.org/docs/Compound-Index)

Bookmarks retain string IDs, original and canonical URLs, title, discovery time and preview policy. Re-saving without a supplied category preserves the assignment. Local-only status persists across repeated saves and moves. Removing a reference affects only the extension. Native save time stays null when unknown. Creation and update times describe local records. The engine validates HTTPS X/Twitter post permalink syntax offline and rejects media-specific suffixes.

## Migration and recovery

The old worker serialized modifications to a single array in `chrome.storage.local`. Production used `phase0.library.v2`. Its rows held postId, originalUrl, normalizedUrl, categoryId (possibly null), discoveredAt, source, and optional title and localOnly. The earlier `phase0.test-library.v1` array used url. The three category definitions were application constants. `phase0.fixture.v2` held fixture data separately.

1. On a database request, the worker shares a single initialization promise. A completed marker supplies the existing identity without reading the old collection again.
2. Read the production v2 array, even when empty. Only if absent, use v1. Production ignores the fixture collection. Explicit fixture rows and exact known v1 sample URL/ID pairs are excluded. Fresh production installations start empty.
3. Validate the source before the destination transaction. Malformed rows fail initialization with their one-based position. Normalize and compare the genuine permalink and string ID. Preserve the original URL and earliest discovery time on duplicates, use the last valid custom assignment and retain local-only if any duplicate requires it. Unknown assignments with no usable prior category become Uncategorized.
4. In one write transaction recheck the marker, persist the UUID identities and library, preserve the three original category IDs, insert deduplicated bookmarks, read back the keys and verify assignments and preview policy. Commit the marker with those records. Transaction failures roll back the destination writes. A later request retries.
5. Keep the legacy arrays and `phase0.nativeValidation` in place. IndexedDB becomes authoritative for future edits. Running an older build exposes its retained snapshot and excludes later IndexedDB edits. For a failure, record the error and row position, inspect the legacy source locally, then retry after repairing the cause. Do not uninstall or clear either store.

The user confirms which visible X account should open an existing migrated collection. A second account requires confirmation for a separate library. A missing or ambiguous profile link hides local data and leaves native browsing available. Account labels are self-reported. Ownership checks derive the guest from the extension's database and run inside the operation transaction.

## Code and message contracts

| Path | Responsibility |
|---|---|
| packages/shared/src/index.ts | Zod domain and command schemas, reserved IDs, typed results |
| apps/extension/entrypoints/background.ts | Sender and envelope validation, initialization, dispatch, post-commit invalidation |
| apps/extension/src/storage/database.ts and migration.ts | Versioned tables, structured errors and legacy conversion |
| apps/extension/src/services/library.ts and library-engine.ts | Owner binding, authorized library and category CRUD, bookmark writes, counts and transactional reads |
| apps/extension/src/storage/repositories/ | Scoped category lookup and ordered bookmark pages |
| apps/extension/src/storage/client.ts and components/LibraryCategories.tsx | Account-context lifecycle, typed worker calls and shared category presentation |
| apps/extension/src/components/BookmarkPage.tsx | Loads the selected category and adapts its references for the Phase 1 renderers |

The strict DATABASE envelope carries an account label, an optional confirmation and a discriminated operation. Responses contain ok plus data or a code/message error. ACTIVE, CATEGORIES, COUNTS, VIEW, GET and PAGE read scoped data. SAVE, MOVE, REMOVE and category mutations commit locally. Extension pages can list, create and update owner libraries. The content-script library comes from its account binding. No caller can select the owner. UI controls for full category management remain deferred.

PAGE bounds requests to 1–200 records. Its cursor binds the library, category, ordering, timestamp and string post ID. Equal timestamps use lexical ID order. Unknown save dates sort first for oldest and last for newest using an internal numeric key of -1. Pagination reads current committed data on each request. Changes before the cursor require restarting the query for a fresh view. An unchanged order key cannot repeat at the page boundary. VIEW reads one category's references for matching currently mounted native posts, plus indexed local counts and its category catalog. All Bookmarks still uses X's feed. Validation mode can request AI references for its existing diagnostic.

After commit, a lightweight per-library invalidation nonce in extension storage triggers a fresh query in active views. No bookmark contents enter that notification. Focus and mount re-read authoritative data. Selection generations discard stale replies. A future synchronization protocol can attach at the post-commit boundary and define its own revisions. [Dexie transactions and collections](https://dexie.org/docs/API-Reference)

COUNTS and VIEW share a per-library, in-memory count snapshot on the service worker's Database instance. A committed service mutation evicts that library's snapshot. An aborted write leaves it valid. A worker restart rebuilds counts from IndexedDB on first use. Bookmark rows and the category catalog are still queried on each view. The cache assumes all application writes go through the worker. For a direct, read-only comparison of the genuine legacy and destination records, use the [service worker inspection procedure](manual-testing.md#read-only-migration-comparison-in-the-signed-in-profile).

## Phase 4 operations

The database remains at version 1. Categories accept an optional non-indexed integer `sortOrder`. Previously persisted rows retain their prior ordering until explicitly reordered. New categories append. A reorder validates the complete set of custom IDs against the active library and writes all positions atomically. Rename preserves the ID, order, associations and creation time. An explicit clear-color flag resets a custom color.

`ASSIGNMENTS` reads at most 128 compound bookmark keys and returns recorded assignments. An absent key represents an unrecorded native bookmark. `CREATE_AND_ASSIGN` creates the category and upserts the permalink inside the same worker transaction. Both operations reuse the existing name and URL validation. A failure aborts both writes and suppresses the change notification. Existing production databases retain their rows. New installations without legacy data and newly confirmed separate libraries start without custom categories.
