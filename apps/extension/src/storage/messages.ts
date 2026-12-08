import type { ReturnMessage } from "./category-return";
export function validMessage(value: unknown): value is ReturnMessage {
  if (!value || typeof value !== "object") return false;
  const m = value as Record<string, unknown>;
  if (typeof m.account !== "string" || !/^[a-z0-9_]{1,15}$/.test(m.account))
    return false;
  if (typeof m.entry !== "string" || !m.entry || m.entry.length > 256)
    return false;
  if (m.type === "READ_RETURN") return true;
  return (
    m.type === "REMEMBER_RETURN" &&
    (m.category === null ||
      (typeof m.category === "string" && m.category.length <= 128))
  );
}
