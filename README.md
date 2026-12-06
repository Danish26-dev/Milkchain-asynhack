<p align="center">
  <img src="public/brand/milkchain-logo-128.png" alt="Milk Chain logo" width="128" height="128" />
</p>

<h1 align="center">Milk Chain</h1>

<p align="center"><strong>Know Your Milk. Trace Every Link.</strong></p>

<p align="center">
Milk Chain is a consumer-verified dairy authenticity and investigation network that connects package-level identity, supply-chain traceability, quantity reconciliation and evidence-backed AI investigation.
</p>

| | |
| --- | --- |
| **Live app** | https://milkchain-frontend-742778314054.asia-south1.run.app |
| **Judge walkthrough** | https://milkchain-frontend-742778314054.asia-south1.run.app/demo/judge |
| **Backend API** | https://milkchain-api-742778314054.asia-south1.run.app/api ([backend README](./backend/README.md), [API reference](./docs/API.md)) |
| **On-chain self-check** | https://milkchain-api-742778314054.asia-south1.run.app/api/chain/verification (12 checks against Sepolia) |
| **MCP server** | https://milkchain-api-742778314054.asia-south1.run.app/api/mcp |
| **GitHub** | https://github.com/Danish26-dev/Milkchain-asynhack |
| **Network** | Ethereum Sepolia (chain id 11155111) |
| **Builder feedback** | [`FEEDBACK.md`](./FEEDBACK.md) |
| **All addresses and transactions** | [`docs/DEPLOYMENTS.md`](./docs/DEPLOYMENTS.md) |

---

## The problem

Milk Chain started after the team watched a Food Pharmer podcast episode with IAS officer Tukaram Mundhe. In the episode he discusses milk as one of India's top three adulteration concerns and describes how synthetic milk is made and sold. Press coverage of the episode: [NDTV Food](https://food.ndtv.com/news/even-shampoo-is-used-tukaram-mundhes-shocking-revelation-on-milk-adulteration-11860605), [The Economic Times](https://economictimes.indiatimes.com/news/new-updates/tukaram-mundhe-reveals-how-caustic-soda-shampoo-are-used-to-make-synthetic-milk-and-how-the-racket-works/articleshow/132855117.cms).

A case from Bengaluru shows what this looks like in a real supply chain. In November 2025, Bengaluru's Central Crime Branch broke up an interstate racket selling counterfeit Nandini-branded ghee. Police seized 8,136 litres of ghee worth about ₹56.95 lakh, part of seized assets valued at about ₹1.26 crore. According to the reports, the product was made in Tamil Nadu and moved into Bengaluru through a distribution network, where it reached shops under a trusted brand's packaging. Sources: [NDTV](https://www.ndtv.com/india-news/fake-nandini-ghee-racket-busted-in-bengaluru-probe-on-for-animal-fat-use-9647867), [The Hindu](https://www.thehindu.com/news/national/karnataka/ccb-unearths-interstate-racket-selling-adulterated-nandini-ghee-8136-litres-seized/article70283406.ece), [Moneycontrol](https://www.moneycontrol.com/city/fake-nandini-ghee-floods-bengaluru-markets-police-bust-tamil-nadu-based-racket-article-13679944.html).

Adulteration and counterfeiting can enter at many points: at collection, in processing, in transport or in storage. Most participants in dairy distribution and retail are honest businesses. The case shows something narrower: when a fake product travels inside packaging that looks genuine, neither the shopper nor the inspector has a reliable way to tell, or to find out where it entered.

The problems we set out to address:

1. **Packaging can be copied.** A printed QR code or batch number can be reproduced on fake stock, and the copy looks identical.
2. **Consumers cannot check anything independently.** A label carries claims, not proof.
3. **Signals are scattered.** Complaints, odd scan patterns and shipment records sit in different places and are never linked to one batch or one route.
4. **Quantities are not reconciled.** If more packs of a lot reach the market than the processor produced, nothing makes that visible.
5. **Investigators lack custody evidence.** Without a recorded chain of custody, an officer cannot narrow down where a suspicious product entered.
6. **Automation needs limits.** If software agents act on these records, their authority must be bounded and sensitive actions must need a human.

> **How might we make every dairy package independently verifiable while giving food-safety authorities the evidence needed to investigate suspicious supply-chain activity?**

---

## The solution

Milk Chain treats authenticity as two linked questions.

### Quantity integrity: does the milk add up?

Every custody point should balance:

```
Opening stock + Receipts = Accounted output + Closing stock + Documented loss
```

A gap between the two sides is a **signal to look closer, not proof of wrongdoing**. Spillage, returns and recording errors all create gaps.

*Current implementation:* the prototype applies this principle at the production lot. Each lot record carries its expected package count, the identities actually issued and the number shipped (`reconciliation` in the lot API). When the investigation agent flags a distributor, it recommends requesting that distributor's stock and dispatch records and reconciling them against the recorded shipments. A full per-node mass-balance ledger is future work.

### Identity integrity: is this the pack it claims to be?

Each physical pack is linked to its recorded history:

```
Farmer → Collection Centre → Chilling & Transport → Processor → Production Batch
       → Individual Package → Carton → Shipment → Distributor → Retailer → Consumer
```

### What the product does

- **Package identities:** every pack has a unique ID (`MC-PKG-…`) and a secret-derived QR token.
- **On-chain commitment:** each lot's package set is committed as a Merkle root on Ethereum Sepolia.
- **Wallet-free consumer verification:** a shopper scans the QR in a PWA and sees the pack's journey, the proof and the on-chain check.
- **Duplicate detection:** one identity verified by separate devices in separate places is flagged as a possible copied QR.
- **Consumer complaints:** linked to the package, its lot and its route.
- **Master Investigation Agent:** correlates scans, complaints and shipments into an evidence-cited investigation lead.
- **Authority dashboard:** network map, batches, lots, packages, investigations, ENS agents, governance and activity.
- **ENS agent identities:** every agent has a verifiable name under `milkchain.eth`.
- **Bloxchain governed account:** agents can only request; the contract enforces who may do what, and sensitive actions need an officer's approval.

---

## How it works

### Step 1: Batch creation

Farmers deliver milk to collection centres. Each milk batch is recorded with laboratory evidence, and a batch that fails testing is rejected. Accepted batches go to the processor and become a **production lot** (for example `MC-BLR-2026-001`). In this prototype the participants, batches and lab results come from a deterministic Bengaluru simulation.

### Step 2: Package identities

The processor issues one identity per pack. The QR token is `HMAC-SHA256(secret, "mc-pkg-token:v1:" + packageId)`, truncated to 22 characters ([`tokens.ts`](./backend/src/package-identity/tokens.ts)). The token is **derived, not stored**: the backend recomputes it on every scan, so there is no table of tokens to leak. The QR encodes a verification link of the form `/verify/MC-PKG-000123?t=<token>`.

### Step 3: Merkle commitment on Sepolia

All package identities in a lot become leaves of a Merkle tree. The processor agent requests `registerLot` on `MilkChainRegistry` through the Bloxchain governed account, which writes the root on-chain. When a shopper opens a pack, the browser recomputes the root from the package's leaf and proof with viem ([`src/lib/merkle.ts`](./src/lib/merkle.ts)) and compares it with `batchRoot()` read directly from the registry on Sepolia. The backend's word is not trusted for this check.

### Step 4: Supply chain

Cartons move from processor to distributors to retailers through recorded shipments. **These movements are simulated.** Participant write actions (record milk, accept a batch, create a shipment) are not built as live screens; the simulation produces them. The live on-chain writes are lot registration, lab-evidence hashes and investigation proposals.

### Step 5: Consumer verification

The consumer needs no wallet and no account.

1. Scan the pack's QR with the in-app scanner (`/consumer/scan`) or the phone camera.
2. The verify page (`/verify/:packageId`) loads the package's verification from the backend.
3. It shows identity status: genuine, suspicious, unknown or revoked.
4. It shows the recorded journey, from farm to retailer.
5. It shows the lot's simulated test evidence.
6. It checks the Merkle proof on the device.
7. It reads the lot root from Sepolia and confirms that it matches.
8. It records the scan with the QR's token and an anonymous session ID. Location is attached only if the shopper taps **Add my location**.

A verified QR and Merkle proof show that **the identity is genuine and was committed by the processor**. They are not a purity test. They say nothing about the chemistry of the milk inside.

### Step 6: Duplicate detection

Rules in [`backend/src/detection/duplicates.ts`](./backend/src/detection/duplicates.ts):

- **The same device counts once.** Repeat visits from one session are one verification, however often the page is reopened.
- **Separate devices more than 5 km apart** verifying one identity are flagged. Extra signals: a device more than 10 km from the recorded retailer, four or more devices on one pack, or two verifications too far apart for the elapsed time (faster than 100 km/h).
- **Untokened scans are recorded but not counted.** Typing an ID, or a link without the token, cannot raise or clear an alert. A wrong token marks the scan as invalid.
- **Sessions are stored as keyed hashes** (`HMAC` with `mc-session:v1:`), so raw device IDs are never kept.

A duplicate signal means *this QR may have been copied*. It does not mean the shopper's pack is fake, and it does not identify who copied it.

### Step 7: Master Investigation Agent

The agent ([`analyzer.ts`](./backend/src/investigation/analyzer.ts)) correlates suspicious identities, complaints, lots and shipment routes. It names the custody point the evidence points to, assigns a risk level, cites every supporting record ID and recommends physical checks, such as requesting a distributor's stock records or holding affected identities. Its output is an **investigation lead** for a food-safety officer. It never declares a business guilty and it does not file anything with any authority.

### Step 8: Officer review

The officer reviews the dossier in the authority dashboard (`/app/investigations/:caseId`). Reading is open to anyone, with an optional Sepolia wallet. Privileged actions, such as approving an investigation proposal, happen only through the Bloxchain governed account: the officer signs the approval in their own wallet and a separate broadcaster submits it. The frontend has no approve button and holds no keys.

---

## Partner integrations

### ENS (ENSv2 on Sepolia)

`milkchain.eth` is registered on ENSv2 ([tx](https://sepolia.etherscan.io/tx/0x5f79f9e38cd764eb89ddfae274d9013e4957f90dea2efa4a3690f81966be436d)) with five agents: `processor`, `distributor`, `retailer`, `investigator` and `lab.milkchain.eth`.

**Discovery flow**

1. The backend reads `LabelRegistered` events from the `milkchain.eth` subname registry ([`0x4879DCcc…94e87`](https://sepolia.etherscan.io/address/0x4879DCccE05c6c09e07133F34044b2F066594e87)). No agent list is hard-coded.
2. Each name is resolved through the ENSv2 Universal Resolver ([`0x24e1d8e0…4f42d72`](https://sepolia.etherscan.io/address/0x24e1d8e068620b647ca097f961a61055f4f42d72)) for `addr` and its text records.
3. ENSIP-26 records describe the agent: `agent-context` (markdown), `agent-endpoint[mcp]` (the public MCP server) and `agent-endpoint[web]` (this app).
4. ENSIP-28: each name lists its agent account with an EIP-712 consent signature from that account. The backend verifies the signature on every read and trusts the address only if it signed.
5. ENSIP-31: `payment-preference` lists USDC on Sepolia (`0x1c7d4b196cb0c7b01d743fbc6116a902379c7238`), then Sepolia ETH, as ERC-7930 entries.
6. `investigator.milkchain.eth` is ERC-8004 agent **#11836** in the Identity Registry [`0x8004A818…94BD9e`](https://sepolia.etherscan.io/address/0x8004A818BFB912233c491871b3d84c89A494BD9e) ([registration tx](https://sepolia.etherscan.io/tx/0x37d620e4e0a0940170db48fc0adbbec7efd9f29272b3640fc1ee587f52ffc90e)). The link is two-way through the ENSIP-25 record `agent-registration[0x0001000003aa36a7148004a818bfb912233c491871b3d84c89a494bd9e][11836] = "1"` ([tx](https://sepolia.etherscan.io/tx/0x58b0d21d8e2aabd6c5701f61c86abed7204de83e2edadef0ce7b81cab9aec6a7)).
7. The browser's **ENS Agent Directory** (`/app/agents`) resolves every name itself. A record is shown as resolved only when the chain returns it; a missing record is labelled missing, and an RPC failure is shown as a failure.

`lab.milkchain.eth` was added later with one ENS operation (`npm run ens:spawn`) and no backend change. The Permissioned Resolver also enforces per-record delegation. The investigator key is delegated `setText` for `agent-context` only ([tx](https://sepolia.etherscan.io/tx/0x89bdae1da6eee7dba1c4aab6504699d28852b744f1ae90d5426ef917c0ffd457)). Updating its own `agent-context` is allowed ([tx](https://sepolia.etherscan.io/tx/0x94e15c2d4acf20866186145aaa35e1840494808609345b53652f95694409ebd5)). Writing `description` ([tx](https://sepolia.etherscan.io/tx/0xefd14f500205d87b4b4e8c17679405ce6bfb8e3a766d6f8b4a852517f048a114)), or the distributor writing `agent-context` ([tx](https://sepolia.etherscan.io/tx/0x8424dd318883183b383db9e3df0416587f6024007768bc5b414cfd7783234443)), reverts with `EACUnauthorizedAccountRoles`.

**Why it matters:** an officer, another system or an MCP client can find Milk Chain's agents, check which address speaks for each one and reach its endpoint, all from public chain data. Joining the fleet gives identity and discovery, not authority: `lab.milkchain.eth` holds no Bloxchain role, so the governed account refuses anything it asks.

Details: [`docs/ENS_INTEGRATION.md`](./docs/ENS_INTEGRATION.md).

### Bloxchain (ParticleCS)

| | |
| --- | --- |
| Packages | `@bloxchain/sdk` 2.0.2 and `@bloxchain/contracts` 2.0.0; the official factory address is read from the package |
| Governed account | BasicAccount [`0x281F96AF02a2dA86B2505D53441694bf3DEDe306`](https://sepolia.etherscan.io/address/0x281F96AF02a2dA86B2505D53441694bf3DEDe306), minted through the official BasicFactory [`0xd0b7fb73…c48da8`](https://sepolia.etherscan.io/address/0xd0b7fb73518a6f02a06213c909ecb9f410c48da8) ([tx](https://sepolia.etherscan.io/tx/0xceb6287f91ecfbbfd77d8ec2189cb23c7da25e526cc4af5df0eaceef299bf205)) |
| Owner | Food-safety officer [`0xF6685311…1Ef9`](https://sepolia.etherscan.io/address/0xF6685311B02a995eBC561be3B38c2E3e9B8C1Ef9) |
| Broadcaster | [`0x2e150F32…80f1cf`](https://sepolia.etherscan.io/address/0x2e150F32ba7bDb534F2033f0554cd5fA9780f1cf), submits approved meta-transactions |
| Recovery | [`0xaACb6956…C2E0`](https://sepolia.etherscan.io/address/0xaACb6956b25e3d9387aB60e6293C929E47E5C2E0) |
| Agent roles | Processor, distributor and investigator agents hold **request-only** custom roles |
| Target contract | `MilkChainRegistry` [`0x9bfba648…d7ef31`](https://sepolia.etherscan.io/address/0x9bfba648cda3f51d48070b81e34b8976a7d7ef31), callable only by the governed account. It stores lot Merkle roots, lab-evidence hashes and investigation proposals |

**Three outcomes, all on Sepolia** (receipts are re-read from the chain on `/app/governance`):

| Outcome | Operation | Transaction |
| --- | --- | --- |
| **Allowed** | Processor agent registers lot `MC-BLR-2026-001` | [0xfcc59cf7…e54f](https://sepolia.etherscan.io/tx/0xfcc59cf7479be589d92b8606cc45b2e480017e7c00c7bfcb8e598085b063e54f) |
| **Allowed** | Processor agent commits lab-evidence hash for `MB-BLR-2026-001` | [0x75b94ad5…8ff1](https://sepolia.etherscan.io/tx/0x75b94ad5fbeefee1d8568010493071a32f66731fbdc0fbff127692d051818ff1) |
| **Rejected** | Distributor agent tries to modify lab evidence (`SignerNotAuthorized`) | [0x3200bec3…1934](https://sepolia.etherscan.io/tx/0x3200bec39f3919a12b59f038565f662177e49651f0f6ec21777dd64a17011934) |
| Requested | Investigator agent requests an action for `MC-CASE-2026-001`; record #15 held as pending | [0x53af65f4…571c](https://sepolia.etherscan.io/tx/0x53af65f473d70c37cdf7e44cfdbecbb779b9bef5a74a438abde9da93f135571c) |
| **Rejected** | Investigator agent tries to approve its own request (`SignerNotAuthorized`) | [0x0c2b5c94…73ba](https://sepolia.etherscan.io/tx/0x0c2b5c944a79422ab943a2d87736e42187aa4f252d3d7eaf2954685c67ba73ba) |
| **Officer approval** | Officer signs approval; broadcaster executes `PROP-ONCHAIN-15` | [0xfb461aa8…7cb2](https://sepolia.etherscan.io/tx/0xfb461aa870cd6d1516f6173f6844e3b467c1a0822640cb02d5d640e70fef7cb2) |

**On-chain revert versus frontend rejection.** The rejected rows are real transactions that were mined and reverted by the governed account. That revert is the account enforcing its policy, and anyone can confirm it on Etherscan. It is different from a UI that hides a button: Milk Chain's frontend has no privileged actions at all, so every rule that matters lives in the contract.

Details: [`docs/BLOXCHAIN_INTEGRATION.md`](./docs/BLOXCHAIN_INTEGRATION.md).

> **ENS answers who an agent is. Bloxchain answers what that agent is authorised to do.**

---

## AI and MCP

The investigation itself is **deterministic**: [`analyzer.ts`](./backend/src/investigation/analyzer.ts) builds the case, risk level, reasoning and evidence list from records.

**Gemini 3.5 Flash** (`gemini-3.5-flash` on Vertex AI, authenticated with the Cloud Run service account) only rewrites that deterministic report into clearer prose. The rewrite passes a **citation guard** in [`narrator.ts`](./backend/src/investigation/narrator.ts) before anyone sees it:

- every cited ID must exist in the case's evidence list, so invented IDs are rejected;
- the rewrite must keep the supporting citations, so a version that drops them is rejected;
- verdict words such as "guilty", "proven" or "confirmed counterfeit" are rejected;
- on any rejection, or if Gemini is unavailable, the app shows the deterministic text and says why.

Accepted text is labelled "AI-written from cited records" in the dashboard.

**MCP** ([`backend/src/mcp/server.ts`](./backend/src/mcp/server.ts)) is served at `/api/mcp` and advertised in each agent's `agent-endpoint[mcp]` ENS record. Its tools are all **read-only**: `list_investigations`, `get_investigation`, `verify_package` (does not record a scan) and `resolve_agent`. No MCP tool can write on-chain. Privileged on-chain actions exist only as Bloxchain requests that the governed account checks and the officer approves.

---

## Diagrams

### 1. System architecture

```mermaid
flowchart LR
  subgraph Browser["User devices"]
    PWA["Consumer PWA<br/>scan, verify, report<br/>no wallet"]
    DASH["Authority Dashboard<br/>investigations, ENS, governance"]
    IDB[("IndexedDB<br/>scans, drafts, complaints")]
  end
  subgraph GCP["Google Cloud Run, asia-south1"]
    FE["milkchain-frontend<br/>React build served by nginx"]
    API["milkchain-api<br/>Node and Express<br/>simulation and detection"]
    AGENT["Master Investigation Agent"]
    MCP["MCP server<br/>read-only tools"]
    GEM["Gemini on Vertex AI<br/>citation-guarded"]
  end
  subgraph Sepolia["Ethereum Sepolia"]
    ENS["ENSv2<br/>milkchain.eth agents"]
    ACC["Bloxchain BasicAccount<br/>governed account"]
    REG["MilkChainRegistry<br/>roots, lab hashes, proposals"]
  end
  FE -->|serves| PWA
  FE -->|serves| DASH
  PWA --> IDB
  PWA -->|"verify, POST /scans, complaints"| API
  DASH -->|REST| API
  API --> AGENT
  AGENT --> GEM
  API --> MCP
  ACC -->|only caller| REG
  API -->|reads roles, receipts, roots| Sepolia
  PWA -->|"batchRoot()"| REG
  DASH -->|Universal Resolver| ENS
  DASH -->|re-reads receipts| ACC
```

### 2. Supply chain with quantity and custody evidence

```mermaid
flowchart LR
  F["Farmers"] -->|"litres delivered"| CC["Collection Centre"]
  CC -->|"lab test, accept or reject"| CT["Chilling and Transport"]
  CT --> P["Processor"]
  P -->|"production lot"| PB["Production Batch"]
  PB -->|"identities issued"| PK["Individual Packages"]
  PK --> CA["Cartons"]
  CA -->|"recorded shipment"| D["Distributor"]
  D -->|"recorded shipment"| R["Retailer"]
  R --> C["Consumer scan"]
  PB -. "Merkle root on Sepolia" .-> CHAIN[("MilkChainRegistry")]
  PB -. "expected packages vs issued vs shipped" .-> Q{{"Quantity check"}}
  D -. "stock vs dispatch records" .-> Q
```

### 3. Verification sequence

```mermaid
sequenceDiagram
  autonumber
  actor S as Shopper
  participant V as Verify page
  participant A as Backend API
  participant R as MilkChainRegistry
  S->>V: Scan QR, opens /verify/ID?t=token
  V->>A: GET verification for package ID
  A-->>V: Status, journey, tests, Merkle proof
  V->>V: Recompute root from leaf and proof
  V->>R: batchRoot(lot) on Sepolia
  R-->>V: Committed root
  V->>V: Compare roots
  V->>A: POST /scans with token and session ID
  alt Valid token, new device
    A-->>V: Scan recorded and counted
  else Same device again
    A-->>V: Recorded, counts once for this device
  else No token
    A-->>V: Not recorded, not counted
  else Wrong token
    A-->>V: Identity invalid, not counted
  end
  V-->>S: Identity result, not a purity test
```

### 4. Duplicate detection

```mermaid
flowchart TD
  S["New scan of one package ID"] --> T{"Valid token?"}
  T -- "No" --> N["Recorded, not counted"]
  T -- "Yes" --> D{"Device session seen before?"}
  D -- "Yes" --> O["Same verification, counts once"]
  D -- "No" --> L{"Separate sessions more than 5 km apart?"}
  L -- "No" --> OK["Normal"]
  L -- "Yes" --> X["Extra signals: off route over 10 km,<br/>4 or more devices, over 100 km/h"]
  X --> AL["Suspicious identity alert"]
  AL --> INV["Input to investigation"]
  AL -.-> NOTE["An alert is a signal, not a verdict"]
```

### 5. Investigation agent pipeline

```mermaid
flowchart LR
  IN["Suspicious identities,<br/>complaints, shipments"] --> COR["Correlation by lot,<br/>route and custody point"]
  COR --> DET["Deterministic report<br/>risk, reasoning, cited IDs"]
  DET --> GEM["Gemini rewrite"]
  GEM --> VAL{"Citation guard"}
  VAL -- "Pass" --> DOS["Dossier, AI-written<br/>from cited records"]
  VAL -- "Fail or unavailable" --> FB["Dossier with<br/>deterministic text"]
  DOS --> HR["Food-safety officer review"]
  FB --> HR
  HR -->|"sensitive action"| GOV["Bloxchain request,<br/>officer approval"]
```

### 6. ENS identity and Bloxchain authority

```mermaid
flowchart TD
  AG["Agent, for example investigator.milkchain.eth"] --> ENS["ENS: who is this agent?<br/>addr, ENSIP-26, ENSIP-28, ERC-8004"]
  AG --> REQ["Request to governed account"]
  REQ --> POL{"Bloxchain policy:<br/>is this role authorised?"}
  POL -- "Processor registers lot" --> OK["Allowed, executed on MilkChainRegistry"]
  POL -- "Distributor edits lab evidence" --> REV["Reverted on-chain: SignerNotAuthorized"]
  POL -- "Investigator proposes action" --> PEND["Held as pending"]
  PEND --> SELF["Self-approval: reverted"]
  PEND --> OFF["Officer signs approval"]
  OFF --> BC["Broadcaster executes"]
  BC --> DONE["Proposal recorded on MilkChainRegistry"]
```

### 7. Storage

```mermaid
flowchart LR
  subgraph Chain["Ethereum Sepolia, durable and public"]
    REG["MilkChainRegistry<br/>lot roots, lab hashes, proposals"]
    ENS["ENSv2 names and records"]
    ERC["ERC-8004 Identity Registry"]
  end
  subgraph Server["Backend process"]
    MEM["In-memory simulation and scan state<br/>rebuilt on restart"]
  end
  subgraph Device["Shopper's browser"]
    IDB["IndexedDB<br/>scan history, complaint drafts"]
    LS["localStorage<br/>anonymous scan session, tour state"]
  end
  MEM -->|reads| Chain
  IDB -->|syncs complaints| MEM
```

Milk Chain uses **no conventional external database such as PostgreSQL, MongoDB or Firebase**. This is a deliberate prototype choice: the durable facts that need public trust live on Sepolia, the simulated supply chain is regenerated deterministically, and shopper data stays on the shopper's device. The backend runs as a single Cloud Run instance so its in-memory state is consistent. PostgreSQL or Firestore are the natural options for a production version that keeps scans and complaints across restarts.

---

## Technology stack

| Area | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript 5.9, Vite 7, React Router, TanStack Query, Zod, Framer Motion, Recharts, Sonner |
| PWA and device | vite-plugin-pwa (Workbox, auto-update), idb (IndexedDB), qr-scanner, qrcode |
| 3D and maps | Three.js, React Three Fiber, Leaflet, React Leaflet |
| Web3 | viem, wagmi, RainbowKit, ENSv2 Universal Resolver |
| Backend | Node.js 20+, Express 5, Helmet, Multer, Zod, viem, qrcode, tsx |
| Partner SDKs | `@bloxchain/sdk` 2.0.2, `@bloxchain/contracts` 2.0.0 |
| AI and agents | Google Gen AI SDK (Gemini 3.5 Flash on Vertex AI), Model Context Protocol TypeScript SDK |
| Contracts tooling | solc, EthereumJS (backend dev dependencies) |
| Testing and quality | Vitest, ESLint, TypeScript strict type checks |
| Hosting | Google Cloud Run (`asia-south1`), Cloud Build, Artifact Registry, Secret Manager, nginx |

---

## Screenshots

All screenshots are taken from the live deployment.

**Landing page** (`/`)

![Milk Chain landing page](docs/screenshots/01-landing-page.png)

**Consumer verification, genuine package** (`/verify/MC-PKG-000010`, verification checks): Merkle proof valid and on-chain lot root matching Sepolia.

![Consumer verification of a genuine package](docs/screenshots/02-consumer-verification.png)

**Suspicious package** (`/verify/MC-PKG-000003`): one identity verified by separate devices in separate places.

![Suspicious package verification](docs/screenshots/03-suspicious-package.png)

**Investigation dossier** (`/app/investigations/MC-CASE-2026-001`): evidence-cited lead for officer review.

![Investigation dossier](docs/screenshots/04-investigation-dossier.png)

**ENS Agent Directory** (`/app/agents`): agents resolved live from ENSv2, with the investigator's records open.

![ENS agent directory](docs/screenshots/05-ens-agents.png)

**Governance** (`/app/governance`): allowed, rejected and officer-approved operations, with receipts re-read from Sepolia.

![Governance evidence](docs/screenshots/06-governance.png)

---

## Experience Milk Chain: From Package Scan to Investigation

All routes are on the [live app](https://milkchain-frontend-742778314054.asia-south1.run.app).

1. **Open the landing page** at `/` for the problem, the solution and the partner evidence.
2. **Take the guided tour** at `/demo/judge`, where MOO the cow walks through seven stages. The tour switches only that browser tab to the labelled demo dataset; **Leave demo** in the banner returns to live data.
3. **Open the consumer app** at `/consumer/home`. No wallet or account is needed.
4. **Scan a pack** at `/consumer/scan` with the camera, or type a package ID.
5. **Verify a genuine pack** at `/verify/MC-PKG-000002`. Its lot `MC-BLR-2026-001` is committed on-chain.
6. **Open the verification checks** on that page to see the Merkle proof checked on your device and the lot root read from Sepolia.
7. **Compare a genuine pack from an uncommitted lot** at `/verify/MC-PKG-000250`. Its lot `MC-BLR-2026-002` has no on-chain root yet, and the page says so.
8. **See a copied identity** at `/verify/MC-PKG-000003`, flagged because separate devices verified it far apart.
9. **Try an unknown ID** at `/verify/MC-PKG-999999`. The page reports that no such identity exists.
10. **Report a problem** at `/consumer/complaints/new/MC-PKG-000003`. On the live site this files a real complaint with the backend.
11. **Check your history** at `/consumer/history`, stored only on your device.
12. **Switch to the authority view** at `/app/overview`, then `/app/dashboard` for alerts and figures.
13. **Explore the network map** at `/app/network`: farms, collection centres, the processor, distributors and retailers.
14. **Follow production** at `/app/batches` and `/app/lots`, including the rejected milk batch and the lot reconciliation counts.
15. **Inspect package identities** at `/app/packages`, shown as 3D milk pouches with their QR on the back.
16. **Read the investigation** at `/app/investigations/MC-CASE-2026-001`: risk, suspected custody point, cited evidence and recommendations.
17. **Check identity and authority** at `/app/agents` and `/app/agent-network` for ENS, then `/app/governance` and `/app/activity` for the Bloxchain outcomes.

> **Simulation disclosure:** the Bengaluru participants, milk batches, laboratory results, shipments and the earlier scans and complaints are generated by a deterministic simulation. They have no relation to KMF, Nandini, FSSAI or any real business. Opening a verify link without a QR token does not record a counted scan, so browsing these routes does not change detection results.

---

## Installation

**Prerequisites**

- Node.js 24 with npm 11 for the frontend (the lockfile needs npm 11; the Dockerfile uses `node:24-alpine`). The backend needs Node.js 20 or later.
- Git.
- Optional: a Sepolia RPC URL and a WalletConnect project ID. Public defaults are used without them.

**Clone and install**

```bash
git clone https://github.com/Danish26-dev/Milkchain-asynhack.git
cd Milkchain-asynhack
npm install
cd backend && npm install && cd ..
```

**Environment**

```bash
cp .env.example .env.local            # frontend; without it the app runs in demo mode
cp backend/.env.example backend/.env  # backend
```

Every `VITE_*` value is compiled into the browser bundle and is **public**. Never put a key or secret in one. Backend secrets (`QR_TOKEN_SECRET`, `ADMIN_API_KEY`, `OFFICER_API_KEY`, `PROCESSOR_API_KEY`) belong in `backend/.env` locally and in Secret Manager in production. Without Gemini credentials the backend serves the deterministic investigation text.

| Variable | Live value |
| --- | --- |
| `VITE_APP_MODE` | `live` (`demo` uses labelled in-browser fixtures and sends nothing) |
| `VITE_API_BASE_URL` | `https://milkchain-api-742778314054.asia-south1.run.app/api` (or `http://localhost:8787/api`) |
| `VITE_PUBLIC_APP_URL` | `https://milkchain-frontend-742778314054.asia-south1.run.app` (origin printed in QR codes) |
| `VITE_CHAIN_ID` | `11155111` |
| `VITE_BATCH_REGISTRY_ADDRESS` | `0x9bfba648cda3f51d48070b81e34b8976a7d7ef31` |
| `VITE_GOVERNED_ACCOUNT_ADDRESS` | `0x281F96AF02a2dA86B2505D53441694bf3DEDe306` |
| `VITE_ENS_PARENT_NAME` | `milkchain.eth` |
| `VITE_ENS_UNIVERSAL_RESOLVER` | `0x24e1d8e068620b647ca097f961a61055f4f42d72` |
| `VITE_RPC_URL` | `https://ethereum-sepolia-rpc.publicnode.com` (public, no key). The app falls back to Tenderly's public gateway, then viem's default endpoint |
| `VITE_WALLETCONNECT_PROJECT_ID` | Optional, for wallet connection |
| `VITE_MAP_TILE_URL`, `VITE_MAP_TILE_ATTRIBUTION` | Optional map tile override |

In live mode a failing backend shows an explicit error. The app never falls back to demo data on its own.

**Run**

```bash
npm run dev                 # frontend at http://localhost:5173
cd backend && npm run dev   # backend at http://localhost:8787/api (npm start runs without watch)
```

| Mode | How |
| --- | --- |
| Demo | `VITE_APP_MODE=demo` (default in `.env.example`): labelled fixtures in the browser, no backend needed |
| Live | `VITE_APP_MODE=live` with `VITE_API_BASE_URL` pointing at a local or deployed backend |
| Phone | `npm run dev:phone` serves on your Wi-Fi over HTTPS with a self-signed certificate, so a phone can open the pack QR and use the camera. `npm run preview:phone` does the same for a production build |

**Build and test**

```bash
npm run build       # tsc -b && vite build, including the service worker
npm run preview     # serve the production build locally
npm run typecheck
npm run lint
npm test            # Vitest (frontend)
cd backend && npm run typecheck && npm test   # Vitest (backend)
```

Backend operational scripts (`ens:*`, `blox:*`, `diagnose:tx`, `fund:wallets`) are documented in [`backend/README.md`](./backend/README.md).

---

## Cloud Run deployment

**Frontend.** The [`Dockerfile`](./Dockerfile) is a multi-stage build: Node 24 builds the app with the live `VITE_*` values as build arguments, and `nginx:1.27-alpine` serves it on Cloud Run's `PORT` (8080). [`deploy/nginx/`](./deploy/nginx/) configures SPA fallback for deep links, immutable caching for hashed assets, no caching for `index.html`, the service worker and the manifest, and security headers.

```bash
gcloud run deploy milkchain-frontend --source . --project milkyway-515410 \
  --region asia-south1 --allow-unauthenticated --port 8080
```

**Backend.** Deployed as `milkchain-api` by [`backend/scripts/deploy-cloudrun.ps1`](./backend/scripts/deploy-cloudrun.ps1) with `-CorsOrigins`, `-PublicAppUrl` and `-SiweDomain`. It runs as exactly one instance because its state is in memory, reads its secrets from Secret Manager and calls Gemini on Vertex AI with its own service account, so no API key is deployed.

---

## Storage and security design

- **No secrets in the browser.** All `VITE_*` values are public configuration. The frontend holds no private keys and performs no privileged signing.
- **Derived tokens.** QR tokens are HMAC outputs recomputed on each scan, never stored. Rotating `QR_TOKEN_SECRET` invalidates every printed token at once.
- **Anonymous sessions.** The browser keeps a random scan session ID in localStorage. The backend stores only its keyed hash.
- **Location by consent.** A scan carries location only after the shopper taps **Add my location**.
- **On-device checks.** The browser recomputes the Merkle proof, reads the registry root, resolves ENS names and re-reads governance receipts from Sepolia itself.
- **Least privilege on-chain.** Agents hold request-only roles. Only the governed account can call `MilkChainRegistry`. Sensitive actions need the officer's signature, and a separate broadcaster submits them.
- **Input validation.** Request bodies and API responses are validated with Zod on both sides; the backend uses Helmet and restricted CORS.
- **Backend secrets** live in Google Secret Manager: `mc-qr-token-secret`, `mc-admin-api-key`, `mc-officer-api-key`, `mc-processor-api-key`.
- **Honest failure states.** In live mode, backend and RPC failures are shown as failures, never replaced with demo data or reported as "not found".
- **Hosting headers.** nginx sends security headers ([`security-headers.conf`](./deploy/nginx/security-headers.conf)) and correct cache rules for the service worker.

---

## Engineering highlights

1. **Wallet-free verification with on-device proof.** Shoppers get a cryptographic check without installing a wallet.
2. **Stateless QR tokens.** HMAC-derived tokens mean no token database to steal.
3. **Repeat visits are not duplicates.** Detection groups scans by anonymous device session, so one shopper reopening a page never raises an alert.
4. **Untokened scans cannot move detection.** Typed IDs and bare links are recorded but never counted.
5. **Deterministic investigation first.** The agent's reasoning is reproducible from records; AI only rewrites it.
6. **Citation guard.** Gemini output with invented or dropped citations, or verdict language, is rejected and replaced by the deterministic text.
7. **Policy enforced by the contract.** Unauthorised agent requests revert on-chain, with public receipts.
8. **Review before settle.** An investigator's request waits for an officer signature; self-approval reverts.
9. **ENS fleet discovery from chain events.** Adding an agent is one ENS operation, as shown by `lab.milkchain.eth`.
10. **Signed account claims.** ENSIP-28 consent signatures are verified on every read.
11. **Read-only MCP.** External AI clients can query investigations and verify packages but cannot change anything.
12. **Offline-capable PWA.** Workbox caching, IndexedDB history and complaint drafts that sync when the connection returns.

---

## Demo Data vs. Verified On-Chain Evidence

**SIMULATED**

- The Bengaluru participants: farmers, collection centres, processor, distributors and retailers.
- Milk batches, laboratory results and the rejected batch.
- Cartons, shipments and the earlier scans and complaints in the dataset.
- The **Counterfeit Lab** on the verify page, which runs only in demo mode.
- The `/demo/judge` tour dataset.

**REAL**

- `MilkChainRegistry`, the Bloxchain governed account and every allowed, rejected and approved transaction listed above.
- `milkchain.eth`, its five agent names, their ENSIP-26, ENSIP-28, ENSIP-31 and ENSIP-25 records, and ERC-8004 agent #11836.
- Package identities, HMAC QR tokens, Merkle proofs and the committed root of lot `MC-BLR-2026-001`.
- Scan recording, duplicate detection, complaints filed on the live site and the evidence-cited investigation, including Gemini narration.

**What the evidence does and does not show**

- A valid QR token and Merkle proof show that the package identity is genuine and was committed by the processor. They do **not** show the milk's chemical purity.
- The investigation agent produces **leads** for a food-safety officer. It does not establish guilt and does not take enforcement action.

---

## Project structure

```
src/
  app/          Router, root layout, route errors
  components/   UI kit, proof components, journey timeline, map, 3D milk pack
  config/       Environment, chain, contract interfaces
  features/
    consumer/   Consumer PWA: scan, verify, scan recording, complaints, Counterfeit Lab (demo)
    app/        Dashboard: network, batches, packages, investigations, ENS directory, governance, activity
    guide/      MOO and the judge walkthrough
  lib/          Merkle verification, QR payloads and links, ENS agent keys, scan session
  services/     API contract (Zod), live and demo adapters, IndexedDB
backend/        Backend API, simulation, detection, investigation agent, MCP, ENS and Bloxchain scripts
contracts/      MilkChainRegistry and its build
deploy/nginx/   Frontend web server configuration
docs/           API, architecture, data model, ENS, Bloxchain, deployments, team board, screenshots
```

---

## Team

Milk Chain was built collaboratively by:

- **Danish**: frontend, consumer PWA, QR verification, ENS and governance presentation, frontend deployment on Cloud Run, demo video and submission.
- **Omkar**: backend API, QR tokens, scan processing, duplicate detection, investigation agents, ENS integration, Bloxchain contracts and the governed account.

## Brand

Cobalt Blue `#1546D9`, Sun Yellow `#F9B318`, Warm Beige `#EDECE6`, Deep Navy `#101C36`, White `#FFFFFF`. The logo is in `public/brand/`.

## License

See [LICENSE](./LICENSE).
