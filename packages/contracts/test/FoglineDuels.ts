import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { ethers, fhevm } from "hardhat";

import { FoglineDuels, FoglineDuels__factory } from "../types";

const STATUS = { None: 0, Open: 1, Placing: 2, Sealed: 3, Resolved: 4, Cancelled: 5 };
const DAY = 24 * 60 * 60;
const PLACEMENT_A = 0x12345678;
const PLACEMENT_B = 0x0abcdef1;
const REPLAY_HASH = ethers.keccak256(ethers.toUtf8Bytes("replay"));

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
  carol: HardhatEthersSigner;
};

describe("FoglineDuels", function () {
  let signers: Signers;
  let duels: FoglineDuels;
  let duelsAddress: string;

  before(async function () {
    const s = await ethers.getSigners();
    signers = { deployer: s[0], alice: s[1], bob: s[2], carol: s[3] };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn("This hardhat test suite cannot run on Sepolia Testnet");
      this.skip();
    }
    const factory = (await ethers.getContractFactory("FoglineDuels")) as FoglineDuels__factory;
    duels = (await factory.deploy()) as FoglineDuels;
    duelsAddress = await duels.getAddress();
  });

  async function encrypt(player: HardhatEthersSigner, value: number) {
    return fhevm.createEncryptedInput(duelsAddress, player.address).add32(value).encrypt();
  }

  async function place(id: bigint | number, player: HardhatEthersSigner, value: number) {
    const enc = await encrypt(player, value);
    return duels.connect(player).submitPlacement(id, enc.handles[0], enc.inputProof);
  }

  async function createOpen() {
    await (await duels.connect(signers.alice).createDuel(ethers.ZeroAddress)).wait();
    return 1n;
  }

  async function sealedDuel() {
    const id = await createOpen();
    await (await place(id, signers.alice, PLACEMENT_A)).wait();
    await (await duels.connect(signers.bob).joinDuel(id)).wait();
    await (await place(id, signers.bob, PLACEMENT_B)).wait();
    return id;
  }

  async function decryptDuel(id: bigint) {
    const d = await duels.getDuel(id);
    const [hA, hB, hSeed] = [d.placementA, d.placementB, d.battleSeed] as `0x${string}`[];
    // Same order the contract passes to FHE.checkSignatures.
    const res = await fhevm.publicDecrypt([hA, hB, hSeed]);
    return {
      clearA: BigInt(res.clearValues[hA] as bigint),
      clearB: BigInt(res.clearValues[hB] as bigint),
      clearSeed: BigInt(res.clearValues[hSeed] as bigint),
      proof: res.decryptionProof,
    };
  }

  it("sets owner and resolver to the deployer", async function () {
    expect(await duels.owner()).to.eq(signers.deployer.address);
    expect(await duels.resolver()).to.eq(signers.deployer.address);
    expect(await duels.nextDuelId()).to.eq(1n);
  });

  it("creates an open duel", async function () {
    await expect(duels.connect(signers.alice).createDuel(ethers.ZeroAddress))
      .to.emit(duels, "DuelCreated")
      .withArgs(1n, signers.alice.address, ethers.ZeroAddress, (seed: bigint) => seed !== 0n);
    const d = await duels.getDuel(1);
    expect(d.status).to.eq(STATUS.Open);
    expect(d.playerA).to.eq(signers.alice.address);
    expect(d.mapSeed).to.not.eq(0n);
    expect(await duels.nextDuelId()).to.eq(2n);
  });

  it("seals the duel when both placed and makes handles publicly decryptable", async function () {
    const id = await createOpen();
    await expect(place(id, signers.alice, PLACEMENT_A))
      .to.emit(duels, "PlacementSubmitted")
      .withArgs(id, signers.alice.address);
    await expect(duels.connect(signers.bob).joinDuel(id)).to.emit(duels, "DuelJoined");
    expect((await duels.getDuel(id)).status).to.eq(STATUS.Placing);
    await expect(place(id, signers.bob, PLACEMENT_B)).to.emit(duels, "DuelSealed");

    const d = await duels.getDuel(id);
    expect(d.status).to.eq(STATUS.Sealed);
    expect(d.placedA).to.eq(true);
    expect(d.placedB).to.eq(true);

    const { clearA, clearB, clearSeed } = await decryptDuel(id);
    expect(clearA).to.eq(BigInt(PLACEMENT_A));
    expect(clearB).to.eq(BigInt(PLACEMENT_B));
    expect(clearSeed).to.be.a("bigint");
  });

  it("resolves with a valid decryption proof and awards points", async function () {
    const id = await sealedDuel();
    const { clearA, clearB, clearSeed, proof } = await decryptDuel(id);

    await expect(duels.resolveDuel(id, clearA, clearB, clearSeed, proof, 1, REPLAY_HASH))
      .to.emit(duels, "DuelResolved")
      .withArgs(id, 1, REPLAY_HASH, false);

    const d = await duels.getDuel(id);
    expect(d.status).to.eq(STATUS.Resolved);
    expect(d.outcome).to.eq(1);
    expect(d.clearA).to.eq(clearA);
    expect(d.clearB).to.eq(clearB);
    expect(d.clearSeed).to.eq(clearSeed);
    expect(d.replayHash).to.eq(REPLAY_HASH);
    expect(d.forfeit).to.eq(false);
    expect(await duels.points(signers.alice.address)).to.eq(3n);
    expect(await duels.points(signers.bob.address)).to.eq(0n);
    const sa = await duels.stats(signers.alice.address);
    expect(sa.wins).to.eq(1n);
    const sb = await duels.stats(signers.bob.address);
    expect(sb.losses).to.eq(1n);

    await expect(duels.resolveDuel(id, clearA, clearB, clearSeed, proof, 1, REPLAY_HASH)).to.be.revertedWithCustomError(
      duels,
      "InvalidStatus",
    );
  });

  it("awards one point each on a draw", async function () {
    const id = await sealedDuel();
    const { clearA, clearB, clearSeed, proof } = await decryptDuel(id);
    await (await duels.resolveDuel(id, clearA, clearB, clearSeed, proof, 3, REPLAY_HASH)).wait();
    expect(await duels.points(signers.alice.address)).to.eq(1n);
    expect(await duels.points(signers.bob.address)).to.eq(1n);
    expect((await duels.stats(signers.bob.address)).draws).to.eq(1n);
  });

  it("rejects tampered cleartexts, bad outcomes and non-resolvers", async function () {
    const id = await sealedDuel();
    const { clearA, clearB, clearSeed, proof } = await decryptDuel(id);

    await expect(duels.resolveDuel(id, clearA + 1n, clearB, clearSeed, proof, 1, REPLAY_HASH)).to.be.reverted;
    await expect(duels.resolveDuel(id, clearA, clearB, clearSeed, proof, 0, REPLAY_HASH)).to.be.revertedWithCustomError(
      duels,
      "InvalidOutcome",
    );
    await expect(duels.resolveDuel(id, clearA, clearB, clearSeed, proof, 4, REPLAY_HASH)).to.be.revertedWithCustomError(
      duels,
      "InvalidOutcome",
    );
    await expect(
      duels.connect(signers.carol).resolveDuel(id, clearA, clearB, clearSeed, proof, 1, REPLAY_HASH),
    ).to.be.revertedWithCustomError(duels, "NotResolver");

    expect((await duels.getDuel(id)).status).to.eq(STATUS.Sealed);
  });

  it("lets the owner change the resolver", async function () {
    await expect(duels.connect(signers.alice).setResolver(signers.carol.address)).to.be.revertedWithCustomError(
      duels,
      "NotOwner",
    );
    await expect(duels.setResolver(signers.carol.address))
      .to.emit(duels, "ResolverChanged")
      .withArgs(signers.carol.address);
    expect(await duels.resolver()).to.eq(signers.carol.address);

    const id = await sealedDuel();
    const { clearA, clearB, clearSeed, proof } = await decryptDuel(id);
    await expect(duels.resolveDuel(id, clearA, clearB, clearSeed, proof, 2, REPLAY_HASH)).to.be.revertedWithCustomError(
      duels,
      "NotResolver",
    );
    await (await duels.connect(signers.carol).resolveDuel(id, clearA, clearB, clearSeed, proof, 2, REPLAY_HASH)).wait();
    expect(await duels.points(signers.bob.address)).to.eq(3n);
  });

  it("enforces who may place and only once", async function () {
    const id = await createOpen();
    // B cannot place before joining
    await expect(place(id, signers.bob, PLACEMENT_B)).to.be.revertedWithCustomError(duels, "NotPlayer");
    await (await place(id, signers.alice, PLACEMENT_A)).wait();
    // A cannot place twice
    await expect(place(id, signers.alice, PLACEMENT_A)).to.be.revertedWithCustomError(duels, "AlreadyPlaced");
    await (await duels.connect(signers.bob).joinDuel(id)).wait();
    // stranger cannot place
    await expect(place(id, signers.carol, PLACEMENT_B)).to.be.revertedWithCustomError(duels, "NotPlayer");
    await (await place(id, signers.bob, PLACEMENT_B)).wait();
    // B cannot place again (duel sealed)
    await expect(place(id, signers.bob, PLACEMENT_B)).to.be.reverted;
  });

  it("does not let B place twice while still placing", async function () {
    const id = await createOpen();
    await (await duels.connect(signers.bob).joinDuel(id)).wait();
    await (await place(id, signers.bob, PLACEMENT_B)).wait();
    await expect(place(id, signers.bob, PLACEMENT_B)).to.be.revertedWithCustomError(duels, "AlreadyPlaced");
  });

  it("A cannot join their own duel", async function () {
    const id = await createOpen();
    await expect(duels.connect(signers.alice).joinDuel(id)).to.be.revertedWithCustomError(duels, "CannotJoin");
  });

  it("direct challenge: only the opponent can join", async function () {
    await expect(duels.connect(signers.alice).createDuel(signers.bob.address))
      .to.emit(duels, "DuelCreated")
      .withArgs(1n, signers.alice.address, signers.bob.address, (seed: bigint) => seed !== 0n);
    await expect(duels.connect(signers.carol).joinDuel(1)).to.be.revertedWithCustomError(duels, "CannotJoin");
    await (await duels.connect(signers.bob).joinDuel(1)).wait();
    const d = await duels.getDuel(1);
    expect(d.playerB).to.eq(signers.bob.address);
    expect(d.status).to.eq(STATUS.Placing);
    expect(d.deadline).to.eq(BigInt(await time.latest()) + BigInt(DAY));
  });

  it("a player cannot challenge themselves", async function () {
    await expect(duels.connect(signers.alice).createDuel(signers.alice.address)).to.be.revertedWithCustomError(
      duels,
      "SelfChallenge",
    );
    expect(await duels.nextDuelId()).to.eq(1n);
  });

  it("timeout: the only side that placed wins by forfeit", async function () {
    const id = await createOpen();
    await (await place(id, signers.alice, PLACEMENT_A)).wait();
    await (await duels.connect(signers.bob).joinDuel(id)).wait();

    await expect(duels.connect(signers.carol).claimTimeout(id)).to.be.revertedWithCustomError(
      duels,
      "DeadlineNotPassed",
    );
    await time.increase(DAY + 1);
    await expect(duels.connect(signers.carol).claimTimeout(id))
      .to.emit(duels, "DuelResolved")
      .withArgs(id, 1, ethers.ZeroHash, true);

    const d = await duels.getDuel(id);
    expect(d.status).to.eq(STATUS.Resolved);
    expect(d.outcome).to.eq(1);
    expect(d.forfeit).to.eq(true);
    expect(await duels.points(signers.alice.address)).to.eq(3n);
    expect((await duels.stats(signers.bob.address)).losses).to.eq(1n);
  });

  it("timeout: B wins by forfeit when only B placed", async function () {
    const id = await createOpen();
    await (await duels.connect(signers.bob).joinDuel(id)).wait();
    await (await place(id, signers.bob, PLACEMENT_B)).wait();
    await time.increase(DAY + 1);
    await (await duels.claimTimeout(id)).wait();
    expect((await duels.getDuel(id)).outcome).to.eq(2);
    expect(await duels.points(signers.bob.address)).to.eq(3n);
  });

  it("timeout: nobody placed cancels the duel", async function () {
    const id = await createOpen();
    await (await duels.connect(signers.bob).joinDuel(id)).wait();
    await time.increase(DAY + 1);
    await expect(duels.claimTimeout(id)).to.emit(duels, "DuelCancelled").withArgs(id);
    expect((await duels.getDuel(id)).status).to.eq(STATUS.Cancelled);
  });

  it("timeout cannot be claimed on a sealed duel", async function () {
    const id = await sealedDuel();
    await time.increase(DAY + 1);
    await expect(duels.claimTimeout(id)).to.be.revertedWithCustomError(duels, "InvalidStatus");
  });

  it("rejects placements after the deadline, so A cannot place late and claim a forfeit", async function () {
    const id = await createOpen();
    await (await duels.connect(signers.bob).joinDuel(id)).wait();
    await time.increase(DAY + 1);
    await expect(place(id, signers.alice, PLACEMENT_A)).to.be.revertedWithCustomError(duels, "DeadlinePassed");
    await expect(place(id, signers.bob, PLACEMENT_B)).to.be.revertedWithCustomError(duels, "DeadlinePassed");
    // Nobody placed in time: the timeout cancels instead of awarding a forfeit.
    await expect(duels.claimTimeout(id)).to.emit(duels, "DuelCancelled").withArgs(id);
    expect(await duels.points(signers.alice.address)).to.eq(0n);
  });

  it("an opponent cannot slip in late to block an earned forfeit", async function () {
    const id = await createOpen();
    await (await place(id, signers.alice, PLACEMENT_A)).wait();
    await (await duels.connect(signers.bob).joinDuel(id)).wait();
    await time.increase(DAY + 1);
    await expect(place(id, signers.bob, PLACEMENT_B)).to.be.revertedWithCustomError(duels, "DeadlinePassed");
    await expect(duels.claimTimeout(id)).to.emit(duels, "DuelResolved").withArgs(id, 1, ethers.ZeroHash, true);
  });

  it("A may still place in an open duel nobody joined (no deadline yet)", async function () {
    const id = await createOpen();
    await time.increase(DAY * 3);
    await expect(place(id, signers.alice, PLACEMENT_A)).to.emit(duels, "PlacementSubmitted");
  });

  it("keeps placements confidential until the duel is sealed", async function () {
    const id = await createOpen();
    await (await place(id, signers.alice, PLACEMENT_A)).wait();
    await (await duels.connect(signers.bob).joinDuel(id)).wait();
    const handleA = (await duels.getDuel(id)).placementA;

    // Not publicly decryptable before sealing.
    let publicErr: unknown;
    try {
      await fhevm.publicDecrypt([handleA]);
    } catch (err) {
      publicErr = err;
    }
    expect(String(publicErr)).to.match(/not allowed for public decryption/);

    // B has no ACL permission on A's placement.
    let userErr: unknown;
    try {
      await fhevm.userDecryptEuint(FhevmType.euint32, handleA, duelsAddress, signers.bob);
    } catch (err) {
      userErr = err;
    }
    expect(String(userErr)).to.match(/not authorized to user decrypt/);

    // A can read back their own placement.
    const own = await fhevm.userDecryptEuint(FhevmType.euint32, handleA, duelsAddress, signers.alice);
    expect(own).to.eq(BigInt(PLACEMENT_A));
  });

  it("creator can cancel an open duel nobody joined", async function () {
    const id = await createOpen();
    await expect(duels.connect(signers.bob).cancelDuel(id)).to.be.revertedWithCustomError(duels, "NotPlayer");
    await expect(duels.connect(signers.alice).cancelDuel(id)).to.emit(duels, "DuelCancelled").withArgs(id);
    expect((await duels.getDuel(id)).status).to.eq(STATUS.Cancelled);
    await expect(duels.connect(signers.bob).joinDuel(id)).to.be.revertedWithCustomError(duels, "InvalidStatus");
  });
});
