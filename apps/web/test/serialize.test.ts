import { describe, expect, it } from "vitest";
import { toDuelDto } from "../lib/serialize";

describe("toDuelDto", () => {
  it("maps _id to id, dates to ISO and drops internal fields", () => {
    const dto = toDuelDto({
      _id: "7",
      playerA: "0xa",
      opponent: "0x0",
      status: "resolved",
      mapSeed: "123",
      deadline: 99,
      placedA: true,
      placedB: true,
      outcome: 1,
      applied: true,
      handleA: "0x1",
      handleB: "0x2",
      handleSeed: "0x3",
      updatedAt: new Date("2026-01-02T03:04:05.000Z"),
    }, { _id: "7", resolveTx: "0xtx" });
    expect(dto.handles).toEqual({ a: "0x1", b: "0x2", seed: "0x3" });
    expect(dto.id).toBe("7");
    expect(dto.updatedAt).toBe("2026-01-02T03:04:05.000Z");
    expect(dto.outcome).toBe(1);
    expect(dto.resolveTx).toBe("0xtx");
    expect(dto).not.toHaveProperty("_id");
    expect(dto).not.toHaveProperty("applied");
  });

  it("omits optional fields that are absent", () => {
    const dto = toDuelDto({
      _id: "1",
      playerA: "0xa",
      opponent: "0x0",
      status: "open",
      mapSeed: "5",
      placedA: false,
      placedB: false,
      playerB: null,
      deadline: null,
      updatedAt: new Date(0),
    });
    expect(dto).not.toHaveProperty("deadline");
    expect(dto.playerB).toBeUndefined();
    expect(dto.handles).toBeUndefined();
  });
});
