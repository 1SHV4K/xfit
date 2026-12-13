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
import {
  mountIsolatedEmbedFrame,
  type EmbedFrameStatus,
} from "../../rendering/isolated-embed-client";

const rendererOrigin = "https://x-bookmark-renderer.pages.dev";

const PROBE_SAMPLES = {
  text: ["20"],
  image: ["1546621144358391808"],
  video: ["1845442658397049011"],
  five: [
    "20",
    "1546621144358391808",
    "1845442658397049011",
    "463440424141459456",
    "1683920951807971329",
  ],
} as const;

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

export function PublicSampleCheck() {
  const [probeStatuses, setProbeStatuses] = useState<Record<string, EmbedFrameStatus>>({});
  const probeContainerRef = useRef<HTMLDivElement>(null);
  const probeAbortRef = useRef<AbortController | null>(null);

  useEffect(() => () => probeAbortRef.current?.abort(), []);

  function clearEmbedProbe() {
    probeAbortRef.current?.abort();
    probeAbortRef.current = null;
    probeContainerRef.current?.replaceChildren();
    setProbeStatuses({});
  }

  function runEmbedProbe(ids: readonly string[]) {
    clearEmbedProbe();
    const container = probeContainerRef.current;
    if (!container) return;
    const ac = new AbortController();
    probeAbortRef.current = ac;
    const bg = getComputedStyle(document.body).backgroundColor;
    const match = bg.match(/\d+/g)?.map(Number);
    const dark = match && match.length >= 3
      ? (match[0]! * 299 + match[1]! * 587 + match[2]! * 114) / 1000 < 128
      : window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme: "dark" | "light" = dark ? "dark" : "light";
    // Reserve each position up front. Offscreen samples have no iframe or
    // deadline until the browser reports that their slot is visible.
    const pending = new Map<HTMLElement, string>();
    const visible = new Set<Element>();
    let active = 0;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      pump();
    });
    ac.signal.addEventListener("abort", () => observer.disconnect(), { once: true });
    function pump() {
      if (ac.signal.aborted) return;
      for (const [slot, postId] of pending) {
        if (active >= 2) break;
        if (!visible.has(slot)) continue;
        pending.delete(slot);
        active++;
        let initialized = false;
        mountIsolatedEmbedFrame({
          container: slot,
          origin: rendererOrigin,
          postId,
          theme,
          signal: ac.signal,
          onStatus: (status) => {
            if (ac.signal.aborted) return;
            if (!initialized && status.state !== "loading") {
              initialized = true;
              active--;
              // A preceding embed can push a loading slot off screen. Chrome
              // throttles those frames. Retry only on a new intersection.
              if (status.state === "timeout" && !visible.has(slot)) {
                pending.set(slot, postId);
                setProbeStatuses((old) => {
                  const next = { ...old };
                  delete next[postId];
                  return next;
                });
                pump();
                return;
              }
              observer.unobserve(slot);
              visible.delete(slot);
              slot.style.minHeight = "";
              if (status.state !== "rendered") slot.textContent = "Sample unavailable";
              requestAnimationFrame(pump);
            }
            setProbeStatuses((old) => ({ ...old, [postId]: status }));
          },
        });
      }
    }
    for (const postId of new Set(ids)) {
      const slot = document.createElement("div");
      slot.style.cssText = "margin-top:8px;min-height:240px";
      pending.set(slot, postId);
      container.append(slot);
      observer.observe(slot);
    }
  }

  return (
      <div style={{ marginTop: "8px", paddingTop: "8px", borderTop: "1px solid currentColor" }}>
        <p>Run a test to share fixed public samples with {rendererOrigin} and X. Scroll to load each sample.</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginBottom: "6px" }}>
          <button
            onClick={() => runEmbedProbe(PROBE_SAMPLES.text)}
          >
            Test B: Text
          </button>
          <button
            onClick={() => runEmbedProbe(PROBE_SAMPLES.image)}
          >
            Test C: Image
          </button>
          <button
            onClick={() => runEmbedProbe(PROBE_SAMPLES.video)}
          >
            Test D: Video
          </button>
          <button
            onClick={() => runEmbedProbe(PROBE_SAMPLES.five)}
          >
            Test E: Five posts
          </button>
          <button onClick={clearEmbedProbe}>Clear probe</button>
        </div>
        {Object.keys(probeStatuses).length > 0 && (
          <p role="status">
            {Object.entries(probeStatuses)
              .map(([id, st]) =>
                st.state === "rendered"
                  ? `${id}: rendered (${st.height}px)`
                  : `${id}: ${st.state}`,
              )
              .join(" · ")}
          </p>
        )}
        <div ref={probeContainerRef} data-isolated-embed-probe="" />
      </div>
  );
}
