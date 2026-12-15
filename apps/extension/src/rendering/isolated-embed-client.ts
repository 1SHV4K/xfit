const ID_PATTERN = /^[1-9][0-9]{0,19}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type EmbedTheme = "light" | "dark";
export type EmbedFrameStatus =
  | { state: "loading" }
  | { state: "rendered"; height: number }
  | { state: "unavailable" }
  | { state: "error" }
  | { state: "timeout" };

export interface EmbedRequest {
  type: "render";
  requestId: string;
  postId: string;
  theme: EmbedTheme;
}

function hasExactKeys(value: unknown, keys: string[]): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    Object.keys(value).length === keys.length &&
    keys.every((k) => Object.hasOwn(value, k))
  );
}

export function validateHttpsOrigin(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    const currentOrigin =
      typeof location !== "undefined" ? location.origin : "";
    if (
      url.protocol !== "https:" ||
      url.origin === "null" ||
      url.origin === currentOrigin ||
      url.username ||
      url.password
    ) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

export function isValidEmbedRequest(data: unknown): data is EmbedRequest {
  if (!hasExactKeys(data, ["type", "requestId", "postId", "theme"])) return false;
  return (
    data.type === "render" &&
    typeof data.requestId === "string" &&
    UUID_PATTERN.test(data.requestId) &&
    typeof data.postId === "string" &&
    ID_PATTERN.test(data.postId) &&
    (data.theme === "light" || data.theme === "dark")
  );
}

export function acceptIsolatedEmbedResult(
  event: MessageEvent,
  expectedOrigin: string,
  frameWindow: Window | null,
  requestId: string,
) {
  if (
    event.origin !== expectedOrigin ||
    !frameWindow ||
    event.source !== frameWindow ||
    event.data === null ||
    typeof event.data !== "object" ||
    (event.data as { requestId?: unknown }).requestId !== requestId
  ) {
    return null;
  }
  const data = event.data as Record<string, unknown>;
  if (
    data.type === "rendered" &&
    hasExactKeys(data, ["type", "requestId", "height"]) &&
    typeof data.height === "number" &&
    Number.isFinite(data.height) &&
    data.height > 0 &&
    data.height <= 4096
  ) {
    return { state: "rendered", height: data.height } as const;
  }
  if (
    (data.type === "unavailable" || data.type === "error") &&
    hasExactKeys(data, ["type", "requestId"])
  ) {
    return { state: data.type } as const;
  }
  return null;
}

export function mountIsolatedEmbedFrame(options: {
  container: HTMLElement;
  origin: string;
  postId: string;
  theme: EmbedTheme;
  signal: AbortSignal;
  onStatus: (status: EmbedFrameStatus) => void;
  timeoutMs?: number;
}) {
  const { container, postId, theme, signal, onStatus, timeoutMs = 20000 } = options;
  const origin = validateHttpsOrigin(options.origin);
  if (origin !== "https://x-bookmark-renderer.pages.dev" || !ID_PATTERN.test(postId)) {
    throw new Error("Invalid isolated renderer origin or post ID.");
  }
  if (signal.aborted) return () => {};

  const requestId = crypto.randomUUID();
  const request: EmbedRequest = {
    type: "render",
    requestId,
    postId,
    theme,
  };
  if (!isValidEmbedRequest(request)) throw new Error("Invalid public embed request.");
  const frame = document.createElement("iframe");
  frame.title = "Embedded X post";
  // Official links use a new browsing context. Keep sandbox inheritance and
  // block top navigation, forms, downloads and popup sandbox escape.
  frame.sandbox.add("allow-scripts", "allow-same-origin", "allow-popups");
  frame.referrerPolicy = "no-referrer";
  frame.style.cssText =
    "opacity:0;color-scheme:normal;margin:auto;display:block;width:100%;max-width:550px;height:150px;border:0;background:transparent;";

  let settled = false;
  let disposed = false;
  let timer = 0;

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    window.clearTimeout(timer);
    window.removeEventListener("message", onMessage);
    signal.removeEventListener("abort", dispose);
    frame.remove();
  };

  const onMessage = (event: MessageEvent) => {
    const result = acceptIsolatedEmbedResult(
      event,
      origin,
      frame.contentWindow,
      requestId,
    );
    if (!result) return;
    settled = true;
    window.clearTimeout(timer);
    if (result.state === "rendered") {
      frame.style.opacity = "1";
      frame.style.height = `${result.height}px`;
      onStatus(result);
    } else {
      dispose();
      onStatus(result);
    }
  };

  window.addEventListener("message", onMessage);
  signal.addEventListener("abort", dispose, { once: true });
  frame.addEventListener(
    "load",
    () => {
      if (!disposed) {
        frame.contentWindow?.postMessage(request, origin);
      }
    },
    { once: true },
  );

  onStatus({ state: "loading" });
  frame.src = `${origin}/`;
  timer = window.setTimeout(() => {
    if (!settled && !disposed) {
      dispose();
      onStatus({ state: "timeout" });
    }
  }, timeoutMs);
  container.append(frame);
  return dispose;
}
