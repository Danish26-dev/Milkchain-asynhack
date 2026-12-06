# Milk Chain: Backend, Agents and On-Chain

**Know Your Milk. Trace Every Link.** This folder is the infrastructure behind Milk Chain: the Bengaluru supply-chain simulation, the package identity engine, duplicate-QR detection, consumer complaints, the Master Investigation Agent, and the real integrations with **Bloxchain**, **ENSv2**, **ERC-8004**, **MCP** and **Google Cloud (Gemini)**.

Everything on-chain is real and live on **Ethereum Sepolia**. All supply-chain data and laboratory results are a **labelled simulation**: there is no KMF, Nandini or FSSAI data or partnership.

| | |
| --- | --- |
| Live API | https://milkchain-api-742778314054.asia-south1.run.app/api |
| **On-chain self-check** (the API re-reads Sepolia and checks itself) | https://milkchain-api-742778314054.asia-south1.run.app/api/chain/verification |
| MCP endpoint (read-only agent tools) | https://milkchain-api-742778314054.asia-south1.run.app/api/mcp |
| Every address and transaction | [../docs/DEPLOYMENTS.md](../docs/DEPLOYMENTS.md) |
| Developer feedback | [../FEEDBACK.md](../FEEDBACK.md) |

---

## 1. What it does

1. **Simulates** a Bengaluru dairy chain: 6 farmers, 2 collection centres, 1 processor, 3 distributors, 12 retailers. Deterministic: every reset reproduces the same world.
2. **Gives every retail pack its own identity**: `MC-PKG-NNNNNN` plus an HMAC token in the QR, grouped into cartons, committed per lot as a Merkle root on-chain.
3. **Detects copied QR codes**: one physical pack cannot be verified by different phones in different parts of the city. Reopening a page, or a family scanning at home, does not count.
4. **Collects consumer complaints** and links them to the pack, lot and retailer.
5. **Master Investigation Agent** correlates duplicate scans, complaints, shipments and locations into an evidence-cited lead (`MC-CASE-2026-001`: suspect distributor `DIST-014`, high risk). **Gemini** rewrites it for officers, but a citation guard rejects any text that cites a record that does not exist or uses verdict words. It proposes; it never enforces.
6. **Bloxchain** governs what each agent may do on-chain. **ENS** gives each agent a discoverable identity.

## 2. Bloxchain: governed agents (Sepolia)

Governed account **`0x281F96AF02a2dA86B2505D53441694bf3DEDe306`**: an official BasicAccount minted with the official BasicFactory read from the published catalog. Built with **`@bloxchain/sdk` 2.0.2** and **`@bloxchain/contracts` 2.0.0** (current npm latest).

| Principal | Bloxchain role | May do |
| --- | --- | --- |
| Food-safety officer (human) `0xF668…1Ef9` | **Owner** | Sign approvals |
| Broadcaster service `0x2e15…f1cf` | **Broadcaster** | Submit and pay gas; cannot approve |
| Recovery `0xaACb…C2E0` | **Recovery** | Recovery only |
| `processor.milkchain.eth` | `PROCESSOR_AGENT_ROLE` | Register lots, commit lab-evidence hashes |
| `distributor.milkchain.eth` | `DISTRIBUTOR_AGENT_ROLE` | **No** permission on lab evidence |
| `investigator.milkchain.eth` | `INVESTIGATOR_AGENT_ROLE` | Request an investigation action; cannot approve it |

The account calls one contract, [`MilkChainRegistry`](../contracts/MilkChainRegistry.sol) `0x9bfba648cda3f51d48070b81e34b8976a7d7ef31`, which only the governed account can write, and only once per item. It stores Merkle roots and hashes, never personal or complaint data.

### The demonstrations (real transactions)

| What happens | Result | Transaction |
| --- | --- | --- |
| Processor agent registers production lot `MC-BLR-2026-001` with its real Merkle root | **Allowed** | [0xfcc59cf7…](https://sepolia.etherscan.io/tx/0xfcc59cf7479be589d92b8606cc45b2e480017e7c00c7bfcb8e598085b063e54f) |
| Processor agent commits the lab-evidence hash | **Allowed** | [0x75b94ad5…](https://sepolia.etherscan.io/tx/0x75b94ad5fbeefee1d8568010493071a32f66731fbdc0fbff127692d051818ff1) |
| Distributor agent tries to modify the lab evidence | **Rejected on-chain by the governed account** (`SignerNotAuthorized`) | [0x3200bec3…](https://sepolia.etherscan.io/tx/0x3200bec39f3919a12b59f038565f662177e49651f0f6ec21777dd64a17011934) |
| Investigator agent requests an investigation action | **Held for review** (`PENDING`) | [0x53af65f4…](https://sepolia.etherscan.io/tx/0x53af65f473d70c37cdf7e44cfdbecbb779b9bef5a74a438abde9da93f135571c) |
| Investigator agent tries to approve its own request | **Rejected on-chain** (`SignerNotAuthorized`) | [0x0c2b5c94…](https://sepolia.etherscan.io/tx/0x0c2b5c944a79422ab943a2d87736e42187aa4f252d3d7eaf2954685c67ba73ba) |
| Officer signs the approval; broadcaster executes | **Executed** | [0xfb461aa8…](https://sepolia.etherscan.io/tx/0xfb461aa870cd6d1516f6173f6844e3b467c1a0822640cb02d5d640e70fef7cb2) |

That is **multi-actor authority** (no single key acts alone) and **review-before-settle** (routine operations run under pre-approved rules; the sensitive one waited for a human). Details: [../docs/BLOXCHAIN_INTEGRATION.md](../docs/BLOXCHAIN_INTEGRATION.md).

**Builder feedback:** the Bloxchain Builder Feedback form was submitted on 5 December 2026. The full notes are in [../FEEDBACK.md](../FEEDBACK.md).

## 3. ENS: agent identity and discovery (ENSv2, Sepolia)

```
milkchain.eth
├─ processor.milkchain.eth      addr + agent-context + agent-endpoint[mcp]
├─ distributor.milkchain.eth    addr + agent-context + agent-endpoint[mcp]
├─ retailer.milkchain.eth       addr + agent-context + agent-endpoint[mcp]
└─ investigator.milkchain.eth   addr + agent-context + agent-endpoint[mcp] + ENSIP-25 link to ERC-8004 agent #11836
```

- Registered through the **ENSv2** registrar with its own Permissioned Resolver and subname registry.
- **ENSIP-26** `agent-context` and `agent-endpoint[mcp]`; **ENSIP-25** link to the investigator's **ERC-8004** registration (#11836), verified both ways.
- **ENSv2 delegated permission:** the investigator's key may update only its own `agent-context`. Two other write attempts were refused on-chain.
- **ENSIP-28** owned accounts with signed consent and **ENSIP-31** payment preferences (USDC, then ETH) on every name.
- **Adding an agent is an ENS operation only.** `npm run ens:spawn` created `lab.milkchain.eth` with a new key, its own signed consent and its records in two transactions. The deployed API listed it within a minute, with no redeploy. It gets no Bloxchain role, so it has identity but no authority.
- **No agent is configured in code.** The API lists the fleet from the subname registry's events, takes each role and capability list from `agent-context`, and trusts an address only if its ENSIP-28 consent signature verifies. `/chain/verification` checks that each Bloxchain agent role is held by the address the ENS name resolves to.
- **Discovery from a name alone:** `npm run ens:discover -- investigator.milkchain.eth` reads the MCP URL from ENS, connects, and queries the case.

Details: [../docs/ENS_INTEGRATION.md](../docs/ENS_INTEGRATION.md).

## 4. Architecture

```mermaid
flowchart LR
  FE[Frontend PWA] -->|REST| API[Express API on Cloud Run]
  API --> SIM[Simulation + package identity]
  SIM --> DET[Duplicate detection]
  DET --> INV[Master Investigation Agent]
  INV -->|reword only, citation guard| GEM[Gemini 3.5 Flash on Vertex AI]
  API --> MCP[MCP server]
  API --> AUTH[Sign-In with Ethereum]
  API --> VER[Chain verifier]
  VER -->|re-reads every 5 min| SEP[(Ethereum Sepolia)]
  API -->|live resolution| ENS[ENSv2 names]
  SEP --- BLX[Bloxchain governed account → MilkChainRegistry]
```

| Folder | What it is |
| --- | --- |
| `src/simulation/` | Deterministic Bengaluru scenario |
| `src/package-identity/` | Ids, QR tokens, Merkle trees, scans, QR images, revocation |
| `src/detection/` | Duplicate-identity rules |
| `src/investigation/` | Evidence engine, citation guard, Gemini narrator |
| `src/api/`, `src/mcp/`, `src/auth/` | REST API, MCP tools, wallet sign-in |
| `src/integrations/` | The scripts that sent every on-chain transaction, plus live ENS and chain reads |
| `../contracts/` | `MilkChainRegistry.sol` and its compiled ABI |

Full design and decisions: [../docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) · Data model: [../docs/DATA_MODEL.md](../docs/DATA_MODEL.md) · API: [../docs/API.md](../docs/API.md).

## 5. Setup

Requires Node.js 22+ (tested on 24).

```bash
cd backend
npm install
npm start                      # API on http://localhost:8787/api (development defaults, no keys needed)
npm test                       # 120 tests (unit, API contract, MCP, wallet sign-in, chain self-check, EVM contract tests)
npm run typecheck
```

Check the live deployment yourself (no keys needed):

```bash
node scripts/verify-live.mjs https://milkchain-api-742778314054.asia-south1.run.app/api   # 12 PASS/FAIL checks against Sepolia
node scripts/smoke-live.mjs  https://milkchain-api-742778314054.asia-south1.run.app/api   # agents, governance, Gemini, MCP, sign-in
npm run ens:fleet                                   # discover the agents from the milkchain.eth subtree (5 today)
npm run ens:check                                   # resolve every agent name on Sepolia
npm run ens:discover -- investigator.milkchain.eth  # ENS name -> MCP endpoint -> live query
```

Re-running the on-chain scripts (`npm run blox:demos`, `ens:*`) needs funded Sepolia keys in a local `backend/.env` (names in `.env.example`); completed steps are detected and not resent. **No private key is in this repository or on the server.**

## 6. Honest limits

- Supply-chain data and lab results are simulated. Detection finds a pattern consistent with copying; the suspect is a lead for inspection, not a finding.
- State is in memory (deterministic, resettable); the deployed service runs one instance.
- One governed account (no account fleet). Participant write actions from the UI are not built; the simulation performs them.
- 5 failed transactions (gas limits set too low) are kept and labelled in `../docs/DEPLOYMENTS.md`.
- Consumer complaints are anonymous. A complaint about a flagged package is linked to the case and counts towards its risk level, so repeated complaints can raise a lead's priority. They never change the duplicate-scan evidence, and an officer still decides.
- Anyone holding a pack's printed QR can submit scans for it from many sessions. That is inherent to printed codes; such scans are rate limited and still need the real token.
- `MilkChainRegistry` treats a zero root as "not set", so a zero value could later be overwritten. Only the Bloxchain-governed account can write, and it never writes zero.
- ENS discovery scans registry events over RPC in chunks. That suits a fleet of a few names; a large fleet would use an indexer.
- `lab.milkchain.eth` is identity-only and not wired into the simulation. ENSIP-31 payment preferences are published and served, but no agent charges for work.
