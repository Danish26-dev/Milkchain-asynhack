# Milk Chain Data Model

Server-side records live in `backend/src/domain/types.ts`. Everything is synthetic. Relationships:

```mermaid
erDiagram
  FARMER ||--o{ MILK_BATCH : supplies
  COLLECTION_CENTRE ||--o{ MILK_BATCH : aggregates
  MILK_BATCH ||--|{ QUALITY_TEST : "tested by (simulated)"
  MILK_BATCH }o--|| PRODUCTION_LOT : "input to (accepted only)"
  PROCESSOR ||--o{ PRODUCTION_LOT : registers
  PRODUCTION_LOT ||--|{ CARTON : packs
  CARTON ||--|{ PACKAGE : contains
  PRODUCTION_LOT ||--|| MERKLE_TREE : commits
  CARTON }o--o{ SHIPMENT : "moved by"
  SHIPMENT }o--|| PARTICIPANT : "from / to"
  DISTRIBUTOR ||--o{ RETAILER : "serves"
  PACKAGE ||--o{ SCAN : "verified by"
  PACKAGE ||--o{ COMPLAINT : "reported on"
  COMPLAINT }o--o| RETAILER : "matched to"
  INVESTIGATION_CASE }o--o{ SCAN : cites
  INVESTIGATION_CASE }o--o{ COMPLAINT : cites
  INVESTIGATION_CASE }o--o{ SHIPMENT : cites
```

## Hierarchy

`Production lot → Cartons (24 packages each) → Packages`. A carton holds package **ids**; each package has its own identity and token. Shipments move whole cartons, so distributors never scan individual packets. A carton's `custodianId` is its current holder; a package's recorded retailer is the custodian of its carton when that is a retailer.

## Identifiers

| Entity | Format | Example |
| --- | --- | --- |
| Milk batch | `MB-BLR-YYYY-NNN` | `MB-BLR-2026-001` |
| Lot | `MC-BLR-YYYY-NNN` | `MC-BLR-2026-001` |
| Carton | `MC-CTN-NNNN` | `MC-CTN-0001` |
| Package | `MC-PKG-NNNNNN` (+ secret token) | `MC-PKG-000003` |
| Shipment | `MC-SHP-NNNN` | `MC-SHP-0001` |
| Scan / Complaint / Case | `SCAN-NNNNNN` / `CMP-NNNNNN` (ref `MC-C-YYYY-NNNN`) / `MC-CASE-YYYY-NNN` | |
| Test | `QT-NNN` | `QT-001` |

Package ids are sequential and public; **secrecy lives in the token**, which is derived with HMAC from a server secret and never stored.

## Package lifecycle

`issued` (identity minted with the lot) → `active` (set when the carton leaves the processor) → `revoked` (reason recorded; verification shows `revoked`). A revoked or unknown identity never shows as verified.

## Scan record

`{ id, packageId, at, sessionHash, location?, accuracyM?, source, tokenValid }`

- `sessionHash` = keyed hash of a random per-browser id. No account, no IP, no device fingerprint is stored.
- Every scan is stored. Scans with an invalid token are kept but ignored by detection.
- Detection derives **physical verifications** (distinct sessions); the stored scan count is never used as a risk signal.

## Complaint record

Linked to a package, lot, and a matched retailer (when the name, area or coordinates identify exactly one). Holds free text, optional location, attachment hashes and a status history. The public API exposes a redacted view only.

## Investigation case

`InvestigationCase` (`investigation/analyzer.ts`) carries risk, suspected distributor with attribution scores, affected lots and retailers, flagged package ids, `evidence[]` (id, kind, description), `reasoning[]` (cites evidence ids), `recommendations[]` (with `requiresApproval`), scan events, movements, linked and not-linked complaints, and `humanReview` state.

## Simulation cast and script

6 farmers, 2 collection centres, 1 processor, 3 distributors, 12 retailers at approximate Bengaluru locality coordinates. Timeline from 2026-11-18: collection and simulated testing, processor decision (one batch rejected on a simulated urea result), two lots (240 and 120 packages), shipments, genuine scans, a repeat-visit package and a family-scan package (both must stay normal), counterfeit infiltration by `DIST-014` (15 copied identities scanned in two places, 3 scanned only at the fake site), and 6 complaints (5 related, 1 unrelated).

The scenario's answer key (`GroundTruth`) exists only for tests. No route and no analyzer code reads it.

## On-chain data (planned)

Only hashes and roots: lot Merkle root, evidence hashes, governance proposals and approvals. Never complaint content, personal data or raw scan locations.
