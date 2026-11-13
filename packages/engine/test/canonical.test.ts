import { describe, it, expect } from "vitest";
import { canonicalJson, keccakHex } from "../src/canonical";

describe("canonicalJson", () => {
  it("sorts keys, stringifies bigints", () => {
    expect(canonicalJson({ b: 1n, a: [{ d: 2, c: "x" }] })).toBe('{"a":[{"c":"x","d":2}],"b":"1"}');
  });
  it("omits undefined object values and keeps array order", () => {
    expect(canonicalJson({ a: undefined, b: [3, 1, 2] })).toBe('{"b":[3,1,2]}');
  });
});

describe("keccakHex", () => {
  it("hashes empty string", () => {
    expect(keccakHex("")).toBe("0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470");
  });
});
