import { describe, it, expect } from "vitest";
import {
  validRequest,
  acceptRequest,
  acceptResult,
} from "../apps/embed-renderer/protocol.mjs";
const requestId = "3429782d-7996-49e2-8bda-2885869fc512";
const good = {
  type: "render",
  requestId,
  postId: "1845442658397049011",
  theme: "light",
};
const frame = {},
  origin = "https://renderer.test";
describe("single-post frame protocol", () => {
  it("requires a string post ID, UUID, theme and exact schema", () => {
    expect(validRequest(good)).toBe(true);
    for (const postId of [0, 20, "0", "01", "1/2", "1".repeat(21), null])
      expect(validRequest({ ...good, postId })).toBe(false);
    for (const changes of [
      { theme: "auto" },
      { requestId: "0" },
      { category: "private" },
    ])
      expect(validRequest({ ...good, ...changes })).toBe(false);
  });
  it("binds requests to the expected X parent", () => {
    const event = { data: good, source: frame, origin: "https://x.com" };
    expect(acceptRequest(event, frame)).toBe(true);
    expect(acceptRequest({ ...event, origin }, frame)).toBe(false);
    expect(acceptRequest(event, {})).toBe(false);
  });
  it("binds every result to the assigned frame, origin and request", () => {
    const event = {
      source: frame,
      origin,
      data: { type: "rendered", requestId, height: 400 },
    };
    expect(acceptResult(event, origin, frame, requestId)).toBe(true);
    for (const args of [
      [origin, {}, requestId],
      ["https://x.com", frame, requestId],
      [origin, frame, "other"],
    ])
      expect(acceptResult(event, ...args)).toBe(false);
    for (const height of [-1, 5000, 2.5, NaN])
      expect(
        acceptResult(
          { ...event, data: { ...event.data, height } },
          origin,
          frame,
          requestId,
        ),
      ).toBe(false);
    expect(
      acceptResult(
        { ...event, data: { type: "navigate", requestId } },
        origin,
        frame,
        requestId,
      ),
    ).toBe(false);
  });
});
