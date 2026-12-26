import { describe, expect, test } from "bun:test";
import { computeContentHash, CONTENT_HASH_PATTERN } from "./content-hash";

describe("content hash of a JSON value", () => {
  test("is sha256 over the canonical JSON form (RFC 8785-style, keys sorted by code unit)", () => {
    expect(computeContentHash({ b: 1, a: [{ d: 2, c: 3 }] })).toBe(
      "sha256:aa0fff90b247460fff3592ff491ac879c69b05ee5efa14393d3154bd9199273f",
    );
  });

  test("serializes non-ASCII text as UTF-8 without escaping", () => {
    expect(computeContentHash({ message: "Praxis 合成" })).toBe(
      "sha256:e251315a9a6abdf51298c3faf8765bbc181981d610956c4cf6e5692823663ea0",
    );
  });

  test("uses JavaScript shortest round-trip number formatting", () => {
    expect(computeContentHash({ z: -0.125, n: 1.5 })).toBe(
      "sha256:cbef174dedf98d0d05f397a0ec010044cdcf90b6aefe74b95aa327863415449d",
    );
  });

  test("does not depend on key order", () => {
    expect(computeContentHash({ a: 1, b: [1, 2] })).toBe(computeContentHash({ b: [1, 2], a: 1 }));
  });

  test("depends on array order", () => {
    expect(computeContentHash([1, 2])).not.toBe(computeContentHash([2, 1]));
  });

  test("treats 1 and 1.0 as the same JSON number", () => {
    expect(computeContentHash({ n: 1.0 })).toBe(computeContentHash({ n: 1 }));
  });

  test("matches the declared hash pattern", () => {
    expect(computeContentHash({ x: "y" })).toMatch(CONTENT_HASH_PATTERN);
  });
});
