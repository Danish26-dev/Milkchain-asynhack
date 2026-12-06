import { describe, expect, it } from 'vitest'
import { hexToBytes } from 'viem'
import { agentRegistrationKey, erc7930Evm, parseErc7930 } from './erc7930.ts'

describe('ERC-7930 / ENSIP-25 key encoding', () => {
  it('reproduces the ENSIP-25 mainnet example exactly', () => {
    expect(erc7930Evm(1, '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432')).toBe('0x000100000101148004a169fb4a3325136eb29fa0ceb6d2e539a432')
    expect(agentRegistrationKey(1, '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432', 167)).toBe('agent-registration[0x000100000101148004a169fb4a3325136eb29fa0ceb6d2e539a432][167]')
  })

  it('encodes the Sepolia chain id (0xaa36a7) in 3 bytes', () => {
    const hex = erc7930Evm(11155111, '0x8004A818BFB912233c491871b3d84c89A494BD9e')
    expect(hex).toBe('0x0001000003aa36a714' + '8004a818bfb912233c491871b3d84c89a494bd9e')
  })

  it('reproduces the ENSIP-31 example entries (token on Base, native ETH)', () => {
    expect(erc7930Evm(8453, '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913')).toBe('0x0001000002210514833589fcd6edb6e08f4c7c32d4f71b54bda02913')
    expect(erc7930Evm(1, null)).toBe('0x000100000101' + '00')
  })

  it('parses entries back, including a zero-length native-asset address', () => {
    const b = hexToBytes('0x00010000010114a0b86991c6218b36c1d19d4a2e9eb0ce3606eb480001000002210514833589fcd6edb6e08f4c7c32d4f71b54bda0291300010000010100')
    const a = parseErc7930(b, 0)!
    expect(a).toMatchObject({ chainId: 1, address: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', length: 27 })
    const c = parseErc7930(b, 27)!
    expect(c).toMatchObject({ chainId: 8453, length: 28 })
    expect(parseErc7930(b, 55)).toMatchObject({ chainId: 1, address: null, length: 7 })
    expect(parseErc7930(hexToBytes('0x0002'), 0)).toBeNull()
  })

  it('rejects a malformed address', () => {
    expect(() => erc7930Evm(1, '0x1234' as `0x${string}`)).toThrow()
  })
})
