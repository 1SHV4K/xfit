const idPattern = /^[1-9][0-9]{0,19}$/;
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function exact(value, keys) {
  return (
    value !== null &&
    typeof value === "object" &&
    Object.keys(value).length === keys.length &&
    keys.every((k) => Object.hasOwn(value, k))
  );
}
export function validRequest(data) {
  return (
    exact(data, ["type", "requestId", "postId", "theme"]) &&
    data.type === "render" &&
    typeof data.requestId === "string" &&
    uuid.test(data.requestId) &&
    typeof data.postId === "string" &&
    idPattern.test(data.postId) &&
    ["light", "dark"].includes(data.theme)
  );
}
export function acceptRequest(event, parentWindow) {
  return (
    event.origin === "https://x.com" &&
    event.source === parentWindow &&
    validRequest(event.data)
  );
}
export function acceptResult(event, origin, frame, requestId) {
  if (
    event.origin !== origin ||
    !frame ||
    event.source !== frame ||
    event.data?.requestId !== requestId
  )
    return false;
  const data = event.data;
  if (data.type === "rendered")
    return (
      exact(data, ["type", "requestId", "height"]) &&
      Number.isSafeInteger(data.height) &&
      data.height >= 1 &&
      data.height <= 4096
    );
  return (
    exact(data, ["type", "requestId"]) &&
    ["error", "unavailable"].includes(data.type)
  );
}
