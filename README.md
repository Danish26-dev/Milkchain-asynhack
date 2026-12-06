# Milk Chain

**Consumer-Verified Dairy Authenticity & Investigation Network**

*Know Your Milk. Trace Every Link.*

| | |
| --- | --- |
| **Live app** | https://milkchain-frontend-742778314054.asia-south1.run.app |
| **Judge walkthrough** | https://milkchain-frontend-742778314054.asia-south1.run.app/demo/judge |
| **Backend API** | https://milkchain-api-742778314054.asia-south1.run.app/api ([backend README](./backend/README.md), [API reference](./docs/API.md)) |
| **Network** | Ethereum Sepolia (chain id 11155111) |
| **Demo video** | *To be added before submission* |
| **Builder feedback** | [`FEEDBACK.md`](./FEEDBACK.md) |

## Backend, agents and on-chain proof

Backend, simulation, Master Investigation Agent and the Bloxchain / ENS integrations: **[backend/README.md](backend/README.md)** (setup, architecture, every transaction).

- **Live API:** https://milkchain-api-742778314054.asia-south1.run.app/api
- **On-chain self-check** (12 checks against Ethereum Sepolia): https://milkchain-api-742778314054.asia-south1.run.app/api/chain/verification
- **Bloxchain governed account:** [`0x281F96AF02a2dA86B2505D53441694bf3DEDe306`](https://sepolia.etherscan.io/address/0x281F96AF02a2dA86B2505D53441694bf3DEDe306)
  - Allowed: processor agent registers a production lot · [tx](https://sepolia.etherscan.io/tx/0xfcc59cf7479be589d92b8606cc45b2e480017e7c00c7bfcb8e598085b063e54f)
  - Rejected on-chain: distributor agent tries to modify lab evidence · [tx](https://sepolia.etherscan.io/tx/0x3200bec39f3919a12b59f038565f662177e49651f0f6ec21777dd64a17011934)
  - Review-before-settle: investigator request held → self-approval rejected → officer approves → broadcaster executes · [tx](https://sepolia.etherscan.io/tx/0xfb461aa870cd6d1516f6173f6844e3b467c1a0822640cb02d5d640e70fef7cb2)
- **ENS agents (ENSv2):** `milkchain.eth` with five agents (`processor` / `distributor` / `retailer` / `investigator` / `lab.milkchain.eth`), discovered from the subname registry; ENSIP-26 `agent-context`, `agent-endpoint[mcp]` and `agent-endpoint[web]`; ENSIP-28 signed account consent; ENSIP-31 payment preferences; ERC-8004 agent #11836
- **All addresses and transactions:** [docs/DEPLOYMENTS.md](docs/DEPLOYMENTS.md) · **Feedback:** [FEEDBACK.md](FEEDBACK.md)

## The problem

Packaged milk is sold with a printed identity that nobody checks. A counterfeiter can copy a genuine pack's QR code onto fake stock, and the copy looks perfect. When shoppers complain, the reports are scattered, and the authorities cannot tell where in the chain the fake product entered.

## The solution

Every pack gets a unique identity, committed in a Merkle tree whose root is recorded on-chain. A shopper scans the QR with no wallet and no account. The app shows the pack's recorded journey and proof, and records the scan. Because one physical pack is normally verified by one phone, the same identity verified by separate devices far apart is a strong sign that its QR has been copied. A Master Investigation Agent correlates those signals with complaints and shipment records into an evidence-cited lead. Sensitive follow-up actions go through a **Bloxchain governed account**, where an authorised food-safety officer must approve and the contract refuses anyone else. Agents have human-readable, verifiable **ENS** identities.

Milk Chain produces investigation leads. It never declares a business guilty, and it does not file complaints with any authority.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    PWA["Consumer PWA<br/>scan · verify · report<br/>(no wallet)"]
    DAPP["Authority dApp<br/>network · investigations<br/>ENS · governance"]
  end
  subgraph GCP["Google Cloud Run · asia-south1"]
    FE["milkchain-frontend<br/>nginx + static Vite build"]
    API["milkchain-api<br/>Express · simulation · detection<br/>investigator · MCP · SIWE"]
    GEM["Gemini on Vertex AI<br/>(citation-guarded narration)"]
  end
  subgraph Sepolia["Ethereum Sepolia"]
    REG["MilkChainRegistry<br/>lot roots · lab evidence · proposals"]
    ACC["Bloxchain BasicAccount<br/>governed account"]
    ENS["ENSv2<br/>milkchain.eth + agent names"]
    ID["ERC-8004 Identity Registry<br/>agent #11836"]
  end
  FE -- serves --> PWA & DAPP
  PWA -- "GET verification · POST /scans · complaints" --> API
  DAPP -- "REST" --> API
  API --> GEM
  ACC -- "only caller" --> REG
  API -- "reads receipts, roles, roots" --> Sepolia
  PWA -- "batchRoot()" --> REG
  DAPP -- "Universal Resolver · receipts" --> ENS & ACC
  ENS -. ENSIP-25 .- ID
```

The browser never trusts the backend's word for anything on-chain: it re-checks the Merkle proof on the device, reads the lot root from the registry, resolves ENS names itself and re-reads every governance transaction receipt from Sepolia.

## Supply-chain workflow

1. **Farm → collection centre:** milk batches are recorded with (simulated) laboratory evidence. A failing batch is rejected.
2. **Processor:** accepted batches become a production lot. Each pack gets an identity (`MC-PKG-…`) and an HMAC QR token. The lot's Merkle root is committed on-chain through the governed account.
3. **Distributor → retailer:** cartons move under recorded custody.
4. **Consumer:** scans the QR. The verify page checks identity, journey, proof and on-chain commitment, and records the scan with the QR's token. Repeat visits from one phone count once.
5. **Detection:** separate devices verifying one identity far apart mark it *suspicious*. Complaints are linked to the case.
6. **Investigation:** the agent writes an evidence-cited lead and recommends physical checks. Any sensitive action needs the officer's on-chain approval.

## Integrations

### Bloxchain (governed account)

| | |
| --- | --- |
| Packages | `@bloxchain/contracts` 2.0.0 and `@bloxchain/sdk` 2.0.2 (latest), official deployment addresses read from the package |
| Governed account | BasicAccount [`0x281F96AF02a2dA86B2505D53441694bf3DEDe306`](https://sepolia.etherscan.io/address/0x281F96AF02a2dA86B2505D53441694bf3DEDe306), minted through the official BasicFactory ([tx](https://sepolia.etherscan.io/tx/0xceb6287f91ecfbbfd77d8ec2189cb23c7da25e526cc4af5df0eaceef299bf205)) |
| Target contract | MilkChainRegistry [`0x9bfba648cda3f51d48070b81e34b8976a7d7ef31`](https://sepolia.etherscan.io/address/0x9bfba648cda3f51d48070b81e34b8976a7d7ef31), callable only by the governed account |
| Principals | Owner = food-safety officer, separate broadcaster and recovery; processor, distributor and investigator agents hold request-only custom roles |

On-chain enforcement, shown in the app under **Governance** with each receipt re-read from Sepolia:

| Operation | Outcome | Transaction |
| --- | --- | --- |
| Processor agent registers lot `MC-BLR-2026-001` | Allowed, executed | [0xfcc59cf7…e54f](https://sepolia.etherscan.io/tx/0xfcc59cf7479be589d92b8606cc45b2e480017e7c00c7bfcb8e598085b063e54f) |
| Processor agent commits lab evidence hash | Allowed, executed | [0x75b94ad5…8ff1](https://sepolia.etherscan.io/tx/0x75b94ad5fbeefee1d8568010493071a32f66731fbdc0fbff127692d051818ff1) |
| Distributor agent tries to modify lab evidence | **Refused by policy** (`SignerNotAuthorized`) | [0x3200bec3…1934](https://sepolia.etherscan.io/tx/0x3200bec39f3919a12b59f038565f662177e49651f0f6ec21777dd64a17011934) |
| Investigator agent tries to approve its own proposal | **Refused by policy** (`SignerNotAuthorized`) | [0x0c2b5c94…73ba](https://sepolia.etherscan.io/tx/0x0c2b5c944a79422ab943a2d87736e42187aa4f252d3d7eaf2954685c67ba73ba) |
| Investigator requests an investigation action for `MC-CASE-2026-001` | Requested | [0x53af65f4…571c](https://sepolia.etherscan.io/tx/0x53af65f473d70c37cdf7e44cfdbecbb779b9bef5a74a438abde9da93f135571c) |
| Officer approval executed by the broadcaster | Approved, executed | [0xfb461aa8…7cb2](https://sepolia.etherscan.io/tx/0xfb461aa870cd6d1516f6173f6844e3b467c1a0822640cb02d5d640e70fef7cb2) |

The refused transactions are mined and reverted on purpose: that revert is the account enforcing its permissions. Approval is a meta-transaction signed in the officer's own wallet, so the app has no approve button. Every address and transaction, including failed attempts, is in [`docs/DEPLOYMENTS.md`](./docs/DEPLOYMENTS.md).

### ENS (ENSv2 on Sepolia)

- `milkchain.eth` registered on ENSv2 ([tx](https://sepolia.etherscan.io/tx/0x5f79f9e38cd764eb89ddfae274d9013e4957f90dea2efa4a3690f81966be436d)), with **five agents**: `processor`, `distributor`, `retailer`, `investigator` and `lab.milkchain.eth`. `lab` was added later with one ENS operation (`npm run ens:spawn`) and no backend change.
- **Nothing is hard-coded.** The backend discovers the fleet from the `milkchain.eth` subname registry on Sepolia and resolves each name through the Universal Resolver, so adding an agent is purely an ENS operation.
- Each name carries `addr` and the ENSIP-26 records `agent-context`, `agent-endpoint[mcp]` (the public MCP server) and `agent-endpoint[web]` (this app).
- **ENSIP-28 owned accounts:** each name lists its agent account with an EIP-712 consent signature from that account. The backend verifies the signature on every read and trusts the address only if it signed.
- **ENSIP-31 payment preferences:** `payment-preference` lists USDC on Sepolia, then Sepolia ETH, encoded as ERC-7930 entries.
- `investigator.milkchain.eth` is ERC-8004 agent **#11836** ([registration tx](https://sepolia.etherscan.io/tx/0x37d620e4e0a0940170db48fc0adbbec7efd9f29272b3640fc1ee587f52ffc90e)), linked both ways with the ENSIP-25 `agent-registration[…][11836]` record.
- The **ENS Agent Directory** resolves every name in the browser through the ENSv2 Universal Resolver `0x24e1d8e068620b647ca097f961a61055f4f42d72`. A name is shown as resolved only when the chain returns it. A missing record is labelled missing, and an RPC failure is shown as a failure, never as "not found".
- Joining the fleet gives identity and discovery, not authority: `lab.milkchain.eth` holds no Bloxchain role, so the governed account refuses anything it asks.

Details: [`docs/ENS_INTEGRATION.md`](./docs/ENS_INTEGRATION.md) and [`docs/BLOXCHAIN_INTEGRATION.md`](./docs/BLOXCHAIN_INTEGRATION.md).

## What is real, and what is simulated

| Real | Simulated |
| --- | --- |
| Sepolia contracts, governed account, allowed and refused transactions | The Bengaluru participants, milk batches, laboratory results, shipments and complaints (deterministic simulation; no relation to KMF, Nandini or FSSAI) |
| ENS names, records and the ERC-8004 registration | The **Counterfeit Lab** on the verify page, which runs only in demo mode |
| Package identities, QR tokens, Merkle proofs and the lot-root commitment | |
| Scan recording, duplicate detection and the evidence-cited investigation; Gemini narration labelled "AI-written from cited records" | |

**Live from Omkar's backend:** all read endpoints, scan recording, complaints, investigations (with Gemini narration), ENS agents, Bloxchain governance, wallet sign-in (SIWE) and the MCP endpoint. Participant write actions (record milk, accept batch, shipments) are intentionally not built; the simulation performs them.

## Using the app

| Experience | Route | Wallet |
| --- | --- | --- |
| Landing page | `/` | No |
| Consumer PWA | `/consumer/home`, `/consumer/scan`, `/verify/:packageId` | **No** |
| Authority dApp | `/app/*` | Optional (Sepolia), read-only |
| Judge walkthrough | `/demo/judge` | No |

**Verify a package.** Open `/verify/MC-PKG-000002` (genuine) or `/verify/MC-PKG-000003` (copied identity). A scan is recorded and **counts** only when the page is opened from a real QR carrying its `?t=` token, as issued by the backend. Without a token the page says the scan was not recorded; with a wrong token the backend marks the identity invalid and the scan not counted. Location is attached only after **Add my location**.

**Package Identity** (`/app/packages`) shows each package as a 3D milk pouch with its verification QR on the back. Paste a backend-issued verification link to put its token on the pack.

**Judge walkthrough** (`/demo/judge`): MOO, an original procedural 3D cow, guides judges through seven stages (network, production batch, consumer verification, counterfeit detection, consumer feedback, AI investigation, identity and governance). On the live site, opening it switches only that browser tab to the labelled demo dataset; **Leave demo** in the banner returns to live data.

## Technology

| Area | Stack |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 7, React Router, TanStack Query, Zod, Framer Motion, vite-plugin-pwa (Workbox) |
| Web3 | viem, wagmi, RainbowKit, ENSv2 Universal Resolver |
| 3D and maps | Three.js and React Three Fiber (landing hero, MOO), Leaflet |
| Backend (Omkar) | Node, Express, Zod, viem, `@bloxchain/sdk`, MCP TypeScript SDK, Google Gen AI SDK (Gemini on Vertex AI) |
| Hosting | Google Cloud Run (`asia-south1`), Artifact Registry, Cloud Build, Secret Manager (backend secrets) |

## Setup

```bash
npm install
cp .env.example .env.local   # optional; without it the app runs in demo mode
npm run dev                  # http://localhost:5173

cd backend && npm install && npm start    # backend on http://localhost:8787/api
```

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run dev:phone` | Development server on your Wi-Fi over HTTPS, so a phone can open the pack QR and use the camera |
| `npm run build` / `npm run preview` | Production build with the service worker, and a local server for it |
| `npm run typecheck`, `npm run lint`, `npm test` | TypeScript, ESLint, Vitest |

The backend runs separately: see [`backend/README.md`](./backend/README.md).

### Environment

Every `VITE_*` value is compiled into the browser bundle and is **public**. Never put a key or secret in one; backend secrets live in Google Secret Manager.

| Variable | Live value |
| --- | --- |
| `VITE_APP_MODE` | `live` (`demo` uses labelled in-browser fixtures and sends nothing) |
| `VITE_API_BASE_URL` | `https://milkchain-api-742778314054.asia-south1.run.app/api` |
| `VITE_PUBLIC_APP_URL` | `https://milkchain-frontend-742778314054.asia-south1.run.app` (origin printed in QR codes) |
| `VITE_CHAIN_ID` | `11155111` |
| `VITE_BATCH_REGISTRY_ADDRESS` | `0x9bfba648cda3f51d48070b81e34b8976a7d7ef31` |
| `VITE_GOVERNED_ACCOUNT_ADDRESS` | `0x281F96AF02a2dA86B2505D53441694bf3DEDe306` |
| `VITE_ENS_UNIVERSAL_RESOLVER` | `0x24e1d8e068620b647ca097f961a61055f4f42d72` |
| `VITE_RPC_URL` | `https://ethereum-sepolia-rpc.publicnode.com` (public, no key). The app falls back to Tenderly's public gateway, then viem's default endpoint |

In live mode a failing backend shows an explicit error. The app never falls back to demo data on its own.

### Deploying the frontend

The [`Dockerfile`](./Dockerfile) builds the app with the live values above as build arguments and serves it with nginx on Cloud Run's `PORT`, with SPA fallback for deep links, immutable caching for hashed assets and no caching for `index.html`, the service worker and the manifest.

```bash
gcloud run deploy milkchain-frontend --source . --project milkyway-515410 \
  --region asia-south1 --allow-unauthenticated --port 8080
```

## Project structure

```
src/
  app/          Router, root layout, route errors
  components/   UI kit, proof components, journey timeline, map, 3D milk pack
  config/       Environment, chain, contract interfaces
  features/
    consumer/   Consumer PWA: scan, verify, scan recording, complaints, Counterfeit Lab (demo)
    app/        dApp: network, batches, packages, investigations, ENS directory, governance, activity
    guide/      MOO and the judge walkthrough
  lib/          Merkle verification, QR payloads and links, ENS agent keys, scan session
  services/     API contract (Zod), live and demo adapters, IndexedDB
backend/        Omkar's backend (see backend/README.md)
contracts/      MilkChainRegistry and its build
deploy/nginx/   Frontend web server configuration
docs/           API, architecture, data model, ENS, Bloxchain, deployments, team board
```

## Team

| Danish | Omkar |
| --- | --- |
| Frontend, consumer PWA, QR verification, ENS and governance presentation, Cloud Run frontend, demo video, submission | Backend API, QR tokens, scan processing, duplicate detection, investigation agents, ENS, Bloxchain contracts and governed account |

## Brand

Cobalt Blue `#1546D9`, Sun Yellow `#F9B318`, Warm Beige `#EDECE6`, Deep Navy `#101C36`, White `#FFFFFF`. The logo is in `public/brand/`.

## License

See [LICENSE](./LICENSE).
