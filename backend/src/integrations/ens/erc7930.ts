import { bytesToHex, hexToBytes, numberToBytes, type Address, type Hex } from 'viem'

/**
 * ERC-7930 interoperable address for an EVM chain, version 1.
 *
 * Layout: version(2) | chainType(2) | chainRefLength(1) | chainRef(n) | addressLength(1) | address(m)
 *   - with a 20-byte address: identifies a contract on a chain (ENSIP-25 registry key, ENSIP-31 token)
 *   - with `address = null` (length 0): a Chain Identifier, i.e. the chain's native asset (ENSIP-31)
 * Verified against the ENSIP-25 and ENSIP-31 examples byte for byte (see erc7930.test.ts).
 */
export function erc7930Evm(chainId: number, address: Address | null): Hex {
  const chainRef = numberToBytes(chainId) // big-endian, minimal length
  const addr = address ? hexToBytes(address) : new Uint8Array(0)
  if (address && addr.length !== 20) throw new Error('expected a 20-byte EVM address')
  const out = new Uint8Array(2 + 2 + 1 + chainRef.length + 1 + addr.length)
  out.set([0x00, 0x01], 0) // version 1
  out.set([0x00, 0x00], 2) // chain type: EIP-155
  out[4] = chainRef.length
  out.set(chainRef, 5)
  out[5 + chainRef.length] = addr.length
  out.set(addr, 6 + chainRef.length)
  return bytesToHex(out).toLowerCase() as Hex
}

/** Parses one ERC-7930 v1 EVM entry starting at `offset`. Returns null if malformed. */
export function parseErc7930(bytes: Uint8Array, offset: number): { chainId: number; address: Address | null; length: number } | null {
  if (offset + 6 > bytes.length) return null
  if (bytes[offset] !== 0x00 || bytes[offset + 1] !== 0x01 || bytes[offset + 2] !== 0x00 || bytes[offset + 3] !== 0x00) return null
  const refLen = bytes[offset + 4]
  if (refLen === 0 || refLen > 32 || offset + 5 + refLen + 1 > bytes.length) return null
  let chainId = 0
  for (let i = 0; i < refLen; i++) chainId = chainId * 256 + bytes[offset + 5 + i]
  const addrLen = bytes[offset + 5 + refLen]
  if (addrLen !== 0 && addrLen !== 20) return null
  const start = offset + 6 + refLen
  if (start + addrLen > bytes.length) return null
  const address = addrLen ? (bytesToHex(bytes.slice(start, start + addrLen)) as Address) : null
  return { chainId, address, length: 6 + refLen + addrLen }
}

/** ENSIP-25 text-record key linking an ENS name to an agent registry entry. */
export const agentRegistrationKey = (chainId: number, registry: Address, agentId: bigint | number | string) => `agent-registration[${erc7930Evm(chainId, registry)}][${agentId}]`
