# Milk Chain

**Consumer-Verified Dairy Authenticity & Investigation Network**

*Know Your Milk. Trace Every Link.*

Milk Chain lets consumers verify their dairy products and helps authorities identify where suspicious products enter the supply chain.

This repository holds the **frontend**: the landing page, the consumer PWA and the supply-chain / authority dApp. The backend, agents, ENS registration and Bloxchain contracts are owned by Omkar and integrated through the contract in [`docs/FRONTEND_INTEGRATION.md`](./docs/FRONTEND_INTEGRATION.md).

| Experience | Route | Who | Wallet |
| --- | --- | --- | --- |
| Landing page | `/` | Everyone | No |
| Consumer PWA | `/consumer/*`, `/verify/:packageId` | Shoppers | **No** |
| Supply-chain & authority dApp | `/app/*` | Participants, food-safety officers | Yes, Ethereum Sepolia |

## Consumer PWA

Installable, mobile-first, works offline. Scan → verify → trace → report.

- **Scan** (`/consumer/scan`): camera QR scanning with rear-camera preference, camera switching, torch and manual ID entry. Non-Milk-Chain codes are rejected.
- **Verify** (`/verify/:packageId`): green / yellow / red identity status, product details, an eight-stage journey (farm to consumer) with expandable evidence, lab test results shown **separately** from identity, and independent checks for identity, batch, Merkle proof, on-chain commitment, history and duplicate scans.
- **Report** (`/consumer/complaints/new/:packageId`): prefilled product data, six categories, opt-in approximate location (rounded to ~1 km), photo and invoice. Drafts autosave to IndexedDB, queue while offline and submit when the connection returns.
- **Track** (`/consumer/complaints/:id`), **History**, **Profile** (install, local data deletion).

## dApp

RainbowKit + wagmi + viem on **Ethereum Sepolia**.

- **Overview**: intelligence dashboard (backend metrics and charts) and role dashboards for farmer, collection centre, processor, distributor and retailer.
- **Supply network**: Leaflet map of simulated Bengaluru participants, shipments and risk clusters; participant directory.
- **Production / distribution**: milk batches with test evidence, production lots with reconciliation and on-chain root read, package identity lookup, shipments, inventory, retailers.
- **Intelligence**: investigation command centre, twelve-part case detail, Master Investigation Agent profile.
- **Web3**: ENS agent directory (live on-chain resolution), Bloxchain governance (wallet approval of agent proposals), on-chain activity explorer.

Roles come only from the backend for the connected address. Demo mode offers a *preview role* that changes the view and grants no permission.

## MOO — the judge walkthrough

Open **`/demo/judge`**. MOO, an original procedural 3D cow (Three.js + React Three Fiber, no external model), enters from the lower right, says hello and offers a guided tour. The tour drives the real application through seven stages, from the Bengaluru network to ENS and governance, spotlighting real interface elements (`data-moo-target`) and waiting for the judge to try each interaction:

| Stage | Route | The judge… |
| --- | --- | --- |
| 1 Dairy Journey | `/app/network?trace=…` | watches a batch travel its recorded route; selects the processor |
| 2 Product Identity | `/app/batches/MC-BLR-2026-001` | sees packages join cartons; picks a package |
| 3 Consumer Verification | `/verify/:packageId` | reviews identity vs. lab evidence; expands a journey step |
| 4 Counterfeit Detection | same page | runs the copied-QR simulation (repeat visit vs. second device) |
| 5 Consumer Feedback | `/consumer/complaints/new/:packageId` | files a sample report |
| 6 AI Investigation | `/app/investigations/MC-INV-001` | follows the correlation and the case report |
| 7 Identity & Governance | `/app/agents`, `/app/governance` | inspects ENS resolution and permission-controlled actions |

Progress persists in `localStorage`. After the tour, a small MOO launcher offers route-aware suggestions. **Reset demo** clears the tour, on-device reports and simulated scans. MOO and Three.js are downloaded only on devices that open `/demo/judge`; consumers never load them. Without WebGL (or with `?webgl=0`) MOO is drawn as SVG, and with reduced motion the animations stop.

## Scan a pack from your phone

**Package Identity** (`/app/packages`) shows each package as a 3D milk pouch. Click the pouch to turn it over: the back carries the package's real verification QR (`<origin>/verify/MC-PKG-…`), the same link format the backend prints and the Milk Chain app scanner reads.

A phone cannot open `localhost`, and phone browsers only allow the in-app camera on HTTPS. To scan from a phone on the same Wi-Fi:

```bash
npm run dev:phone      # dev server on your network over HTTPS (self-signed certificate)
npm run preview:phone  # same, for the production build
```

Open the app on your computer as usual. The QR switches to your computer's Wi-Fi address automatically. On the phone, accept the certificate warning once, then either point the camera app at the QR or open `/consumer/scan` and scan from the Milk Chain app. Set `VITE_PUBLIC_APP_URL` to print a different origin, for example a deployed URL. In live mode real packs also carry a secret `?t=` token that only the backend can derive, so print those from `GET /packages/:id/qr`.

## Demo mode and live mode

| | `VITE_APP_MODE=demo` (default) | `VITE_APP_MODE=live` |
| --- | --- | --- |
| Data | Labelled synthetic Bengaluru fixtures, served in the browser | Omkar's backend (`VITE_API_BASE_URL`) |
| Sends data | Never | Yes, to the Milk Chain backend |
| On-chain | Nothing is on-chain; records are tagged *Demo* | Real contracts, ENS and receipts |
| Failure | — | Explicit error; **no fallback** to demo data |

Demo package IDs: `MC-PKG-008912` (verified), `MC-PKG-004417` (copied QR, suspicious), `MC-PKG-013377` (revoked), `MC-PKG-999999` (unknown).

## What is real today, and what is simulated

**Working now (no backend needed):**

- PWA install, service worker, offline app shell, offline complaint drafts with automatic submission on reconnect.
- Camera QR scanning and payload validation.
- Device-side Merkle inclusion-proof verification (real keccak math; demo roots are synthetic).
- Wallet connection, account details, balance and network switching on Sepolia.
- Live ENS resolution of agent names through the ENS Universal Resolver. Today they correctly show *Not registered on Sepolia*.

**Simulated (demo fixtures, clearly labelled):** all participants, batches, lots, shipments, complaints, investigations, governance proposals and execution results, activity and metrics. No relation to KMF, Nandini or FSSAI.

**Waiting on Omkar:** backend endpoints, write endpoints and authentication, ENS registration and records, batch registry and governed-account addresses and ABIs, real transaction hashes. See [`docs/FRONTEND_INTEGRATION.md`](./docs/FRONTEND_INTEGRATION.md).

## Getting started

```bash
npm install
cp .env.example .env.local   # optional; defaults to demo mode
npm run dev                  # http://localhost:5173
```

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server (service worker disabled) |
| `npm run build` | Type-check and production build to `dist/` (includes the service worker) |
| `npm run preview` | Serve the production build; use this to test the PWA and offline mode |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit tests (proofs, QR parsing, fixture contract conformance) |

Append `?webgl=0` to the landing page URL to preview the non-WebGL hero fallback. Camera scanning needs HTTPS or `localhost`.

When deploying, serve `index.html` for unknown paths (SPA fallback) so deep links such as `/verify/MC-PKG-008912` work.

## Project structure

```
src/
  app/          Router, query client, route errors
  components/   Shared UI kit, proof components, journey timeline, map, icons
  config/       Environment, chain, proposed contract interfaces
  features/
    consumer/   Consumer PWA screens and offline draft sync
    app/        dApp shell, session, wallet UI and every dApp page
  hooks/        Online status, proof checks
  lib/          Merkle verification, QR payload parsing, formatting, PWA install
  services/     API contract, live and demo adapters, IndexedDB
  sections/     Landing-page sections
  styles/       Design tokens and global styles
docs/
  FRONTEND_INTEGRATION.md   Everything the frontend needs from the backend and contracts
```

## Brand

| Colour | Hex |
| --- | --- |
| Cobalt Blue | `#1546D9` |
| Sun Yellow | `#F9B318` |
| Warm Beige | `#EDECE6` |
| Deep Navy | `#101C36` |
| White | `#FFFFFF` |

The logo lives in `public/brand/` (`milkchain-logo.png` is the full-resolution source; the UI uses `milkchain-logo-128.png`). Favicons, PWA icons and the Open Graph image are generated from it.

## License

See [LICENSE](./LICENSE).
