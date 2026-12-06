# Manual testing

Use a disposable Chrome profile for this experiment. Beginning with a fresh extension installation makes the expected counts reproducible. All steps below are an authenticated manual test plan.

1. In the project root run `pnpm install --frozen-lockfile --ignore-scripts`, then `pnpm build:dev`. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the directory `apps/extension/.output/chrome-mv3-dev` containing manifest.json. For the production build use `pnpm build` and `apps/extension/.output/chrome-mv3`.
2. In your signed-in X tab, open [Bookmarks](https://x.com/i/bookmarks). Reload once after installing. Use English for the first run. Inspect the native header, search (if present), timeline and navigation. Expect one **Local test library** bar above the feed. If anchors are absent the page should remain usable. Record this as an unsupported layout.
3. Select **Programming (2)**. Expect two local links and the native header and navigation. Select **AI (1)**, **Startups (1)** and **Uncategorized (1)**. Verify the address stays on /i/bookmarks and the Network panel shows no new document request. **All Bookmarks** should restore the original feed and native controls. If the feed boundary is ambiguous, expect local links alongside the feed.
4. In Programming, change the first link’s **Move to category** to AI. Expect Programming 1, AI 2, Startups 1, Uncategorized 1. Refresh. Confirm all five records and the changed assignment survive. Move the last Programming link to AI to check the empty message.
5. Enter `https://x.com/example/status/888?s=1` in **Post link**. Optionally enter a title. Click **Categorize**. Use Arrow Down and Enter to select AI. Verify the AI card has a clean URL, and repeat with the same ID to check the count stays constant. Try a non-X URL and verify an error appears. These synthetic links may have no available post.
6. Reopen the picker. Test Escape, clicking search or another outside control, and navigating Home with it open. Repeat at a narrow viewport and near the bottom of the screen. Verify the picker remains visible and only one appears. The fixture command in the README exercises success, simulated failure, unbookmark and anchor removal without contacting X. On live X, the ordinary native bookmark button should keep its normal behavior. Use **Categorize** for the local copy.
7. From Home click Bookmarks, then Home, Back and Forward. Repeat three times, including after selecting a custom category. Check a single bar on Bookmarks, no bar on Home and restored feed visibility. Test both light and dark X themes. Record scroll behavior, clipping and any changes to native search or navigation.
8. In DevTools Console enable Verbose and filter for `X Bookmark Manager`; refreshing should produce PONG. In the extensions manager use the service-worker inspection link to review errors. To inspect test records, evaluate `await chrome.storage.local.get('phase0.test-library.v1')` in the worker console. The page console uses a different JavaScript context.
9. To report a failure, include browser and extension versions, route, locale, theme, build mode, action, expected and actual behavior, and sanitized console errors. Describe landmark names or provide a cropped, redacted screenshot. Omit account identifiers, personal links, cookies and session headers.

## Revalidate the History layout in the existing Chrome profile

1. Open `chrome://extensions`, enable **Developer mode**, find **X Bookmark Manager · Phase 0**, and click **Reload**. Use the same unpacked directory to keep the same extension ID and test library. The corrected production directory is `/home/ishvak/Projects/xfit/x-bookmark-manager/apps/extension/.output/chrome-mv3`. If installing for the first time, choose **Load unpacked** and select that directory.
2. Refresh the signed-in [X History page](https://x.com/i/history). Select the native **Bookmarks** tab. Look for exactly one **Local test library** immediately below Bookmarks and Likes and above the timeline.
3. Choose **Programming**. Check the locally assigned cards against the category count (two for an untouched library). The History title and native tabs should stay visible. The URL and document should stay the same. If the extension cannot isolate the feed, a message explains that the local links appear alongside it.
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
