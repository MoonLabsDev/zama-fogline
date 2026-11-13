import { describe, expect, it } from "vitest";
import { simulateBattle, type BattleLog } from "@fogline/engine";
import { describeEvent, replayFrames, unitName } from "../lib/replay";

function logs(): BattleLog[] {
  const out: BattleLog[] = [];
  for (let i = 1n; i <= 8n; i++) {
    out.push(
      simulateBattle({
        mapSeed: i * 7919n,
        battleSeed: i * 104729n,
        placementA: Number((i * 2654435761n) % 0x7fffffffn),
        placementB: Number((i * 40503n * 65537n) % 0x7fffffffn),
      }),
    );
  }
  return out;
}

describe("replayFrames", () => {
  it("has 1 + total events frames and starts from log.units", () => {
    for (const log of logs()) {
      const frames = replayFrames(log);
      const n = log.rounds.reduce((s, r) => s + r.events.length, 0);
      expect(frames.length).toBe(1 + n);
      expect(frames[0].units).toEqual(log.units);
      expect(frames[0].event).toBeUndefined();
    }
  });

  it("applies move, attack and death events", () => {
    let seen = { move: 0, attack: 0, death: 0 };
    for (const log of logs()) {
      const frames = replayFrames(log);
      for (const f of frames) {
        const e = f.event;
        if (!e) continue;
        if (e.type === "move") {
          const u = f.units.find((x) => x.id === e.unit)!;
          expect([u.x, u.y]).toEqual(e.to);
          seen.move++;
        } else if (e.type === "attack") {
          const t = f.units.find((x) => x.id === e.target);
          if (t) expect(t.hp).toBe(e.targetHp);
          seen.attack++;
        } else if (e.type === "death") {
          expect(f.units.find((x) => x.id === e.unit)).toBeUndefined();
          seen.death++;
        }
      }
    }
    expect(seen.move).toBeGreaterThan(0);
    expect(seen.attack).toBeGreaterThan(0);
  });

  it("ends with the result HP per side", () => {
    for (const log of logs()) {
      const last = replayFrames(log).at(-1)!;
      const sum = (s: "A" | "B") => last.units.filter((u) => u.side === s).reduce((a, u) => a + u.hp, 0);
      expect(sum("A")).toBe(log.result.hpA);
      expect(sum("B")).toBe(log.result.hpB);
    }
  });

  it("does not mutate the log", () => {
    const log = logs()[0];
    const before = JSON.stringify(log.units);
    replayFrames(log);
    expect(JSON.stringify(log.units)).toBe(before);
  });
});

describe("naming", () => {
  it("names units by side, kind and slot", () => {
    const log = logs()[0];
    const byId = new Map(log.units.map((u) => [u.id, u]));
    const a0 = byId.get(0);
    if (a0 && a0.kind !== "hero") expect(unitName(a0)).toMatch(/^(Spearman|Rider|Archer) A1$/);
    expect(unitName({ id: 5, side: "B", kind: "rider" })).toBe("Rider B2");
    expect(unitName({ id: 3, side: "A", kind: "hero", hero: 2 })).toBe("Field Medic A");
  });

  it("describes events", () => {
    const log = logs()[0];
    const frames = replayFrames(log);
    const e = frames.find((f) => f.event?.type === "move")!;
    expect(describeEvent(e.event!, log.units)).toMatch(/moves to \(\d,\d\)/);
  });
});
