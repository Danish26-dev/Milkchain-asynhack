# Milk Chain — Frontend Integration

**Owner:** Danish (frontend). **Counterpart:** Omkar (backend, agents, ENS registration, Bloxchain contracts).

This document lists everything the frontend needs from Omkar's work, what it currently expects, and the status of each dependency. When `docs/API.md`, `docs/DATA_MODEL.md`, `docs/ENS_INTEGRATION.md` or `docs/BLOXCHAIN_INTEGRATION.md` are published, they take precedence and the frontend will be aligned to them.

> **Status at time of writing:** none of Omkar's documents, endpoints, ENS names or contracts are available in the repository. Every item below is a **proposed** contract. The frontend runs against labelled synthetic fixtures in demo mode and shows explicit errors in live mode. It never substitutes demo data for a failing live service.

---

## 1. How the frontend talks to the backend

| Concern | Implementation |
| --- | --- |
| Adapter interface | `src/services/api/types.ts` (`MilkChainApi`) |
| Live adapter | `src/services/api/http.ts`, base URL `VITE_API_BASE_URL` |
| Demo adapter | `src/services/api/demo/` (in-browser fixtures, provenance `demo`, never sends data) |
| Response validation | Zod schemas in `src/services/api/schemas.ts`. A response that does not match is rejected with an explicit *contract mismatch* error naming the field. |
| Caching | TanStack Query (30 s stale time by default, no retry on 4xx/contract errors) |
| Pagination | `?page=1&pageSize=20` → `{ items, page, pageSize, total }` |
| Errors | Non-2xx responses should return `{ "message": string }`. 404 is shown as *not found*. |
| Timeouts | 15 s per request |
| Mode | `VITE_APP_MODE=demo` or `live`. Live mode with no `VITE_API_BASE_URL` shows a configuration error. |

### Provenance (required on records)

Every record carries `provenance: "onchain" | "offchain" | "signed" | "demo"`.
The UI renders a blockchain transaction **only** when `provenance === "onchain"` **and** `chainRef` is present:

```ts
chainRef: { txHash: `0x${string}` /* 32 bytes */, chainId: number, blockNumber?: number }
```

Receipts are re-read from the chain by the frontend; a hash the chain does not know is shown as *Not found on chain*.

---

## 2. Endpoints

All paths are relative to `VITE_API_BASE_URL`. Field-level shapes are the Zod schemas in `src/services/api/schemas.ts`.

| # | Method & path | Used by | Request | Response schema | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | `GET /packages/:packageId/verification?token=` | `/verify/:id`, Package Identity | `token` from QR `?t=` (optional) | `Verification` | Proposed |
| 2 | `POST /complaints` | Consumer report form | `multipart/form-data`: `complaint` (JSON `NewComplaint`), `photo?`, `invoice?`; header `Idempotency-Key: <clientDraftId>` | `Complaint` | Proposed |
| 3 | `GET /complaints/:id` | Complaint tracking | — | `Complaint` | Proposed |
| 4 | `GET /complaints?caseId=` | Case detail | pagination | `Page<Complaint>` | Proposed |
| 5 | `GET /participants/by-address/:address` | Session / roles | — | `Me` | Proposed — see §5 |
| 6 | `GET /participants?role=&risk=&area=` | Network map, participants, inventory | pagination | `Page<Participant>` | Proposed |
| 7 | `GET /participants/:id` | Dashboards | — | `Participant` | Proposed |
| 8 | `GET /batches?collectionCentreId=&farmerId=` | Batches, dashboards | pagination | `Page<MilkBatch>` | Proposed |
| 9 | `GET /quality-tests?batchId=` | Batches, dashboards | pagination | `Page<QualityTest>` | Proposed |
| 10 | `GET /lots?processorId=` · `GET /lots/:id` | Lots, dashboards | pagination | `Page<ProductionLot>` / `ProductionLot` | Proposed |
| 11 | `GET /shipments?participantId=&status=` | Shipments, dashboards, map | pagination | `Page<Shipment>` | Proposed |
| 12 | `GET /intelligence/overview` | Intelligence overview | — | `Overview` | Proposed |
| 13 | `GET /investigations?risk=&status=` | Command centre | pagination | `Page<InvestigationSummary>` | Proposed |
| 14 | `GET /investigations/:caseId` | Case detail | — | `Investigation` | Proposed |
| 15 | `GET /agents?pageSize=100` | Agent directory, agent network | — | `Page<Agent>` | Proposed |
| 16 | `GET /governance` | Governance | — | `GovernanceState` | Proposed |
| 17 | `GET /activity?type=&provenance=` | Activity explorer, dashboards | pagination | `Page<ActivityEvent>` | Proposed |
| 18 | `GET /lots/:lotId/cartons?aroundPackageId=` | Production batch page (cartons and package identities) | pagination; `aroundPackageId` starts at that package's carton | `Page<LotCarton>` | Proposed |
| 19 | `POST /scans` | Counterfeit simulation; future consumer scan reporting | JSON `{ packageId, sessionId, token?, location?, source }` (see `docs/API.md`) | `{ scanId, recordedAt, verification }`, mapped by the HTTP adapter onto `ScanAssessment` | Implemented by backend |

### Write actions waiting for endpoints

These appear in the dashboards as disabled buttons that name the endpoint. They will be wired once Omkar publishes them:

| Action | Proposed endpoint | Screen |
| --- | --- | --- |
| Record incoming milk | `POST /batches` | Collection centre |
| Attach test report | `POST /quality-tests` | Collection centre |
| Accept / reject batch | `POST /batches/:id/acceptance` | Processor |
| Issue package identities | `POST /lots/:id/identities` | Processor |
| Confirm shipment receipt | `POST /shipments/:id/receipt` | Distributor, retailer |
| Record dispatch | `POST /shipments` | Distributor |
| Report suspicious stock | `POST /retail-reports` | Retailer |

These require authentication of the participant (see §5).

### Duplicate-identity analysis (endpoint 19)

The backend owns detection (`backend/src/detection/duplicates.ts`, rules in `docs/API.md`): scans are grouped by the anonymous device `sessionId`, so one device re-opening a package is a repeat visit, and a package is `suspicious` when separate devices verify it more than 5 km apart.

The HTTP adapter sends the frontend `ScanInput.deviceId` as `sessionId` and maps `verification.duplicateAssessment` onto `ScanAssessment`. The backend response does not include per-scan history or a distance comparison, so in live mode `scans` is empty and `comparison` is `null`; `kind` is `separate_package` when more than one device is counted, otherwise `first_scan`.

The demo adapter (`src/services/api/demo/scanAnalysis.ts`) mirrors the backend's 5 km rule for the labelled simulation and also reports the distance, minutes between scans and implied speed for display. `deviceId` is a pseudonymous per-installation ID; no personal data is sent.

### Key response notes

- **`Verification.status`**: `verified` (green), `suspicious` (yellow), `invalid` / `revoked` / `unknown` (red). `statusReasons` are shown verbatim to consumers, so keep them plain-language.
- **`Verification.tests`** are shown separately from identity. A valid identity is never presented as proof of chemical safety.
- **`Verification.proof`** is verified on the consumer's device (§3). Omit it rather than send a placeholder.
- **`Verification.batchCommitment`** is optional; the frontend reads the committed root from the chain itself when the registry address is configured.
- **`Complaint`**: the consumer UI states the report goes to Milk Chain, not FSSAI. Please keep any official-authority forwarding as an explicit, separate status.
- **`Investigation.recommendations[].proposalId`** links a recommendation to a governance proposal.
- **`Investigation.humanReview`** is shown separately from agent output.

---

## 3. Package Merkle proofs

The verify page checks inclusion proofs on the device (`src/lib/merkle.ts`, tests in `merkle.test.ts`).

**Proposed scheme id** (sent as `proof.scheme`):

```
oz-standard-v1:keccak256(keccak256(abi.encode(string packageId,string lotId))),sorted-pairs
```

- Leaf: `keccak256(bytes.concat(keccak256(abi.encode(packageId, lotId))))` — OpenZeppelin `StandardMerkleTree` style.
- Node: `keccak256(sorted(a, b))`. An odd node is promoted without hashing.
- Proof: sibling hashes from leaf to root.

If the backend uses a different scheme, tell Danish the exact encoding. Unknown schemes are shown as *Unsupported scheme*, never as valid.

**ON-CHAIN VERIFIED** is shown only when (a) the proof verifies on the device **and** (b) its root equals the root read from the batch registry contract.

---

## 4. Contracts (Bloxchain / ParticleCS) — Omkar owns

The frontend uses minimal **proposed** ABI fragments in `src/config/contracts.ts`. Replace them with the deployed ABIs.

| Contract | Env var | Method(s) the frontend calls | Purpose | Status |
| --- | --- | --- | --- | --- |
| Batch registry | `VITE_BATCH_REGISTRY_ADDRESS` | `batchRoot(string lotId) view returns (bytes32)` | Consumer and lot-page root check | Awaiting address + ABI |
| Governed account | `VITE_GOVERNED_ACCOUNT_ADDRESS` | `approveProposal(bytes32)`, `rejectProposal(bytes32)` | Officer approval of agent proposals | Awaiting address + ABI |

Also needed from Omkar:

- How a proposal's on-chain ID is derived (`GovernanceProposal.onchainId`).
- Revert reasons / custom errors for policy rejections, so the UI can explain *why* a call failed.
- Event signatures for commitments, proposals, approvals and executions, so the activity explorer can link them.
- Transaction hashes for the required demo: one **allowed processor operation** and one **distributor operation rejected by the governed account**. The governance page re-reads both receipts from Sepolia.

Network: **Ethereum Sepolia** (`VITE_CHAIN_ID=11155111`). Wallets: RainbowKit + wagmi 2 + viem. WalletConnect wallets need `VITE_WALLETCONNECT_PROJECT_ID`; without it only injected browser wallets are offered.

---

## 5. Roles and authentication

- The frontend **never** trusts a role from local storage. Roles come only from `GET /participants/by-address/:address` (`Me.roles`).
- Demo mode has a *preview role* switcher that only changes which screens are shown and grants nothing.
- **Needed from Omkar:** an authentication scheme that binds the address to the session (for example SIWE / EIP-4361) before any write endpoint is enabled. The frontend will add the signing step once the backend's nonce and verify endpoints exist. Until then, write actions stay disabled.
- Final authority is the governed account's on-chain policy.

---

## 6. ENS — Omkar registers, frontend reads

| Item | Value |
| --- | --- |
| Parent name | `VITE_ENS_PARENT_NAME` (default `milkchain.eth`) |
| Expected subnames | `processor.`, `distributor.`, `retailer.`, `investigator.milkchain.eth` |
| Resolution | ENS Universal Resolver on the app chain via viem (`src/features/app/ens.tsx`) |

Proposed text-record keys read by the directory (please confirm or rename):

| Key | Meaning |
| --- | --- |
| `description` | Agent description |
| `url` | Information page |
| `com.milkchain.role` | Agent role |
| `com.milkchain.mcp` | MCP endpoint URL |
| `com.milkchain.context` | Agent context (short text or URI) |
| `com.milkchain.registry` | ERC-8004 registry ID, if registered |

The directory shows a name as **resolved** only when the chain resolves it, and flags **account mismatch** when the ENS address differs from `Agent.account` reported by the backend.

---

## 7. Status summary

| Area | Frontend | Depends on Omkar |
| --- | --- | --- |
| Consumer verify, journey, tests, checks | Done | Endpoint 1, proof scheme |
| Complaint submit / track / offline drafts | Done | Endpoints 2–3 |
| Role dashboards (read) | Done | Endpoints 5–11 |
| Role dashboards (write) | Disabled, endpoint named | Write endpoints + auth (§2, §5) |
| Network map | Done | Endpoints 6, 11, 13 |
| Intelligence overview / investigations | Done | Endpoints 12–14 |
| Agent directory | Done, live ENS resolution | ENS registration + records |
| Governance | Done, approval wired to contract | Contract address, ABI, proposal IDs |
| Activity explorer | Done, receipts re-read on-chain | Endpoint 17 + real tx hashes |
| On-chain root check | Done | Batch registry address + ABI |

Please open an issue or ping Danish when any of these change.
