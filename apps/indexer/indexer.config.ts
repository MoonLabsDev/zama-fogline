import { defineIndexer } from "evm-indexer";
import { FoglineDuels } from "./generated";
import {
  handleDuelCancelled,
  handleDuelCreated,
  handleDuelJoined,
  handleDuelResolved,
  handleDuelSealed,
  handlePlacementSubmitted,
} from "./src/handlers";

export default defineIndexer({
  contracts: {
    FoglineDuels: {
      contract: FoglineDuels,
      events: {
        DuelCreated: handleDuelCreated,
        DuelJoined: handleDuelJoined,
        PlacementSubmitted: handlePlacementSubmitted,
        DuelSealed: handleDuelSealed,
        DuelResolved: handleDuelResolved,
        DuelCancelled: handleDuelCancelled,
        ResolverChanged: null,
      },
    },
  },
});
