# Milk Chain on Ethereum Sepolia

Every transaction below was sent by the scripts in `backend/src/integrations/` and is listed, with its receipt status, in the machine-readable log `docs/deployments.json`. Failed attempts are kept and labelled. Explorer: `https://sepolia.etherscan.io/tx/<hash>` or `/address/<address>`.

All supply-chain data is **simulated**. Nothing on-chain contains complaint text, personal data or scan locations: only Merkle roots, evidence hashes and public identifiers.

## Addresses

| What | Address |
| --- | --- |
| Bloxchain governed account (BasicAccount, official BasicFactory) | `0x281F96AF02a2dA86B2505D53441694bf3DEDe306` |
| MilkChainRegistry (`contracts/MilkChainRegistry.sol`), bound to the governed account | `0x9bfba648cda3f51d48070b81e34b8976a7d7ef31` |
| `milkchain.eth` Permissioned Resolver (ENSv2) | `0x8C68556D5fce026472e38d1F672CCBf0A46c37D4` |
| `milkchain.eth` subname registry (ENSv2 UserRegistry) | `0x4879DCccE05c6c09e07133F34044b2F066594e87` |
| ERC-8004 Identity Registry (official Sepolia deployment) | `0x8004A818BFB912233c491871b3d84c89A494BD9e` |
| ENSv2 Universal Resolver (official) | `0x24e1d8e068620b647ca097f961a61055f4f42d72` |

| Principal | Address | Holds |
| --- | --- | --- |
| Food-safety officer (human) | `0xF6685311B02a995eBC561be3B38c2E3e9B8C1Ef9` | Bloxchain **Owner**; signs approvals |
| Broadcaster service | `0x2e150F32ba7bDb534F2033f0554cd5fA9780f1cf` | Bloxchain **Broadcaster**; submits, cannot approve |
| Recovery | `0xaACb6956b25e3d9387aB60e6293C929E47E5C2E0` | Bloxchain **Recovery** |
| `processor.milkchain.eth` | `0x7310E541c512EBCd6349d5eC4eA7DED7A34fA726` | `PROCESSOR_AGENT_ROLE` |
| `distributor.milkchain.eth` | `0xa2d756577165EaBCD03e17162177e95ABe0dc696` | `DISTRIBUTOR_AGENT_ROLE` (no lab-evidence permission) |
| `investigator.milkchain.eth` | `0x12c64432613987dA1f095df19aF80865E893d4D9` | `INVESTIGATOR_AGENT_ROLE` (request only); ERC-8004 agent **#11836** |
| `retailer.milkchain.eth`, `milkchain.eth` owner | `0x34684de67245333c6b72F0828e172Ff7782cCF80` | Project deployer |

## ENS (ENSv2)

| Step | Tx |
| --- | --- |
| Register `milkchain.eth` (commit-reveal, paid in Sepolia MockUSDC) | `0x5f79f9e38cd764eb89ddfae274d9013e4957f90dea2efa4a3690f81966be436d` |
| Subnames `processor` / `distributor` / `retailer` / `investigator` | `0xe4207068…` `0x831ea020…` `0x693fe927…` `0x1319e6f4…` |
| `addr` + ENSIP-26 `agent-context` per name | see `deployments.json` (8 txs) |
| ERC-8004 register investigator (agent #11836) | `0x37d620e4e0a0940170db48fc0adbbec7efd9f29272b3640fc1ee587f52ffc90e` |
| ENSIP-25 `agent-registration[…][11836]` on `investigator.milkchain.eth` | `0x58b0d21d8e2aabd6c5701f61c86abed7204de83e2edadef0ce7b81cab9aec6a7` |
| Delegate `setText(agent-context)` only, to the investigator key | `0x89bdae1da6eee7dba1c4aab6504699d28852b744f1ae90d5426ef917c0ffd457` |
| **Allowed:** investigator updates its own `agent-context` | `0x94e15c2d4acf20866186145aaa35e1840494808609345b53652f95694409ebd5` |
| **Rejected:** investigator writes `description` (`EACUnauthorizedAccountRoles`) | `0xefd14f500205d87b4b4e8c17679405ce6bfb8e3a766d6f8b4a852517f048a114` |
| **Rejected:** distributor writes `agent-context` (`EACUnauthorizedAccountRoles`) | `0x8424dd318883183b383db9e3df0416587f6024007768bc5b414cfd7783234443` |

| ENSIP-26 `agent-endpoint[mcp]` on `milkchain.eth`, `processor`, `distributor`, `retailer`, `investigator` | `0x2f9a9236…` `0xc0b1ae9c…` `0x5b1e08ce…` `0x5e1ad90f…` `0xd72a823a…` |
| Spawn agent `lab.milkchain.eth` (`npm run ens:spawn`): register subname | `0xb98541235ceb76a85fd94d248518ae06c8866e96d313ae6f63d64c674f69a827` |
| Spawn agent `lab.milkchain.eth`: one multicall with addr, ENSIP-26, ENSIP-28 consent, ENSIP-31, and the parent `agent-context` update | `0xcfecc8f42e7a839d62b3c19c42aa8effb63113a91dc83a09a958c8bed22a5805` |
| ENSIP-28 owned accounts (signed consent) + ENSIP-31 `payment-preference` on `milkchain.eth`, `processor`, `distributor`, `retailer`, `investigator` (one multicall each) | `0x1508aad0…` `0xccf12a04…` `0x20b1a2f0…` `0x4e6e68ee…` `0x14abe71e…` (full hashes in `deployments.json`) |

Check: `cd backend && npm run ens:fleet` discovers the agents from the subname registry's `LabelRegistered` events (block 12277738 onward) and prints each one's ENSIP-28 consent, ENSIP-31 payment order and ERC-8004 entry, exactly as `GET /api/agents` serves them. `npm run ens:check` resolves every name through the Universal Resolver. `npm run ens:discover -- investigator.milkchain.eth` discovers the agent from its name and queries it over MCP.

## Google Cloud (project `milkyway-515410`)

| What | Value |
| --- | --- |
| Backend (Cloud Run, `asia-south1`) | `https://milkchain-api-742778314054.asia-south1.run.app/api` |
| MCP endpoint | `https://milkchain-api-742778314054.asia-south1.run.app/api/mcp` |
| Service account | `milkchain-api@milkyway-515410.iam.gserviceaccount.com` (Vertex AI user + its own secrets only) |
| Secrets (Secret Manager) | `mc-qr-token-secret`, `mc-admin-api-key`, `mc-officer-api-key`, `mc-processor-api-key` (generated, never printed) |
| Gemini | `gemini-3.5-flash` on Vertex AI (global), no API key |
| Scaling | Exactly 1 instance, CPU always allocated (in-memory state) |

Deploy: `powershell -File backend/scripts/deploy-cloudrun.ps1 -CorsOrigins "<origins>" -PublicAppUrl "<frontend>" -SiweDomain "<frontend host>"`. The upload is an allowlist; `.env` is never included.

## Bloxchain governed operations

| Demonstration | Tx | Result |
| --- | --- | --- |
| **Allowed:** processor agent registers lot `MC-BLR-2026-001` with the backend's Merkle root | `0xfcc59cf7479be589d92b8606cc45b2e480017e7c00c7bfcb8e598085b063e54f` | inner `COMPLETED`; `batchRoot` equals the root |
| **Allowed:** processor agent commits the lab-evidence hash of `MB-BLR-2026-001` | `0x75b94ad5fbeefee1d8568010493071a32f66731fbdc0fbff127692d051818ff1` | inner `COMPLETED` |
| **Rejected:** distributor agent tries to change that lab evidence | `0x3200bec39f3919a12b59f038565f662177e49651f0f6ec21777dd64a17011934` | reverted by the account: `SignerNotAuthorized(distributor)`; evidence unchanged |
| **Human 1/3:** investigator requests the case action on-chain | `0x53af65f473d70c37cdf7e44cfdbecbb779b9bef5a74a438abde9da93f135571c` | record #15 `PENDING` |
| **Human 2/3:** investigator tries to approve its own request | `0x0c2b5c944a79422ab943a2d87736e42187aa4f252d3d7eaf2954685c67ba73ba` | reverted: `SignerNotAuthorized(investigator)` |
| **Human 3/3:** officer signs approval, broadcaster executes | `0xfb461aa870cd6d1516f6173f6844e3b467c1a0822640cb02d5d640e70fef7cb2` | inner `COMPLETED`; registry holds the proposal for `MC-CASE-2026-001` |

Setup: account mint `0xceb6287f…`, registry deploy `0xaae2413a…`, one-shot binding `0x3d3e182b…`, 3 guard batches, 3 role batches and 5 permission batches (all inner `COMPLETED`).

Check: `cd backend && npm run blox:demos` re-reads the registry and prints PASS/FAIL for every property above (completed steps are not resent).

## Failed attempts (kept on purpose)

All were configuration mistakes on our side, not policy decisions, and each was retried with a corrected value:

| Tx | Cause |
| --- | --- |
| `0x3489d309…` | 6-action guard batch ran out of gas (970,973 / 1,000,000); split into 2-action batches |
| `0xe5241755…` | ENS `agent-context` write with a fixed 300k gas limit ran out of gas |
| `0x96a325f8…` | `registerLot` request-and-approve ran out at a 1.5M limit |
| `0x306b67a2…` | investigator `executeWithTimeLock` ran out at 600k |
| `0x73d7b4e7…` / `0x84ccb85b…` | proposal record #14 had a 300k inner limit; the call needs ~1.14M, so it ended `FAILED`. A new request (#15) succeeded |

Sepolia's current gas schedule makes storage writes far more expensive than the SDK's default envelopes assume, which is why limits had to be raised.
