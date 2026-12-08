import type { DuelDoc, DuelDto, PlayerDoc, PlayerDto, ResolveJobDoc } from "./types";

/** Maps a Duel entity (plus the resolver's job, for the tx hash) to the API shape. */
export function toDuelDto(doc: DuelDoc, job?: ResolveJobDoc | null): DuelDto {
  const dto: DuelDto = {
    id: doc._id,
    playerA: doc.playerA,
    opponent: doc.opponent,
    status: doc.status,
    mapSeed: doc.mapSeed,
    placedA: doc.placedA,
    placedB: doc.placedB,
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
  if (doc.playerB) dto.playerB = doc.playerB;
  if (doc.deadline != null) dto.deadline = doc.deadline;
  if (doc.handleA && doc.handleB && doc.handleSeed) dto.handles = { a: doc.handleA, b: doc.handleB, seed: doc.handleSeed };
  if (doc.outcome != null) dto.outcome = doc.outcome;
  if (doc.replayHash) dto.replayHash = doc.replayHash;
  if (doc.forfeit != null) dto.forfeit = doc.forfeit;
  if (job?.resolveTx) dto.resolveTx = job.resolveTx;
  return dto;
}

export function toPlayerDto(doc: PlayerDoc): PlayerDto {
  const { _id, points, wins, losses, draws } = doc;
  return { address: _id, points, wins, losses, draws };
}
