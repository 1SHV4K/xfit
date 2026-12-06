// Experiment only. The production extension never creates this frame.
import {
  validRequest,
  acceptResult,
} from "../../apps/embed-renderer/protocol.mjs";
export function openPublicFrame(
  container,
  origin,
  request,
  signal,
  report,
  timeout = 20000,
) {
  const url = new URL(origin);
  if (
    url.protocol !== "https:" ||
    url.origin !== origin ||
    origin === location.origin ||
    !validRequest(request)
  )
    throw new Error("Invalid public renderer configuration");
  if (signal.aborted) return;
  const frame = document.createElement("iframe");
  frame.title = "Public X post";
  frame.sandbox = "allow-scripts allow-same-origin";
  frame.referrerPolicy = "no-referrer";
  frame.style.cssText = "display:block;width:100%;height:1px;border:0";
  let timer;
  function dispose() {
    clearTimeout(timer);
    window.removeEventListener("message", onMessage);
    signal.removeEventListener("abort", dispose);
    frame.remove();
  }
  function onMessage(event) {
    if (!acceptResult(event, origin, frame.contentWindow, request.requestId))
      return;
    clearTimeout(timer);
    if (event.data.type === "rendered")
      frame.style.height = event.data.height + "px";
    else dispose();
    report(event.data.type);
  }
  window.addEventListener("message", onMessage);
  signal.addEventListener("abort", dispose, { once: true });
  frame.addEventListener(
    "load",
    () => frame.contentWindow?.postMessage(request, origin),
    { once: true },
  );
  frame.src = origin + "/";
  timer = setTimeout(() => {
    dispose();
    report("timeout");
  }, timeout);
  container.append(frame);
  return dispose;
}
