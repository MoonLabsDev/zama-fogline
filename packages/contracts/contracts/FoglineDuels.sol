// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

/*
 * ===========================================================================
 *  FOGLINE  -  sealed-placement tactics duel on Zama FHEVM
 * ===========================================================================
 *
 *  Author:    Nico Rindermann - Moon Labs UG
 *  Website:   https://moon-labs.io
 *  Contact:   nico@moon-labs.io
 *
 *  Smart contracts, dApps, web3 games and privacy-preserving apps
 *  (FHE, confidential onchain logic).
 *  Looking for a developer? Get in touch.
 * ===========================================================================
 */

import {FHE, euint32, euint64, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title Fogline duels
/// @author Nico Rindermann - Moon Labs UG (https://moon-labs.io, nico@moon-labs.io)
/// @notice Two players submit encrypted placements. Once both are in, the contract draws an
///         encrypted battle seed and makes all three values publicly decryptable. An offchain
///         resolver decrypts, simulates the battle and reports the outcome together with the
///         KMS decryption proof, which is verified onchain.
contract FoglineDuels is ZamaEthereumConfig {
    // ---------------------------------------------------------------------
    // Types
    // ---------------------------------------------------------------------

    /// @notice Lifecycle of a duel (numeric 0..5; the indexer relies on these values).
    enum Status {
        None,
        Open,
        Placing,
        Sealed,
        Resolved,
        Cancelled
    }

    /// @notice Full state of one duel.
    // Field order is the public `getDuel` tuple layout that offchain consumers decode, so it is
    // kept as specified instead of being repacked.
    // solhint-disable-next-line gas-struct-packing
    struct Duel {
        address playerA; // creator
        address playerB; // zero until someone joins
        Status status;
        uint64 mapSeed; // public map seed, never zero
        uint64 createdAt;
        uint64 deadline; // end of the placing window, zero until joined
        bool placedA;
        bool placedB;
        euint32 placementA;
        euint32 placementB;
        euint64 battleSeed;
        uint32 clearA; // set on resolve
        uint32 clearB; // set on resolve
        uint64 clearSeed; // set on resolve
        uint8 outcome; // 1 = A wins, 2 = B wins, 3 = draw
        bytes32 replayHash; // zero for forfeits
        bool forfeit;
    }

    /// @notice Win, loss and draw counters of a player.
    struct Stats {
        uint32 wins;
        uint32 losses;
        uint32 draws;
    }

    // ---------------------------------------------------------------------
    // Constants
    // ---------------------------------------------------------------------

    /// @notice Outcome code: player A wins.
    uint8 public constant OUTCOME_A_WINS = 1;
    /// @notice Outcome code: player B wins.
    uint8 public constant OUTCOME_B_WINS = 2;
    /// @notice Outcome code: draw.
    uint8 public constant OUTCOME_DRAW = 3;

    /// @notice Time both players have to place after B joins.
    uint256 public constant PLACING_WINDOW = 24 hours;

    /// @notice Points for a win.
    uint256 public constant POINTS_WIN = 3;
    /// @notice Points for a draw.
    uint256 public constant POINTS_DRAW = 1;

    // ---------------------------------------------------------------------
    // Storage
    // ---------------------------------------------------------------------

    /// @notice Contract owner (the deployer); may replace the resolver.
    address public owner;

    /// @notice Address allowed to call `resolveDuel`.
    address public resolver;

    /// @notice Id the next created duel will get (ids start at 1).
    uint256 public nextDuelId = 1;

    /// @notice Leaderboard points per player (win 3, draw 1, loss 0).
    mapping(address player => uint256 total) public points;

    /// @notice Win, loss and draw counters per player.
    mapping(address player => Stats counters) public stats;

    /// @notice Challenged opponent of a direct duel (zero for open duels).
    mapping(uint256 id => address opponent) public opponentOf;

    /// @dev Duel state by id.
    mapping(uint256 id => Duel duel) private _duels;

    // ---------------------------------------------------------------------
    // Events
    // ---------------------------------------------------------------------

    // Event layouts are the interface the indexer decodes; only ids and players are indexed
    // (filter keys). Indexing outcome, flags or deadlines would add nothing useful.
    // solhint-disable gas-indexed-events

    /// @notice A duel was created.
    /// @param id Duel id.
    /// @param playerA Creator.
    /// @param opponent Challenged opponent, or zero for an open duel.
    /// @param mapSeed Public map seed.
    event DuelCreated(uint256 indexed id, address indexed playerA, address indexed opponent, uint64 mapSeed);

    /// @notice Player B joined and the placing window started.
    /// @param id Duel id.
    /// @param playerB Joining player.
    /// @param deadline End of the placing window (unix seconds).
    event DuelJoined(uint256 indexed id, address indexed playerB, uint64 deadline);

    /// @notice A player submitted their encrypted placement.
    /// @param id Duel id.
    /// @param player Player who placed.
    event PlacementSubmitted(uint256 indexed id, address indexed player);

    /// @notice Both placements are in; the three handles are now publicly decryptable.
    /// @param id Duel id.
    /// @param placementA Handle of A's placement.
    /// @param placementB Handle of B's placement.
    /// @param battleSeed Handle of the battle seed.
    event DuelSealed(uint256 indexed id, bytes32 placementA, bytes32 placementB, bytes32 battleSeed);

    /// @notice The duel got its final outcome.
    /// @param id Duel id.
    /// @param outcome 1 = A wins, 2 = B wins, 3 = draw.
    /// @param replayHash Hash of the battle log (zero for forfeits).
    /// @param forfeit True when decided by timeout instead of a battle.
    event DuelResolved(uint256 indexed id, uint8 outcome, bytes32 replayHash, bool forfeit);

    /// @notice The duel was cancelled.
    /// @param id Duel id.
    event DuelCancelled(uint256 indexed id);

    /// @notice The resolver address changed.
    /// @param resolver New resolver.
    event ResolverChanged(address resolver);
    // solhint-enable gas-indexed-events

    // ---------------------------------------------------------------------
    // Errors
    // ---------------------------------------------------------------------

    /// @notice Caller is not the owner.
    error NotOwner();
    /// @notice Caller is not the resolver.
    error NotResolver();
    /// @notice Caller is not allowed to act on this duel as a player.
    error NotPlayer();
    /// @notice The duel is not in the status this call needs.
    error InvalidStatus();
    /// @notice Caller may not join this duel.
    error CannotJoin();
    /// @notice A player cannot challenge themselves.
    error SelfChallenge();
    /// @notice Caller already placed in this duel.
    error AlreadyPlaced();
    /// @notice Outcome is not 1, 2 or 3.
    error InvalidOutcome();
    /// @notice The placing deadline has not passed yet.
    error DeadlineNotPassed();
    /// @notice The placing deadline has already passed.
    error DeadlinePassed();
    /// @notice Timeout cannot be claimed in the current state.
    error NothingToClaim();
    /// @notice Address must not be zero.
    error ZeroAddress();

    // ---------------------------------------------------------------------
    // Modifiers
    // ---------------------------------------------------------------------

    /// @dev Restricts a function to the owner.
    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    /// @dev Restricts a function to the resolver.
    modifier onlyResolver() {
        if (msg.sender != resolver) revert NotResolver();
        _;
    }

    /// @notice Sets the deployer as owner and initial resolver.
    constructor() {
        owner = msg.sender;
        resolver = msg.sender;
        emit ResolverChanged(msg.sender);
    }

    // ---------------------------------------------------------------------
    // Admin
    // ---------------------------------------------------------------------

    /// @notice Replace the resolver address (e.g. when the resolver key is stuck or rotated).
    /// @param newResolver New resolver address (not zero).
    function setResolver(address newResolver) external onlyOwner {
        if (newResolver == address(0)) revert ZeroAddress();
        resolver = newResolver;
        emit ResolverChanged(newResolver);
    }

    // ---------------------------------------------------------------------
    // Duel lifecycle
    // ---------------------------------------------------------------------

    /// @notice Create a duel. `opponent == address(0)` opens it to anyone; otherwise only
    ///         `opponent` may join.
    /// @param opponent Challenged player, or zero for an open duel. Must not be the caller.
    /// @return id Id of the new duel.
    function createDuel(address opponent) external returns (uint256 id) {
        // A self-challenge would let one account farm forfeit wins.
        if (opponent == msg.sender) revert SelfChallenge();

        id = nextDuelId;
        ++nextDuelId;

        uint64 mapSeed = uint64(uint256(keccak256(abi.encode(block.prevrandao, id, address(this)))));
        if (mapSeed == 0) mapSeed = 1;

        Duel storage d = _duels[id];
        d.playerA = msg.sender;
        d.status = Status.Open;
        d.mapSeed = mapSeed;
        d.createdAt = uint64(block.timestamp);

        if (opponent != address(0)) opponentOf[id] = opponent;

        emit DuelCreated(id, msg.sender, opponent, mapSeed);
    }

    /// @notice Join an open duel (anyone but the creator) or a direct challenge (only the
    ///         challenged opponent). Starts the 24 hour placing window.
    /// @param id Duel id.
    function joinDuel(uint256 id) external {
        Duel storage d = _duels[id];
        if (d.status != Status.Open) revert InvalidStatus();

        // The creator can never be player B, for open and direct duels alike.
        if (msg.sender == d.playerA) revert CannotJoin();
        address opponent = opponentOf[id];
        if (opponent != address(0) && msg.sender != opponent) revert CannotJoin();

        uint64 deadline = uint64(block.timestamp + PLACING_WINDOW);
        d.playerB = msg.sender;
        d.deadline = deadline;
        d.status = Status.Placing;

        emit DuelJoined(id, msg.sender, deadline);
    }

    /// @notice Submit an encrypted placement. Player A may place while Open or Placing,
    ///         player B only while Placing. Each player places once, and never after the
    ///         placing deadline.
    /// @param id Duel id.
    /// @param enc Encrypted placement (uint32, see the placement encoding).
    /// @param proof Input proof for `enc`.
    function submitPlacement(uint256 id, externalEuint32 enc, bytes calldata proof) external {
        Duel storage d = _duels[id];
        bool isA = _checkCanPlace(d);

        // Store the placement; only the contract and the player may use the handle.
        euint32 placement = FHE.fromExternal(enc, proof);
        FHE.allowThis(placement);
        FHE.allow(placement, msg.sender);

        if (isA) {
            d.placementA = placement;
            d.placedA = true;
        } else {
            d.placementB = placement;
            d.placedB = true;
        }

        emit PlacementSubmitted(id, msg.sender);

        if (d.placedA && d.placedB) _seal(id, d);
    }

    /// @notice Report the battle result. The cleartexts must match the KMS decryption proof
    ///         for the handles `[placementA, placementB, battleSeed]`, in that order.
    /// @param id Duel id.
    /// @param clearA Decrypted placement of A.
    /// @param clearB Decrypted placement of B.
    /// @param clearSeed Decrypted battle seed.
    /// @param decryptionProof KMS decryption proof from the relayer's public decrypt.
    /// @param outcome 1 = A wins, 2 = B wins, 3 = draw.
    /// @param replayHash Hash of the canonical battle log.
    function resolveDuel(
        uint256 id,
        uint32 clearA,
        uint32 clearB,
        uint64 clearSeed,
        bytes calldata decryptionProof,
        uint8 outcome,
        bytes32 replayHash
    ) external onlyResolver {
        Duel storage d = _duels[id];
        if (d.status != Status.Sealed) revert InvalidStatus();
        if (outcome < OUTCOME_A_WINS || outcome > OUTCOME_DRAW) revert InvalidOutcome();

        // Verify the cleartexts against the KMS signatures (reverts on mismatch).
        bytes32[] memory handles = new bytes32[](3);
        handles[0] = FHE.toBytes32(d.placementA);
        handles[1] = FHE.toBytes32(d.placementB);
        handles[2] = FHE.toBytes32(d.battleSeed);
        FHE.checkSignatures(handles, abi.encode(clearA, clearB, clearSeed), decryptionProof);

        d.clearA = clearA;
        d.clearB = clearB;
        d.clearSeed = clearSeed;
        d.replayHash = replayHash;

        _finish(id, d, outcome, false);
    }

    /// @notice After the placing deadline: if exactly one side placed, that side wins by
    ///         forfeit; if nobody placed, the duel is cancelled. Callable by anyone.
    /// @param id Duel id.
    function claimTimeout(uint256 id) external {
        Duel storage d = _duels[id];
        if (d.status != Status.Placing) revert InvalidStatus();
        // Timeout is allowed only strictly after the deadline; `<=` states that directly.
        // solhint-disable-next-line gas-strict-inequalities
        if (block.timestamp <= d.deadline) revert DeadlineNotPassed();

        if (d.placedA && !d.placedB) {
            _finish(id, d, OUTCOME_A_WINS, true);
        } else if (d.placedB && !d.placedA) {
            _finish(id, d, OUTCOME_B_WINS, true);
        } else if (!d.placedA && !d.placedB) {
            d.status = Status.Cancelled;
            emit DuelCancelled(id);
        } else {
            // Both placed means the duel is already sealed; unreachable in practice.
            revert NothingToClaim();
        }
    }

    /// @notice Creator cancels an open duel nobody joined.
    /// @param id Duel id.
    function cancelDuel(uint256 id) external {
        Duel storage d = _duels[id];
        if (msg.sender != d.playerA) revert NotPlayer();
        if (d.status != Status.Open) revert InvalidStatus();

        d.status = Status.Cancelled;
        emit DuelCancelled(id);
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    /// @notice Full state of a duel (all zero for an unknown id).
    /// @param id Duel id.
    /// @return The duel.
    function getDuel(uint256 id) external view returns (Duel memory) {
        return _duels[id];
    }

    // ---------------------------------------------------------------------
    // Internal
    // ---------------------------------------------------------------------

    /// @dev Reverts unless `msg.sender` may place now; returns true for player A, false for B.
    function _checkCanPlace(Duel storage d) private view returns (bool isA) {
        // No placements after the window closed: the duel can only be settled by timeout then.
        if (d.deadline != 0 && block.timestamp > d.deadline) revert DeadlinePassed();
        if (msg.sender == d.playerA) {
            if (d.status != Status.Open && d.status != Status.Placing) revert InvalidStatus();
            if (d.placedA) revert AlreadyPlaced();
            return true;
        }
        // playerB is zero until someone joins, and msg.sender is never zero.
        if (msg.sender == d.playerB) {
            if (d.status != Status.Placing) revert InvalidStatus();
            if (d.placedB) revert AlreadyPlaced();
            return false;
        }
        revert NotPlayer();
    }

    /// @dev Draws the battle seed and makes all three handles publicly decryptable.
    function _seal(uint256 id, Duel storage d) private {
        euint64 seed = FHE.randEuint64();
        FHE.allowThis(seed);
        d.battleSeed = seed;

        FHE.makePubliclyDecryptable(d.placementA);
        FHE.makePubliclyDecryptable(d.placementB);
        FHE.makePubliclyDecryptable(seed);

        d.status = Status.Sealed;

        emit DuelSealed(id, FHE.toBytes32(d.placementA), FHE.toBytes32(d.placementB), FHE.toBytes32(seed));
    }

    /// @dev Stores the outcome, marks the duel resolved and awards points and stats.
    function _finish(uint256 id, Duel storage d, uint8 outcome, bool forfeit) private {
        d.outcome = outcome;
        d.forfeit = forfeit;
        d.status = Status.Resolved;

        address a = d.playerA;
        address b = d.playerB;
        if (outcome == OUTCOME_A_WINS) {
            points[a] += POINTS_WIN;
            ++stats[a].wins;
            ++stats[b].losses;
        } else if (outcome == OUTCOME_B_WINS) {
            points[b] += POINTS_WIN;
            ++stats[b].wins;
            ++stats[a].losses;
        } else {
            points[a] += POINTS_DRAW;
            points[b] += POINTS_DRAW;
            ++stats[a].draws;
            ++stats[b].draws;
        }

        emit DuelResolved(id, outcome, d.replayHash, forfeit);
    }
}
