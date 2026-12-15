import { expect, it } from "vitest";
import {
  acceptIsolatedEmbedResult,
  isValidEmbedRequest,
  validateHttpsOrigin,
} from "../apps/extension/src/rendering/isolated-embed-client";

it("validates isolated embed origins, requests and bounded frame messages", () => {
  expect(validateHttpsOrigin("https://embed.example.pages.dev/path")).toBe(
    "https://embed.example.pages.dev",
  );
  expect(validateHttpsOrigin("http://127.0.0.1:8788")).toBeNull();
  expect(validateHttpsOrigin("javascript:alert(1)")).toBeNull();

  const requestId = "12345678-1234-4123-8123-1234567890ab";
  expect(
    isValidEmbedRequest({
      type: "render",
      requestId,
      postId: "1546621144358391808",
      theme: "dark",
    }),
  ).toBe(true);
  expect(
    isValidEmbedRequest({
      type: "render",
      requestId,
      postId: "1546621144358391808",
      theme: "dark",
      extra: true,
    }),
  ).toBe(false);

  const win = {} as Window;
  const origin = "https://embed.example.pages.dev";
  expect(
    acceptIsolatedEmbedResult(
      {
        origin,
        source: win,
        data: { type: "rendered", requestId, height: 420 },
      } as unknown as MessageEvent,
      origin,
      win,
      requestId,
    ),
  ).toEqual({ state: "rendered", height: 420 });
  expect(
    acceptIsolatedEmbedResult(
      {
        origin: "null",
        source: win,
        data: { type: "rendered", requestId, height: 420 },
      } as unknown as MessageEvent,
      origin,
      win,
      requestId,
    ),
  ).toBeNull();
  expect(
    acceptIsolatedEmbedResult(
      {
        origin,
        source: win,
        data: { type: "rendered", requestId, height: 99999 },
      } as unknown as MessageEvent,
      origin,
      win,
      requestId,
    ),
  ).toBeNull();
});
