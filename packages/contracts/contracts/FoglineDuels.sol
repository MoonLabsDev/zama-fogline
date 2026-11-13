// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint32, euint64, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title Fogline duels
/// @notice Two players submit encrypted placements. Once both are in, the contract draws an
///         encrypted battle seed and makes all three values publicly decryptable. An offchain
///         resolver decrypts, simulates the battle and reports the outcome together with the
///         KMS decryption proof, which is verified onchain.
contract FoglineDuels is ZamaEthereumConfig {
    // ---------------------------------------------------------------------
    // Types
    // ---------------------------------------------------------------------

    enum Status {
        None,
        Open,
        Placing,
        Sealed,
        Resolved,
        Cancelled
    }

    struct Duel {
        address playerA;
        address playerB;
        Status status;
        uint64 mapSeed;
        uint64 createdAt;
        uint64 deadline;
        bool placedA;
        bool placedB;
        euint32 placementA;
        euint32 placementB;
        euint64 battleSeed;
        uint32 clearA;
        uint32 clearB;
        uint64 clearSeed;
        uint8 outcome;
        bytes32 replayHash;
        bool forfeit;
    }

    struct Stats {
        uint32 wins;
        uint32 losses;
        uint32 draws;
    }

    // ---------------------------------------------------------------------
    // Constants
    // ---------------------------------------------------------------------

    uint8 public constant OUTCOME_A_WINS = 1;
    uint8 public constant OUTCOME_B_WINS = 2;
    uint8 public constant OUTCOME_DRAW = 3;

    uint256 public constant PLACING_WINDOW = 24 hours;

    uint256 public constant POINTS_WIN = 3;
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
    mapping(address => uint256) public points;

    /// @notice Win, loss and draw counters per player.
    mapping(address => Stats) public stats;

    /// @notice Challenged opponent of a direct duel (zero for open duels).
    mapping(uint256 => address) public opponentOf;

    mapping(uint256 => Duel) private _duels;

    // ---------------------------------------------------------------------
    // Events
    // ---------------------------------------------------------------------

    event DuelCreated(uint256 indexed id, address indexed playerA, address indexed opponent, uint64 mapSeed);
    event DuelJoined(uint256 indexed id, address indexed playerB, uint64 deadline);
    event PlacementSubmitted(uint256 indexed id, address indexed player);
    event DuelSealed(uint256 indexed id, bytes32 placementA, bytes32 placementB, bytes32 battleSeed);
    event DuelResolved(uint256 indexed id, uint8 outcome, bytes32 replayHash, bool forfeit);
    event DuelCancelled(uint256 indexed id);
    event ResolverChanged(address resolver);

    // ---------------------------------------------------------------------
    // Errors
    // ---------------------------------------------------------------------

    error NotOwner();
    error NotResolver();
    error NotPlayer();
    error InvalidStatus();
    error CannotJoin();
    error AlreadyPlaced();
    error InvalidOutcome();
    error DeadlineNotPassed();
    error NothingToClaim();
    error ZeroAddress();

    // ---------------------------------------------------------------------
    // Modifiers
    // ---------------------------------------------------------------------

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyResolver() {
        if (msg.sender != resolver) revert NotResolver();
        _;
    }

    constructor() {
        owner = msg.sender;
        resolver = msg.sender;
        emit ResolverChanged(msg.sender);
    }

    // ---------------------------------------------------------------------
    // Admin
    // ---------------------------------------------------------------------

    /// @notice Replace the resolver address (e.g. when the resolver key is stuck or rotated).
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
    function createDuel(address opponent) external returns (uint256 id) {
        id = nextDuelId++;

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
    function joinDuel(uint256 id) external {
        Duel storage d = _duels[id];
        if (d.status != Status.Open) revert InvalidStatus();

        address opponent = opponentOf[id];
        if (opponent == address(0)) {
            if (msg.sender == d.playerA) revert CannotJoin();
        } else if (msg.sender != opponent) {
            revert CannotJoin();
        }

        uint64 deadline = uint64(block.timestamp + PLACING_WINDOW);
        d.playerB = msg.sender;
        d.deadline = deadline;
        d.status = Status.Placing;

        emit DuelJoined(id, msg.sender, deadline);
    }

    /// @notice Submit an encrypted placement. Player A may place while Open or Placing,
    ///         player B only while Placing. Each player places once.
    function submitPlacement(uint256 id, externalEuint32 enc, bytes calldata proof) external {
        Duel storage d = _duels[id];
        bool isA = _checkCanPlace(d);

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
    function claimTimeout(uint256 id) external {
        Duel storage d = _duels[id];
        if (d.status != Status.Placing) revert InvalidStatus();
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

    function getDuel(uint256 id) external view returns (Duel memory) {
        return _duels[id];
    }

    // ---------------------------------------------------------------------
    // Internal
    // ---------------------------------------------------------------------

    /// @dev Reverts unless `msg.sender` may place now; returns true for player A, false for B.
    function _checkCanPlace(Duel storage d) private view returns (bool isA) {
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

    function _finish(uint256 id, Duel storage d, uint8 outcome, bool forfeit) private {
        d.outcome = outcome;
        d.forfeit = forfeit;
        d.status = Status.Resolved;

        address a = d.playerA;
        address b = d.playerB;
        if (outcome == OUTCOME_A_WINS) {
            points[a] += POINTS_WIN;
            stats[a].wins += 1;
            stats[b].losses += 1;
        } else if (outcome == OUTCOME_B_WINS) {
            points[b] += POINTS_WIN;
            stats[b].wins += 1;
            stats[a].losses += 1;
        } else {
            points[a] += POINTS_DRAW;
            points[b] += POINTS_DRAW;
            stats[a].draws += 1;
            stats[b].draws += 1;
        }

        emit DuelResolved(id, outcome, d.replayHash, forfeit);
    }
}
