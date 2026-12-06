# Bloxchain Integration (Governed Agents on Sepolia)

**Owner:** Omkar. **Status: live on Sepolia, all three demonstrations executed.** Hashes: `docs/DEPLOYMENTS.md`.

Built against the official docs (docs.bloxchain.app) and the Protocol's own SDK sanity suites (`scripts/sanity-sdk/`), with `@bloxchain/sdk` 2.0.2 and `@bloxchain/contracts` 2.0.0 (catalog `createx-v1.1.0`). The ParticleCS workshop transcript was not available.

## Architecture

```mermaid
flowchart LR
  P[processor agent key] -- signs --> B
  D[distributor agent key] -- signs --> B
  I[investigator agent key] -- requests --> A
  O[officer key, human] -- signs approval --> B
  B[broadcaster service] -- submits, pays gas --> A[Bloxchain governed account<br/>BasicAccount 0x281F…e306]
  A -- only caller allowed --> R[MilkChainRegistry 0x9bfb…ef31]
```

- **Governed account:** minted with the official `BasicFactory` read from the published catalog. Owner = officer, Broadcaster and Recovery = separate keys. Time lock 1 day (the BasicAccount minimum).
- **Registry:** stores lot Merkle roots, lab-evidence hashes, shipment hashes and investigation proposals. Write-once per id. `bindGovernor` runs once; after it, only the governed account can write and the deployer has no power (9 EVM unit tests).
- Agents never hold Owner or Broadcaster keys.

## On-chain policy

| Function | Request | Approval | Execute |
| --- | --- | --- | --- |
| `registerLot(string,bytes32)` | `PROCESSOR_AGENT_ROLE` signs (one signature) | included | Broadcaster |
| `commitLabEvidence(string,bytes32)` | `PROCESSOR_AGENT_ROLE` signs (one signature) | included | Broadcaster |
| `proposeInvestigationAction(string,bytes32,string)` | `INVESTIGATOR_AGENT_ROLE` (on-chain request) | Owner (officer) signs | Broadcaster |

`DISTRIBUTOR_AGENT_ROLE` holds the request-and-approve gate but **no** permission on any registry function. The registry is the only allowlisted target for these selectors. Configured with guard and role config batches (signed by the owner, submitted by the broadcaster), every batch checked for inner `COMPLETED`, then read back.

## Demonstrations

1. **Allowed:** processor agent registers `MC-BLR-2026-001` with the backend's real Merkle root, and commits the lab-evidence hash of `MB-BLR-2026-001`. Inner `COMPLETED`, read back equal.
2. **Rejected:** distributor agent signs a `commitLabEvidence` with a forged hash. The **governed account** reverts with `SignerNotAuthorized(distributor)` (decoded by replaying the transaction). Gas used is far below the limit, so it is a policy refusal, not out-of-gas. Evidence unchanged.
3. **Human-authorised:** investigator requests the case action (record `PENDING`); its own approval attempt reverts `SignerNotAuthorized`; the officer signs the approval; the broadcaster executes; inner `COMPLETED`; the registry holds `MC-CASE-2026-001` with the hash of the case's evidence ids.

### Why Signed approval, not Delayed release

BasicAccount's minimum time lock is one day. The protocol's meta-approval path (`approveTimeLockExecutionWithMetaTx`) intentionally does not wait for `releaseTime` (documented in `EngineBlox.sol`), so the officer can approve a pending request immediately while the request itself is still a separate on-chain step by a different principal.

## Backend API

`GET /api/governance` returns the governed account, role holders, the three governed functions, the on-chain proposal (`onchainId` = record id) and every governed execution with its `chainRef`. `GET /api/governance/history` lists all logged transactions. The case `MC-CASE-2026-001` shows `humanReview: approved` by the officer address, linked to proposal `PROP-ONCHAIN-15`. The lot carries its `commitment` transaction, so the consumer page can check the root against the registry.

**Not built:** `POST /api/governance/proposals/:id/approve` and `/execute`. In this design the officer's signature is produced by the officer's own wallet; a backend endpoint that approved would have to hold the officer key, which is exactly what the governance model forbids. Approval is done with `npm run blox:demos` locally or by importing a signed file in the Bloxchain Platform.

## Risks and notes

- Bloxchain is Beta; custom configuration is outside the Nethermind audit scope.
- Sepolia's gas schedule made several SDK default envelopes too small; the limits used are documented in `demos.ts` and `configure-policy.ts`, and the failed attempts are kept in the log.
