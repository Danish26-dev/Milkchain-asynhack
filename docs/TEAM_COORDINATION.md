# Team Coordination

Shared board for Danish (frontend, product) and Omkar (backend, agents, ENS, Bloxchain). Update your own rows; do not edit the other person's.

Deadline: **6 December 2026, 10 PM IST.** Branch: `main` only. Never force-push.

## Completed (works and is tested)

| Area | Owner | Notes |
| --- | --- | --- |
| Deterministic Bengaluru simulation | Omkar | 24 participants, 3 milk batches (1 rejected), 2 lots, 360 packages, 15 cartons, 11 shipments |
| Package identity engine | Omkar | Unique ids, HMAC tokens, Merkle proofs matching `src/lib/merkle.ts` |
| Duplicate detection | Omkar | Repeat visits and family scans stay normal; 15 planted copies flagged |
| Complaint API | Omkar | Multipart, idempotent, redacted public view |
| Investigation case | Omkar | `MC-CASE-2026-001`, high risk, suspect `DIST-014`, evidence-cited |
| REST API for the frontend contract | Omkar | All 17 contract endpoints validated against Danish's Zod schemas (`backend/tests/contract.test.ts`) |
| Frontend app and demo adapter | Danish | See `docs/FRONTEND_INTEGRATION.md` |

## In progress

| Who | What |
| --- | --- |
| Omkar | ENS research and `milkchain.eth` on Sepolia (needs a funded Sepolia wallet and workshop notes) |
| Omkar | Bloxchain governed account design |
| Danish | Switching verify page to call `POST /scans` and live-mode wiring |

## Blocked / needs a decision

| Item | Needed from | Detail |
| --- | --- | --- |
| Sepolia wallet and test ETH | Omkar (self) | A deployer key held in a local `.env` only |
| ENS and ParticleCS workshop transcripts | Danish | The brief says they are "supplied with the project" but they are not in the repository. Please add them (for example under `docs/references/`) or share them |
| `POST /scans` from the verify page | Danish | `GET …/verification` does not record scans. Without the POST, real consumer scans will not reach the investigator |
| Auth for write actions | Both | Backend uses interim role keys. SIWE (nonce + verify) endpoints will be added once the frontend signing step is ready. Tell me if you want it before ENS |
| Danish's ENS record keys | Danish | Frontend reads `com.milkchain.*` text keys. They will be reconciled with ENSIP-26 once the standard is checked; I will tell you before renaming |

## Interface changes to know about

- Base URL is `/api` (set `VITE_API_BASE_URL=http://localhost:8787/api`).
- Contract paths in `FRONTEND_INTEGRATION.md` are implemented as written. The brief's alias paths also exist (`/packages/:id/verify`, `/supply-chain/*`, `/simulation/run`).
- The write endpoints listed as "waiting" in `FRONTEND_INTEGRATION.md` section 2 (record milk, accept batch, and so on) are **not** implemented. The simulation performs those actions itself. Keep those buttons disabled.
- `GET /agents` and `GET /governance` are honest placeholders until ENS and Bloxchain are live.
