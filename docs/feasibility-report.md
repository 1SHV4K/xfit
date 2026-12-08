# Phase 0 feasibility report

The product owner confirmed Phase 1 categorized native video playback, compact switching and expanded navigation clearance. Phase 2 upgrade evidence and pending authenticated checks are recorded in the [Phase 2 report](phase-2-report.md).

## Phase 1 verification

Frozen dependency validation, strict type checking, 20 unit tests and the development, fixture and production builds passed. The unpacked browser suite passed in each build, including the long-feed sticky-header regression with a nested scrolling container, viewport resizing, popup overflow, keyboard selection, replacement and cleanup. The dedicated native-renderer suite passed its original image and video node, matching, filtering and restoration checks. These runs used isolated Chromium profiles.

## Phase 1 evidence

The product owner confirmed playback of the original video inside AI during Phase 0. The signed-in tab showed one native post available and zero missing references. Complete access to unmounted historical posts and the native bookmark-save category popup remain deferred.

On the signed-in pre-change page the expanded host occupied y=107–492 inside a sticky ancestor at y=0–492. At the sampled scroll position the first article started at y=268. The category section therefore obscured about 224 px of the post. X's sticky element used a column flex layout. The correction moves the expanded host outside that element and puts only compact controls inside it. Authenticated acceptance of the new layout requires reloading the unpacked build and performing the Phase 1 procedure.

**PHASE 0 REQUIRES LIVE VALIDATION** · 7 December 2026

## Signed-in timestamp diagnosis

Inspection of the signed-in All Bookmarks diagnostics confirmed the virtual layout passed. All three candidates failed the primary timestamp check. Each native author header contained one timestamp inside an anchor with an explicit link role. The quote exclusion selector matched the timestamp anchor itself. The correction checks the enclosing quote container separately from the primary anchor. Signed-in playback still requires verifying the corrected build. The native regression now uses the observed explicit role.

## Authenticated native-row correction

The developer found the same three top-level tweet articles in All Bookmarks and AI. Each contained one author header, one timestamp and one video. The first article's two single-child wrappers lead to an absolute, transformed cell. Its relative list has four children and a 2,193 px minimum height. The earlier host diagnostic placed the extension after the tabs in a post-free branch, with no linked tab panel.

The old `flowRows` validator required ordinary flow and an unambiguous single-child path from each feed child to an article. It returned null for this geometry before comparing any primary permalink. A branching section above the list could also stop that traversal earlier. Thus the preview was evidence of a layout rejection, not evidence that the AI post was missing. The report did not disclose the transform matrix, the fourth child's contents or all three timestamp destinations.

The updated renderer discovers articles across the primary column, compares primary permalinks to local string IDs, then tests the isolated branch for a supported layout. The regression reconstructs the reported depth, row count and minimum height. Vertical translations and an empty fourth child are explicit fixture assumptions. Authenticated matching, genuine playback, visibility restoration and X's response to the smaller list still require the signed-in test in the manual guide. Historical posts that X has unmounted have no original player here.

## Earlier native preservation and browser side panel results

The user's authenticated screenshot report confirms one AI assignment, a surviving category bar, hidden unrelated posts and a genuine author/text preview. The original video was absent. Production had selected whole-feed or row suppression and rendered publisher markup because its identity matcher was restricted to a dedicated synthetic fixture.

The experimental renderer compares the selected category's string IDs with primary timestamp links in the already loaded Bookmarks feed. It accepts a recognized tweet article with one outer author header and one timestamp permalink. Quote containers, nested articles, ambiguous headers and media-specific URLs cannot supply a match. Normal-flow rows can be collapsed in place. Fixed-size wrappers, absolutely positioned or translated cells, and unrecognized list children decline native layout. A previously validated feed boundary still allows previews. Loss of that boundary restores native browsing. Only explicit local assignments survive navigation.

| Acceptance area | Result |
|---|---|
| Authenticated category UI and earlier feed isolation | User-reported screenshot confirms the visible bar, one AI record and unrelated rows hidden in the prior preview mode. |
| Direct assignment and persistence | Unpacked synthetic History test opened a picker from a timestamp, saved, and reassigned using the alternate selection control. Existing storage regressions cover reload. Authenticated native control pending. |
| Original text, photo and video elements | Unpacked synthetic test retained the same article, image and video objects, hid unrelated and quoted-only matches and suppressed duplicate previews. The two-row feed shrank after filtering. |
| Real playback of the user's AI video | Pending. No connected authenticated tab was available. Genuine widget photo and clicked video playback from the prior ordinary-webpage experiment remain separate evidence. |
| Missing history and recycling | Native counts track missing matches as hrefs and rows change. Preview view remains available. Absolutely positioned fixture cells trigger layout fallback. Live virtualization and scroll stability remain open. |
| Empty categories, All Bookmarks, Likes, host recovery, tabs and reload | Browser regressions cover hiding, restoration, original interactions, host replacement and same-document switching. Signed-in acceptance of this experimental version remains open. |
| Native-save popup | Mock acknowledgement validated in the fixture build. No reliable published success signal was identified for the real native action. Explicit local assignment is the available workflow. |
| Chrome side panel | A user click opened a real SIDE_PANEL context in an unpacked test build. Chrome enforced the existing HTTPS renderer's frame-ancestors policy. The frame timed out and was disposed. History and tab count stayed unchanged. Panel text, photo and playback were unavailable. |
| Security and cost | Storage remains the production build's only permission. The separate test build adds sidePanel. The experiment made no paid API calls, deployed no service and did not change X or renderer response policies. |

**Production recommendation.** Keep the storage and preview fallback available. Keep native matching opt-in until the exact AI video plays in authenticated History, live scrolling/restoration are validated, and platform compatibility is established. A successful mounted-row test would cover only posts X still renders. Guaranteeing rich historical media in the central column requires a supported integration beyond this renderer, or acceptance of narrower coverage. The tested side panel does not satisfy that central-column requirement.

**Reproduction.** Run the frozen install, typecheck, unit tests, development/production/fixture builds and the three browser suites described below. Run `node tests/native-validation.mjs`; then `node experiments/side-panel/build.mjs` and `node tests/side-panel.mjs`. The separate panel build is disposable. Tests use a clean profile. [Signed-in AI acceptance procedure](manual-testing.md#validate-the-existing-ai-video-in-authenticated-history)


## Authenticated CSP and direct official frames

The supplied authenticated excerpt allows frames from `https://platform.twitter.com` and `https://platform.x.com`. The user reports that the Cloudflare Pages origin is excluded, that the widget hosts are not explicitly listed in `script-src`, and that `*.twimg.com` resources are permitted for images and media. The attachment contains an ellipsis and a summary rather than a complete raw header. The explicit `frame-src` governs frame destinations ahead of the `child-src` and `default-src` fallbacks. Neither that directive nor the media allowlist grants permission to execute the publisher script in the parent. [MDN frame-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-src)

X documents publisher markup, oEmbed and the JavaScript widget factory. Its supported rich-post workflow initializes the widget in the embedding page. All three genuine public samples returned HTTP 200 from X Publish. Each supplied a blockquote and a script from platform.x.com. None supplied an iframe. Inspection of the SpaceX post after calling the documented factory showed one post iframe titled **X Post**, served from platform.twitter.com. At a 380-pixel viewport the author and text appeared, the player fit, the video clock advanced after a Play click, and one tab stayed open. The observed platform document responses had neither a frame-ancestors directive nor an X-Frame-Options header. Those observations describe these responses only. The earlier NASA test verified a decoded photo from X's media host. [X Publish](https://publish.x.com/) · [X embedded posts](https://docs.x.com/x-for-websites/embedded-posts/overview) · [Parameter reference](https://docs.x.com/x-for-websites/embedded-posts/guides/embedded-tweet-parameter-reference) · [X Help on media embeds](https://help.x.com/en/using-x/how-to-embed-a-post)

**Decision.** No supported standalone post or video iframe interface was identified. X documents width, theme and widget initialization, but provides no standalone frame URL construction, readiness, resize or parent-message contract for these references in the reviewed materials. Whether the internal frame can operate independently is undetermined. The direct-frame proof of concept, authenticated placement and production queue integration were conditional on support and were not run. No Cloudflare deployment or feature flag was added.

| Approach | Text / image / playable video | Placement on authenticated X | Historical coverage | Cost, security and maintenance |
|---|---|---|---|---|
| Native filtering | Fixture text and controls pass; original image/video nodes retained. Actual authenticated playback unverified. | Loaded-row matching is fixture-only. | Currently mounted rows only. | No paid API. Reliant on changing native DOM identity and continued policy review. |
| Direct official X frame | No standalone result for any medium. Official widget-managed rendering works on a webpage. | Official origins allowed; direct placement unverified. | No supported mechanism established. | No paid API tested. Requires a documented provider interface before implementation. |
| Static publisher preview | Genuine author and text verified for all three; photo and player absent. | Production adapter, authenticated end-to-end check outstanding. | Locally recorded references with available publisher markup. | No paid API. Script-free allowlisted markup; maintain parser, layout and per-post fallback. |
| Cloudflare HTTPS renderer | Text, photo and clicked playback verified under a controlled parent using static assets. | Proposed independent origin excluded by reported authenticated policy. | Individually supplied, available public posts. | No deployment or hosting charge incurred. Separate origin, hosting/privacy obligations and provider maintenance. |
| Extension-owned side panel | All media untested in this surface. | Would sit alongside X in browser UI. | Coverage and publisher support unverified. | No cost measured. Would require its own permission, isolated rendering feasibility test and MV3 review. |

### Final Phase 0 gate

- **Verified:** supplied authenticated CSP findings reviewed; widget origin identified; no documented direct interface found; genuine public text, photo and clicked video in supported web-widget contexts; no automatic tabs in the media test; no paid API or security bypass.
- **Verified in extension tests:** queue batching and concurrency, stale-work cancellation, per-post fallback, exclusive and empty categories, native restoration, Likes isolation, host recovery and same-tab navigation. Production requests only storage and matches HTTPS x.com.
- **Verification commands:** frozen pnpm install, typecheck, unit tests, development/production/fixture builds, and unpacked browser suites. The privacy and removal regression verifies a marked protected reference receives zero publisher requests, while a purported iframe response from either an official or unrelated origin produces no category frame.
- **Unverified:** authenticated rich placement and live native matching/playback. Direct iframe lifecycle and sizing have no supported contract to validate. Existing external-frame timeout, sizing, cleanup and stale-response tests apply to the earlier isolated experiment only.
- **Constraint to change:** permit an explicit rich viewing surface outside the X document, or obtain a supported X rich-embed interface usable within History. Accepting only currently loaded native rows would narrow historical coverage and still require authenticated validation.

The remaining sections preserve earlier Phase 0 experiments and their results.

## Categorized feed validation

The authenticated structural diagnostic showed three articles in a visible primary column with one child. The extension host ended a visible, three-child navigation wrapper with zero articles. Neither native tab linked a panel. Both legacy resolver paths therefore returned no feed. The prior fallback displayed local results above the full timeline. The diagnostic does not identify the exact article ancestors. At runtime the new resolver checks for a separate following branch that contains every active article before hiding individual rows. A browser fixture reproduces the supplied counts and placement, then replaces one article and verifies all three are restored.

### Public post results

The official public oEmbed service returned each requested post and its author. In a disposable Chromium profile, the production build rendered these live responses in a synthetic History shell. The shell supplies only placement. All preview data came from X Publish.

| Public reference | Author and text visible | Actual inline media |
|---|---|---|
| [jack, text](https://x.com/jack/status/20) | Yes | Text post |
| [NASA, image](https://x.com/NASA/status/1546621144358391808) | Yes | Image absent |
| [SpaceX, video](https://x.com/SpaceX/status/1845442658397049011) | Yes | Player absent, playback unavailable |

All three quotes fit the 380-pixel viewport and inherited white text on a dark background. Opening the category created zero tabs. The packaged sandbox probe exercised official widget markup in light mode and the widget factory in dark mode for each post. Light mode reported initialization with no visible content. Dark mode reported widget unavailable. Chrome blocked a widget JavaScript URL under the sandbox script policy and rejected a widget request from opaque origin `null` under CORS. The sandbox lacked extension API access and all six widget cases kept one tab. The signed-out History navigation did not load within the probe deadline. Placement and presentation on authenticated X remain unverified.

### Completion gate

| Requirement | Evidence and status |
|---|---|
| Genuine references and inline text | Public endpoint and production text renderer verified for three posts. Authenticated placement pending. |
| Image, video, user-initiated inline playback | Failed. The shipped renderer displays publisher text and links only. |
| Category queue and per-post failure | Implemented. Unit tests cover ordering, deduplication, bounded concurrency, cancellation and error isolation. |
| Exclusive category, empty state, native restoration, Likes isolation, same-document switching | Browser fixtures cover these behaviors including the reported structural layout. Authenticated revalidation pending. |
| Persistence, direct assignment, moving, same-tab opening, sample isolation | Browser and repository tests. Explicit drag/drop and manual assignment supported. Historical bookmarks require individual user-provided references. |
| Supported native filtering | Fixture-only. No supported production post enumeration, rendering or save-confirmation interface established. |
| Cost, permissions and policies | No paid dependency. Production uses packaged code, storage permission and an X-only match. Public publisher integration is provisional for distribution. |
| Build and manual testing | Development, production and fixture builds exercised. Authenticated test and actual video playback remain open. |

X documents the public publisher workflow. Its help and developer policies do not establish a supported mechanism to instantiate private native post components from a stored ID. The sandbox test establishes technical isolation, not Chrome Web Store or X approval. For full media, the product needs a supported rich rendering surface compatible with these restrictions, or a revised requirement accepting publisher text with same-tab media viewing. [X Publish](https://publish.x.com/) · [X embedding help](https://help.x.com/en/using-x/how-to-embed-a-post) · [X terms](https://x.com/en/tos) · [Developer policy](https://docs.x.com/developer-terms/policy) · [Chrome MV3 requirements](https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements) · [Chrome extension security](https://developer.chrome.com/docs/extensions/develop/migrate/improve-security)

### Reproduction

From the repository root run the following with an extension-capable Chromium installed for Playwright. Set `PLAYWRIGHT_BROWSERS_PATH` to the installation directory if required. The last two programs contact public services using a fresh profile. Inspect the per-post outputs to distinguish content from frame initialization.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm typecheck
pnpm test
pnpm build:dev
pnpm build
pnpm --filter extension exec wxt build --mode fixture
CHECK_CHROME_UI=1 TEST_BUILD=dev pnpm test:browser
CHECK_CHROME_UI=1 TEST_BUILD=production pnpm test:browser
CHECK_CHROME_UI=1 TEST_BUILD=fixture pnpm test:browser
node tests/public-preview.mjs
node tests/public-embed.mjs
```

The following sections record earlier proof-of-concept results.

## A. Implementation

A loadable MV3 extension adds a scoped React category bar to a recognized Bookmarks layout, presents local reference cards, and restores the native feed on exit. Users paste individual links and choose a mock category. A separately built fixture experiment connects a mock bookmark button to the same picker. No authenticated X tab was available in the connected browser inventory. All browser behavior below was measured on synthetic HTML.

## B. Project structure

```text
apps/extension/
  entrypoints/background.ts                 Worker, PING and repository commands
  entrypoints/content/{index.tsx,style.css} Shadow root and scoped styles
  src/integration/x/                        Route, lifecycle, landmarks, theme and fixture adapters
  src/experiments/BookmarkPageExperiment.tsx
  src/components/{bookmarks,categories,popup}/
  src/storage/{experimental.repository.ts,messages.ts}
  src/types/{bookmark.ts,category.ts}
  src/utils/post-url.ts
  wxt.config.ts, tsconfig.json, package.json
tests/
  fixtures/{bookmarks-page.html,timeline.html,sample-bookmarks.json}
  phase0.test.ts, browser.mjs
docs/
  product-overview.md, technical-decisions.md, manual-testing.md, feasibility-report.md
README.md, package.json, pnpm-workspace.yaml, pnpm-lock.yaml
```

## C. Executed commands and results

| Command | Result |
|---|---|
| `pnpm install --ignore-scripts`, then `pnpm install --frozen-lockfile --ignore-scripts` | Installed and reproduced the workspace from its lockfile. |
| `pnpm typecheck` | WXT type generation and strict TypeScript passed after correcting worker storage and DOM types. |
| `pnpm build:dev` and `pnpm build` | Generated unpacked development and production MV3 directories. |
| `pnpm --filter extension exec wxt build --mode fixture` | Generated the isolated test build. |
| `pnpm test` | 11 Vitest cases passed. |
| `PLAYWRIGHT_BROWSERS_PATH=/tmp/x-bookmark-browsers pnpm exec playwright-core install chromium --no-shell` | Installed Chrome for Testing 159.0.8154.6. |
| `PLAYWRIGHT_BROWSERS_PATH=/tmp/x-bookmark-browsers CHECK_CHROME_UI=1 TEST_BUILD=fixture pnpm test:browser` | Passed with the unpacked fixture build. |
| Same browser command with `TEST_BUILD=production` | Passed with the ordinary manual-link build. Mock save signals were ignored. |

The browser harness routed all document requests to fixtures in a disposable profile. It verified the extension appeared in Chrome’s extensions manager with Developer mode enabled, then exercised the content script and worker. The interactive Load unpacked file chooser in the user's Chrome profile is untested. The initial Brave run exposed a pre-commit route event and a focus-before-layout issue. Both were fixed and regression tested. An attempted automated load in installed branded Chrome 157 returned “Method not available”, so the reproducible Chrome runs used Chrome for Testing.

## D. Experiment results

| Experiment and implementation files | Test result and actual observation | Limitation / policy consideration | Decision and blocker |
|---|---|---|---|
| 1. Insert one shadow host above the candidate feed. `selectors.ts`, `page-adapter.ts`, `theme-adapter.ts`, content entrypoint and CSS. | **PARTIALLY VALIDATED**. Browser fixture mounted one bar, kept navigation and search usable, inherited both theme colors and isolated button styles. Unsupported page retained its native article. | X publishes no DOM contract for this extension. English heading, primary column, search placement, post containers and accessible timeline label are fixture assumptions. | Keep the guarded insertion and check a signed-in page before relying on selectors. |
| 2. Observe WXT destination changes and coalesce DOM mutations. `routes.ts`, `route-observer.ts`, `ui-lifecycle.ts`. | **PARTIALLY VALIDATED**. Direct entry, Home, Back/Forward, host removal and replacement feed recovered in the fixture. Leaving a category restored the previous display style. | Site rerenders can change boundaries. A remount resets selection to All Bookmarks. Live lazy loading and sticky headers remain unmeasured. | Retain route-scoped lifecycle and verify on live X. |
| 3. Anchor a picker to the manual action or fixture acknowledgement. `bookmark-*-adapter.ts`, `post-context-adapter.ts`, `components/popup/`. | **PARTIALLY VALIDATED**. The mock success opened one picker, failure and unbookmark produced none. Keyboard selection, dismissal, anchor loss and viewport bounds passed. | A mock acknowledgement is available only in the fixture. No official webpage signal or permission for automated native collection was established. | Use the pasted-link path on X. Gate any future native integration on technical and policy evidence. |
| 4. Persist individual references. `experimental.repository.ts`, `messages.ts`, `background.ts`, `types/`, `post-url.ts`. | **PASS** for the test library. Five seeded IDs, duplicate handling, move, filtering, empty state and removal passed. A real worker returned PONG and storage persisted across page reload. | One profile-scoped test library and small array writes. Storage cannot verify a post exists or that X bookmarked it. | Retain local IDs and URLs. Revisit ownership and storage scale before production. |
| 5. Render category cards and assess official previews and native presentation. `components/bookmarks/`. | **PARTIALLY VALIDATED**. Offline fixture cards rendered URLs, categories, move controls and Open on X. Full preview rendering **NOT TESTED**. | X provides public website embeds without a documented paid API step. Protected posts cannot generate embed code. A compliant isolated extension context, efficiency and privacy remain unresolved. Reusing internal native components would depend on private implementation details. | Ship the link experiment. Keep original posts in their native feed. No remote widgets or content extraction. |
| 6. Switch categories in place. `CategoryBar.tsx`, `CategoryTab.tsx`, `BookmarkPageExperiment.tsx`. | **PARTIALLY VALIDATED**. Programming/AI/Startups/Uncategorized changed from **2/1/1/1** to **1/2/1/1** after one move. Five IDs remained. All Bookmarks restored the original grid. An unidentified feed remained visible alongside local cards. | Feed layout and scroll restoration on live X remain unverified. A stale or ambiguous feed boundary must never hide unrelated site controls. | Keep both presentation paths and validate the boundary on X. |
| 7. Evaluate historical retrieval and identity. Reviewed official bookmark documentation and recorded scenarios below. | **BLOCKED** for complete history, native sync and verified X identity in the API-free prototype. Live retention and account-switch behavior **NOT TESTED**. | Private native bookmarks belong to the authenticated X user. Rendered nodes cannot demonstrate historical completeness, and display names do not establish ownership. | Use individual links, consider explicit file import later, and require a library choice or verified identity before account-specific production use. |

## E. Technical findings

The adapter locates the main column, an English Bookmarks heading and a single candidate feed containing an article. A recognized heading with an uncertain feed can support a local panel while leaving the native section visible. Missing safe landmarks cause a no-op. The lifecycle observes structure within the column and direct replacements along its ancestors. It releases observers, listeners and the React root on exit. The picker uses Floating UI to reposition and flip around the trigger.

The normal build never reads a post link from a native button. In the fixture the user clicks a mock button, which acknowledges a successful transition. A failed save or an unbookmark does not acknowledge a save. On live X, a click, icon change or optimistic UI update cannot certify server persistence. X’s terms restrict scraping without prior written consent, and its automation rules constrain automated activity. This review establishes no approval for intercepting native actions. [X Terms](https://x.com/en/tos) · [Automation rules](https://help.x.com/en/rules-and-policies/x-automation) · [Developer Policy](https://docs.x.com/developer-terms/policy)

Opening a local card lets X enforce access at viewing time. Publisher embeds support eligible public posts and contact X to render rich content. Previously embedded content can lose media after deletion or protection. Rendering many such previews would introduce third-party requests and layout work. No performance benchmark or compliant isolated embed was established. [Official embed guidance](https://help.x.com/en/using-x/how-to-embed-a-post) · [Privacy](https://help.x.com/en/x-for-websites-ads-info-and-privacy) · [Chrome remote-code policy](https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code)

| Event or question | Behavior and safe fallback |
|---|---|
| Older bookmarks and virtualized posts | Whether X currently loads them lazily or retains earlier nodes is unknown. A visible subset cannot establish completeness. Users can paste a link to an older post they locate themselves. |
| User-provided import | Feasible in principle for files containing explicit URLs. Validate entries, show scope and deduplicate by string ID. Format availability and archive completeness remain unknown. No importer in Phase 0. |
| Removal on another device or native unbookmark | The local record persists. Repository removal affects the local library only. |
| Addition from mobile | No local change until a user provides the link. |
| Deleted or protected post | The local URL and optional user title persist. X decides whether the destination is viewable. No background availability checks. |
| Account switch or logout | The same extension test library remains accessible in that browser profile. A typed username is self-reported. Automatic account discovery and reliable switch detection are unverified. Avoid sharing sensitive links in this test library. |
| Official access | The documented bookmarks API requires authenticated user context. It is outside the API-free experiment. [X bookmarks documentation](https://docs.x.com/x-api/posts/bookmarks/introduction) |

## F. Manual testing

Follow the [authenticated Chrome test procedure](manual-testing.md). Record the browser version, locale, theme, anchor availability, native feed restoration and console errors. No credential sharing is needed.

## G. Completion checklist

Checked browser items below refer to automated tests on synthetic documents in a real browser. “Live” means authenticated X and remains pending. Cleanup is also verified by source inspection, remount and restoration checks.

### Project setup

- [x] Project directory created.
- [x] WXT initialized correctly.
- [x] React and TypeScript configured.
- [x] Development build succeeds.
- [x] Production build succeeds.
- [x] Extension loads in Chrome developer mode.
- [x] Background messaging works.
- [x] Minimal permissions configured.

### X page integration

- [x] Bookmarks route detection works.
- [x] Experimental category bar can be injected.
- [ ] Original X navigation remains unaffected on live X. Fixture navigation passed.
- [ ] Original X feed remains functional on live X. Fixture feed restoration and search passed.
- [x] Shadow DOM style isolation works.
- [x] Light and dark appearance evaluated.
- [x] Missing DOM anchors are handled safely.

### SPA lifecycle

- [x] Navigation to Bookmarks is handled.
- [x] Navigation away is handled.
- [x] Browser Back and Forward are handled.
- [x] Duplicate UI is prevented.
- [x] Observers and event listeners are cleaned up.
- [x] Native visibility changes are restored.

### Bookmark popup

- [x] Experimental category picker works.
- [x] Popup positioning works.
- [x] Popup dismissal works.
- [x] Native bookmark interaction feasibility evaluated.
- [x] Saved and unsaved state limitations documented.
- [x] Supported user-initiated fallback implemented.

### Local bookmark storage

- [x] Valid post URLs are accepted.
- [x] Invalid post URLs are rejected.
- [x] Post IDs are extracted correctly.
- [x] Duplicate records are prevented.
- [x] Bookmark references persist after reload.
- [x] Category reassignment works.

### Category rendering

- [x] Local bookmark cards render successfully.
- [x] Custom category filtering works.
- [x] Category counts update correctly.
- [x] Category switching does not reload the webpage.
- [x] Native feed restores when selecting All Bookmarks.
- [x] Empty categories are handled.
- [x] Official embed feasibility evaluated.
- [x] Link-card fallback works independently.

### Testing and feasibility

- [x] Automated tests executed.
- [x] TypeScript checks pass.
- [x] Build errors resolved.
- [x] Historical bookmark retrieval limitations documented.
- [x] X account identification limitations documented.
- [x] Platform policy restrictions reviewed.
- [x] Manual testing instructions prepared.
- [x] Unverified integrations clearly identified.
- [x] Feasibility report completed.


## H. Phase conclusion

**PHASE 0 REQUIRES FURTHER VALIDATION**. The production bundle and fixture experiments support the local-link design. The release decision still depends on authenticated layout, SPA behavior, native feed preservation and policy review. Keep explicit categorization and link cards as the working baseline.

## History correction — diagnosis before changes

The user's manual report describes /i/history, a History title, native Bookmarks and Likes tabs, a bookmark feed under the selected Bookmarks tab, and no extension UI. Only the written screenshot description was attached to this chat. No authenticated browser tab was connected for DOM inspection.

The original production manifest already matched https://x.com/*. The exact legacy route check prevented trackPage from starting on History. Even after expanding the route, findAnchors required an English Bookmarks heading and expected a standalone, narrowly labelled region containing an article. Its fallback inserted relative to the heading without recognizing native tabs. The mutation filter omitted aria-selected, and category cleanup checked the legacy pathname for scroll restoration. These are confirmed code findings. Actual live roles, names, selection signals, feed boundaries and loading behavior remain unverified.

### Corrective implementation and evidence

- **Route and layout.** Changed `routes.ts`, `route-observer.ts`, `ui-lifecycle.ts` and the content entrypoint. Added `history-adapter.ts` and `diagnostics.ts`. The new context model distinguishes legacy Bookmarks, History Bookmarks, History Likes, other routes and unknown History states. Only the two bookmark contexts can mount. A known tab layout with an unverified feed boundary supports an additive local view. An unrecognized placement leaves the native page alone.
- **Cleanup.** Updated `BookmarkPageExperiment.tsx` to log feed restoration in development and scope scroll restoration to the originating pathname and a rendered feed. The shadow host, native tabs and local repository retain their respective ownership. Same-URL selection mutations trigger a context check before the next paint. Replaced content and missing hosts use the existing coalesced reconciliation.
- **Tests.** Kept the original cases in `tests/browser.mjs` and added `tests/history-browser.mjs` and `tests/fixtures/history-page.html`. The browser suite verified placement, persistence of previously moved links, category filtering without a new document, All Bookmarks, Likes from an open picker, three tab round trips, a usable Likes action, host replacement, feed replacement, missing anchors, unknown/conflicting selections, localized tab labels with panel identifiers, refresh and SPA history traversal.
- **Delivery.** Updated this report, the decision log, manual testing guide and README. Regenerated the unpacked content bundles for development, fixture and production. The storage schema, worker, dependencies and manifest permissions did not change.

| Command executed | Actual result |
|---|---|
| `pnpm install --frozen-lockfile --ignore-scripts` | Lockfile passed supply-chain policies and was up to date. |
| `pnpm typecheck` | WXT generated types and TypeScript exited 0. |
| `pnpm test` | 1 test file, 11 tests passed. |
| `pnpm build:dev`, `pnpm build`, `pnpm --filter extension exec wxt build --mode fixture` | All exited 0. WXT reported total sizes of 463.76 kB, 252.19 kB and 463.81 kB respectively. |
| `PLAYWRIGHT_BROWSERS_PATH=/tmp/x-bookmark-browsers CHECK_CHROME_UI=1 TEST_BUILD=production pnpm test:browser` and the same command with `TEST_BUILD=fixture` and `TEST_BUILD=dev` | All three printed PASS for History and the legacy regression suite. The development build emitted structured layout messages, and the production and fixture builds omitted them. |
| Read `apps/extension/.output/chrome-mv3/manifest.json` | Manifest V3, one content-script match on https://x.com/* and only the storage permission. |

Initial History test runs caught an ambiguous test button name and an assertion that sampled a removed feed before observer cleanup. The revised test selects the exact action and waits for restoration on the removed element. Final runs passed using the built bundles. Authenticated revalidation is still pending. See the [History manual procedure](manual-testing.md#revalidate-the-history-layout-in-the-existing-chrome-profile).

### Corrective completion checklist

Implementation and automated functionality items below refer to source inspection and synthetic Chrome tests. The user's existing personal library was not inspected. Cross-layout persistence was verified on previously written fixture data.


### Diagnosis

- [x] Existing implementation inspected.
- [x] Actual root cause identified or clearly documented as unresolved.
- [x] User-reported screenshot observations recorded.
- [x] Previous route assumptions evaluated.

### Route and layout support

- [x] Legacy Bookmarks route remains supported.
- [x] History route supported.
- [x] Bookmarks active-tab detection implemented.
- [x] Likes active-tab detection implemented.
- [x] Unknown states handled safely.
- [x] Layout-aware category insertion implemented.

### Lifecycle

- [x] Category interface mounts on Bookmarks.
- [x] Category interface disappears on Likes.
- [x] Switching tabs without navigation is handled.
- [x] Returning to Bookmarks remounts the interface.
- [x] Duplicate interfaces prevented.
- [x] Native feed visibility restored.
- [x] Observers and event listeners cleaned up.

### Functionality

- [x] Experimental categories remain functional.
- [x] Local bookmark rendering works.
- [x] Category switching does not reload X.
- [x] Bookmark movement works.
- [x] Native navigation on both synthetic layouts remains functional.
- [x] Existing local data remains intact.

### Verification

- [x] Existing automated tests pass.
- [x] New History-page tests pass.
- [x] TypeScript checks pass.
- [x] Production build succeeds.
- [x] Browser permissions remain minimal.
- [x] Development diagnostics available.
- [x] Documentation updated.
- [x] Manual testing instructions provided.

### Authenticated live validation

- [ ] Category bar visibly appears on the actual History page.
- [ ] Programming category displays its local cards.
- [ ] All Bookmarks restores the native feed.
- [ ] Likes does not display extension categories.
- [ ] Returning to Bookmarks works.
- [ ] SPA navigation works on the authenticated website.
- [ ] Native X functionality remains unaffected.

**PHASE 0 REQUIRES FURTHER VALIDATION**

## Category bar disappearance after native feed loading

**Live evidence.** The tester observed the Local test library alongside a spinner on /i/history with Bookmarks selected. Once posts and media loaded, the interface disappeared while the route and native selection stayed the same. The attachment contained the written account of both screenshots. No authenticated X tab was accessible for a post-fix test or DOM inspection.

**Reproduction and cause.** The old unpacked development build passed the previous History suite. On a new synthetic layout, the host mounted beside a loading state. After replacing its spinner wrapper with a section containing a post, Chrome reported `Post-load host count: 0 original connected: false`. The previous resolver walked up to the column child when it lacked a linked panel. That child wrapped both the navigation and the timeline. Adding the post made the resolver reject the branch, and cleanup unmounted the valid interface. A separate defect reset category state whenever the feed reference changed. The old code tracked a host reference, not just a Boolean.

This establishes a fixture cause. On the user's page, native host/ancestor replacement, changing tab semantics, CSS visibility, an observer-rebinding gap or a runtime error remain alternate explanations. The screenshots do not distinguish them. The corrected trace and read-only structural probe distinguish missing DOM from hidden DOM and extension-initiated cleanup.

**Changes.** Updated `history-adapter.ts`, `page-adapter.ts`, `ui-lifecycle.ts`, `diagnostics.ts`, `entrypoints/content/index.tsx` and `BookmarkPageExperiment.tsx`. Updated `tests/browser.mjs` and `tests/history-browser.mjs`; added `tests/loading-browser.mjs` and `tests/fixtures/history-loading.html`. Regenerated all three unpacked bundles and updated the README, decisions and manual guide.

**Regression evidence.** Fixture A transitions from spinner to an unlinked populated section while keeping the exact host, then introduces a linked panel while a category is open. B removes the host with a picker open. C and D replace the navigation, panel, column and main ancestor, including a copied host shell, then mutate the new tabs. E removes and restores the selected signal. F runs four feed/host replacements, checks four matching unmounts/remounts, one host, preserved AI cards and restoration on each old feed. Twenty post-content mutations produce no new lifecycle events after settling. G switches to Likes within the same task as host/feed replacement and tests departure while recovery is pending. H uses the existing already-populated History fixture. These scenarios share two synthetic documents. No captured X content is involved.

| Commands run from the project root | Result |
|---|---|
| `pnpm install --frozen-lockfile --ignore-scripts` | Lockfile passed policy validation and was up to date. |
| `pnpm typecheck` and `pnpm test` | Strict TypeScript passed; 1 Vitest file and 11 tests passed. |
| `pnpm build:dev`, `pnpm build`, `pnpm --filter extension exec wxt build --mode fixture` | WXT produced development, production and fixture bundles. |
| `PLAYWRIGHT_BROWSERS_PATH=/tmp/x-bookmark-browsers CHECK_CHROME_UI=1 TEST_BUILD=dev pnpm test:browser` and the same command with `TEST_BUILD=fixture` and `TEST_BUILD=production` | All three exited 0. Each printed PASS for History, loading/recovery, and the legacy extension suite. |
| Read the generated production manifest | MV3, storage permission, one content-script match on https://x.com/* and the existing background worker. |

**Build for installation.** `/home/ishvak/Projects/xfit/x-bookmark-manager/apps/extension/.output/chrome-mv3`. The [live test and diagnostic procedure](manual-testing.md#verify-the-loading-to-feed-transition) also covers the development bundle.

### Loading correction completion checklist

Checks under implementation and automated verification describe synthetic browser evidence. The authenticated section applies to the newly built extension.


### Diagnosis

- [x] Existing lifecycle implementation inspected.
- [x] Screenshot evidence documented.
- [x] Host removal, visibility and unmounting scenarios investigated.
- [x] Root cause established or clearly marked unresolved.
- [x] Actionable lifecycle diagnostics implemented.

### Mounting architecture

- [x] Stable insertion-point resolution implemented.
- [x] Host connectivity checked.
- [x] Stale mount references cleaned up.
- [x] Centralized reconciliation implemented.
- [x] Reconciliation is idempotent.
- [x] Concurrent or stale mounts handled safely.
- [x] No duplicate React roots.

### Dynamic rendering

- [x] Loading-to-loaded transition handled.
- [x] Native feed replacement handled.
- [x] Extension host removal handled.
- [x] Insertion anchor replacement handled.
- [x] Observer target replacement handled.
- [x] Temporary ambiguous states handled.
- [x] No arbitrary fixed-delay dependency.
- [x] No infinite remount loop.

### Existing functionality

- [x] Category filtering still works.
- [x] Local bookmark movement works.
- [x] Existing data remains intact.
- [x] All Bookmarks restores the native feed.
- [x] Likes remains unaffected.
- [x] SPA navigation remains functional.
- [x] Popup cleanup remains functional.

### Automated verification

- [x] Previous tests pass.
- [x] New lifecycle tests pass.
- [x] Browser fixture tests pass.
- [x] TypeScript checks pass.
- [x] Development build succeeds.
- [x] Production build succeeds.
- [x] Permissions remain minimal.
- [x] Documentation updated.

### Authenticated live verification

- [ ] Category interface appears on X History.
- [ ] Category interface survives completion of native bookmark loading.
- [ ] Interface remains available after scrolling.
- [ ] Interface does not duplicate.
- [ ] Category switching works.
- [ ] All Bookmarks restores native feed.
- [ ] Likes switching works.
- [ ] Returning to Bookmarks works.
- [ ] Refresh and SPA navigation work.

**PHASE 0 REQUIRES FURTHER VALIDATION**

## Genuine references, exclusive categories and inline rendering

**Authenticated evidence from the tester.** The category interface now survives History feed loading. The tester observed local URL cards, a new tab on Open on X, unavailable example posts, and unrelated native posts still visible beneath category results. Those observations apply to the earlier build. No genuine text, image or video permalink was supplied with this request. Post availability and the corrected build’s behavior on the tester's account remain unverified.

| Finding | Evidence and product consequence |
|---|---|
| Invalid example references | The repository seeded every absent library with five synthetic `example/status/…` strings. These were never validated public posts. Only fixture mode now seeds them. Fresh development/production libraries start empty. |
| Legacy data | On first v2 access, copy valid v1 references, titles, timestamps and assignments except the five exact shipped URL/ID pairs. Preserve v1, even when a sample was moved. A same-ID record with a different stored URL survives. Migration is serialized with writes and an existing empty v2 array stays empty. |
| New-tab navigation | BookmarkPreview used target=_blank. Normal Open on X activation now uses the same tab. A tab-scoped, one-time session entry remembers the category on supported browser Back navigation. |
| Native matching | **PASS on synthetic posts only.** The fixture filter displays matching existing articles exactly once, leaves their action handlers intact, reevaluates reused links, hides nonmatches and shows missing local references as cards. No real scroll/virtualization or media playback validation. The live build never runs the native matcher. |
| Isolated category cards | **PASS on recognized fixture boundaries.** A linked tabpanel or a single immediately following, explicitly named Bookmarks region can be isolated after structural checks. Category selection hides that region and preserves the tabs. The prior mixed display was the intentional no-boundary fallback. A copied screenshot cannot identify the safe live boundary. The fallback labels the native feed unfiltered and leaves it usable. |
| Official rich embeds | **BLOCKED for the extension context.** X documents eligible public post, photo and video embeds on publisher websites. Protected posts cannot generate embed code, and later deletion or protection can affect embedded media. An extension-compatible end-to-end pathway, CSP, theme, responsive sizing, privacy and genuine video behavior have not been validated. See the official sources in the [decision record](technical-decisions.md#genuine-references-and-rendering). |
| Uncategorized and history | Counts and Uncategorized refer to recorded local links only. There is no complete inventory of existing native bookmarks. A saved historical link can appear independently as a card; genuine historical text and media cannot currently be rendered independently. |
| Existing post categorization | The live workflow is X’s Copy link, paste, Categorize and choose. No native bookmark action is replayed. Direct article controls remain unverified. |

**Changed files.** Updated the worker, experimental repository, bookmark model, post URL parser, BookmarkPageExperiment, BookmarkPreview and History feed resolver. Added `src/storage/category-return.ts`, `src/rendering/native-feed-renderer.ts`, `src/rendering/use-bookmark-renderer.ts` and `tests/rendering-browser.mjs`. Extended the existing unit/browser suites, regenerated unpacked bundles and updated the README, decisions and manual guide.

**Executed verification.** Frozen dependency validation passed with `pnpm install --frozen-lockfile --ignore-scripts`. `pnpm typecheck` passed. `pnpm test` passed all 13 cases, including the original 11. `pnpm build:dev`, `pnpm build` and `pnpm --filter extension exec wxt build --mode fixture` produced unpacked MV3 bundles. The exact browser command was `PLAYWRIGHT_BROWSERS_PATH=/tmp/x-bookmark-browsers CHECK_CHROME_UI=1 TEST_BUILD=fixture pnpm test:browser`, repeated with TEST_BUILD=dev and TEST_BUILD=production. All three exercised History, legacy, loading/recovery, current-tab navigation and renderer gating in disposable profiles. Normal builds also exercised an initially empty library with links entered through Categorize. The production manifest requests storage and matches only https://x.com/*. [Manual validation](manual-testing.md#genuine-bookmark-validation)

### Completion checklist for this correction

Implementation and fixture results below refer to the packaged build. Genuine authenticated media checks remain open.


### Bookmark integrity

- [x] Cause of invalid experimental post references identified.
- [x] Synthetic records isolated from genuine libraries.
- [x] Supplied original post URLs preserved (synthetic permalink tests).
- [x] Post IDs stored as strings.
- [ ] Genuine bookmark references persist correctly.

### Native rendering

- [x] Native filtering feasibility investigated.
- [x] Native feed boundaries evaluated.
- [x] Lazy-loading limitations documented.
- [x] Native visibility restored correctly.
- [x] Safe fallback retained.

### Inline previews

- [x] Official embedding documentation reviewed.
- [x] Manifest V3 compatibility evaluated.
- [ ] Genuine text post rendering evaluated.
- [ ] Genuine image post rendering evaluated.
- [ ] Genuine video post rendering and playback evaluated.
- [x] Unavailable inline renderer falls back to a link without an external request. Live post availability is unknown.

### Category experience

- [x] Category switching does not reload X.
- [x] No automatic new tabs are opened.
- [x] Exclusive category filtering works or is explicitly documented as unresolved.
- [x] Existing bookmark categorization evaluated.
- [x] Uncategorized limitations handled accurately.
- [x] Previous SPA recovery functionality preserved.

### Verification

- [x] Existing tests pass.
- [x] New tests pass.
- [x] TypeScript checks pass.
- [x] Development and production builds succeed.
- [x] No unnecessary permissions introduced.
- [x] Manual testing instructions updated.
- [x] Actual authenticated validation status documented.

**PHASE 0 REQUIRES FURTHER VALIDATION**

## Inline media revalidation

**The rich widget works on the web. Its placement in authenticated X History remains unverified.** On 6 December 2026, three public publisher responses still contained their expected authors and text. In Chromium, the normal webpage rendered the jack text post, NASA's decoded photo, and SpaceX's video. In both light markup mode and dark factory mode a Play click succeeded and the video reported an unpaused clock beyond 0.2 seconds. All six widgets fit their column and kept one tab. One light video run recorded an aborted audio-segment request while video playback continued. Audio quality and full-length playback were not measured.

The harness supplied local HTML and JS at an HTTPS test origin. Publisher traffic used the live network. A second run used a real loopback HTTP server for the webpage assets and reproduced the media results. The external renderer then ran on a separate HTTPS test origin under a controlled X-origin shell, with its actual response policies. Its three frames measured 364 × 245 (text), 550 × 917 (photo), and 364 × 468 (video) pixels. The nested video played after a click. No account, cloud project or deployment was created.

**Target-page restriction.** An ordinary signed-out HTTP GET to X History ended on `/i/jf/onboarding/web`. Its enforced `frame-src` allows specific X and partner hosts, including `https://platform.twitter.com` and `https://platform.x.com`. It does not permit a developer-owned Pages origin. The public X homepage supplied the same restriction. Chromium navigation to History, onboarding and the homepage failed with `net::ERR_HTTP_RESPONSE_CODE_FAILURE` before it could attempt frame placement. There was no authenticated document in the test profile. A separate child site's `frame-ancestors` policy cannot grant it entry into the X parent. A third-party script's internal iframe URL is not evidence of a documented standalone integration.

| Renderer | Text | Photo | Player | Playback | Inside X History | Policy and browser security | Cost and coverage |
|---|---|---|---|---|---|---|---|
| Static oEmbed | Yes | Absent | Absent | Unavailable | Production mechanism, live data tested in a synthetic History shell | Script-free publisher markup, transient data; public-reference display remains provisional | No paid API; available public references individually |
| Ordinary webpage widget | Yes | Yes | Yes | Yes | Separate webpage | Documented publisher flow, normal origin, official script | No paid API; individually accessible public posts |
| Packaged sandbox widget | Absent | Absent | Absent | Unavailable | Failed before placement | Script loaded. Sandbox CSP rejected a JavaScript URL, nested opaque-origin request failed CORS | No paid API; no working rich coverage |
| Isolated HTTPS widget | Yes | Yes | Yes | Yes | Controlled parent passed. Public X policy excludes the proposed host; signed-in placement pending | Strict request/source checks, bounded sizing, distinct origin, no extension API. External hosting would disclose network metadata | No paid API; static hosting subject to provider limits; individual public posts |
| Native filtering | Fixture text and actions passed | Unverified | Unverified | Unverified | Experimental for already loaded fixture cells | No validated production identity contract or supported retrieval of missing rows | No paid API; loaded cells only |
| Same-tab link | On destination | On destination if available | Destination-dependent | Inline unavailable | User navigates from category | Ordinary permalink navigation | No paid API; recorded references, subject to X access |

### Completion checklist

- **Verified in browser experiments:** ordinary webpage baseline, diagnosed sandbox failure, genuine public text and image, actual player and clicked playback, responsive frame sizing, no automatic tabs, error handling, request correlation, timeout, cancellation and removal of the video frame.
- **Verified with fixtures and repository tests:** empty and assigned categories, late unrelated rows, native restoration and replacement, surviving controls, moving records, persistence, Likes cleanup, one host, stable document during switching, same-tab opening and queue limits. Existing production native isolation still requires a signed-in check.
- **Verified build and security scope:** frozen install, TypeScript, 19 unit tests, existing dev/fixture/production browser suites, new deterministic frame suite, live widget runs and all three builds. Inspected production MV3 manifest grants storage and matches only HTTPS x.com. Privileged business logic remains packaged. Experiments used standard browser policies and the official widget, with no paid API, media proxy, media storage, or direct requests to private X APIs.
- **Open:** inline rich rendering on an actual authenticated X document, authenticated native playback/filtering, full historical coverage, and distribution review for any external renderer. Existing text previews and navigation remain the production behavior.

**Product decision.** To guarantee rich media for individually recorded public posts with this architecture, allow a user-selected viewing surface outside the existing X document, or obtain a supported rich integration permitted by X History. Restricting a native approach to already loaded posts would also narrow historical coverage and would still require live validation.

[Ordinary webpage](../experiments/web-renderer/README.md) · [Static build](../apps/embed-renderer/) · [Reproduction, signed-in check and deployment instructions](manual-testing.md#reproduce-the-media-experiments)

## Phase 3 production integration

The current build selects the original media on recognized History rows by default. A category can hold more references than X currently mounts. Its local count, current native matches and missing references are independent. Unsafe geometry, ambiguous timestamps and a disconnected feed restore native browsing. Public text previews and same-tab links remain available as explicit fallbacks where the feed boundary supports them. Prior signed-in playback observations and current-build fixture results have separate entries in the [Phase 3 report](phase-3-report.md).

## Phase 4 per-post placement

The new implementation uses the original article, action group, image and video elements. A control can be inserted below the actions in ordinary flow. A fixed-height virtual action row needs sufficient inline room for a compact control. Unsupported layouts retain explicit timestamp and permalink entry. Native history coverage still depends on the currently mounted window. See the [Phase 4 report](phase-4-report.md) for the distinction between synthetic browser results and signed-in acceptance.
