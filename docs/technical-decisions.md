# Technical decisions

| Decision | Reason | Validation before release |
|---|---|---|
| Insert one sibling under a positively identified Bookmarks column. Keep the React root inside a shadow tree. | Site-owned nodes keep their parents and handlers. Style isolation can be tested independently. | Check English and localized headings, search, fixed headers and theme changes on authenticated X. |
| Consume WXT’s destination URL. Scope observation to the bookmarks route. | On current Chromium WXT may dispatch before location.href changes. The initial browser regression test caught this. | Exercise history traversal and rerenders on X. |
| Hide only one recognized feed region, retaining its previous inline display value and priority. | Ambiguous boundaries can include search or navigation. Local cards can coexist with the page when only the header is recognized. | Evaluate scroll restoration, virtualization and sticky containers. |
| Use an explicit pasted link on X. Keep mock save confirmation behind the fixture build mode. | A click, a changed accessible label and an optimistic icon can all precede a failed native save. | Obtain platform-policy clearance and a supported confirmation signal before enabling native integration. |
| Render links, with optional user-entered titles. | They require no external request until opened and work even when availability is unknown. | Review user expectations around unavailable posts. |
| Defer rich previews. | X documents a publisher embed workflow for public posts. Its JavaScript contacts X and the docs do not establish a supported isolated MV3 surface here. Each preview could add requests and layout work. | Validate an official isolated integration, consent, unavailable-state behavior, load budget and Store compliance separately. |
| Store one namespaced array in extension local storage behind a serial worker repository. | Small test collection, durable writes and one cross-tab writer. An empty library stays empty. | Replace the experimental schema and choose ownership/migration rules before production scale or account sync. |

The project excludes feed duplication, private requests, reading cookies or React internals, ordinary post-page iframes and remote scripts. Native X nodes remain responsible for presenting native posts. An import from a user-selected file containing valid post URLs could organize older links in a future phase. Its coverage would depend on the file.

Official references consulted on 6 December 2026 include [WXT installation](https://wxt.dev/guide/installation.html), [WXT content-script lifecycle](https://wxt.dev/guide/essentials/content-scripts.html), [X Terms](https://x.com/en/tos), [X automation rules](https://help.x.com/en/rules-and-policies/x-automation), [X Developer Policy](https://docs.x.com/developer-terms/policy), [X bookmarks API](https://docs.x.com/x-api/posts/bookmarks/introduction), [X embedding guidance](https://help.x.com/en/using-x/how-to-embed-a-post), [X for Websites privacy](https://help.x.com/en/x-for-websites-ads-info-and-privacy) and [Chrome remote-hosted code guidance](https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code).

## History correction

The route observer enters on either supported X pathname. Legacy pages retain the original adapter. On History, detectPageContext examines a unique eligible tablist in the primary column. It requires two identifiable tabs and one aria-selected=true. The adapter checks the accessible label, an associated tabpanel with a recognizable ID, and the legacy bookmarks link destination. Conflicting identities or inadequate signals produce unknown. Localized labels work when the panel relationship supplies the identity. Generated classes, underline color and ordinal position supply no evidence.

The insertion point follows the native tab/navigation branch. The selected tab's associated panel may be hidden only after structural checks for post content, position and surrounding controls. Missing safe feed isolation allows local cards alongside X. Missing safe placement suppresses the entire interface. WXT handles navigation, and the scoped observer also handles selection changes without navigation. Unmounting restores display and disposes the open picker. These choices are provisional until the signed-in History DOM and actual native behavior are examined.

## Loading-to-feed correction

Resolve placement from the confirmed History tab strip and its navigation/header branch. Determine the optional hideable feed independently. This preserves a local panel when an opaque loading wrapper becomes an opaque populated timeline. Exclude known feed, cell, post and loading landmarks as mount ancestors. The fallback leaves native content visible.

The route-scoped reconciler owns the actual mount handle, connected host, native anchor, feed and context. Update a connected root when its feed changes. On host loss, unmount the old root, release its visibility effect and create one replacement with the remembered category. A confirmed Likes transition resets the category. Local references and associations remain in the existing worker repository. New roots reuse its contents. A disposable route scope keeps queued work from mounting into the next page.

One MutationObserver watches the current column, tab attributes and replacement points up its ancestry. Rebind when those targets change. Ignore mutations inside posts and coalesce relevant notifications in a microtask. Mount and render commit synchronously. There is no fixed post-load wait. The former regression assertions expecting an automatic reset to All Bookmarks or a new root on a feed-only change were updated to verify retained selection, feed restoration and root reuse.
