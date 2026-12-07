import type { ExperimentalBookmark } from "../types/bookmark";
import { browser } from "wxt/browser";

export type Command =
  | { type: "LIST" }
  | {
      type: "SAVE";
      localOnly?: boolean;
      url: string;
      title?: string;
      categoryId: string | null;
    }
  | { type: "MOVE"; postId: string; categoryId: string | null }
  | { type: "REMOVE"; postId: string };
export async function request(
  command: Command,
): Promise<ExperimentalBookmark[]> {
  const response = await browser.runtime.sendMessage(command);
  if (!response?.rows)
    throw new Error(
      response?.error ?? "Worker did not return the test library.",
    );
  return response.rows;
}
