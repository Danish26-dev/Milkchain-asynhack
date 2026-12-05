# Bloxchain Integration (Governed Agents on Sepolia)

**Owner:** Omkar. **Status: design only. No account is deployed yet.** Hashes and addresses will be added to `docs/DEPLOYMENTS.md` only after real transactions exist.

## What was verified

| Fact | Source |
| --- | --- |
| Sepolia (11155111) has official Bloxchain deployments. Addresses ship in `@bloxchain/contracts` as `official-deployed-addresses.json` and must be read from there, not copied | [Supported networks](https://docs.bloxchain.app/introduction/supported-networks.md) |
| Official mint is `BasicFactory.cloneBlox(...)` which clones a `BasicAccount`. The owner must send the mint from a regular wallet (EOA) | [First governed action](https://docs.bloxchain.app/get-started/sdk-first-governed-action.md) |
| Three execution paths: Delayed release, Signed approval, One signature. Only Delayed release waits for the time lock | [How it works](https://docs.bloxchain.app/introduction/how-it-works.md) |
| `BasicAccount` accepts a time lock of **1 to 90 days** | First governed action |
| Protected roles are Owner, Broadcaster (1 to 3) and Recovery. Custom roles are user-defined. A new account is a vault: it refuses everything until actions, roles and allowlists are configured | First governed action |
| No Bloxchain API keys; the SDK uses viem clients and the caller's own keys. Maturity is **Beta**, core audited by Nethermind (NM_0828), custom config not covered | [For AI agents](https://docs.bloxchain.app/developers/for-ai-agents.md) |
| Packages: `@bloxchain/sdk` and `@bloxchain/contracts`, major 2, pinned to the same release | [Releases](https://docs.bloxchain.app/resources/releases.md) |
| Docs state an agent must not hold the Broadcaster or Owner key to skip review | For AI agents |

## Key decision: use Signed approval, not Delayed release

`BasicAccount`'s minimum time lock is one day, and approving a delayed request early reverts. A human-authorised flow that waits a day cannot be shown to judges. **Signed approval** (agent requests, officer signs approval off-chain, broadcaster submits) has no time-lock wait and still keeps the three principals separate. This is the path for the human-authorised operation. Delayed release is not used.

## Principals and keys

| Principal | Bloxchain role | Key | Does |
| --- | --- | --- | --- |
| Food-safety officer (human) | **Owner** | `OFFICER` | Signs approvals. Sends the mint, so it must hold test ETH |
| Submission service | **Broadcaster** | `BROADCASTER` | Submits signed requests and pays gas. Cannot approve |
| Recovery | **Recovery** | `RECOVERY` | Idle; set at mint |
| Processor agent | custom `PROCESSOR_ROLE` | `PROCESSOR_AGENT` | Request-only on `registerLot` and `commitLabEvidence` |
| Distributor agent | custom `DISTRIBUTOR_ROLE` | `DISTRIBUTOR_AGENT` | Request-only on shipment functions. **No** lab-evidence permission |
| Investigator agent | custom `INVESTIGATOR_ROLE` | `INVESTIGATOR_AGENT` | Request-only on `proposeInvestigationAction` |

The agents never hold Owner or Broadcaster. A role cannot widen its own access.

## Governed target contract

A small `MilkChainRegistry` contract (in `contracts/`) is the target the governed account calls. It stores only hashes and roots, never personal or complaint data:

```solidity
registerLot(string lotId, bytes32 merkleRoot)            // processor
commitLabEvidence(string batchId, bytes32 evidenceHash)  // processor only
recordShipment(string shipmentId, bytes32 hash)          // distributor
proposeInvestigationAction(string caseId, bytes32 evidenceRoot, string action) // investigator, needs officer approval
```

`batchRoot(string lotId) view returns (bytes32)` is added because the frontend already reads it for its on-chain root check. The registry only accepts calls from the governed account, so it cannot be bypassed.

## The three demonstrations

1. **Allowed.** Processor agent registers lot `MC-BLR-2026-001` with its real Merkle root. Contract state is read back and equals the backend's root.
2. **Rejected on-chain.** Distributor agent's key requests `commitLabEvidence`. It holds no permission for that selector, so the account reverts (`NoPermission`). The request is submitted with an explicit gas limit so the failed transaction is **mined and has a real hash** instead of being dropped at gas estimation. The receipt shows `status: reverted`.
3. **Human-authorised.** Investigator agent requests `proposeInvestigationAction` for `MC-CASE-2026-001`. Officer signs the approval. Broadcaster submits. Record reaches `COMPLETED`. The proposal's `onchainId` and `chainRef` replace the current `null`s in `GET /governance` and `POST /investigations/:id/propose-action`.

Every outcome is checked with `waitForTransactionAndAssertInner` and then by reading state, because a mined outer receipt alone does not prove the inner call succeeded.

## Backend endpoints this enables

`GET /api/governance` (real account, roles, executions), `POST /api/governance/proposals`, `…/:id/approve`, `…/:id/execute`, `GET /api/governance/history`. The officer's approval signature is produced by the officer's wallet, not by the backend; the backend only relays it. Until then these routes stay unimplemented rather than faked.

## Implementation steps

1. Compile and deploy `MilkChainRegistry` (via `solc` in Node, deployed with viem).
2. Mint the account with `BasicFactory.cloneBlox` (OFFICER owner, BROADCASTER, RECOVERY, time lock 1 day).
3. Configuration batches: allowlist the registry target, create the three custom roles with their wallets, grant per-step permissions (Signed-approval path).
4. Run and record the three demonstrations. Save hashes to `docs/DEPLOYMENTS.md`.
5. Wire the backend governance routes to the real account.

## Risks

- Bloxchain is Beta and custom configuration is outside the audit. Stated in the README, not hidden.
- SDK and contracts versions must match the deployed release or decoding fails.
- Signed files and meta-transactions are bearer instruments until they expire: short deadlines, no payloads in URLs.
- ParticleCS workshop transcript is not in the repository and the ETHGlobal prize page returned HTTP 403; the prize's exact qualification wording has not been read. This design follows the official Bloxchain docs.
