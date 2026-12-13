const idPattern = /^[1-9][0-9]{0,19}$/;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function hasExactKeys(value, keys) {
  return (
    value !== null &&
    typeof value === "object" &&
    Object.keys(value).length === keys.length &&
    keys.every((k) => Object.hasOwn(value, k))
  );
}

export function validEmbedRequest(data) {
  return (
    hasExactKeys(data, ["type", "requestId", "postId", "theme"]) &&
    data.type === "render" &&
    typeof data.requestId === "string" &&
    uuidPattern.test(data.requestId) &&
    typeof data.postId === "string" &&
    idPattern.test(data.postId) &&
    (data.theme === "light" || data.theme === "dark")
  );
}

export function acceptEmbedRequest(event, parentWindow) {
  return (
    event.origin === "https://x.com" &&
    event.source === parentWindow &&
    validEmbedRequest(event.data)
  );
}

export function acceptEmbedResult(event, expectedOrigin, frameWindow, requestId) {
  if (
    event.origin !== expectedOrigin ||
    !frameWindow ||
    event.source !== frameWindow ||
    event.data === null ||
    typeof event.data !== "object" ||
    event.data.requestId !== requestId
  ) {
    return false;
  }
  const { type } = event.data;
  if (type === "rendered") {
    return (
      hasExactKeys(event.data, ["type", "requestId", "height"]) &&
      typeof event.data.height === "number" &&
      Number.isFinite(event.data.height) &&
      event.data.height > 0 &&
      event.data.height <= 4096
    );
  }
  if (type === "unavailable" || type === "error") {
    return hasExactKeys(event.data, ["type", "requestId"]);
  }
  return false;
}
