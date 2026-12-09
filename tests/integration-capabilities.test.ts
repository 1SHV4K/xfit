import { expect, it } from "vitest";
import { nativeCapabilities } from "../apps/extension/src/integration/x/capabilities";
import type { NativeSummary } from "../apps/extension/src/rendering/native-category";

const scan: NativeSummary = {
  context: "history-bookmarks", reason: null, hostConnected: true, hostVisible: true,
  feedConnected: true, feedVisible: true, candidateArticles: 3, acceptedRows: 3,
  visibleArticles: 1, ownedHiddenNodes: 2, rejectedRows: 0, rejectionCounts: {},
  identityReasons: {}, resolvedPrimaryIds: 3, unresolvedPrimaryIds: 0,
  savedReferences: 2, matchingRows: 1, presentedRows: 1, viewportMatches: 1,
  leadingGapPx: 0, overlappingRows: 0, coveredRows: 0,
  missingReferences: 1, stringReferenceIds: 2,
  matchingVideos: 1, videos: 3, virtualLayout: true,
};
it("keeps mounted media available when some historical references are absent", () => {
  expect(nativeCapabilities(scan).nativeMediaPreservationSupported).toBe(true);
  expect(nativeCapabilities({ ...scan, matchingVideos: 0 }).nativeMediaPreservationSupported).toBe(false);
});
it.each<Partial<NativeSummary>>([
  {context: "history-likes"}, {context: "unknown"}, {feedConnected: false},
  {acceptedRows: 2}, {unresolvedPrimaryIds: 1}, {reason: "ambiguous boundary"},
  {presentedRows: 0},
])("declines exclusive filtering when current page evidence changes (%j)", patch => {
  expect(nativeCapabilities({ ...scan, ...patch }).exclusiveFeedSupported).toBe(false);
});
it("waits for the first scan", () => {
  expect(nativeCapabilities().exclusiveFeedSupported).toBe(false);
});
