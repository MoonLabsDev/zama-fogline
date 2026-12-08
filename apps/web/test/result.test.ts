import { describe, expect, it } from "vitest";
import { HERO_NAMES, simulateBattle, type BattleLog } from "@fogline/engine";
import { cardResults } from "../lib/result";

function findLog(pred: (l: BattleLog) => boolean): BattleLog {
  for (let i = 1n; i < 400n; i++) {
    const log = simulateBattle({
      mapSeed: i * 7919n,
      battleSeed: i * 104729n,
      placementA: Number((i * 2654435761n) % 0x7fffffffn),
      placementB: Number((i * 40503n * 65537n) % 0x7fffffffn),
    });
    if (pred(log)) return log;
  }
  throw new Error("no matching log");
}

describe("cardResults", () => {
  it("speaks to the viewer: You won / You lost, others see Winner / Defeated", () => {
    const log = findLog((l) => l.result.outcome === 1);
    const asA = cardResults({ outcome: 1, forfeit: false, log, viewer: "A" });
    expect(asA.A).toMatchObject({ state: "won", title: "You won", detail: `${log.result.hpA} HP left` });
    expect(asA.B).toMatchObject({ state: "lost", title: "Defeated" });
    const asB = cardResults({ outcome: 1, forfeit: false, log, viewer: "B" });
    expect(asB.A.title).toBe("Winner");
    expect(asB.B.title).toBe("You lost");
    const guest = cardResults({ outcome: 1, forfeit: false, log, viewer: null });
    expect([guest.A.title, guest.B.title]).toEqual(["Winner", "Defeated"]);
  });

  it("names the loser's fallen hero when the hero decided it", () => {
    const log = findLog((l) => l.result.outcome === 2 && l.result.reason === "hero");
    const r = cardResults({ outcome: 2, forfeit: false, log, viewer: null });
    const heroA = log.units.find((u) => u.side === "A" && u.kind === "hero")!.hero!;
    expect(r.A.hero).toBe(heroA);
    expect(r.A.detail).toBe(`${HERO_NAMES[heroA]} fell`);
  });

  it("marks both sides as a draw", () => {
    const log = findLog(() => true);
    const r = cardResults({ outcome: 3, forfeit: false, log, viewer: "A" });
    expect(r.A.state).toBe("draw");
    expect(r.B.title).toBe("Draw");
  });

  it("handles a forfeit without a log or hero portraits", () => {
    const r = cardResults({ outcome: 2, forfeit: true, log: null, viewer: "A" });
    expect(r.A).toMatchObject({ state: "lost", title: "You lost", hero: undefined });
    expect(r.B.detail).toMatch(/forfeit/);
  });
});
