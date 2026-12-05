# ENS Integration (ENSv2 on Sepolia)

**Owner:** Omkar. **Status: design only. Nothing is registered yet.** This document records what was verified from primary sources and what is still to be confirmed. No transaction hash appears here until a real one exists.

## What was verified (5 Dec 2026 research)

| Fact | Source | How verified |
| --- | --- | --- |
| Sepolia runs the ENSv2 contracts; the ENS App and Universal Resolver there use them | [ENS deployments](https://docs.ens.eth.limo/learn/deployments/) | Read |
| ENSv2 `ETHRegistrar` on Sepolia: `0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3` has 8,037 bytes of code | RPC `eth_getCode` | On-chain |
| `isAvailable("milkchain")` returns `true` | RPC `eth_call` | On-chain |
| 1-year price for `milkchain` is `8000021` units of Sepolia MockUSDC (`0x240b0316df57887dbbe58b586508b19e633a14aa`, 6 decimals), i.e. about $8. Commit age is 60 s, minimum duration 28 days | RPC `eth_call` | On-chain |
| Registration is commit then reveal: `makeCommitment` → `commit` → wait 60 s → `register`, paid by ERC-20 `approve` | [ETH Registrar](https://docs.ens.eth.limo/ensv2/eth-registrar/) | Read |
| Mainnet pricing is $8/yr for 5+ characters ($640 for 3, $160 for 4), with multi-year discounts. ENSv2 mainnet launch has not been announced; real names stay on ENSv1 | ETH Registrar doc, ENS blog coverage | Read |
| ERC-8004 on Sepolia: IdentityRegistry `0x8004A818BFB912233c491871b3d84c89A494BD9e`, ReputationRegistry `0x8004B663056A597Dffe9eCcC1965A193B7388713` | [erc-8004-contracts](https://github.com/erc-8004/erc-8004-contracts) | Read |

**Cost to us on Sepolia: $0.** Mock USDC and Sepolia ETH only. **Mainnet is not planned**: the project agreed to use testnet, and ENSv2 is not live on mainnet.

## Standards used

- **ENSIP-26 (agent text records).** `agent-context` (free-form description, the entry point) and `agent-endpoint[mcp]`, `agent-endpoint[a2a]`, `agent-endpoint[web]` (URLs). These are the exact keys; the frontend's earlier proposal `com.milkchain.*` does not follow the standard and must be switched (see Frontend impact).
- **ENSIP-25 (registry verification).** Text record `agent-registration[<registry>][<agentId>]` set to `1` on the ENS name, where `<registry>` is the ERC-7930 interoperable address of the ERC-8004 Identity Registry. For Sepolia (chain 11155111 = `0xaa36a7`) this is `0x0001` + `0000` + `03aa36a7` + `14` + registry address. Computed in code and checked against the mainnet example in the spec before use.
- **ERC-8004.** The Master Investigation Agent registers in the Sepolia Identity Registry; `agentURI` points to a registration file listing its ENS name and MCP endpoint.
- **ENSv2 Enhanced Access Control.** Per-record roles on the Permissioned Resolver.

## Name plan

```
milkchain.eth                    owner: DEPLOYER (project namespace)
├─ processor.milkchain.eth       owner: PROCESSOR_AGENT key
├─ distributor.milkchain.eth     owner: DISTRIBUTOR_AGENT key
├─ retailer.milkchain.eth        owner: DEPLOYER (no autonomous retailer agent yet)
└─ investigator.milkchain.eth    owner: INVESTIGATOR_AGENT key
```

Subnames live in a subregistry for `milkchain.eth` (ENSv2 hierarchical registries), not in the ENSv1-style flat registry. Each agent address is the owner of its own subname, which is the "agent-owned account" association.

## Records per name

| Key | Value |
| --- | --- |
| `addr(60)` | the agent's Sepolia account |
| `agent-context` | Markdown: role, capabilities, what it will never do (no enforcement), how to reach it |
| `agent-endpoint[mcp]` | the backend MCP URL for that agent |
| `agent-endpoint[web]` | the app page for the agent |
| `agent-registration[…][<agentId>]` | `1` (investigator only, after ERC-8004 registration) |

## Delegated permissions (the interesting part for the prize)

The Permissioned Resolver supports roles scoped to a single text key. The owner grants `investigator.milkchain.eth`'s agent key **only** `setText` for `agent-context` via `grantSetterRoles`. The agent can then publish its own latest status, but a write to any other key reverts with `EACUnauthorizedAccountRoles`. That revert will be demonstrated and its transaction hash recorded alongside the successful write.

## Resolution in the backend

- `GET /api/agents` reads the records on-chain through the Universal Resolver (viem) and reports `registered: true` only when the name resolves, the `addr` equals the agent's configured account and the ENSIP-25 record verifies against the registry entry. Otherwise it keeps reporting `registered: false`.
- `GET /api/agents/:ensName/resolve` and `/capabilities` return the same data with the resolver address and the block it was read at.
- An MCP endpoint (`/mcp`) exposes read-only tools: `get_case`, `list_cases`, `verify_package`. No tool can change supply-chain state or propose governance actions.

## Implementation steps (each produces a real tx, recorded in `docs/DEPLOYMENTS.md`)

1. Fund the DEPLOYER with Sepolia ETH; mint MockUSDC (check the token's mint function first).
2. Register `milkchain` (commit, wait, approve, register).
3. Deploy a subregistry and a resolver proxy through the Verifiable Factory. **Open item:** the exact `deployProxy` call has not been read yet; it will be taken from the ENS "Deploying a Registry/Resolver Proxy" docs before any code is written.
4. Register the four subnames, set the resolver, write the records.
5. Register the investigator in ERC-8004, write the ENSIP-25 record.
6. Grant and exercise the delegated `agent-context` permission, including one rejected write.

## Frontend impact (Danish)

- Text keys change from `com.milkchain.role|mcp|context|registry` to ENSIP-26 `agent-context`, `agent-endpoint[mcp|web]` and ENSIP-25 `agent-registration[…]`. Role can be read from the name itself or from the context body.
- Resolution should use the Sepolia **ENSv2** Universal Resolver (`0x24e1d8e068620b647ca097f961a61055f4f42d72`). Whether his installed viem version resolves through it by default needs checking.

## Not verified yet

- The ETHGlobal ENS prize page returned HTTP 403 to automated fetches, so its exact qualification wording has **not** been read. Someone should paste the requirements; this design targets the ENSIPs above and "real resolution of real records".
- The ENS workshop transcript is not in the repository. ENSIP-28 (agent-owned accounts) has not been read.
