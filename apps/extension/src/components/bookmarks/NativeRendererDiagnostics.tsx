import { useEffect, useRef, useState } from "react";
import { browser } from "wxt/browser";
import {
  inspectNative,
  type NativeSummary,
  type FeedMode,
} from "../../rendering/native-category";
import { discoverRows } from "../../rendering/native-row-discovery";
import { findBookmarksPageContainer } from "../../integration/x/page-adapter";
import type { PostIdentity } from "../../rendering/native-row-discovery";
import {
  clearPhase5Trace,
  diagIsolationMode,
  exportPhase5Trace,
  isDiagEnabled,
  snapshotFeedGeometry,
  subscribeDiag,
  type DiagIsolationMode,
} from "../../rendering/phase5-diagnostics";

const ISOLATION_MODES: { id: DiagIsolationMode; label: string }[] = [
  { id: "E", label: "E: Compact + validation (default)" },
  { id: "A", label: "A: Controls only" },
  { id: "B", label: "B: Lookup only (no filter)" },
  { id: "C", label: "C: Visibility-only (original geometry)" },
  { id: "D", label: "D: Compact (no rejection)" },
  { id: "F", label: "F: Suppression/restoration only" },
];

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
  const [, setTick] = useState(0);
  useEffect(() => subscribeDiag(() => setTick((n) => n + 1)), []);
  const diagOn = isDiagEnabled();
  const isoMode = diagIsolationMode();
  const originalPlayer = useRef<WeakRef<HTMLVideoElement> | null>(null);
  function captureTrace() {
    const trace = exportPhase5Trace({
      requested: enabled && !preview ? "native" : "preview",
      activeRenderer: mode,
      totalSavedInCategory: total,
      matchedInMounted: assigned.length,
      currentGeometry: snapshotFeedGeometry(feed),
    });
    const text = JSON.stringify(trace, null, 2);
    setSnapshot(text);
    setCopyState("");
    return text;
  }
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
        if (e.currentTarget.open) {
          setTick((n) => n + 1);
          capture();
        }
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
      {diagOn && (
        <div style={{ marginTop: "8px", paddingTop: "8px", borderTop: "1px solid currentColor" }}>
          <p>
            Phase 5 tracer active · Mode <strong>{isoMode}</strong> ·{" "}
            {exportPhase5Trace().totalEvents} events
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginBottom: "6px" }}>
            {ISOLATION_MODES.map((m) => (
              <button
                key={m.id}
                aria-pressed={isoMode === m.id}
                onClick={async () => {
                  await browser.storage.local.set({
                    "phase5.diag": { enabled: true, mode: m.id },
                  });
                }}
              >
                {m.label}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginBottom: "6px" }}>
            <button
              onClick={async () => {
                const text = captureTrace();
                try {
                  await navigator.clipboard.writeText(text);
                  setCopyState("Phase 5 timeline copied");
                } catch {
                  setCopyState("Select the Phase 5 timeline below and copy it.");
                }
              }}
            >
              Copy Phase 5 timeline
            </button>
            <button
              onClick={() => {
                clearPhase5Trace();
                setSnapshot("");
                setCopyState("Timeline cleared");
                setTick((n) => n + 1);
              }}
            >
              Clear Phase 5 timeline
            </button>
          </div>
        </div>
      )}
      <pre style={{ whiteSpace: "pre-wrap", userSelect: "text" }}>
        {snapshot}
      </pre>
    </details>
  );
}
