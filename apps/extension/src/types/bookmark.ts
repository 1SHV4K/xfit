export interface ExperimentalBookmark {
  postId: string;
  originalUrl: string;
  normalizedUrl: string;
  source: "manual" | "fixture" | "legacy";
  categoryId: string | null;
  title?: string;
  localOnly?: boolean;
  discoveredAt: number;
}
