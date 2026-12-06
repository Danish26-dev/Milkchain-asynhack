import { describe, expect, it } from 'vitest'
import { agentRegistrationKey, erc7930, parseRegistryId } from './ensAgent'

describe('ENS agent record keys', () => {
  it('encodes the Sepolia ERC-8004 registry as ERC-7930', () => {
    expect(erc7930(11155111, '0x8004A818BFB912233c491871b3d84c89A494BD9e')).toBe('0x0001000003aa36a7148004a818bfb912233c491871b3d84c89a494bd9e')
  })

  it('builds the exact ENSIP-25 key Omkar published for agent 11836', () => {
    const ref = parseRegistryId('eip155:11155111:0x8004A818BFB912233c491871b3d84c89A494BD9e#11836')
    expect(ref).toEqual({ chainId: 11155111, registry: '0x8004A818BFB912233c491871b3d84c89A494BD9e', agentId: '11836' })
    // the key recorded in docs/deployments.json
    expect(agentRegistrationKey(ref!)).toBe('agent-registration[0x0001000003aa36a7148004a818bfb912233c491871b3d84c89a494bd9e][11836]')
  })

  it('encodes a one-byte chain id', () => {
    expect(erc7930(1, '0x0000000000000000000000000000000000000001')).toBe('0x000100000101140000000000000000000000000000000000000001')
  })

  it('rejects malformed registry ids', () => {
    expect(parseRegistryId(null)).toBeNull()
    expect(parseRegistryId('eip155:11155111:0x123#1')).toBeNull()
    expect(parseRegistryId('11836')).toBeNull()
  })
})
