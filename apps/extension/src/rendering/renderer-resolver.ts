export interface RenderingCapabilities {
  exclusiveFeed: boolean;
  nativeFiltering: boolean;
  officialEmbedding: boolean;
}
export function resolveRenderer(
  capabilities: RenderingCapabilities,
  nativeMatch: boolean,
) {
  if (!capabilities.exclusiveFeed) return "unavailable";
  if (capabilities.nativeFiltering && nativeMatch) return "native";
  return capabilities.officialEmbedding ? "published-markup" : "unavailable";
}
