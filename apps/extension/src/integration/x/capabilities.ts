import type { NativeSummary } from "../../rendering/native-category";

// Report only evidence from this scan. Historical validation is never a grant.
export function nativeCapabilities(scan?: NativeSummary) {
  const pageRecognized = scan?.context === "history-bookmarks";
  const nativeRowsSupported =
    !!scan &&
    scan.candidateArticles > 0 &&
    scan.acceptedRows === scan.candidateArticles;
  const nativeIdentitySupported =
    !!scan && scan.resolvedPrimaryIds > 0 && scan.unresolvedPrimaryIds === 0;
  const exclusiveFeedSupported =
    pageRecognized &&
    !!scan?.feedConnected &&
    nativeRowsSupported &&
    nativeIdentitySupported &&
    (!scan.matchingRows || scan.presentedRows === scan.matchingRows) &&
    !scan.reason;
  return {
    pageRecognized,
    nativeRowsSupported,
    nativeIdentitySupported,
    exclusiveFeedSupported,
    nativeMediaPreservationSupported:
      exclusiveFeedSupported && scan.matchingVideos > 0,
  };
}
