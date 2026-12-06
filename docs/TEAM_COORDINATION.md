# Team Coordination

Shared board for Danish (frontend, product) and Omkar (backend, agents, ENS, Bloxchain). Update your own rows; do not edit the other person's.

Deadline: **6 December 2026, 10 PM IST.** Branch: `main` only. Never force-push.

Every on-chain transaction, including failed ones, is listed with its hash in `docs/deployments.json`.

## Completed (works and is tested)

| Area | Owner | Notes |
| --- | --- | --- |
| Deterministic Bengaluru simulation | Omkar | 24 participants, 3 milk batches (1 rejected), 2 lots, 360 packages, 15 cartons, 11 shipments |
| Package identity engine | Omkar | Unique ids, HMAC tokens, Merkle proofs matching `src/lib/merkle.ts`, QR SVG, one-way revocation |
| Duplicate detection | Omkar | Repeat visits and family scans stay normal; 15 planted copies flagged |
| Complaint API | Omkar | Multipart, idempotent, redacted public view |
| Investigation case | Omkar | `MC-CASE-2026-001`, high risk, suspect `DIST-014`, evidence-cited |
| REST API for the frontend contract | Omkar | Validated against Danish's Zod schemas, including `LotCarton` and `ScanRecorded` (`backend/tests/contract.test.ts`, 60 tests) |
| ENS on Sepolia (ENSv2) | Omkar | `milkchain.eth` + `processor`, `distributor`, `retailer`, `investigator` subnames, each with `addr` and ENSIP-26 `agent-context`; all resolve through the ENSv2 Universal Resolver (`npm run ens:check`) |
| ERC-8004 + ENSIP-25 | Omkar | Investigator is agent **#11836** on the Sepolia Identity Registry; `agent-registration[...]` record verified both directions |
| ENSv2 delegated permission | Omkar | Investigator key may write only its `agent-context`: 1 allowed write, 2 on-chain rejections (`EACUnauthorizedAccountRoles`) |
| Bloxchain governed account | Omkar | BasicAccount `0x281F96AF02a2dA86B2505D53441694bf3DEDe306` (owner = officer, separate broadcaster and recovery). Registry `0x9bfba648cda3f51d48070b81e34b8976a7d7ef31` bound to it. Roles, per-step permissions and allowlist configured; distributor holds no permission on lab evidence |
| Bloxchain demonstrations | Omkar | Allowed processor `registerLot` + `commitLabEvidence`; distributor lab-evidence edit **refused by the account** (`SignerNotAuthorized`); investigator request → self-approval refused → officer signs → broadcaster executes. All in `docs/DEPLOYMENTS.md` |
| Live API for ENS and governance | Omkar | `GET /agents` resolves ENS live; `/agents/:ensName/resolve` and `/capabilities`; `GET /governance` shows the real account, 6 executions with tx hashes and proposal `PROP-ONCHAIN-15`; lot `MC-BLR-2026-001` carries its commitment tx; case shows the officer approval |
| Public backend on Google Cloud | Omkar | Cloud Run `https://milkchain-api-742778314054.asia-south1.run.app/api` (HTTPS, works from phones). Gemini narration via Vertex AI, citation-guarded |
| ENS → MCP discovery | Omkar | `agent-endpoint[mcp]` on all five names; `npm run ens:discover` goes from a name to a live MCP query |
| ENSIP-28 / ENSIP-31 + subtree discovery | Omkar | Signed owned-account consent and `payment-preference` (USDC, then ETH) on all five names. `GET /agents` discovers the fleet from the subname registry and trusts an address only with verified consent; extra fields `accountConsent`, `ownedAccounts`, `paymentPreferences`. `/agents/:ensName/resolve` no longer returns `expectedAccount`/`accountMatches` (replaced by `accountConsent`) |
| Spawn agent | Omkar | `npm run ens:spawn` added `lab.milkchain.eth` on Sepolia; `/agents` now returns **5** agents (role `lab`, `allowedActions: []`) with no backend change |
| Note for Danish | Omkar | `AgentNetworkPage.tsx` finds the investigator with `role === 'Master Investigation Agent'`, but the API returns `role: "investigator"`. Match on `ensName === 'investigator.milkchain.eth'` or `role === 'investigator'`, otherwise the investigator card does not show |
| Wallet sign-in (SIWE) | Omkar | `GET /auth/nonce`, `POST /auth/verify`, `GET /auth/session`; officer and processor wallets get roles. Frontend signing step not wired yet |
| Frontend app and demo adapter | Danish | See `docs/FRONTEND_INTEGRATION.md` |
| Live scan recording | Danish | Verify page posts `POST /scans` with the QR `?t=` token unchanged and a per-browser `sessionId`; shows counted / not counted with `notCountedReason`; nothing is posted without a token; location only after "Add my location" |
| ENS directory on standard records | Danish | Reads `agent-context`, `agent-endpoint[mcp]`, `agent-endpoint[web]` and the ENSIP-25 `agent-registration[…][11836]` key through the ENSv2 Universal Resolver `0x24e1…2d72`; `com.milkchain.*` removed |
| Governance view on the real account | Danish | Approve/reject buttons removed (no `approveProposal` on the account). Executions shown as executed on-chain / refused by policy on-chain / refused by app / demo, each receipt re-read from Sepolia; refusals shown as "Refused by policy", not errors |
| Gemini labelling | Danish | Case text labelled "AI-written from cited records" when `narrative.source === "gemini"`, with cited records and the deterministic text alongside |
| Counterfeit Lab isolation | Danish | Demo-only: not rendered in live builds and the live adapter refuses its simulated scans |
| Judge walkthrough on live builds | Danish | `/demo/judge` switches only that tab to the labelled demo dataset ("Leave demo" returns to live) |
| Frontend on Google Cloud Run | Danish | Service `milkchain-frontend`, `asia-south1`, public HTTPS. Container: Vite build + nginx (`Dockerfile`, `deploy/nginx/`) |

## In progress

| Who | What |
| --- | --- |
| Omkar | Done: `agent-endpoint[web]` published on all six names, `SIWE_DOMAIN` / CORS / `PUBLIC_APP_URL` set to the live frontend (API revision 00008), live checks pass against frontend revision `00005-92r` |
| Danish | Demo video, README and submission write-up (including the Bloxchain Builder Feedback Form) |

## Blocked / needs a decision

| Item | Needed from | Detail |
| --- | --- | --- |
| **Forward the QR token in `POST /scans`** | Danish | `recordScan` in `src/services/api/http.ts` sends no `token`. The backend records such scans but returns `counted: false`, so live consumer scans never reach the investigator, and the live Counterfeit Lab always shows "normal". Fix: add an optional `token` to `ScanInput` and pass the verify page's `?t=` value. The backend test `reproduces the Counterfeit Lab flow live when the QR token is forwarded` shows the expected result (suspicious on the second device). For the lab itself, a real token is needed; tell me if you want a backend endpoint that issues one clearly labelled demo package with its QR link |
| ENS text keys | Danish | Records use the ENSIP-26 standard keys `agent-context` and `agent-endpoint[mcp]`, and ENSIP-25 `agent-registration[<registry>][<id>]`. The frontend currently reads `com.milkchain.*`, which are not set. Resolve through the Sepolia ENSv2 Universal Resolver `0x24e1d8e068620b647ca097f961a61055f4f42d72` |
| ENS and ParticleCS workshop transcripts | Danish | Not in the repository. Integrations were built from the official ENS and Bloxchain docs instead |
| Frontend URL | Danish | Needed for CORS, `SIWE_DOMAIN`, QR links (`PUBLIC_APP_URL`) and the ENS `agent-endpoint[web]` record |
| Wallet sign-in in the UI | Danish | Backend SIWE is live (`docs/API.md` "Wallet sign-in"). Optional: only needed if officer actions are shown in the app |

## Danish update (6 December 2026) on the blocked items above

| Item | Status |
| --- | --- |
| Forward the QR token in `POST /scans` | Done. The live Counterfeit Lab is not used: the lab stays demo-only so it never writes synthetic scans to the live backend |
| ENS text keys | Done: standard ENSIP-26 / ENSIP-25 keys through the ENSv2 Universal Resolver |
| Frontend URL | `https://milkchain-frontend-742778314054.asia-south1.run.app`. **Omkar:** please add it to `CORS_ORIGINS` (keep the localhost entries), set `PUBLIC_APP_URL` to it and `SIWE_DOMAIN` to `milkchain-frontend-742778314054.asia-south1.run.app`, then publish `agent-endpoint[web]` |
| Judge QR codes | Needed from Omkar: token-bearing links from the deployed server for `MC-PKG-000002`, `000004`, `000005`, `000006`, `000008` (genuine) and `000003` (copied identity). Pasting one into Package Identity puts its token on the 3D pack's QR |
| Wallet sign-in in the UI | Not built. No privileged action is performed from the frontend; listed as future work |
| Workshop transcripts | Not available on our side either |

## Omkar update (6 December 2026) on Danish's requests above

| Item | Status |
| --- | --- |
| `CORS_ORIGINS`, `PUBLIC_APP_URL`, `SIWE_DOMAIN` | Done. API revision `milkchain-api-00007-sw2`. Both frontend URLs (`…742778314054.asia-south1.run.app` and `…jfr54bovza-el.a.run.app`) get CORS headers, localhost entries kept, other origins refused. `/auth/nonce` returns the frontend domain. These are now the deploy script's defaults, so a redeploy cannot revert them |
| `agent-endpoint[web]` | Done on all six names, including `lab.milkchain.eth` (6 Sepolia txs in `deployments.json`), each read back from the chain |
| Judge QR codes | Done for `MC-PKG-000002`, `000004`, `000005`, `000006`, `000008` (genuine, `verified`) and `000003` (copied, `suspicious`). Links point at the live frontend and carry the server's real tokens; each token checked against the live API (a wrong token gives `invalid`). Sent privately, not committed, because the links contain tokens |
| `confirmedOnChain` | The API omits it (instead of `null`) until the chain snapshot exists, to match the new optional-boolean schema |
| Bug audit | 14 backend fixes with regression tests (118 tests): consumer free text kept out of public case evidence, scan GPS rounded to ~1 km, 4xx instead of 500 for bad uploads and bodies, 502 instead of an empty agent list when Sepolia is unreachable |

## Ownership

| Danish | Omkar |
| --- | --- |
| Frontend, consumer PWA, QR verification UX, Package Identity interface | Backend API, QR token generation, scan event processing, duplicate detection |
| ENS directory presentation, governance interface | Investigation agents, ENS registrations and resolver records |
| Cloud Run frontend deployment | Bloxchain contracts and governed account, allowed/rejected transaction evidence |
| Demo video, README and submission preparation | |

## Interface changes to know about

- Base URL is `/api` (set `VITE_API_BASE_URL=http://localhost:8787/api`).
- Contract paths in `FRONTEND_INTEGRATION.md` are implemented as written. The brief's alias paths also exist (`/packages/:id/verify`, `/supply-chain/*`, `/simulation/run`).
- New: `GET /lots/:id/cartons`, `POST /scans` now also returns `counted` and `notCountedReason`, `GET /packages/:id/qr` (processor/admin), `POST /packages/:id/revoke` (officer/admin).
- The write endpoints listed as "waiting" in `FRONTEND_INTEGRATION.md` section 2 (record milk, accept batch, and so on) are **not** implemented. The simulation performs those actions itself. Keep those buttons disabled.
- Contract addresses for `.env`: `VITE_BATCH_REGISTRY_ADDRESS=0x9bfba648cda3f51d48070b81e34b8976a7d7ef31`, `VITE_GOVERNED_ACCOUNT_ADDRESS=0x281F96AF02a2dA86B2505D53441694bf3DEDe306`. `batchRoot("MC-BLR-2026-001")` now returns the committed root; `MC-BLR-2026-002` is not committed.
- The registry ABI is in `contracts/build/MilkChainRegistry.json`. Its `batchRoot(string) view returns (bytes32)` matches the fragment in `src/config/contracts.ts`. The governed account has no `approveProposal(bytes32)` / `rejectProposal(bytes32)`: approvals are Bloxchain meta-transactions signed by the officer, so that frontend button cannot work as currently written.
- `GovernanceProposal.onchainId` is the governed-account record id left-padded to 32 bytes (record #15 for the case).
