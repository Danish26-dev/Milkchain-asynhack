import { decodeAbiParameters, encodeAbiParameters, hashTypedData, hexToBytes, isAddressEqual, namehash, parseAbi, recoverTypedDataAddress, size, type Address, type Hex, type PublicClient } from 'viem'
import { erc7930Evm, parseErc7930 } from './erc7930.ts'

/**
 * ENSIP-28 (Name Owned Accounts) and ENSIP-31 (Payment Preferences), both stored as ENSIP-24 data records.
 * Spec: https://docs.ens.domains/ensip/28 and https://docs.ens.domains/ensip/31
 */

/* ------------------------------ ENSIP-28 ------------------------------ */

export const accountsKey = (chainId: number) => `accounts[${chainId}]`
export const proofKey = (chainId: number, account: Address) => `accounts[${chainId}][${account.toLowerCase()}]`
export const ACCOUNTS_CHAINS_KEY = 'accounts-chains'
export const MAX_PROOF_WINDOW_SEC = 2 * 365 * 24 * 3600

export const consentTypes = {
  Consent: [
    { name: 'node', type: 'bytes32' },
    { name: 'accountChainId', type: 'uint256' },
    { name: 'account', type: 'address' },
    { name: 'expiresAt', type: 'uint256' },
  ],
} as const

/** `recordsChainId` is the chain the name's records live on (Sepolia here). */
export const consentDomain = (recordsChainId: number) => ({ name: 'ENS Name Owned Accounts', version: '1', chainId: recordsChainId }) as const

export const consentMessage = (name: string, accountChainId: number, account: Address, expiresAt: bigint) => ({ node: namehash(name), accountChainId: BigInt(accountChainId), account, expiresAt })

export const encodeAccounts = (accounts: Address[]): Hex => encodeAbiParameters(accounts.map(() => ({ type: 'address' })), accounts)
export const encodeProof = (expiresAt: bigint, signature: Hex): Hex => encodeAbiParameters([{ type: 'uint256' }, { type: 'bytes' }], [expiresAt, signature])

export function decodeAccounts(value: Hex): Address[] | null {
  const n = size(value)
  if (n === 0 || n % 32 !== 0) return null
  return decodeAbiParameters(Array.from({ length: n / 32 }, () => ({ type: 'address' as const })), value) as Address[]
}

export type OwnedAccount = { account: Address; verified: boolean; expiresAt: number | null; method: 'ecrecover' | 'erc1271' | null; reason: string | null }

const erc1271 = parseAbi(['function isValidSignature(bytes32 hash, bytes signature) view returns (bytes4)'])

/**
 * The ENSIP-28 verification procedure: each listed account is checked independently; an account that
 * fails any step is reported unverified and never presented as owned.
 */
export async function verifyOwnedAccounts(opts: {
  name: string
  recordsChainId: number
  accountChainId: number
  readData: (key: string) => Promise<Hex | null>
  client: PublicClient
  now?: number
}): Promise<OwnedAccount[]> {
  const now = opts.now ?? Math.floor(Date.now() / 1000)
  const listed = await opts.readData(accountsKey(opts.accountChainId))
  const accounts = listed && listed !== '0x' ? decodeAccounts(listed) : null
  if (!accounts) return []
  return Promise.all(
    accounts.map(async (account): Promise<OwnedAccount> => {
      const fail = (reason: string, expiresAt: number | null = null): OwnedAccount => ({ account, verified: false, expiresAt, method: null, reason })
      const raw = await opts.readData(proofKey(opts.accountChainId, account))
      if (!raw || raw === '0x') return fail('no consent proof record')
      let expiresAt: bigint, signature: Hex
      try {
        ;[expiresAt, signature] = decodeAbiParameters([{ type: 'uint256' }, { type: 'bytes' }], raw) as [bigint, Hex]
      } catch {
        return fail('malformed proof record')
      }
      const exp = Number(expiresAt)
      if (expiresAt === 0n) return fail('expiresAt is zero', exp)
      if (signature === '0x') return fail('empty signature', exp)
      if (now >= exp) return fail('consent expired', exp)
      if (exp - now > MAX_PROOF_WINDOW_SEC) return fail('expiresAt is more than two years away', exp)
      const message = consentMessage(opts.name, opts.accountChainId, account, expiresAt)
      const typed = { domain: consentDomain(opts.recordsChainId), types: consentTypes, primaryType: 'Consent' as const, message }
      const code = await opts.client.getCode({ address: account }).catch(() => undefined)
      if (code && code !== '0x') {
        const digest = hashTypedData(typed)
        const magic = await opts.client.readContract({ address: account, abi: erc1271, functionName: 'isValidSignature', args: [digest, signature] }).catch(() => null)
        return magic === '0x1626ba7e' ? { account, verified: true, expiresAt: exp, method: 'erc1271', reason: null } : fail('ERC-1271 rejected the signature', exp)
      }
      const signer = await recoverTypedDataAddress({ ...typed, signature }).catch(() => null)
      if (!signer || signer === '0x0000000000000000000000000000000000000000' || !isAddressEqual(signer, account)) return fail('signature does not recover to the account', exp)
      return { account, verified: true, expiresAt: exp, method: 'ecrecover', reason: null }
    }),
  )
}

/* ------------------------------ ENSIP-31 ------------------------------ */

export const PAYMENT_KEY = 'payment-preference'

export type PaymentEntry = { chainId: number; token: Address | null }

export const encodePaymentPreference = (entries: PaymentEntry[]): Hex => `0x${entries.map((e) => erc7930Evm(e.chainId, e.token).slice(2)).join('')}` as Hex

/** Returns the entries, or null if any entry is malformed (the whole record is then ignored, per the spec). */
export function parsePaymentPreference(value: Hex | null): PaymentEntry[] | null {
  if (!value || value === '0x') return []
  const bytes = hexToBytes(value)
  const out: PaymentEntry[] = []
  for (let off = 0; off < bytes.length; ) {
    const e = parseErc7930(bytes, off)
    if (!e) return null
    out.push({ chainId: e.chainId, token: e.address })
    off += e.length
  }
  return out
}
