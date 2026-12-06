# ENS Integration (ENSv2 on Sepolia)

**Owner:** Omkar. **Status: live on Sepolia.** Addresses and every transaction hash: `docs/DEPLOYMENTS.md`.

## What is on-chain

```
milkchain.eth                    owner 0x34684d…   ENSIP-26 agent-context (namespace description)
├─ processor.milkchain.eth       addr 0x7310E5…    agent-context, agent-endpoint[mcp]
├─ distributor.milkchain.eth     addr 0xa2d756…    agent-context, agent-endpoint[mcp]
├─ retailer.milkchain.eth        addr 0x34684d…    agent-context, agent-endpoint[mcp]
├─ investigator.milkchain.eth    addr 0x12c644…    agent-context, agent-endpoint[mcp] + ENSIP-25 agent-registration (ERC-8004 #11836)
└─ lab.milkchain.eth             addr 0x659CED…    added later with `npm run ens:spawn` (see below)
```

All six names also carry `agent-endpoint[mcp]`, ENSIP-28 owned accounts (`accounts[11155111]`, a signed proof per account, `accounts-chains`) and ENSIP-31 `payment-preference` (USDC on Sepolia first, then Sepolia ETH).

- `milkchain.eth` was registered through the **ENSv2** ETH Registrar on Sepolia (commit, 60 s wait, reveal), with its own **Permissioned Resolver** proxy and **UserRegistry** subname registry, both deployed through the ENSv2 Verifiable Factory using the documented salt schemes.
- Subnames live in that registry. Each agent's own account is the owner of its name and is its `addr` record (agent-owned identity).
- Records are read back through the **ENSv2 Universal Resolver** (`npm run ens:check`).

## Standards

| Standard | How it is used | Verified |
| --- | --- | --- |
| ENSIP-26 | `agent-context` on every name (Markdown: role, capabilities, account, "simulated; proposes, never enforces") | Resolves on-chain |
| ENSIP-25 | `agent-registration[<ERC-7930 registry>][11836]` = `1` on `investigator.milkchain.eth` | Both directions: registry owner = ENS `addr`, and the registration file names the ENS name |
| ERC-8004 | Investigator registered in the official Sepolia Identity Registry; registration file stored on-chain as a `data:` URI and back-references the registry and agent id | `register-agent.ts` checks |
| ENSIP-28 | Each name lists its agent account, with an EIP-712 consent signature from that account (expiry included) | The API verifies the signature on every read (ecrecover, or ERC-1271 for contracts). An agent whose `addr` has not signed is reported `degraded`, `registered: false` |
| ENSIP-31 | `payment-preference`: ERC-7930 entries, USDC (Sepolia) then native ETH | Parsed and served as `paymentPreferences`; a malformed record is ignored as the spec requires |
| ERC-7930 | Registry address encoding for the ENSIP-25 key and the ENSIP-31 entries | Unit test reproduces the ENSIP-25 mainnet example byte for byte |
| ENSv2 Enhanced Access Control | Investigator key holds `ROLE_SET_TEXT` scoped to the `agent-context` key only (`grantSetterRoles`) | 1 allowed write, 2 on-chain rejections with `EACUnauthorizedAccountRoles` |

## Agent discovery (ENS → MCP)

All five names carry `agent-endpoint[mcp] = https://milkchain-api-742778314054.asia-south1.run.app/api/mcp`, the public read-only MCP server on Cloud Run. An outside agent needs nothing but a name:

```
npm run ens:discover -- investigator.milkchain.eth
1. ENS investigator.milkchain.eth -> addr 0x12c6…d4D9, agent-context, agent-endpoint[mcp]
2. Connected to the advertised MCP endpoint -> tools: list_investigations, get_investigation, verify_package, resolve_agent
3. list_investigations -> MC-CASE-2026-001 risk=high suspect=DIST-014
```

No URL is hardcoded: the endpoint comes from the on-chain record.

## The fleet is the ENS subtree

The API holds no list of agents, addresses or roles. On each request (60 s cache) it:

1. Reads `LabelRegistered` events from `milkchain.eth`'s subname registry, starting at its deployment block, and keeps labels whose `getStatus` is still REGISTERED. Registering a new subname adds an agent; letting one lapse removes it.
2. Resolves each name through the Universal Resolver: `addr`, `agent-context`, `agent-endpoint[mcp]`, `payment-preference`.
3. Takes role, description and capabilities from the `agent-context` text.
4. Trusts the address only if it signed ENSIP-28 consent for that name.
5. Looks up the ERC-8004 entry owned by that address and sets `registryId` only if the name's ENSIP-25 record confirms it.

`npm run ens:fleet` prints the same result from a terminal and needs no keys.

### Adding an agent is an ENS operation only

```
npm run ens:spawn -- lab lab "Quality-lab agent, identity only in this demo. ..." "read_lab_results,report_lab_findings"
```

The script creates a new key for the agent, kept only in the gitignored `backend/.env`. It registers `lab.milkchain.eth` owned by that key. Then it sends one resolver multicall with `addr`, `agent-context`, `agent-endpoint[mcp]` (copied from the parent's record), the ENSIP-28 account with a consent signature made by the new key, and ENSIP-31 `payment-preference`. The same multicall rewrites `milkchain.eth`'s own `agent-context`, so it no longer lists a fixed set of agents.

This was run on Sepolia (register `0xb98541235ceb76a85fd94d248518ae06c8866e96d313ae6f63d64c674f69a827`, records `0xcfecc8f42e7a839d62b3c19c42aa8effb63113a91dc83a09a958c8bed22a5805`). Within the 60 s cache, the deployed API listed 5 agents with no redeploy and no code change.

Joining the fleet gives identity and discovery, not authority. `lab.milkchain.eth` holds no Bloxchain role, so `/agents/lab.milkchain.eth/capabilities` returns `allowedActions: []`, and it cannot write to the registry unless the food-safety officer grants a role. The lab agent is identity-only; it is not wired into the simulation. `GET /api/chain/verification` cross-checks ENS against Bloxchain: each agent role on the governed account must be held by the address its ENS name resolves to.

## Backend API (reads the chain live)

| Endpoint | Behaviour |
| --- | --- |
| `GET /api/agents` | The discovered fleet. `registered: true` only with an `addr`, an `agent-context` and verified ENSIP-28 consent. Extra fields: `accountConsent`, `ownedAccounts`, `paymentPreferences`, `discoveredFrom`. RPC failure gives `status: "unknown"`, never a guess |
| `GET /api/agents/:ensName/resolve` | Address, records, `ownedAccounts` (with verification result), `paymentPreferences`, `erc8004`, `accountConsent`, resolver used. Only names under `milkchain.eth` (not an open ENS proxy) |
| `GET /api/agents/:ensName/capabilities` | Role and capabilities from `agent-context`, the role's allowed actions, the MCP endpoint. `404` if the name is not registered in the subtree |

## Decisions and limits

- **Sepolia, not mainnet.** Agreed by the team; ENSv2 is not live on mainnet, and the delegated-permission feature exists only in ENSv2.
- **Resolver roles are per resolver instance, not per name** (ENSv2 design). The `agent-context` grant therefore covers that key on every name this resolver serves. A per-agent resolver would scope it to one name; not done for time.
- **`agent-endpoint[web]`** points every name at the live app, `https://milkchain-frontend-742778314054.asia-south1.run.app` (6 Sepolia txs, one per name, in `deployments.json`).
- **Event scan, not an indexer.** Discovery reads registry logs over RPC from one block. That suits a fleet of a few names; a large fleet would use the ENS subgraph.
- **Payment preference is published and served, not yet used to pay.** No agent in this demo charges for its work.
- Built against the ENS docs and ENSIPs directly; the ETHGlobal prize page returned HTTP 403 to automated fetches.

## Frontend notes (Danish)

Read `agent-context`, `agent-endpoint[mcp]` and `agent-registration[0x0001000003aa36a7148004a818bfb912233c491871b3d84c89a494bd9e][11836]`. The `com.milkchain.*` keys are not set. Resolve with the Sepolia ENSv2 Universal Resolver `0x24e1d8e068620b647ca097f961a61055f4f42d72`.
