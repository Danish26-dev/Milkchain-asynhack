/**
 * ENS agent records, using the standard keys Omkar published on Sepolia (docs/ENS_INTEGRATION.md):
 *   - agent-context            ENSIP-26 agent context
 *   - agent-endpoint[mcp]      ENSIP-26 MCP endpoint
 *   - agent-endpoint[web]      ENSIP-26 web endpoint (published once the frontend URL exists)
 *   - agent-registration[<ERC-7930 registry>][<agentId>]   ENSIP-25 link to an ERC-8004 registry
 */
export const AGENT_CONTEXT_KEY = 'agent-context'
export const AGENT_MCP_KEY = 'agent-endpoint[mcp]'
export const AGENT_WEB_KEY = 'agent-endpoint[web]'

export type RegistryRef = { chainId: number; registry: `0x${string}`; agentId: string }

/** Parses a CAIP-style registry id from GET /agents, e.g. eip155:11155111:0x8004…9e#11836. */
export function parseRegistryId(id: string | null | undefined): RegistryRef | null {
  const m = id?.match(/^eip155:(\d+):(0x[0-9a-fA-F]{40})#(\d+)$/)
  return m ? { chainId: Number(m[1]), registry: m[2] as `0x${string}`, agentId: m[3] } : null
}

/**
 * ERC-7930 interoperable address for an EVM contract: version 0x0001, chain type 0x0000 (eip155),
 * chain reference length + minimal big-endian chain id, address length + address.
 */
export function erc7930(chainId: number, address: string): string {
  let hex = chainId.toString(16)
  if (hex.length % 2) hex = `0${hex}`
  const addr = address.toLowerCase().replace(/^0x/, '')
  const len = (n: number) => n.toString(16).padStart(2, '0')
  return `0x0001` + `0000` + len(hex.length / 2) + hex + len(addr.length / 2) + addr
}

/** ENSIP-25 text key that links a name to its ERC-8004 registration. */
export function agentRegistrationKey(ref: RegistryRef) {
  return `agent-registration[${erc7930(ref.chainId, ref.registry)}][${ref.agentId}]`
}
