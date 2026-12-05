import { bytesToHex, hexToBytes, numberToBytes, type Address, type Hex } from 'viem'

/**
 * ERC-7930 interoperable address for an EVM contract, as required by the ENSIP-25 record key
 * `agent-registration[<registry>][<agentId>]`.
 *
 * Layout: version(2) | chainType(2) | chainRefLength(1) | chainRef(n) | addressLength(1) | address(20)
 * Verified against the ENSIP-25 example: mainnet ERC-8004 registry
 *   0x8004A169FB4a3325136EB29fA0ceB6D2e539a432 -> 0x000100000101148004a169fb4a3325136eb29fa0ceb6d2e539a432
 * (see erc7930.test.ts).
 */
export function erc7930Evm(chainId: number, address: Address): Hex {
  const chainRef = numberToBytes(chainId) // big-endian, minimal length
  const addr = hexToBytes(address)
  if (addr.length !== 20) throw new Error('expected a 20-byte EVM address')
  const out = new Uint8Array(2 + 2 + 1 + chainRef.length + 1 + 20)
  out.set([0x00, 0x01], 0) // version 1
  out.set([0x00, 0x00], 2) // chain type: EIP-155
  out[4] = chainRef.length
  out.set(chainRef, 5)
  out[5 + chainRef.length] = 20
  out.set(addr, 6 + chainRef.length)
  return bytesToHex(out).toLowerCase() as Hex
}

/** ENSIP-25 text-record key linking an ENS name to an agent registry entry. */
export const agentRegistrationKey = (chainId: number, registry: Address, agentId: bigint | number | string) => `agent-registration[${erc7930Evm(chainId, registry)}][${agentId}]`
