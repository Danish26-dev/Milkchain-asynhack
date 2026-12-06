# ENS Integration (ENSv2 on Sepolia)

**Owner:** Omkar. **Status: live on Sepolia.** Addresses and every transaction hash: `docs/DEPLOYMENTS.md`.

## What is on-chain

```
milkchain.eth                    owner 0x34684d…   ENSIP-26 agent-context (namespace description)
├─ processor.milkchain.eth       addr 0x7310E5…    agent-context
├─ distributor.milkchain.eth     addr 0xa2d756…    agent-context
├─ retailer.milkchain.eth        addr 0x34684d…    agent-context
└─ investigator.milkchain.eth    addr 0x12c644…    agent-context + ENSIP-25 agent-registration (ERC-8004 #11836)
```

- `milkchain.eth` was registered through the **ENSv2** ETH Registrar on Sepolia (commit, 60 s wait, reveal), with its own **Permissioned Resolver** proxy and **UserRegistry** subname registry, both deployed through the ENSv2 Verifiable Factory using the documented salt schemes.
- Subnames live in that registry. Each agent's own account is the owner of its name and is its `addr` record (agent-owned identity).
- Records are read back through the **ENSv2 Universal Resolver** (`npm run ens:check`).

## Standards

| Standard | How it is used | Verified |
| --- | --- | --- |
| ENSIP-26 | `agent-context` on every name (Markdown: role, capabilities, account, "simulated; proposes, never enforces") | Resolves on-chain |
| ENSIP-25 | `agent-registration[<ERC-7930 registry>][11836]` = `1` on `investigator.milkchain.eth` | Both directions: registry owner = ENS `addr`, and the registration file names the ENS name |
| ERC-8004 | Investigator registered in the official Sepolia Identity Registry; registration file stored on-chain as a `data:` URI and back-references the registry and agent id | `register-agent.ts` checks |
| ERC-7930 | Registry address encoding for the ENSIP-25 key | Unit test reproduces the ENSIP-25 mainnet example byte for byte |
| ENSv2 Enhanced Access Control | Investigator key holds `ROLE_SET_TEXT` scoped to the `agent-context` key only (`grantSetterRoles`) | 1 allowed write, 2 on-chain rejections with `EACUnauthorizedAccountRoles` |

## Backend API (reads the chain live)

| Endpoint | Behaviour |
| --- | --- |
| `GET /api/agents` | Resolves each name via the Universal Resolver (60 s cache). `registered: true` only if `addr` equals the agent's known account **and** `agent-context` exists. `registryId` is set only when the ENSIP-25 record is present. RPC failure gives `status: "unknown"`, never a guess |
| `GET /api/agents/:ensName/resolve` | Address, records, expected account, `accountMatches`, resolver used. Only names under `milkchain.eth` (not an open ENS proxy) |
| `GET /api/agents/:ensName/capabilities` | Declared capabilities, the role's allowed actions and the on-chain `agent-context` |

## Decisions and limits

- **Sepolia, not mainnet.** Agreed by the team; ENSv2 is not live on mainnet, and the delegated-permission feature exists only in ENSv2.
- **Resolver roles are per resolver instance, not per name** (ENSv2 design). The `agent-context` grant therefore covers that key on every name this resolver serves. A per-agent resolver would scope it to one name; not done for time.
- **`agent-endpoint[mcp]` is not set yet.** It must point at a public URL, and the backend is not publicly deployed. A record pointing at localhost would be misleading.
- ENSIP-28 was not read; the ENS workshop transcript was not available. The ETHGlobal prize page returned HTTP 403 to automated fetches, so this was built against the ENS docs and ENSIPs directly.

## Frontend notes (Danish)

Read `agent-context`, `agent-endpoint[mcp]` and `agent-registration[0x0001000003aa36a7148004a818bfb912233c491871b3d84c89a494bd9e][11836]`. The `com.milkchain.*` keys are not set. Resolve with the Sepolia ENSv2 Universal Resolver `0x24e1d8e068620b647ca097f961a61055f4f42d72`.
