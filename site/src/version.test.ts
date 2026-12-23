import { expect, it } from "vitest";
import { readVersion, withVersion } from "./version.js";

it("reads the version from the URL and falls back to the first", () => {
  expect(readVersion("?v=travel")).toBe("travel");
  expect(readVersion("?v=sticker")).toBe("sticker");
  expect(readVersion("?v=other")).toBe("sticker");
  expect(readVersion("")).toBe("sticker");
});

it("changes only the version in a URL", () => {
  expect(withVersion("http://localhost/to-mcp-app/?a=1&v=sticker#bridge", "travel")).toBe(
    "/to-mcp-app/?a=1&v=travel#bridge",
  );
});
