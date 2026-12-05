import { describe, expect, it } from 'vitest'
import { agentRegistrationKey, erc7930Evm } from './erc7930.ts'

describe('ERC-7930 / ENSIP-25 key encoding', () => {
  it('reproduces the ENSIP-25 mainnet example exactly', () => {
    expect(erc7930Evm(1, '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432')).toBe('0x000100000101148004a169fb4a3325136eb29fa0ceb6d2e539a432')
    expect(agentRegistrationKey(1, '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432', 167)).toBe('agent-registration[0x000100000101148004a169fb4a3325136eb29fa0ceb6d2e539a432][167]')
  })

  it('encodes the Sepolia chain id (0xaa36a7) in 3 bytes', () => {
    const hex = erc7930Evm(11155111, '0x8004A818BFB912233c491871b3d84c89A494BD9e')
    expect(hex).toBe('0x0001000003aa36a714' + '8004a818bfb912233c491871b3d84c89a494bd9e')
  })

  it('rejects a malformed address', () => {
    expect(() => erc7930Evm(1, '0x1234' as `0x${string}`)).toThrow()
  })
})
