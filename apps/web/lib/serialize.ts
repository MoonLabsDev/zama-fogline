import type { DuelDoc, DuelDto, PlayerDoc, PlayerDto } from "./types";

/** Strips Mongo/internal fields (_id, applied) and serializes dates. */
export function toDuelDto(doc: DuelDoc): DuelDto {
  const { _id, applied: _applied, updatedAt, ...rest } = doc;
  return { id: _id, ...rest, updatedAt: new Date(updatedAt).toISOString() };
}

export function toPlayerDto(doc: PlayerDoc): PlayerDto {
  const { _id, ...rest } = doc;
  return { address: _id, ...rest };
}
