export const diagnosticsEnabled = import.meta.env.MODE === "development";

export function diagnostic(
  event: string,
  details?: Record<string, string | number | boolean>,
) {
  if (diagnosticsEnabled)
    console.debug("[X Bookmark Manager]", event, {
      elapsedMs: Math.round(performance.now()),
      ...details,
    });
}
