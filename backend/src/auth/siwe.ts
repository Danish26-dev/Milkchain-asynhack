import { createHmac, timingSafeEqual } from 'node:crypto'
import { getAddress, verifyMessage, type Address, type Hex } from 'viem'
import { generateSiweNonce, parseSiweMessage, validateSiweMessage } from 'viem/siwe'
import { AGENT_ACCOUNTS, PRINCIPALS, SEPOLIA } from '../integrations/agent-accounts.ts'

/**
 * Sign-In with Ethereum (EIP-4361) for privileged API actions.
 *
 * 1. GET  /auth/nonce   -> one-time nonce (5 min, single use)
 * 2. the wallet signs a SIWE message containing that nonce (no gas, no transaction)
 * 3. POST /auth/verify  -> the server checks domain, chain, nonce, time window and signature, then
 *                          issues a short-lived session token bound to the address and its roles.
 *
 * Roles come from the address, never from the client. Only EOA signatures are verified (offline,
 * via ecrecover); smart-contract wallets (ERC-1271) are not supported.
 */
export type ApiRole = 'administrator' | 'food_safety_officer' | 'processor'
export type Session = { address: Address; roles: ApiRole[]; exp: number }

/** Wallet → API roles. The officer wallet is the Bloxchain Owner; the processor agent wallet is its Sepolia account. */
export function rolesFor(address: Address): ApiRole[] {
  const a = address.toLowerCase()
  const roles: ApiRole[] = []
  if (a === PRINCIPALS.officer.toLowerCase()) roles.push('food_safety_officer')
  if (a === AGENT_ACCOUNTS['processor.milkchain.eth'].toLowerCase()) roles.push('processor')
  return roles
}

export class SiweError extends Error {
  constructor(message: string, readonly code: string) {
    super(message)
  }
}

const NONCE_TTL_MS = 5 * 60_000
const MAX_NONCES = 10_000

export class SiweAuth {
  private nonces = new Map<string, number>()
  private readonly key: Buffer

  /** `secret` is domain-separated, so the QR token key and the session key never coincide. */
  constructor(secret: string, readonly sessionTtlMin: number, readonly domain: string | null) {
    this.key = createHmac('sha256', secret).update('mc-session-key:v1').digest()
  }

  issueNonce(now = Date.now()): string {
    for (const [n, exp] of this.nonces) if (exp < now) this.nonces.delete(n)
    if (this.nonces.size >= MAX_NONCES) throw new SiweError('Too many pending sign-ins. Try again shortly.', 'rate_limited')
    const nonce = generateSiweNonce()
    this.nonces.set(nonce, now + NONCE_TTL_MS)
    return nonce
  }

  /** `requestHost` is used as the expected domain when SIWE_DOMAIN is not configured. */
  async verify(message: string, signature: Hex, requestHost: string, now = new Date()): Promise<{ token: string; session: Session }> {
    let fields
    try {
      fields = parseSiweMessage(message)
    } catch {
      throw new SiweError('Not a valid Sign-In with Ethereum message.', 'bad_message')
    }
    if (!fields.address || !fields.nonce) throw new SiweError('Message is missing the address or nonce.', 'bad_message')
    const expectedDomain = this.domain ?? requestHost
    if (fields.domain !== expectedDomain) throw new SiweError(`Message domain "${fields.domain}" does not match "${expectedDomain}".`, 'domain_mismatch')
    if (fields.chainId !== SEPOLIA) throw new SiweError('Sign in on Ethereum Sepolia (chain 11155111).', 'wrong_chain')

    const exp = this.nonces.get(fields.nonce)
    if (!exp || exp < now.getTime()) throw new SiweError('Unknown or expired nonce. Request a new one.', 'bad_nonce')
    // Consume first: a nonce can never be reused, even if the signature turns out to be wrong.
    this.nonces.delete(fields.nonce)

    if (!validateSiweMessage({ message: fields, domain: expectedDomain, nonce: fields.nonce, time: now })) throw new SiweError('Message is not valid at this time.', 'expired')
    const ok = await verifyMessage({ address: fields.address, message, signature }).catch(() => false)
    if (!ok) throw new SiweError('Signature does not match the address in the message.', 'bad_signature')

    const address = getAddress(fields.address)
    const session: Session = { address, roles: rolesFor(address), exp: Math.floor(now.getTime() / 1000) + this.sessionTtlMin * 60 }
    return { token: this.sign(session), session }
  }

  sign(s: Session): string {
    const body = Buffer.from(JSON.stringify(s)).toString('base64url')
    return `mcs1.${body}.${createHmac('sha256', this.key).update(body).digest('base64url')}`
  }

  /** Returns the session for a valid, unexpired token, otherwise null. */
  read(token: string, now = Date.now()): Session | null {
    const [v, body, mac] = token.split('.')
    if (v !== 'mcs1' || !body || !mac) return null
    const expected = Buffer.from(createHmac('sha256', this.key).update(body).digest('base64url'))
    const got = Buffer.from(mac)
    if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null
    try {
      const s = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Session
      return s.exp * 1000 > now ? s : null
    } catch {
      return null
    }
  }
}
