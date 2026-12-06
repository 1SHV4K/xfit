# Manual testing

## Genuine bookmark validation

1. Reload the existing unpacked extension in `chrome://extensions`. Use the same extension ID and profile for migration. Production is `apps/extension/.output/chrome-mv3`. A fresh profile gives zero counts. An upgrade copies prior non-sample references once and keeps the complete v1 key as a recovery copy.
2. Open [X History](https://x.com/i/history), select the native **Bookmarks** tab and wait for posts and sidebar to finish loading. Check for one **Local bookmarks** bar. Record your starting category counts.
3. On three genuine bookmarked posts, use X’s native **Share → Copy link**. Choose one text post, one image post and one video post. Paste each link into **Post link**, optionally give it a title, and click **Categorize**. Put text and video in Programming and the image in AI. Choose previously unrecorded posts to make the expected increments +2 and +1.
4. Open the extension’s service-worker console from its card in `chrome://extensions`. Locally inspect `(await chrome.storage.local.get("phase0.library.v2"))["phase0.library.v2"]`. Compare the string postId with the digits after /status/ in each copied URL. Compare originalUrl with the copied link and normalizedUrl with the clean permalink. Moving a reference should preserve these fields. Keep the private array in your own browser.
5. Select **Programming**. Confirm the History address and tab count stay fixed. Verify only the two additions appear among your previous local Programming references. Record separately whether the native feed is hidden, or whether the UI reports an unfiltered feed below. The latter means exclusive category rendering is unresolved on this layout.
6. Record individual outcomes for genuine post text/author, image display, and video display/playback. Production currently displays saved-link cards. Mark those inline outcomes **unsupported** if cards are shown. Native playback under **All Bookmarks** is a separate baseline. A playable video on the destination page does not validate inline category playback.
7. Choose **Open on X** on one card. Check the address in the same browser tab, confirm no new tab opened, and use Back to return. On supported Chrome history entries the selected category should return. For deleted/protected posts record the destination behavior separately; structural URL validation makes no availability request.
8. Move one Programming card to AI. Check the two counts and current collection. Select **All Bookmarks**, verify the native feed and controls, switch to **Likes** and confirm the category UI disappears. Return, refresh, and verify the genuine assignments and IDs persist.

For a report, record pass/fail/unsupported separately for lifecycle, IDs, persistence, exclusivity, text, image, video playback and navigation. Describe the layout and sanitize logs. No credentials or library dump are needed.

## Revalidate the History layout in the existing Chrome profile

1. Open `chrome://extensions`, enable **Developer mode**, find **X Bookmark Manager · Phase 0**, and click **Reload**. Use the same unpacked directory to keep the same extension ID and test library. The corrected production directory is `/home/ishvak/Projects/xfit/x-bookmark-manager/apps/extension/.output/chrome-mv3`. If installing for the first time, choose **Load unpacked** and select that directory.
2. Refresh the signed-in [X History page](https://x.com/i/history). Select the native **Bookmarks** tab. Look for exactly one **Local bookmarks** immediately below Bookmarks and Likes and above the timeline.
3. Choose **Programming**. Check the locally assigned cards against the category count (zero before saving links on a fresh install). The History title and native tabs should stay visible. The URL and document should stay the same. If the extension cannot isolate the feed, a message explains that the local links appear alongside it.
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
