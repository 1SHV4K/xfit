// Standalone feasibility entry. Never imported by the production extension.
import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import Dexie, { type Table } from "dexie";
import { loadPublishedPost } from "../src/rendering/embedded-post-renderer";
import { extractPostId } from "../src/utils/post-url";

const samples = [
  "https://x.com/jack/status/20",
  "https://x.com/NASA/status/1546621144358391808",
  "https://x.com/SpaceX/status/1845442658397049011",
];

function PublicSample({ url }: { url: string }) {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    const target = container.current!;
    const row = {
      postId: extractPostId(url),
      originalUrl: url,
      normalizedUrl: url,
      categoryId: null,
      discoveredAt: Date.now(),
      source: "manual" as const,
    };
    loadPublishedPost(row, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (result.status === "rendered") target.replaceChildren(result.markup);
      else target.textContent = result.reason;
    }).catch(() => {
      if (!controller.signal.aborted) target.textContent = "Publisher unavailable";
    });
    return () => controller.abort();
  }, [url]);
  return <section><a href={url}>{url}</a><div ref={container}>Loading…</div></section>;
}

// Only locally supplied test files enter this separate extension-origin store.
// Public oEmbed responses and bookmark data never enter it.
const database = new Dexie("LocalRendererProbe");
database.version(1).stores({ files: "[library+kind]" });
type Sample = { library: string; kind: "image" | "video"; blob: Blob };
const files: Table<Sample, [string, Sample["kind"]]> = database.table("files");

function MediaControl({ kind }: Pick<Sample, "kind">) {
  const [blob, setBlob] = useState<Blob>();
  const [busy, setBusy] = useState(true);
  const [url, setUrl] = useState<string>();
  const [error, setError] = useState("");
  const library = "disposable-test";
  useEffect(() => {
    let live = true;
    files.get([library, kind]).then((row) => {
      if (live && row) setBlob(row.blob);
    }).catch(() => {
      if (live) setError("Read failed");
    }).finally(() => {
      if (live) setBusy(false);
    });
    return () => { live = false; };
  }, [kind]);
  useEffect(() => {
    if (!blob) return;
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);
  return <section>
    <label>Local {kind} control
      <input type="file" disabled={busy} accept={kind + "/*"} onChange={async (event) => {
        const file = event.currentTarget.files?.[0];
        if (!file?.type.startsWith(kind + "/")) return;
        setBusy(true);
        try {
          await files.put({ library, kind, blob: file });
          setError("");
          setBlob(file);
        } catch {
          setError("Write failed");
        } finally {
          setBusy(false);
        }
      }} />
    </label>
    {error}
    {url && (kind === "image"
      ? <img src={url} alt="Local control" />
      : <video src={url} controls muted playsInline />)}
  </section>;
}

function Probe() {
  const [requested, setRequested] = useState(false);
  return <>
    <button onClick={() => setRequested(true)}>Check three public samples</button>
    {requested && samples.map(url => <PublicSample key={url} url={url} />)}
    <h2>Independent media controls</h2>
    <p>Choose only test files you own. This probe stores them in its own local database.</p>
    <MediaControl kind="image" />
    <MediaControl kind="video" />
  </>;
}

createRoot(document.getElementById("bookmarks")!).render(<Probe />);
