# Manual testing

## Phase 2 authenticated upgrade

1. Before upgrading, record each local category count and identify the genuine AI bookmark privately. In this session the signed-in page showed one AI reference and zero in Programming, Startups and Uncategorized.
2. In Chrome Extensions reload the existing unpacked **X Bookmark Manager** from `apps/extension/.output/chrome-mv3`. Keep the same profile and unpacked path. Refresh X History and choose Bookmarks. If the local-library prompt appears, check the active account before confirming.
3. Compare counts to the baseline, open AI and verify the original assignment. Use All Bookmarks to locate the original native video while mounted. Select AI again, click Play and check its clock advances. An unmounted post may require locating it again.
4. Open a second History tab in the same account. Move a genuine local reference to another existing category using its local preview controls. Verify both counts change in both tabs. Refresh both pages, verify persistence, then move the reference back to its original category.
5. Scroll until the compact selector appears. Switch categories and check the first post, media controls and expanded navigation for overlap. Switch to Likes and return to All Bookmarks. Check that the native feed is restored and the URL stays on History.
6. On the extension card open the service-worker inspector. In Application → IndexedDB inspect XBookmarkManager, the migration marker and the library/category/bookmark keys. In Extension Storage → Local verify the original phase0.library.v2 array and native validation setting still exist. Record counts and pass/fail locally. If initialization fails, retain the original installation and source array, record the error, and use Retry after resolving its cause.


## Phase 1 authenticated navigation acceptance

1. Reload the **existing** unpacked extension in Chrome's Extensions page. Its production directory is `apps/extension/.output/chrome-mv3`. Refresh authenticated History, choose Bookmarks and All Bookmarks, and wait for posts.
2. At the top verify the order History, native tabs, Categories, first post. Open and close Add by link. Check that the first post moves down and back and that its actions remain clickable.
3. Scroll several posts down. Verify one compact selector below the native tabs. Open it, use arrow keys and Escape, reopen it and click outside. Check that the popup closes and native controls respond.
4. With a known assigned video still mounted, open the compact selector and choose AI. Confirm the selected category and counts agree with the expanded chips. Check that unrelated posts disappear, no duplicate preview opens, the URL stays on History and the original native player advances after clicking Play. Missing references can occur when X recycles the original row.
5. Choose All Bookmarks, verify the original rows return, then use **Scroll to top**. Confirm the expanded controls return. Repeat on a narrow and a wide viewport and with X's light and dark appearance.
6. Open the switcher, go to Likes, then return to Bookmarks. Visit Home and use Back, followed by Forward and Back. Confirm one working navigation interface, no stranded popup and normal native actions. Refresh and verify the existing AI assignment persists. Repeat on the legacy Bookmarks route if X serves it.
7. Record route, category, viewport, theme, first failing step and whether the video remained mounted. The owner-confirmed playback result is for Phase 0. Sign off on the new layout only after exercising the rebuilt extension.

## Validate the existing AI video in authenticated History

1. In the signed-in Chrome profile containing **AI (1)**, reload the existing unpacked extension in `chrome://extensions`. Use the same `apps/extension/.output/chrome-mv3` directory and refresh History. Select native **Bookmarks**, then **All Bookmarks**.
2. Open **Native renderer diagnostics**. **Disable native validation** means the flag is already on. The development build also offers **Enable native validation**. For a first opt-in on a production profile without the panel, set `await chrome.storage.local.set({"phase0.nativeValidation":true})` in the extension service worker once and refresh History.
3. Locate the existing AI post and play its video. Select its actual `<video>` element in Elements. In the X tab's Console, run `const aiPlayer=$0, aiDocument=performance.timeOrigin`. Confirm `aiPlayer instanceof HTMLVideoElement`. Note the URL and tab count.
4. Under **All Bookmarks**, click **Capture current state**, then **Copy captured report**. If clipboard access fails, select the JSON and copy it manually. This capture compares mounted primary timestamp IDs against the AI assignments. Check `savedReferences`, `stringReferenceIds`, `matchingRows` and `matchingVideos`. One in each means the saved string ID matches a mounted video post. Keep the original post mounted. With one matching video, this capture also retains a weak reference to the original player. Subsequent AI captures report its connection, membership in the matching row, paused state and playback seconds in `originalVideo`.
5. Select **AI (1)**. Capture and copy a second report. Check for `activeRenderer: "native-category"`, one match, zero missing references and at least one matching video. Verify the original player is visible, other posts are hidden, no large gaps appear and no publisher card appears.
6. Click Play (pause and resume if already playing). Run `[aiPlayer.isConnected, aiPlayer.currentTime, aiPlayer.paused, performance.timeOrigin===aiDocument]` twice a few seconds apart. Require a connected original player, advancing time and the same document. Confirm the URL stays on History and the tab count is unchanged.
7. Select **All Bookmarks**. Verify the native positions, scrollable feed and unrelated posts return. Select **Likes**, check its native controls, then return to **Bookmarks**. Refresh and verify **AI (1)** persists.
8. Share the two structural reports, the two playback readings and the first failed step. If `matchingRows` is zero with resolved IDs, locate the original post in All Bookmarks and repeat while mounted. For a rejection, use `reason`, `identityReasons` and `rejectionCounts`. For a mixed virtual list, inspect the unrecognized direct child's role, child count and geometry. For a missing primary timestamp, inspect the relationship between the outer author header and its timestamp anchor. No URLs, post text or storage dump are needed.

## Genuine bookmark validation

1. Open `chrome://extensions` in the signed-in profile. Reload the existing unpacked production build at `/home/ishvak/Projects/xfit/x-bookmark-manager/apps/extension/.output/chrome-mv3`. Refresh the [History page](https://x.com/i/history) and select native **Bookmarks**. Wait for posts to load. Confirm one category bar survives.
2. Select a category with zero local records. Check for the empty message, visible native tabs and zero visible native posts. If you see **Category view unavailable**, record a failed isolation check. Select **Return to All Bookmarks** and check the original feed and controls.
3. Pick three genuine bookmarked posts, one text, one image and one video. Drag each post's timestamp permalink onto **Drop a post link here to categorize it** and choose a category. Alternatively use X's **Share → Copy link**, expand **Add by link**, paste and choose **Categorize**. Assign the text and video to Programming and the image to AI. Record starting counts if the categories already contain records.
4. Select **Programming**. With an initially empty category, verify exactly two entries. Compare the displayed author and text with each original post. Verify zero unrelated native posts, an unchanged History URL and no automatic new tabs. Try playing the video inline. Record an absent player as a failure. Select AI and check the actual image separately.
5. Move one Programming post to AI. Verify Programming decreases by one, AI increases by one and the assigned post changes feeds. Choose **Open on X** and return with Back. Check the same tab is used.
6. Refresh, reopen the category and verify the assignments. Select **All Bookmarks**, then **Likes**. Verify the native timeline and controls work and bookmark UI disappears on Likes. Return to Bookmarks and check for exactly one bar.

For a report, record pass/fail/unsupported separately for lifecycle, IDs, persistence, exclusivity, text, image, video playback and navigation. Describe the layout and sanitize logs. No credentials or library dump are needed.

## Revalidate the History layout in the existing Chrome profile

1. Open `chrome://extensions`, enable **Developer mode**, find **X Bookmark Manager · Phase 0**, and click **Reload**. Use the same unpacked directory to keep the same extension ID and test library. The corrected production directory is `/home/ishvak/Projects/xfit/x-bookmark-manager/apps/extension/.output/chrome-mv3`. If installing for the first time, choose **Load unpacked** and select that directory.
2. Refresh the signed-in [X History page](https://x.com/i/history). Select the native **Bookmarks** tab. Look for exactly one **Local bookmarks** immediately below Bookmarks and Likes and above the timeline.
3. Choose **Programming**. Check the locally assigned cards against the category count (zero before saving links on a fresh install). The History title and native tabs should stay visible. The URL and document should stay the same. If the extension cannot isolate the feed, the category view reports unavailability and shows the native page.
4. Select **All Bookmarks** and verify the original feed, scrolling and post controls. Select Programming again, then click native **Likes**. Confirm the category bar and any picker disappear and that Likes is usable.
5. Click native **Bookmarks** again. Verify a single category bar, the native feed, and the previous local counts. Repeat the switch. Navigate Home, return to History, and try Back and Forward.
6. Move one local link and note its ID privately. Refresh the page, reopen its destination category, and verify the assignment. This also works with a user-supplied test permalink through **Categorize**.
7. If a step fails, open DevTools on the X tab, enable **Verbose** console output, filter for `[X Bookmark Manager]`, and refresh. Production retains the PONG communication check. Structured layout diagnostics are enabled in `apps/extension/.output/chrome-mv3-dev` from `pnpm build:dev`. For diagnostics, load that directory in a test profile or disable the production copy first to avoid two extensions acting on the page. Different unpacked paths can have separate extension IDs and local libraries.
8. Record the build, locale, native tab selected, and the extension's **Layout** values (context, historyTab, anchor, feed) for each tab. In Elements, inspect only the tab strip and its immediate containers. Report tag names, roles, the two tab labels, whether aria-selected changes, whether aria-controls points to a tabpanel, and the relative order of the header, tab strip and feed. Describe any tab destination using only a generic route such as /i/history. If logging “unknown”, these details distinguish ambiguous state from an unsupported layout. Share only those observations and the filtered extension messages. Omit outerHTML, post links or text, account identifiers, network logs, cookies and storage dumps.

## Verify the loading-to-feed transition

1. In `chrome://extensions`, click **Reload** on the existing unpacked extension. Keep the same unpacked directory and extension ID to test existing associations. Production lives in `apps/extension/.output/chrome-mv3`. For the lifecycle trace, use `apps/extension/.output/chrome-mv3-dev` with only one copy active. Separate unpacked paths can have separate test libraries.
2. Open [History](https://x.com/i/history), select **Bookmarks**, open DevTools Console, enable **Preserve log** and **Verbose**, and filter for `[X Bookmark Manager]`. Reload the X tab.
3. Watch the area directly below the native tabs while the spinner is visible. Wait for both posts and sidebar to finish rendering. The same category bar should still be there. A fast load may skip the visible spinner.
4. Scroll through the native feed. Scroll back to the top and check for exactly one category bar. The bar scrolls with the page.
5. Select **Programming**, check its local cards, then select **All Bookmarks** and check the original feed. Switch to **Likes**, verify the bar disappears and the Likes feed works. Return to **Bookmarks** and check that one bar appears.
6. Navigate Home and return to History. Refresh, reopen a category and check a previously saved assignment. Record the build, browser version and the first step that failed.

### If the bar disappears

In the development log, read entries across the transition in time order. **Extension host disconnected** or **Insertion anchor disconnected/replaced** identifies structural replacement. **Cleanup triggered** gives the reason for a **React root unmounted** event. **Context changed** to unknown or **Active tab ambiguous** means the active tab could no longer be established. **MutationObserver disconnected** during a rebind should be followed by **MutationObserver attached**. After a stale mount, look for **Remount attempted** and **Remount succeeded**, or a rejection with the context. **Extension host hidden** identifies a connected host with a visibility problem. **Runtime error** identifies the failing stage. A deliberate route disposal ends observation. Production emits the existing PONG check but omits the structured lifecycle trace.

This read-only Console expression returns only structural indicators. Run it during loading and again after the feed appears. Share the two summaries and the filtered lifecycle events around the failure.

```js
(() => {
  const column = document.querySelector('main [data-testid="primaryColumn"]');
  const hosts = [...document.querySelectorAll('x-bookmark-library')];
  const strips = [...(column?.querySelectorAll('[role="tablist"]') ?? [])]
    .filter(el => !el.closest('article,[role="tabpanel"],[role="feed"],aside'));
  return {
    historyRoute: location.pathname === '/i/history',
    columnConnected: !!column?.isConnected,
    tabStrips: strips.map(strip => ({
      connected: strip.isConnected,
      tabs: [...strip.querySelectorAll('[role="tab"]')].map(tab => ({
        selected: tab.getAttribute('aria-selected') === 'true',
        hasSelectionSignal: tab.hasAttribute('aria-selected'),
        hasPanelLink: tab.hasAttribute('aria-controls')
      }))
    })),
    hosts: hosts.map(host => ({
      connected: host.isConnected,
      inColumn: !!column?.contains(host),
      hasShadowContent: !!host.shadowRoot?.querySelector('section'),
      visible: host.checkVisibility({visibilityProperty:true, opacityProperty:true}),
      hasLayoutBox: host.getClientRects().length > 0,
      parentTag: host.parentElement?.tagName,
      previousTag: host.previousElementSibling?.tagName
    }))
  };
})()
```

### Feed boundary diagnostic after loading

After native posts have loaded, select a custom category. In the development build, read the latest **Layout** message in the filtered console for the resolver decision (for example, “posts span ambiguous branches”). Collect the following structural summary in the X tab's Console. It reports only known semantic attributes and counts. The ancestor levels start at the host parent and end before the primary column.

```js
(() => {
  const column = document.querySelector('main [data-testid="primaryColumn"]');
  const host = column?.querySelector('x-bookmark-library');
  const summary = el => el && ({
    tag: el.localName, role: el.getAttribute('role'),
    testId: ['primaryColumn','cellInnerDiv'].includes(el.dataset.testid) ? el.dataset.testid : null,
    children: el.childElementCount, articles: el.querySelectorAll('article').length,
    connected: el.isConnected, visible: el.checkVisibility({visibilityProperty:true}) && !!el.getClientRects().length
  });
  const levels = [];
  for (let el=host?.parentElement; el && el!==column; el=el.parentElement) {
    levels.push({parent:summary(el), followingBranches:[...el.parentElement.children]
      .filter(other=>other!==el && (el.compareDocumentPosition(other)&Node.DOCUMENT_POSITION_FOLLOWING))
      .map(summary)});
  }
  return {
    path:location.pathname, column:summary(column), host:summary(host), levels,
    tabs:[...(column?.querySelectorAll('[role=tablist] [role=tab]')??[])].map(el=>({
      selected:el.getAttribute('aria-selected'), hasPanel:!!el.getAttribute('aria-controls')
    })),
    categoryUnavailable:host?.shadowRoot?.textContent.includes('Category view unavailable'),
    previews:[...(host?.shadowRoot?.querySelectorAll('[data-preview]')??[])].map(el=>el.dataset.preview)
  };
})()
```

Paste the returned summary and the latest **Layout** reason in this chat if the empty category still shows native posts. The current production capabilities are public text previews and same-tab links. Full widget media and live identity matching are unavailable.

## Reproduce the media experiments

1. From the repository root, run `pnpm install --frozen-lockfile --ignore-scripts` and `pnpm exec playwright-core install chromium --no-shell`. With an existing browser installation set `PLAYWRIGHT_BROWSERS_PATH` to its directory. Run `pnpm build` before the packaged sandbox or publisher test.
2. Run `node tests/web-renderer.mjs`. Check all three public posts in light/markup and dark/factory modes. Repeat interactively with the [ordinary webpage instructions](../experiments/web-renderer/README.md). Confirm the NASA photo resolves and the SpaceX video clock advances after clicking Play.
3. Run `node tests/https-frame.mjs` for deterministic protocol lifecycle checks and `LIVE_MEDIA=1 node tests/https-frame.mjs` for real nested widgets. The parent is a synthetic History document. Its permitted external frame uses the static renderer files and response headers. Record the video click, positive playback time, frame width and number of tabs separately.
4. Run `POST_KIND=text node tests/public-embed.mjs` for the opaque sandbox diagnostic. Run `node tests/public-frame-policy.mjs` for a signed-out attempt on the real X page. The latter prints a navigation failure if the browser cannot load a live document. It sends no bookmark to the candidate renderer.
5. For the authenticated check, reload the existing unpacked production build and refresh History. Use the **Genuine bookmark validation** steps above. In DevTools → Network, select the final History **document** after refresh and inspect only its enforced **Content-Security-Policy** response header. Check whether `frame-src` permits the proposed renderer origin (or its effective fallback if absent). Record allowed/blocked, route and whether native isolation passed. The production build still uses text previews. A playable native post in All Bookmarks is a separate result.
6. For a manual failure report, share only the first failing step, the relevant directive and the result of clicking Play. Authentication, raw request headers and private post URLs stay in your browser.

### Static Pages build and deployment

The five files in `apps/embed-renderer/` are the deployable build. They use plain HTML, CSS and JavaScript modules. There is no compile command. The root document waits for an allowed parent message, so directly opening it leaves the post area empty.

Deployment was not performed. If deployment is later authorized, open Cloudflare's **Workers & Pages**, choose **Create application → Pages → Drag and drop your files**, name the project, upload the **contents of apps/embed-renderer** with `index.html` and `_headers` at the root, then select **Deploy site**. Verify the root response serves the supplied CSP and the module responses have JavaScript MIME types. Uploading these assets cannot grant permission in X's parent policy. [Cloudflare Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)

## Authenticated direct frame decision check

1. In the signed-in profile, open Chrome's extensions manager and reload the unpacked build at `/home/ishvak/Projects/xfit/x-bookmark-manager/apps/extension/.output/chrome-mv3`. Refresh [X History](https://x.com/i/history), select Bookmarks, and wait for native posts to finish loading. Check for one visible category bar.
2. Select an empty category. The native posts should disappear while the History header and tabs stay visible. Return to All Bookmarks and check the posts and their controls. An unavailable-layout notice means the boundary check declined exclusive filtering.
3. Assign one genuine public text post, one image post and one video post to a category. Use a timestamp link drop or Add by link. For any additional protected reference, check **Protected post · keep preview local** before choosing a category.
4. Select the populated category and compare author, text, actual photo, and video player separately. Try Play if a player appears. Count playback only if the clock advances in the category. The current production renderer is expected to display text; record absent inline media as failed. Check the tab count and that switching categories preserves the History URL and document. DevTools Console's `performance.timeOrigin` should stay constant during these switches.
5. Switch to Likes and back. Confirm native restoration and a single category bar. Refresh and reselect the category to confirm persistence. Try **Open on X** and Back in the same tab. On a disposable reference, try **Remove from local library** and verify the local count changes and the X bookmark remains.
6. For safe diagnostics, use the existing feed-boundary diagnostic above. Report the preview status and number of frames under the extension host. Production normally has zero. If a frame exists, report only its origin from the Elements/Frames panel. If Chrome reports a policy violation, record the effective directive name and blocked origin. Record an absent player, an initialized widget and advancing playback separately. There is no direct-frame readiness or timeout event in this production build. Share only these observations.
7. To reproduce the origin inspection using a public sample, run `INSPECT_WIDGET_FRAME=1 node tests/web-renderer.mjs`. It runs only the video factory case and reports widget origin, title and framing response policy fields. Use the Playwright browser directory setting from the media guide if needed.

## Read-only migration comparison in the signed-in profile

Open `chrome://extensions`, find the existing **X Bookmark Manager** and click its **service worker** link. Run the following in that inspector's **Console** after the bookmark has been restored to AI. It uses a read-only transaction and returns counts, comparisons, and a digest of the migration marker. The bookmarks, URLs and account identifiers stay in Chrome.

```js
await (async () => {
  const name = "XBookmarkManager";
  if (!(await indexedDB.databases()).some(d => d.name === name))
    return { databasePresent: false };
  const read = req => new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const opening = indexedDB.open(name);
  opening.onupgradeneeded = () => opening.transaction.abort();
  const db = await read(opening);
  try {
    const keys = ["phase0.library.v2", "phase0.test-library.v1", "phase0.nativeValidation"];
    const source = await chrome.storage.local.get(keys);
    const legacy = source[keys[0]] ?? source[keys[1]];
    const tx = db.transaction(["metadata", "libraries", "categories", "bookmarks", "settings"], "readonly");
    const store = k => tx.objectStore(k);
    const marker = await read(store("metadata").get("legacy-v1"));
    if (!marker?.identity) return { databasePresent: true, markerPresent: false };
    const { defaultLibraryId: id, ownerId, installationId } = marker.identity;
    const range = IDBKeyRange.bound([id], [id, []]);
    const [library, categories, rows, settings] = await Promise.all([
      read(store("libraries").get(id)), read(store("categories").getAll(range)),
      read(store("bookmarks").getAll(range)), read(store("settings").getAll())
    ]);
    const old = Array.isArray(legacy) && legacy.find(r => r.categoryId === "ai");
    const row = old && rows.find(r => r.postId === old.postId);
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(marker)));
    return JSON.stringify({
      databasePresent: true, markerPresent: true,
      markerDigest: Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join(""),
      imported: marker.imported, reassigned: marker.reassigned,
      guestIdentity: Boolean(ownerId && installationId && id),
      ownerMatches: Boolean(library && library.ownerId === ownerId),
      accountBound: settings.some(s => s.key.startsWith("account.") && s.value === id),
      legacyRows: Array.isArray(legacy) ? legacy.length : null, destinationRows: rows.length,
      expectedCategories: categories.map(c => c.id).sort().join(",") === "ai,programming,startups",
      uniqueNames: new Set(categories.map(c => c.normalizedName)).size === categories.length,
      oneMatchingBookmark: Boolean(old && rows.filter(r => r.postId === old.postId).length === 1),
      stringIdMatches: Boolean(row && typeof row.postId === "string" && row.postId === old.postId),
      originalUrlMatches: Boolean(row && row.originalUrl === (old.originalUrl ?? old.url)),
      discoveredAtMatches: Boolean(row && row.discoveredAt === old.discoveredAt),
      preferenceMatches: Boolean(row && row.previewPolicy === (old.localOnly ? "local-only" : "public-preview-allowed")),
      assignmentMatches: Boolean(row && row.categoryId === old.categoryId),
      nativeEnabled: source[keys[2]] === true
    });
  } finally { db.close(); }
})()
```

Save the result. Reload **the same extension card**, refresh History, wait for the category counts, reopen its service worker and run the comparison again. Compare the two reports. The marker digest should be identical, the row counts should both be one, and all the comparison flags should be true for the recorded baseline. This second reload also activates the count-cache build.

## Phase 3 signed-in acceptance

1. In Chrome's extensions manager reload the **existing** X Bookmark Manager card pointing to `apps/extension/.output/chrome-mv3`. Refresh the existing X History tab and select Bookmarks. Record the baseline, including AI (1). The normal production interface has no diagnostics or disabled management placeholders.
2. With the AI video mounted in All Bookmarks, select AI. Verify one matching article, the same original player, advancing playback and zero publisher cards. Switch back to All Bookmarks. An explicit previous native opt-out is honored.
3. Point at the genuine AI post or focus its timestamp and select **Categorize this post**. Confirm its current assignment, choose Programming, verify the counts in a second History tab, then use the same action to restore AI. Refresh and verify both the baseline and X's native bookmark state.
4. Scroll until the compact navigator appears. Switch categories, dismiss its popup and scroll to top. Check that the expanded section ends before the first article. Select Likes, return to Bookmarks, then navigate Home and Back. Expect one category interface.
5. Check a second X account only if already available. Switching hints should close open pickers, release hidden rows and require confirmation before showing that account's library. Unknown and signed-out states withhold library data. Record real account-switch results separately from fixture results.
6. For maintenance, `integration.disableNative: true` in extension local storage disables automatic filtering. `phase0.nativeValidation: false` preserves an existing opt-out. An absent legacy key selects automatic mode. `integration.diagnostics: true` explicitly reveals the developer panel in production. Changes are observed by open tabs. Preview mode displays text or a local reference and preserves each bookmark's privacy preference.

## Phase 4 signed-in acceptance

1. In the existing Chrome profile, open the extensions manager and click **Reload** on the existing unpacked X Bookmark Manager. Refresh X History and select **Bookmarks**. Keep the same extension ID, production directory and browser profile to retain IndexedDB.
2. In All Bookmarks, inspect several posts at ordinary width and narrow split-screen width. Check the inline label and native actions while scrolling. Check the row below, keyboard focus, wrapping, popup clipping, outside click and Escape. For an unsupported placement, exercise the timestamp picker.
3. Record the current category and counts for the known AI video. Start playback, open its inline picker, verify the selected destination, move it to Programming, and restore AI. Repeat inside AI. Check the last-item empty state, original player, X bookmark indicator and both counts.
4. With the owner present, use the separate empty library. Open a genuine post's picker, create a temporary category and assign it, then refresh. Confirm the chip and count persist. Obtain owner approval before removing temporary local records to restore this library.
5. Using disposable categories, test rename, reset of color, reorder with keyboard and drag, and deletion with a local reference. Verify another open tab follows each commit. Deleting the selected category should return to All Bookmarks.
6. Check compact switching, scroll-to-top, expanded layout, SPA Back, Likes isolation, light/dark themes and account switching with a picker open. Record which steps actually ran, the browser width, and any unsupported placement.

## Phase 4 account-switch correction

Reload the existing unpacked production extension once and refresh the already-open X page to activate its new content script. Use X’s account menu thereafter. When X returns to Home, open History and select Bookmarks. During the switch sequence leave the page refresh control alone.

1. On Account A record the local counts and an existing assigned label. Verify the original player.
2. Switch to Account B, confirm its separate library if prompted, then wait for native rows. Inspect an unrecorded post before creating any category. Open Categorize, verify the empty picker if the library is fresh, and create a temporary category with **Create & assign**. Check the label, count of one, native category view, playback where applicable, and movement to Uncategorized. Check the native bookmark indicator.
3. Switch back to A. Verify the original counts, label and player, and verify that B’s temporary category is absent. Repeat the switch in a narrow window. Obtain owner approval before removing any temporary local records.
4. For a development-build investigation, look for the Post controls console event alongside the layout lifecycle events. Distinguish an unresolved feed from a rejected individual row, and record only counters and structural reasons. Never paste bookmark links, account handles or post content into diagnostics.
