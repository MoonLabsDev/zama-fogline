import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";

const FRIENDLY: Record<string, string> = {
  NotPlayer: "You are not a player in this duel.",
  InvalidStatus: "The duel is not in the right state for this action.",
  CannotJoin: "You cannot join this duel.",
  SelfChallenge: "You cannot challenge yourself.",
  AlreadyPlaced: "Your placement is already sealed.",
  DeadlineNotPassed: "The placing deadline has not passed yet.",
  DeadlinePassed: "The placing deadline has passed; placements are closed.",
  NothingToClaim: "There is nothing to claim.",
  ZeroAddress: "The address must not be zero.",
};

/** Turns a wagmi/viem error into one readable sentence, naming custom revert errors. */
export function readableError(e: unknown): string {
  if (e instanceof BaseError) {
    if (e.walk((x) => x instanceof UserRejectedRequestError)) return "Request rejected in the wallet.";
    const revert = e.walk((x) => x instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName ?? revert.reason;
      if (name) return FRIENDLY[name] ? `${FRIENDLY[name]} (${name})` : `Reverted: ${name}`;
    }
    return e.shortMessage || e.message;
  }
  return e instanceof Error ? e.message : String(e);
}
