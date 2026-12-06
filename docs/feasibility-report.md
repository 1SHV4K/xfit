# Phase 0 feasibility report

**PHASE 0 REQUIRES FURTHER VALIDATION** · 6 December 2026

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
