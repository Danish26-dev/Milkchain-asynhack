# Milk Chain Backend Architecture

**Owner:** Omkar. Scope: everything that is not the user-facing frontend. This document records the decisions actually made, including the ones that differ from the original brief and why.

## Principles

1. **The consumer-to-investigator link is the product.** A consumer scan or complaint must be able to end up as cited evidence in an investigation case. Sponsor integrations (ENS, Bloxchain) come after this works.
2. **No invented facts.** Laboratory evidence is simulated and labelled so. The investigator reads records only; every claim cites an ID that exists.
3. **Leads, not verdicts.** No autonomous enforcement. Anything that changes state needs a human principal, ultimately enforced on-chain.
4. **Deterministic by default.** The same code and secret rebuild the same world, QR codes and case.

## Components

```mermaid
flowchart LR
  FE[Frontend - Danish] -->|REST /api| API
  subgraph Backend [backend/]
    API[api/routes + middleware] --> ST[AppState]
    ST --> W[World store]
    SIM[simulation/scenario] -->|seeds| W
    W --> DET[detection/duplicates]
    DET --> INV[investigation/analyzer]
    INV --> ST
    ID[package-identity: tokens, merkle, scans] --> W
    CMP[complaints/service] --> W
    AG[agents/roles policy] --> W
  end
  INV --> NAR[investigation/narrator<br/>citation guard]
  NAR -->|Vertex AI, service account| LLM[Gemini 3.5 Flash]
  API --> AUTH[auth/siwe<br/>wallet sessions]
  API --> MCP[mcp/server<br/>read-only tools]
  API --> VER[integrations/chain-verifier]
  VER -->|reads receipts, roles, registry| SEP[(Ethereum Sepolia)]
  API -->|live resolution| ENS[ENSv2: milkchain.eth + 5 agents discovered from the subtree<br/>ERC-8004 #11836]
  SCRIPTS[integrations/ens + bloxchain scripts] -->|signed txs| SEP
  SEP --- BLX[Bloxchain governed account<br/>→ MilkChainRegistry]
  SEP --- ENS
```

Hosting: Cloud Run (`asia-south1`, GCP project `milkyway-515410`), one always-on instance, secrets in Secret Manager, dedicated service account (Vertex AI user + its own secrets). The server holds **no wallet keys**; every on-chain write was made by the scripts in `backend/src/integrations/` with keys kept in a local, gitignored `.env`.

| Module | Responsibility |
| --- | --- |
| `domain/types.ts` | Server-side records (batch, lot, package, carton, shipment, scan, complaint) |
| `simulation/` | Fixed Bengaluru cast and the scripted scenario. Only place that writes seed data |
| `agents/roles.ts` | Role → allowed actions. Routine roles are deterministic services, not LLMs. A forbidden action throws `PolicyError` |
| `package-identity/` | Unique package ids, HMAC QR tokens, per-lot Merkle trees, scan recording |
| `detection/duplicates.ts` | Groups scans by device session, clusters places, assesses each package |
| `complaints/service.ts` | Validated, idempotent intake; retailer matching; off-chain only |
| `investigation/analyzer.ts` | Master Investigation Agent evidence engine and citation guard |
| `api/` | Express routes, auth, rate limit, presenters that emit the frontend contract |
| `state.ts` | Holds the world, cases, proposals; attaches real chain references; `reset()` and `runAnalysis()` |
| `investigation/narrator.ts` | Gemini rewording of the case, accepted only if it passes the citation guard |
| `auth/siwe.ts` | Sign-In with Ethereum: one-time nonces, signed sessions, roles from the address |
| `mcp/server.ts` | Read-only MCP tools, advertised on-chain via ENS `agent-endpoint[mcp]` |
| `integrations/chain-verifier.ts` | Re-reads Sepolia every 5 min; powers `GET /chain/verification` |
| `integrations/ens/`, `integrations/bloxchain/` | The scripts that made every on-chain transaction, with read-back checks |

## Key decisions

| Decision | Choice | Why / trade-off |
| --- | --- | --- |
| Datastore | In-memory `World`, rebuilt from a seed | The repo has no database. Reproducible judging matters more than persistence; all access is behind `World`, so a MongoDB adapter can replace it. **Not built.** Restart loses runtime complaints and scans |
| Framework | Express 5, Zod 4, TypeScript strict | Same Zod major as the frontend, so contract tests import the frontend schemas directly |
| Package id | `MC-PKG-NNNNNN` public id + secret token | The frontend validates this id format. The token is `HMAC(secret, id)` (132 bits), derived not stored |
| Token ≠ authenticity | A copied QR carries a valid token | Counterfeit detection comes from scan analysis, not the token |
| Repeat visits | Group by anonymous device session | A reopened page is one physical verification. Only separate devices in separate places escalate |
| Merkle scheme | `oz-standard-v1` as in `src/lib/merkle.ts` | Frontend already verifies it on-device. Backend and frontend must match exactly |
| Auth | Sign-In with Ethereum sessions; operator keys for scripts | Roles come from the wallet address, never the client. Keys are constant-time compared, live in Secret Manager, and production refuses dev defaults |
| Privacy | Complaint text, photos and contacts never leave the server; attachments stored as SHA-256 only | Nothing confidential goes to a public chain. Only hashes and roots may be committed |
| Investigator | Deterministic evidence engine + Gemini wording | The engine decides the facts; Gemini (Vertex AI) only rewords, and its text is served only if it cites existing records, names the suspect, keeps citations and avoids verdict words. Otherwise the deterministic text is served |

## Detection rules (all in `THRESHOLDS`)

- Distinct place: sessions more than **5 km** apart.
- Off the recorded route: more than **10 km** from the carton's recorded retailer.
- `suspicious`: 2+ places, or 2+ off-route devices. `watch`: one off-route device, or 4+ devices.
- Impossible travel (more than 100 km/h between sessions) is reported as an extra reason.

Attribution: for each distributor, the share of anomalous scans and linked complaints that fall at retailers in its recorded network. `strong` needs at least 75% for the top distributor and at most 25% for the runner-up. Weak or no attribution names no distributor.

## Honest limits of the inference

- Concentration of anomalies in one distributor's retail network is a **lead**, not proof. Retailers, other parties or an outside printer could be responsible.
- The simulation plants the pattern, so the demo shows the method working on known data, not real-world accuracy.
- Consumer-side QR copying is not distinguishable from production-side copying without physical inspection.

## Security

Helmet headers, CORS origin allowlist, Zod validation on every input, 5 MB and type-checked uploads, per-IP rate limits (public writes, sign-in, MCP), no secrets in the repo (`backend/.env.example` has names only; a scan found none of the 7 wallet keys in any tracked file), production start refuses development secrets, secrets in Secret Manager, deploys upload an explicit file allowlist, a least-privilege service account, and uniform error bodies that never leak stack traces.

## Live (see `docs/DEPLOYMENTS.md`)

ENSv2 names and records, ERC-8004 registration, ENSv2 delegated permission, Bloxchain governed account with all three demonstrations, public backend on Cloud Run, Gemini narration, Sign-In with Ethereum, MCP endpoint discoverable from ENS, and a live chain self-check (`GET /api/chain/verification`).

## Not built (future work)

- Persistent database (MongoDB adapter behind `World`).
- Participant write actions from the UI (recording milk, accepting batches, shipments); the simulation performs them.
- Google ADK agent framework: Gemini is called directly on Vertex AI.
- Per-agent ENS resolvers, so a delegated record grant covers one name only.
