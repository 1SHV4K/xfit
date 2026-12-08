import { useRef, useState } from "react";
import {
  inspectNative,
  type NativeSummary,
  type FeedMode,
} from "../../rendering/native-category";
import { discoverRows } from "../../rendering/native-row-discovery";
import { findBookmarksPageContainer } from "../../integration/x/page-adapter";
import type { PostIdentity } from "../../rendering/native-row-discovery";

interface Props {
  enabled: boolean;
  preview: boolean;
  mode: FeedMode;
  feed: HTMLElement | null;
  assigned: PostIdentity[];
  total: number;
  beforeFiltering?:
    { feedVisible: boolean; visibleArticles: number } | undefined;
  active: NativeSummary | undefined;
  previousHidden: boolean;
  setEnabled: (enabled: boolean) => void;
}
export function NativeRendererDiagnostics({
  enabled,
  preview,
  mode,
  feed,
  total,
  assigned,
  active,
  beforeFiltering,
  previousHidden,
  setEnabled,
}: Props) {
  const [snapshot, setSnapshot] = useState("");
  const [copyState, setCopyState] = useState("");
  const originalPlayer = useRef<WeakRef<HTMLVideoElement> | null>(null);
  function capture() {
    const matches = discoverRows(findBookmarksPageContainer(), assigned).filter(
      (row) => row.match,
    );
    const videos = matches.flatMap((row) => [
      ...row.article.querySelectorAll("video"),
    ]);
    if (mode === "all-native")
      originalPlayer.current =
        videos.length === 1 ? new WeakRef(videos[0]!) : null;
    const player = originalPlayer.current?.deref();
    const originalVideo = player
      ? {
          connected: player.isConnected,
          inMatchingRow: videos.includes(player),
          paused: player.paused,
          seconds: Math.round(player.currentTime * 100) / 100,
        }
      : null;
    const facts = active ?? inspectNative(feed, assigned, total).summary;
    const state = !enabled
      ? "native mode disabled"
      : preview
        ? "preview requested"
        : mode === "all-native"
          ? "native requested · All Bookmarks"
          : (facts.reason ??
            (facts.matchingRows
              ? "native filtering applied"
              : "no matching post currently mounted"));
    setSnapshot(
      JSON.stringify(
        {
          requested: enabled && !preview ? "native" : "preview",
          activeRenderer: mode,
          state,
          originalVideo,
          beforeFiltering,
          previousVisibilityRestored: previousHidden,
          ...facts,
        },
        null,
        2,
      ),
    );
    setCopyState("");
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) capture();
      }}
    >
      <summary>Native renderer diagnostics</summary>
      <p>
        Active renderer: {mode}.{" "}
        {mode === "all-native"
          ? "Capture compares mounted rows with AI assignments."
          : "Capture reports this category."}
      </p>
      <button onClick={() => setEnabled(!enabled)}>
        {enabled ? "Disable native validation" : "Enable native validation"}
      </button>
      <button onClick={capture}>Capture current state</button>
      <button
        disabled={!snapshot}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(snapshot);
            setCopyState("Copied");
          } catch {
            setCopyState("Select the report below and copy it.");
          }
        }}
      >
        Copy captured report
      </button>
      <span role="status">{copyState}</span>
      <pre style={{ whiteSpace: "pre-wrap", userSelect: "text" }}>
        {snapshot}
      </pre>
    </details>
  );
}
