import { describe, expect, it } from 'vitest'
import { hashDomain, keccak256, toHex, type Hex, type PublicClient } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import {
  accountsKey,
  consentDomain,
  consentMessage,
  consentTypes,
  encodeAccounts,
  encodePaymentPreference,
  encodeProof,
  parsePaymentPreference,
  proofKey,
  verifyOwnedAccounts,
} from './agent-records.ts'

const SEPOLIA = 11155111
const NAME = 'investigator.milkchain.eth'
// EOAs only: getCode returns nothing, so verification uses ecrecover.
const client = { getCode: async () => undefined, readContract: async () => null } as unknown as PublicClient

describe('ENSIP-28 encoding matches the spec', () => {
  it('uses the Consent type hash and Sepolia domain separator published in ENSIP-28', () => {
    expect(keccak256(toHex('Consent(bytes32 node,uint256 accountChainId,address account,uint256 expiresAt)'))).toBe('0x8dff32c14409d396587044aa7663b77f60b1d374ec13710f3f0acdc3a810a94d')
    const types = { EIP712Domain: [{ name: 'name', type: 'string' }, { name: 'version', type: 'string' }, { name: 'chainId', type: 'uint256' }] } as const
    const sep = consentDomain(SEPOLIA)
    expect(hashDomain({ domain: { ...sep, chainId: BigInt(sep.chainId) }, types })).toBe('0x0e8de794261382cbb6e04b05bebc36d7e32e3461ee7f992d81fb7236a1419cd6')
    expect(hashDomain({ domain: { ...consentDomain(1), chainId: 1n }, types })).toBe('0xefbd5fd6831eeaf1b039217878898cb25c5afb12a1789321e1e4b870d56bdab0')
  })

  it('encodes accounts as consecutive 32-byte words and uses lowercase proof keys', () => {
    const a = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045' as const
    expect(encodeAccounts([a])).toBe('0x000000000000000000000000d8da6bf26964af9d7eed9e03e53415d37aa96045')
    expect(proofKey(1, a)).toBe('accounts[1][0xd8da6bf26964af9d7eed9e03e53415d37aa96045]')
    expect(accountsKey(1)).toBe('accounts[1]')
  })
})

describe('ENSIP-28 verification', () => {
  const now = 1_800_000_000
  const exp = BigInt(now + 30 * 86400)

  async function records(signers: ReturnType<typeof privateKeyToAccount>[], tweak?: (acc: string) => { expiresAt?: bigint; signer?: ReturnType<typeof privateKeyToAccount>; name?: string }) {
    const map = new Map<string, Hex>()
    map.set(accountsKey(SEPOLIA), encodeAccounts(signers.map((s) => s.address)))
    for (const s of signers) {
      const t = tweak?.(s.address) ?? {}
      const e = t.expiresAt ?? exp
      const sig = await (t.signer ?? s).signTypedData({ domain: consentDomain(SEPOLIA), types: consentTypes, primaryType: 'Consent', message: consentMessage(t.name ?? NAME, SEPOLIA, s.address, e) })
      map.set(proofKey(SEPOLIA, s.address), encodeProof(e, sig))
    }
    return async (k: string) => map.get(k) ?? null
  }
  const run = (readData: (k: string) => Promise<Hex | null>) => verifyOwnedAccounts({ name: NAME, recordsChainId: SEPOLIA, accountChainId: SEPOLIA, readData, client, now })

  it('verifies accounts whose own key signed consent', async () => {
    const a = privateKeyToAccount(generatePrivateKey())
    const b = privateKeyToAccount(generatePrivateKey())
    const out = await run(await records([a, b]))
    expect(out.map((o) => o.verified)).toEqual([true, true])
    expect(out[0].method).toBe('ecrecover')
  })

  it('rejects consent signed by someone else, for another name, expired, or too far out', async () => {
    const a = privateKeyToAccount(generatePrivateKey())
    const intruder = privateKeyToAccount(generatePrivateKey())
    expect((await run(await records([a], () => ({ signer: intruder }))))[0].reason).toMatch(/does not recover/)
    expect((await run(await records([a], () => ({ name: 'other.milkchain.eth' }))))[0].verified).toBe(false)
    expect((await run(await records([a], () => ({ expiresAt: BigInt(now - 1) }))))[0].reason).toMatch(/expired/)
    expect((await run(await records([a], () => ({ expiresAt: BigInt(now + 3 * 365 * 86400) }))))[0].reason).toMatch(/two years/)
  })

  it('reports a listed account with no proof as unverified, without affecting others', async () => {
    const a = privateKeyToAccount(generatePrivateKey())
    const b = privateKeyToAccount(generatePrivateKey())
    const base = await records([a])
    const read = async (k: string) => (k === accountsKey(SEPOLIA) ? encodeAccounts([a.address, b.address]) : base(k))
    const out = await run(read)
    expect(out.map((o) => [o.verified, o.reason])).toEqual([[true, null], [false, 'no consent proof record']])
  })

  it('returns nothing when no accounts are listed', async () => {
    expect(await run(async () => null)).toEqual([])
  })
})

describe('ENSIP-31 payment preferences', () => {
  it('reproduces the ENSIP-31 example record (62 bytes)', () => {
    const v = encodePaymentPreference([
      { chainId: 1, token: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' },
      { chainId: 8453, token: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' },
      { chainId: 1, token: null },
    ])
    expect(v).toBe('0x00010000010114a0b86991c6218b36c1d19d4a2e9eb0ce3606eb480001000002210514833589fcd6edb6e08f4c7c32d4f71b54bda0291300010000010100')
    expect(parsePaymentPreference(v)).toHaveLength(3)
  })

  it('ignores the whole record if any entry is malformed', () => {
    expect(parsePaymentPreference('0x000100000101000002')).toBeNull()
    expect(parsePaymentPreference('0x')).toEqual([])
  })
})
