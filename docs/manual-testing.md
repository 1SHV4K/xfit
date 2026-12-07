# Manual testing

## Validate the existing AI video in authenticated History

1. Use the Chrome profile that already has **AI (1)**. In `chrome://extensions`, reload the existing unpacked extension from `apps/extension/.output/chrome-mv3`. Keeping the unpacked path preserves the extension ID and library.
2. Open the extension's **service worker** inspector from its Chrome extension card. In that inspector's Console, run `await chrome.storage.local.set({"phase0.nativeValidation": true})`. Refresh the X History tab. This switch opts the current extension profile into validation on History. To disable it, run `await chrome.storage.local.remove("phase0.nativeValidation")` in the same inspector and refresh History.
3. Select the native Bookmarks tab, wait for the category bar and feed, then choose **All Bookmarks**. Verify the saved AI count. Find your previously assigned video through normal browsing and compare its timestamp permalink with the destination shown by **Open on X** in preview view. Keep the URL private. Use the existing record.
4. Play that video in All Bookmarks. To check element identity precisely, select its actual `<video>` in the X tab's Elements inspector. In the **X tab** Console, run `const originalVideo = $0; const originalDocument = performance.timeOrigin`. Note the tab count.
5. While that post is still mounted, select **AI**. Check that the native availability count is one, the original article remains, unrelated articles disappear, and the native player has no duplicate preview. Click its Play control. Verify a visibly advancing clock. For a read-only check, evaluate `[originalVideo.isConnected, originalVideo.currentTime, originalVideo.paused, performance.timeOrigin === originalDocument]` twice during playback. Record an advancing time on the same connected element. Locating the category bar can itself cause X to recycle an offscreen row. If the count is zero, report a missing match; if the layout notice appears, report the layout rejection.
6. Try the corresponding text and image cases with known genuine bookmarks. Hover or keyboard-focus the post's primary timestamp and choose **Categorize this post**. The bar also has **Categorize a native post**: activate it and click the primary timestamp. Choose a category, check its count, reload and confirm persistence. A quoted timestamp or media-only link should never assign the quoted post. For an unsupported row use **Add by link** or drop the timestamp permalink. For protected references select the local-only option.
7. Select an empty category, then All Bookmarks and Likes. Check that unrelated posts disappear for the empty category, original native rows and controls return in All Bookmarks, and bookmark UI clears on Likes. Return to Bookmarks and verify one bar. Check tab count and document identity across category switches. If large blank spaces appear, record the mode and switch to preview view or disable the experiment.
8. In a category with unloaded assignments, compare saved, native and unmatched counts. **Use preview view** opens the existing local-reference presentation. Check moving, removal and same-tab navigation there. Do not interpret a missing row as a deleted bookmark.

For a report, send mode, counts, whether the original video stayed connected, whether its clock advanced, and the first failed step. The mode is readable with `document.querySelector("x-bookmark-library")?.shadowRoot?.querySelector("[data-feed-mode]")?.getAttribute("data-feed-mode")`. Do not include post text, storage contents or private links.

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
