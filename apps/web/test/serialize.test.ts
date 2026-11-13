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
      resolveTx: "0xtx",
      updatedAt: new Date("2026-01-02T03:04:05.000Z"),
    });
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
      updatedAt: new Date(0),
    });
    expect(dto.playerB).toBeUndefined();
    expect(dto.handles).toBeUndefined();
  });
});
