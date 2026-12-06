export function normalizePostUrl(input: string): string {
  // Match the supplied structure before URL parsing can resolve dot segments.
  const match =
    /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/(i\/web|[a-z0-9_]{1,15})\/status\/([1-9]\d{0,19})\/?(?:[?#][^\s\\]*)?$/i.exec(
      input.trim(),
    );
  if (!match) throw new Error("Enter an HTTPS X post permalink.");
  return `https://x.com/${match[1]}/status/${match[2]}`;
}
export function extractPostId(input: string) {
  return normalizePostUrl(input).split("/").pop()!;
}
