import { block } from "evm-indexer";
import type { Outcome } from "@fogline/engine";
import {
  Duel,
  Player,
  type FoglineDuelsDuelCancelledEvent,
  type FoglineDuelsDuelCreatedEvent,
  type FoglineDuelsDuelJoinedEvent,
  type FoglineDuelsDuelResolvedEvent,
  type FoglineDuelsDuelSealedEvent,
  type FoglineDuelsPlacementSubmittedEvent,
} from "../generated";
import { eventToUpdate, playerDeltas, type DuelEventName, type DuelFields } from "./events";

/*
 * Process callbacks. They run in the evm-indexer processor, one event at a time in chain order,
 * and only write entities: replaying all events (`set-revision`) rebuilds Duel and Player exactly.
 * Side effects (resolving a sealed duel onchain) live in the separate resolver worker.
 */

type AnyEvent = { args: Record<string, any> };

async function apply(name: DuelEventName, e: AnyEvent): Promise<Duel> {
  const id = String(e.args.id);
  const existing = await Duel.load(id);
  if (!existing && name !== "DuelCreated") {
    // Events come in chain order from the contract's deploy block, so DuelCreated always comes first.
    throw new Error(`${name} for unknown duel ${id}`);
  }
  const duel = existing ?? new Duel(id);
  const set = eventToUpdate(name, e.args, existing ? { playerA: existing.playerA } : undefined);
  if (set) Object.assign(duel, set satisfies Partial<DuelFields>);
  if (!existing) duel.createdAt = block().timestamp;
  duel.updatedAt = block().timestamp;
  await duel.save();
  return duel;
}

export const handleDuelCreated = (e: FoglineDuelsDuelCreatedEvent) => apply("DuelCreated", e).then(() => {});
export const handleDuelJoined = (e: FoglineDuelsDuelJoinedEvent) => apply("DuelJoined", e).then(() => {});
export const handlePlacementSubmitted = (e: FoglineDuelsPlacementSubmittedEvent) =>
  apply("PlacementSubmitted", e).then(() => {});
export const handleDuelSealed = (e: FoglineDuelsDuelSealedEvent) => apply("DuelSealed", e).then(() => {});
export const handleDuelCancelled = (e: FoglineDuelsDuelCancelledEvent) => apply("DuelCancelled", e).then(() => {});

export async function handleDuelResolved(e: FoglineDuelsDuelResolvedEvent): Promise<void> {
  const duel = await apply("DuelResolved", e);
  if (duel.applied) return; // at-least-once delivery: count each duel once
  const deltas = playerDeltas({ playerA: duel.playerA, playerB: duel.playerB ?? undefined }, Number(e.args.outcome) as Outcome);
  for (const d of deltas) {
    const p = (await Player.load(d.address)) ?? Object.assign(new Player(d.address), { points: 0, wins: 0, losses: 0, draws: 0 });
    p.points += d.points;
    p.wins += d.win;
    p.losses += d.loss;
    p.draws += d.draw;
    await p.save();
  }
  duel.applied = true;
  await duel.save();
}
