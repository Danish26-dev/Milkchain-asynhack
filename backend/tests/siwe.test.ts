import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { createSiweMessage } from 'viem/siwe'
import { createApp } from '../src/app.ts'
import { loadConfig } from '../src/config.ts'
import { SiweAuth, rolesFor } from '../src/auth/siwe.ts'
import { AGENT_ACCOUNTS, PRINCIPALS } from '../src/integrations/agent-accounts.ts'

const config = loadConfig({ NODE_ENV: 'test' })
const ens = { address: async () => null, text: async () => null }
let server: Server
let base: string
let host: string

beforeAll(async () => {
  const { app } = await createApp(config, { ens, generate: null })
  await new Promise<void>((res) => {
    server = app.listen(0, res)
  })
  host = `127.0.0.1:${(server.address() as AddressInfo).port}`
  base = `http://${host}/api`
})
afterAll(() => new Promise((res) => server.close(res)))

const wallet = privateKeyToAccount(generatePrivateKey())
const nonce = async () => (await (await fetch(`${base}/auth/nonce`)).json()).nonce as string
const message = (n: string, over: Partial<Parameters<typeof createSiweMessage>[0]> = {}) =>
  createSiweMessage({ address: wallet.address, chainId: 11155111, domain: host, nonce: n, uri: `http://${host}`, version: '1', statement: 'Sign in to Milk Chain', issuedAt: new Date(), ...over })
const verify = (m: string, signature: string) => fetch(`${base}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: m, signature }) })
const asOfficer = (token: string) => fetch(`${base}/investigations/analyze`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })

describe('Sign-In with Ethereum', () => {
  it('signs in a wallet end to end, with roles taken from the address', async () => {
    const m = message(await nonce())
    const r = await verify(m, await wallet.signMessage({ message: m }))
    expect(r.status).toBe(200)
    const body = await r.json()
    expect(body.address).toBe(wallet.address)
    expect(body.roles).toEqual([])
    expect(body.token).toMatch(/^mcs1\./)
    const s = await (await fetch(`${base}/auth/session`, { headers: { Authorization: `Bearer ${body.token}` } })).json()
    expect(s.address).toBe(wallet.address)
    // A wallet with no role is authenticated but not authorised.
    expect((await asOfficer(body.token)).status).toBe(403)
  })

  it('never accepts a nonce twice', async () => {
    const m = message(await nonce())
    const sig = await wallet.signMessage({ message: m })
    expect((await verify(m, sig)).status).toBe(200)
    expect((await verify(m, sig)).status).toBe(401)
  })

  it('rejects a wrong domain, wrong chain, unknown nonce and a forged signature', async () => {
    for (const [over, code] of [
      [{ domain: 'evil.example' }, 'domain_mismatch'],
      [{ chainId: 1 }, 'wrong_chain'],
    ] as const) {
      const m = message(await nonce(), over)
      const r = await verify(m, await wallet.signMessage({ message: m }))
      expect(r.status).toBe(401)
      expect((await r.json()).code).toBe(code)
    }
    const unknown = message('abcdefgh12345678')
    expect((await (await verify(unknown, await wallet.signMessage({ message: unknown }))).json()).code).toBe('bad_nonce')
    const m = message(await nonce())
    const other = privateKeyToAccount(generatePrivateKey())
    expect((await (await verify(m, await other.signMessage({ message: m }))).json()).code).toBe('bad_signature')
  })

  it('maps only the officer and processor agent wallets to roles', () => {
    expect(rolesFor(PRINCIPALS.officer)).toEqual(['food_safety_officer'])
    expect(rolesFor(AGENT_ACCOUNTS['processor.milkchain.eth'])).toEqual(['processor'])
    expect(rolesFor(AGENT_ACCOUNTS['distributor.milkchain.eth'])).toEqual([])
    expect(rolesFor(wallet.address)).toEqual([])
  })

  it('an officer session can use officer endpoints but not admin ones', async () => {
    const signer = new SiweAuth(config.QR_TOKEN_SECRET, config.SESSION_TTL_MIN, null)
    const token = signer.sign({ address: PRINCIPALS.officer, roles: ['food_safety_officer'], exp: Math.floor(Date.now() / 1000) + 600 })
    expect((await asOfficer(token)).status).toBe(200)
    expect((await fetch(`${base}/simulation/reset`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })).status).toBe(403)
  })

  it('rejects tampered and expired session tokens', async () => {
    const signer = new SiweAuth(config.QR_TOKEN_SECRET, 60, null)
    const good = signer.sign({ address: wallet.address, roles: [], exp: Math.floor(Date.now() / 1000) + 600 })
    const [v, , mac] = good.split('.')
    const forgedBody = Buffer.from(JSON.stringify({ address: wallet.address, roles: ['food_safety_officer'], exp: 9_999_999_999 })).toString('base64url')
    expect((await asOfficer(`${v}.${forgedBody}.${mac}`)).status).toBe(401)
    const expired = signer.sign({ address: PRINCIPALS.officer, roles: ['food_safety_officer'], exp: Math.floor(Date.now() / 1000) - 1 })
    expect((await asOfficer(expired)).status).toBe(401)
    // A token signed with a different server secret is worthless here.
    const otherServer = new SiweAuth('a-completely-different-secret', 60, null).sign({ address: PRINCIPALS.officer, roles: ['food_safety_officer'], exp: 9_999_999_999 })
    expect((await asOfficer(otherServer)).status).toBe(401)
  })

  it('the wallet lookup reports the officer role for the UI', async () => {
    const me = await (await fetch(`${base}/participants/by-address/${PRINCIPALS.officer}`)).json()
    expect(me.roles).toEqual(['food_safety_officer'])
    const proc = await (await fetch(`${base}/participants/by-address/${AGENT_ACCOUNTS['processor.milkchain.eth']}`)).json()
    expect(proc).toMatchObject({ participantId: 'PROC-01', roles: ['processor'] })
  })
})
