export interface ExperimentalBookmark {
  postId: string;
  url: string;
  categoryId: string | null;
  title?: string;
  discoveredAt: number;
}
