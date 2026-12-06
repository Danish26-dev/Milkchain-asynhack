# Milk Chain Backend API

**Owner:** Omkar. **Consumer:** Danish (frontend). Source of truth for response shapes is the frontend Zod contract in `src/services/api/schemas.ts`; `backend/tests/contract.test.ts` imports those schemas and validates every endpoint against them, so a drift fails the test run.

- **Base URL (public, Cloud Run, Mumbai):** `https://milkchain-api-742778314054.asia-south1.run.app/api` → set `VITE_API_BASE_URL` to it. HTTPS, so it works from phones.
- **Base URL (local):** `http://localhost:8787/api`
- **The deployed server has its own QR token secret**, so QR links for scanning against it must come from it (`POST /packages/generate` or `GET /packages/:id/qr`, processor role). Tokens from a local server do not work there, and the reverse.
- **Format:** JSON. Timestamps are ISO-8601 UTC.
- **Mode:** the whole dataset is a deterministic **simulation** (Bengaluru, fictional participants). Every record has `provenance: "offchain"` until a real transaction exists. Nothing is marked `onchain` without a `chainRef`.
- **Run:** `cd backend && npm install && npm start` (see "Local run" below).

## Conventions

| Item | Behaviour |
| --- | --- |
| Pagination | `?page=1&pageSize=20` (max 100) → `{ items, page, pageSize, total }` |
| Errors | Non-2xx → `{ "message": string, "code": string, "issues"?: [{ path, message }] }` |
| Status codes | `400` validation or malformed upload, `401` no credentials, `403` wrong role, `404` not found, `409` conflict, `413` upload or body too large, `415` unsupported attachment type, `429` rate limited, `502` ENS or Sepolia unreachable (`ens_unavailable`), `500` internal |
| Auth | Public reads and consumer writes need no credentials. Privileged endpoints need `Authorization: Bearer <credential>`, where the credential is either a **wallet session token** from Sign-In with Ethereum (see "Wallet sign-in") or an interim operator API key (scripts only; never in the browser). Final authority for sensitive operations is the on-chain governed account. |
| Roles | `administrator` (everything below), `food_safety_officer`, `processor` |
| Rate limit | Public writes: 60 requests/minute/IP → `429` + `Retry-After` |

## Wallet sign-in (SIWE, EIP-4361)

| Method & path | Notes |
| --- | --- |
| `GET /auth/nonce` | `{ nonce, chainId: 11155111, domain, expiresInSec: 300 }`. One-time, 5 minutes. 30/min/IP |
| `POST /auth/verify` | Body `{ message, signature }`. Returns `{ token, address, roles, expiresAt }` (session 120 min) |
| `GET /auth/session` | With `Authorization: Bearer <token>`: `{ address, roles, expiresAt }`, or `401` |

Frontend flow (viem): `createSiweMessage({ address, chainId: 11155111, domain: window.location.host, nonce, uri: window.location.origin, version: '1', statement: 'Sign in to Milk Chain' })` → `walletClient.signMessage({ message })` → `POST /auth/verify` → send `Authorization: Bearer <token>` on privileged calls.

- The message `domain` must equal the server's `SIWE_DOMAIN` (currently `localhost:5173`; it is set to the deployed frontend host once that exists). Chain must be Sepolia. A nonce works once.
- **Roles come from the address, never from the client:** officer wallet `0xF6685311B02a995eBC561be3B38c2E3e9B8C1Ef9` → `food_safety_officer`; processor agent `0x7310E541c512EBCd6349d5eC4eA7DED7A34fA726` → `processor`. Any other wallet signs in with `roles: []` and gets `403` on privileged endpoints. `administrator` is never granted by wallet sign-in.
- Errors: `401` with `code` `bad_message`, `domain_mismatch`, `wrong_chain`, `bad_nonce`, `expired`, `bad_signature`, `session_invalid`.
- Only regular wallets (EOA) are supported; smart-contract wallets (ERC-1271) are not.
- `GET /participants/by-address/:address` uses the same address → role rule, so the UI can choose screens before sign-in.

## Verification and scans

**Important for the verify page.** `GET` verification is **read-only**: it never records a scan. To register a physical verification the page must also call `POST /scans` (once per page load is fine; reopening is handled server-side).

| Method & path | Auth | Purpose |
| --- | --- | --- |
| `GET /packages/:id/verification?token=` | public | `Verification` (alias: `GET /packages/:id/verify`) |
| `POST /scans` | public, rate limited | Record a verification event, returns the fresh `Verification` |
| `GET /packages/:id` | public | Identity record (`id, lotId, cartonId, status, issuedAt, revokedAt`) |
| `POST /packages/generate` | processor/admin | Returns printable QR links for a lot's identities. Idempotent: identities are minted when the processor registers the lot |
| `GET /packages/:id/qr` | processor/admin | Printable QR code as `image/svg+xml` (`Cache-Control: no-store`). The code embeds the secret token, so it is never public |
| `POST /packages/:id/revoke` | officer/admin | Body `{ "reason": "10-200 chars" }`. One-way: verification then returns `status: "revoked"` with that reason. `404` unknown id, `409` already revoked |

`Verification.status`: `verified`, `suspicious` (separate devices verified one package in different places), `invalid` (token mismatch), `revoked`, `unknown` (no such id, or issued but not yet activated).

**Repeat visits vs duplicates.** Scans are grouped by the anonymous device `sessionId`. One device opening the page many times is one physical verification. A package is `suspicious` only when separate devices verify it more than 5 km apart, or 2+ devices verify it more than 10 km from its recorded retailer. One device far from the retailer, or 4+ devices, is `watch` (shown as `verified` with an explanatory reason). `duplicateAssessment.scanCount` counts devices, not page loads.

`POST /scans` body:

```json
{
  "packageId": "MC-PKG-000003",
  "sessionId": "random-per-browser-string-8+chars",
  "token": "from QR ?t=",
  "location": { "lat": 12.9116, "lng": 77.6474, "accuracyM": 40 },
  "source": "consumer"
}
```

`sessionId` should be a random per-browser value; 1-100 chars are accepted (stored only as a keyed hash). `location` is optional; without it a scan cannot contribute to distance checks. Response `201`: `{ scanId, recordedAt, counted, notCountedReason, verification }`.

**`token` is required for a scan to count.** Forward the QR's `?t=` value unchanged. A scan with no token (id typed by hand) or a wrong token is recorded but `counted: false`, with `notCountedReason` in plain language. Without this rule anyone could make a genuine package look duplicated by posting its public id from several fake devices. The frontend must never derive a token itself.

Example `GET /packages/MC-PKG-000003/verification?token=…` (abridged; hash and distance values are illustrative):

```json
{
  "packageId": "MC-PKG-000003",
  "status": "suspicious",
  "statusReasons": ["This package identity has been verified at different places by different devices. …", "Separate devices verified this single package in 2 different places (up to 16.4 km apart)."],
  "product": { "name": "Demo UHT Toned Milk 500 ml", "brand": "Demo Dairy", "processorId": "PROC-01", "processorName": "Registered Demo Processor", "sizeMl": 500, "manufacturedAt": "2026-11-19T05:00:00.000Z", "expiresAt": "2027-02-17T05:00:00.000Z" },
  "lotId": "MC-BLR-2026-001",
  "cartonId": "MC-CTN-0001",
  "retailer": { "id": "RTL-0231", "name": "Demo Retailer 0231", "area": "Malleshwaram" },
  "proof": { "scheme": "oz-standard-v1:keccak256(keccak256(abi.encode(string packageId,string lotId))),sorted-pairs", "leaf": "0x…", "proof": ["0x…"], "root": "0x…" },
  "batchCommitment": null,
  "duplicateAssessment": { "scanCount": 3, "distinctLocations": 2, "assessment": "suspicious", "explanation": "…" },
  "provenance": "offchain"
}
```

`batchCommitment` is set for lot `MC-BLR-2026-001` (committed on Sepolia through the governed account) and `null` for `MC-BLR-2026-002` (not committed). The frontend must show **ON-CHAIN VERIFIED** only when it is present and matches the registry's `batchRoot`.

## Complaints

| Method & path | Auth | Notes |
| --- | --- | --- |
| `POST /complaints` | public, rate limited | `multipart/form-data`: `complaint` (JSON `NewComplaint`), optional `photo`, `invoice` (jpeg/png/webp/pdf, 5 MB). `Idempotency-Key: <clientDraftId>`. `201` new, `200` replay of the same draft |
| `GET /complaints?caseId=` | public | Redacted `Complaint` list (no free text, no retailer details) |
| `GET /complaints/:id` | public | One redacted `Complaint` (accepts id or reference) |
| `GET /complaints/:id/detail` | officer/admin | Full confidential record |

Complaint text, photos and personal details stay off-chain. Only a hash of each attachment is stored. A new complaint immediately re-runs the investigator, so linked complaints show `status: "linked_to_investigation"` and a `caseId`. A complaint is **not** forwarded to any authority.

Validation errors return `400` with `issues[].path` (for example `description`).

## Supply chain

| Method & path | Notes |
| --- | --- |
| `GET /participants?role=&risk=&area=` · `GET /participants/:id` | `Participant`. `risk`/`riskSignals` are computed from investigations |
| `GET /participants/by-address/:address` | `Me`. No wallets are bound yet, so roles are `[]` |
| `GET /batches?collectionCentreId=&farmerId=` · `GET /batches/:id` | Milk batches (`:id` also accepts a lot id) |
| `GET /quality-tests?batchId=` | **Simulated** laboratory evidence. `lab` always says "Simulated" |
| `GET /lots?processorId=` · `GET /lots/:id` | Production lots with `merkleRoot` and reconciliation |
| `GET /lots/:id/cartons?aroundPackageId=` | `Page<LotCarton>`: `{ cartonId, lotId, packageIds, shipmentId, provenance }`. `aroundPackageId` returns the page containing that package's carton; `404` if the package is not in the lot |
| `GET /shipments?participantId=&status=` | Processor → distributor → retailer carton shipments |
| `GET /supply-chain/network` · `GET /supply-chain/entities` | Graph and entity list for the map |
| `GET /activity?type=&provenance=` | Event feed |

## Investigations

| Method & path | Auth | Notes |
| --- | --- | --- |
| `GET /intelligence/overview` | public | Dashboard metrics |
| `GET /investigations?risk=&status=` | public | `InvestigationSummary` page |
| `GET /investigations/:caseId` | public | Full `Investigation` |
| `POST /investigations/analyze` | officer/admin | Re-run the Master Investigation Agent over current records |
| `POST /investigations/:id/propose-action` | admin (investigator service) | Body `{ "recommendationId": "REC-3" }`. Creates a **pending** governance proposal. Only recommendations with `requiresApproval: true` qualify |

Every sentence in `reasoning` cites record IDs (`SCAN-…`, `CMP-…`, `MC-SHP-…`, `QT-…`, lot ids) that exist in `evidence`; a test fails otherwise. Output is an investigation lead, never a finding of guilt.

**Gemini narration.** On the deployed server, Gemini (`gemini-3.5-flash` on Vertex AI, authenticated by the Cloud Run service account, no API key) rewrites `summary` and `reasoning` for officers. Its text is served **only** if it passes the citation guard: every cited id must exist in `evidence`, the suspected distributor must be named, supporting citations must be kept, and verdict words (guilty, raid, arrest, proven…) are rejected. Otherwise the deterministic text is served. `GET /investigations/:id` adds:

```json
"analysis":  { "summary": "<deterministic>", "reasoning": ["<deterministic>"], "engine": "deterministic evidence engine" },
"narrative": { "source": "gemini" | "deterministic", "model": "gemini-3.5-flash" | null, "generatedAt": "…", "rejectedReason": null | "…" }
```

Please label the text "AI-written from cited records" when `narrative.source === "gemini"`. `POST /investigations/:id/narrate` (officer/admin) forces generation and returns the narrative. Automatic re-narration after a public complaint or scan runs at most once a minute per case. In between, the case shows the deterministic text with `rejectedReason` explaining why.

**Privacy of public case data.** Case evidence never copies a consumer's typed retailer name or location; it names only the retailer matched from our own records. `scanEvents[].location` is rounded to 2 decimals (about 1 km).

`propose-action` records an additional proposal **off-chain** (`onchain: false`). The case's approval-required recommendation (`REC-3`) is already linked to the real on-chain proposal `PROP-ONCHAIN-15`, executed after the officer's signature; see below.

## Agents (live ENS on Sepolia)

| Endpoint | Auth | Behaviour |
| --- | --- | --- |
| `GET /agents` | public | `Page<Agent>` for every name **registered under `milkchain.eth`**, discovered from the subname registry's events (currently five, including `lab.milkchain.eth`, which was added with `npm run ens:spawn`) and resolved through the ENSv2 Universal Resolver (60 s cache). Role, description and capabilities come from `agent-context`. `registered: true` and `provenance: "onchain"` only when `addr` and `agent-context` exist **and** `addr` has signed ENSIP-28 consent. Extra fields beyond the schema: `accountConsent`, `ownedAccounts`, `paymentPreferences` (ENSIP-31), `discoveredFrom`. Investigator `registryId`: `eip155:11155111:0x8004A818BFB912233c491871b3d84c89A494BD9e#11836` (only when the ENSIP-25 record resolves). `mcpEndpoint` is the on-chain `agent-endpoint[mcp]` record (the public MCP server). If Sepolia RPC is unreachable: `status: "unknown"` |
| `GET /agents/:ensName/resolve` | public | `{ name, address, records, ownedAccounts, paymentPreferences, erc8004, resolvedAt, error, chainId, universalResolver, accountConsent, provenance }`. `400` for names outside `milkchain.eth`; `502 ens_unavailable` if the RPC fails |
| `GET /agents/:ensName/capabilities` | public | `{ ensName, role, capabilities, allowedActions, agentContext, mcpEndpoint, registryId, registered }`. `404` if the name is not registered under `milkchain.eth` |

## MCP (Model Context Protocol)

`POST /mcp`: Streamable HTTP, stateless, JSON responses (official `@modelcontextprotocol/sdk` 1.32). Rate limited to 120 requests/min/IP. `GET` returns `405`.

| Tool | Input | Returns |
| --- | --- | --- |
| `list_investigations` | — | Case summaries |
| `get_investigation` | `caseId` (`MC-CASE-YYYY-NNN`) | Full case with reasoning, evidence and recommendations |
| `verify_package` | `packageId` (`MC-PKG-NNNNNN`) | Verification; does **not** record a scan |
| `resolve_agent` | `ensName` (`*.milkchain.eth`) | Live ENS address and records |

Every tool is annotated `readOnlyHint: true`. No MCP tool can change state, record scans, file complaints or propose governance actions. Public endpoint: `https://milkchain-api-742778314054.asia-south1.run.app/api/mcp`, published on-chain as `agent-endpoint[mcp]` on `milkchain.eth` and all four agent names. `npm run ens:discover -- investigator.milkchain.eth` starts from the ENS name alone, reads the record, connects and queries the case.

## Governance (live Bloxchain account on Sepolia)

| Endpoint | Auth | Behaviour |
| --- | --- | --- |
| `GET /governance` | public | `GovernanceState`: `governedAccount` `0x281F96AF02a2dA86B2505D53441694bf3DEDe306`, role holders, the 3 governed functions, `proposals` (includes `PROP-ONCHAIN-15`, `status: "executed"`, `onchainId` = governed-account record id as bytes32), and 6 `executions`: 2 allowed processor operations, the rejected distributor attempt (`rejected_by_policy`, reason `SignerNotAuthorized(...)`), the investigator request (`pending` at the time it was sent), the refused self-approval, and the officer-approved execution. Every execution has a real `chainRef` |
| `GET /governance/history` | public | Every logged Sepolia transaction, including labelled failed attempts |
| `POST /governance/proposals/:id/approve`, `…/execute` | — | **Deliberately not provided.** Approval must be signed by the officer's own wallet; a server endpoint that approves would need to hold the officer key. See `docs/BLOXCHAIN_INTEGRATION.md` |

`GET /lots/MC-BLR-2026-001` returns `commitment` (the `registerLot` transaction) and `provenance: "onchain"`; package verifications of that lot return `batchCommitment: { root, chainRef }`, whose root equals `proof.root` and the registry's `batchRoot(lotId)`. Lot `MC-BLR-2026-002` is not committed, so `commitment` is `null`.

`MC-CASE-2026-001` returns `humanReview: { status: "approved", reviewer: <officer address>, … }`.

## Simulation

| Method & path | Auth | Notes |
| --- | --- | --- |
| `POST /simulation/run` | admin | Rebuild the world from the fixed seed and re-run the investigator |
| `POST /simulation/reset` | admin | Rebuild only (no cases until `analyze`) |
| `GET /health` | public | Liveness and counts. `scans` counts token-verified scans (the same ones duplicate detection and `/intelligence/overview` use); `scansRecorded` counts every recorded scan |

Reset always reproduces the same scenario: 6 farmers, 2 collection centres, 1 processor, 3 distributors, 12 retailers, 3 milk batches (1 rejected on simulated test evidence), 2 lots, 360 package identities, 15 cartons, 11 shipments, 129 scans, 6 complaints, 1 case (`MC-CASE-2026-001`, high risk, suspect `DIST-014`, 5 linked complaints, 1 unrelated complaint left unlinked).

## Local run

```bash
cd backend
npm install
cp .env.example .env      # optional locally: dev defaults exist; production refuses them
npm start                 # http://localhost:8787/api
npm test                  # unit + contract tests
npm run typecheck
```

## Known limitations

- State is in memory and rebuilt on restart (deterministic). A database adapter is not built.
- Wallet sign-in (SIWE) is live in the backend; the frontend signing step is not wired yet. Operator API keys remain for scripts only.
- Complaint attachments are hashed and measured but not stored.
- ENS and Bloxchain are live on Sepolia (`docs/DEPLOYMENTS.md`). The backend reads ENS live, and a chain verifier re-reads every receipt, the governed account's role holders and the registry state from Sepolia every 5 minutes. **`GET /chain/verification`** shows each check (lot root, lab evidence, proposal, governor, owner, roles, every receipt) as PASS/FAIL against the chain.
- The deployed service runs exactly one instance (state is in memory). A redeploy restarts it from the deterministic scenario, so scans and complaints submitted before that are lost.
- `agent-endpoint[web]` is not published until the frontend has a public URL.
- Wallet sign-in supports regular wallets only, not smart-contract wallets.
