import { categories } from "../types/category";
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
export function validMessage(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const m = value as Record<string, unknown>;
  const category = m.categoryId === null || typeof m.categoryId === "string";
  const id = typeof m.postId === "string" && /^[1-9]\d{0,19}$/.test(m.postId);
  switch (m.type) {
    case "PING":
    case "LIST":
      return true;
    case "READ_RETURN":
      return typeof m.entry === "string";
    case "REMEMBER_RETURN":
      return (
        typeof m.entry === "string" &&
        (m.category === null ||
          m.category === "all" ||
          categories.some((c) => c.id === m.category))
      );
    case "MOVE":
      return id && category;
    case "REMOVE":
      return id;
    case "SAVE":
      return (
        typeof m.url === "string" &&
        category &&
        (m.title === undefined || typeof m.title === "string") &&
        (m.localOnly === undefined || typeof m.localOnly === "boolean")
      );
    default:
      return false;
  }
}
export async function request(
  command: Command,
): Promise<ExperimentalBookmark[]> {
  const response = await browser.runtime.sendMessage(command);
  if (!Array.isArray(response?.rows))
    throw new Error(
      response?.error ?? "Worker did not return the test library.",
    );
  return response.rows;
}
