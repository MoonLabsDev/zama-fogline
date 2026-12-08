import { HERO_NAMES, type BattleLog, type Side } from "@fogline/engine";

/** What a player's card shows once the duel is resolved. */
export interface CardResult {
  state: "won" | "lost" | "draw";
  /** "You won", "Defeated", "Draw", … from the viewer's perspective. */
  title: string;
  /** One line on how it went for this side. */
  detail: string;
  /** Hero id (HERO_NAMES order) for the portrait; undefined when unknown (forfeit). */
  hero?: number;
}

/**
 * Result for both cards. `outcome` is the contract's: 1 = A won, 2 = B won, 3 = draw.
 * `log` is the replayed battle (absent for a forfeit); `viewer` is the connected player's side.
 */
export function cardResults(args: {
  outcome: number;
  forfeit: boolean;
  log: BattleLog | null;
  viewer: Side | null;
}): Record<Side, CardResult> {
  const { outcome, forfeit, log, viewer } = args;
  const winner: Side | null = outcome === 1 ? "A" : outcome === 2 ? "B" : null;
  const heroOf = (s: Side) => log?.units.find((u) => u.side === s && u.kind === "hero")?.hero;
  const hpOf = (s: Side) => (log ? (s === "A" ? log.result.hpA : log.result.hpB) : 0);

  const one = (s: Side): CardResult => {
    const hero = forfeit ? undefined : heroOf(s);
    if (!winner) {
      return {
        state: "draw",
        title: "Draw",
        detail: log ? `${hpOf(s)} HP left · tied after round 20` : "Tied",
        hero,
      };
    }
    const won = s === winner;
    const title = viewer === s ? (won ? "You won" : "You lost") : won ? "Winner" : "Defeated";
    let detail: string;
    if (forfeit) detail = won ? "Won by forfeit: the opponent did not place in time" : "Forfeited: did not place in time";
    else if (won) detail = `${hpOf(s)} HP left`;
    else if (log?.result.reason === "hero") detail = `${hero !== undefined ? HERO_NAMES[hero] : "Hero"} fell`;
    else if (log?.result.reason === "wipe") detail = "Army wiped out";
    else detail = `${hpOf(s)} HP left after round 20`;
    return { state: won ? "won" : "lost", title, detail, hero };
  };
  return { A: one("A"), B: one("B") };
}
