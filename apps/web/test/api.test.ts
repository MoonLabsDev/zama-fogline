import { afterEach, describe, expect, it, vi } from "vitest";
import { serverError } from "../lib/api";

describe("serverError", () => {
  afterEach(() => vi.restoreAllMocks());

  it("returns a generic 500 and logs the detail on the server only", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const err = new Error("connect ECONNREFUSED mongodb://user:secret@db:27017");
    const res = serverError(err);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "internal error" });
    expect(log).toHaveBeenCalledWith("API error:", err);
  });
});
