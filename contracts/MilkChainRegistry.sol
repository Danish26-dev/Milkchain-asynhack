// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title MilkChainRegistry
 * @notice On-chain commitments for the Milk Chain demo (Sepolia). Stores ONLY hashes, Merkle roots
 *         and short public identifiers. Never personal data, complaint text, photos or scan locations.
 *
 * @dev State can only be changed by the `governor`: a Bloxchain governed account. Who may ask the
 *      governed account to call which function is decided by that account's roles and per-function
 *      permissions, enforced on-chain by Bloxchain. This contract adds a second, independent gate: even
 *      a mis-configured permission cannot let an arbitrary address write here.
 *
 *      The deployer binds the governor exactly once and then has no further power.
 */
contract MilkChainRegistry {
    error NotGovernor();
    error GovernorAlreadyBound();
    error ZeroAddress();
    error AlreadyRegistered(string id);
    error EmptyId();

    event GovernorBound(address indexed governor);
    event LotRegistered(string lotId, bytes32 merkleRoot);
    event LabEvidenceCommitted(string batchId, bytes32 evidenceHash);
    event ShipmentRecorded(string shipmentId, bytes32 recordHash);
    event InvestigationActionProposed(uint256 indexed proposalId, string caseId, bytes32 evidenceRoot, string action);

    address public immutable deployer;
    address public governor;

    mapping(bytes32 => bytes32) private _lotRoot; // keccak256(lotId) => root
    mapping(bytes32 => bytes32) private _labEvidence; // keccak256(batchId) => evidence hash
    mapping(bytes32 => bytes32) private _shipment; // keccak256(shipmentId) => record hash

    struct Proposal {
        string caseId;
        bytes32 evidenceRoot;
        string action;
        uint64 proposedAt;
    }

    Proposal[] private _proposals;

    constructor() {
        deployer = msg.sender;
    }

    modifier onlyGovernor() {
        if (msg.sender != governor) revert NotGovernor();
        _;
    }

    /// @notice One-shot: the deployer points the registry at the governed account.
    function bindGovernor(address governor_) external {
        if (msg.sender != deployer) revert NotGovernor();
        if (governor != address(0)) revert GovernorAlreadyBound();
        if (governor_ == address(0)) revert ZeroAddress();
        governor = governor_;
        emit GovernorBound(governor_);
    }

    /// @notice Processor operation: commit the Merkle root of a production lot's package identities.
    function registerLot(string calldata lotId, bytes32 merkleRoot) external onlyGovernor {
        if (bytes(lotId).length == 0) revert EmptyId();
        bytes32 k = keccak256(bytes(lotId));
        if (_lotRoot[k] != bytes32(0)) revert AlreadyRegistered(lotId);
        _lotRoot[k] = merkleRoot;
        emit LotRegistered(lotId, merkleRoot);
    }

    /// @notice Verified laboratory evidence hash for a milk batch. Write-once so it cannot be altered later.
    function commitLabEvidence(string calldata batchId, bytes32 evidenceHash) external onlyGovernor {
        if (bytes(batchId).length == 0) revert EmptyId();
        bytes32 k = keccak256(bytes(batchId));
        if (_labEvidence[k] != bytes32(0)) revert AlreadyRegistered(batchId);
        _labEvidence[k] = evidenceHash;
        emit LabEvidenceCommitted(batchId, evidenceHash);
    }

    /// @notice Distributor/retailer operation: hash of a shipment record.
    function recordShipment(string calldata shipmentId, bytes32 recordHash) external onlyGovernor {
        if (bytes(shipmentId).length == 0) revert EmptyId();
        bytes32 k = keccak256(bytes(shipmentId));
        if (_shipment[k] != bytes32(0)) revert AlreadyRegistered(shipmentId);
        _shipment[k] = recordHash;
        emit ShipmentRecorded(shipmentId, recordHash);
    }

    /// @notice Investigator proposal. It is recorded only after a human officer has approved it in the governed account.
    function proposeInvestigationAction(string calldata caseId, bytes32 evidenceRoot, string calldata action)
        external
        onlyGovernor
        returns (uint256 proposalId)
    {
        if (bytes(caseId).length == 0) revert EmptyId();
        proposalId = _proposals.length;
        _proposals.push(Proposal({caseId: caseId, evidenceRoot: evidenceRoot, action: action, proposedAt: uint64(block.timestamp)}));
        emit InvestigationActionProposed(proposalId, caseId, evidenceRoot, action);
    }

    // ---------------------------------------------------------------- views

    /// @notice Read by the frontend for its on-chain root check.
    function batchRoot(string calldata lotId) external view returns (bytes32) {
        return _lotRoot[keccak256(bytes(lotId))];
    }

    function labEvidence(string calldata batchId) external view returns (bytes32) {
        return _labEvidence[keccak256(bytes(batchId))];
    }

    function shipmentHash(string calldata shipmentId) external view returns (bytes32) {
        return _shipment[keccak256(bytes(shipmentId))];
    }

    function proposalCount() external view returns (uint256) {
        return _proposals.length;
    }

    function proposalAt(uint256 id) external view returns (string memory caseId, bytes32 evidenceRoot, string memory action, uint64 proposedAt) {
        Proposal storage p = _proposals[id];
        return (p.caseId, p.evidenceRoot, p.action, p.proposedAt);
    }
}
