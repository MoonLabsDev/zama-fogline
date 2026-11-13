import { describe, expect, it } from "vitest";
import { ContractFunctionRevertedError, encodeErrorResult, UserRejectedRequestError } from "viem";
import { foglineDuelsAbi } from "@fogline/contracts";
import { readableError } from "@/lib/errors";

describe("readableError", () => {
  it("names custom revert errors", () => {
    const data = encodeErrorResult({ abi: foglineDuelsAbi, errorName: "AlreadyPlaced" });
    const err = new ContractFunctionRevertedError({ abi: foglineDuelsAbi, data, functionName: "submitPlacement" });
    expect(readableError(err)).toBe("Your placement is already sealed. (AlreadyPlaced)");
  });

  it("reports wallet rejection", () => {
    expect(readableError(new UserRejectedRequestError(new Error("x")))).toBe("Request rejected in the wallet.");
  });

  it("falls back to the message", () => {
    expect(readableError(new Error("boom"))).toBe("boom");
  });
});
