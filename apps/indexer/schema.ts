import { defineSchema } from "evm-indexer";

export default defineSchema({
  /** One duel, id = onchain duel id. Status: open | placing | sealed | resolved | cancelled. */
  Duel: {
    playerA: "address",
    playerB: "address?",
    opponent: "address",
    status: "string",
    mapSeed: "string",
    deadline: "int?",
    placedA: "boolean",
    placedB: "boolean",
    handleA: "bytes?",
    handleB: "bytes?",
    handleSeed: "bytes?",
    outcome: "int?",
    replayHash: "bytes?",
    forfeit: "boolean?",
    /** Player stats were counted for this duel (guards the leaderboard against double counting). */
    applied: "boolean?",
    createdAt: "timestamp",
    updatedAt: "timestamp",
  },
  /** Leaderboard row, id = lowercase address. Win 3, draw 1, loss 0. */
  Player: { points: "int", wins: "int", losses: "int", draws: "int" },
});
