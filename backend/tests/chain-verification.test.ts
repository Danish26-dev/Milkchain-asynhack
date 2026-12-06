import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { keccak256, toHex, type Hex } from 'viem'
import { createApp } from '../src/app.ts'
import { loadConfig } from '../src/config.ts'
import { AGENT_ACCOUNTS, CONTRACTS, PRINCIPALS } from '../src/integrations/agent-accounts.ts'
import { ChainRecords } from '../src/integrations/chain-records.ts'
import type { ChainSnapshot, ChainVerifierLike } from '../src/integrations/chain-verifier.ts'
import { buildWorld } from '../src/simulation/scenario.ts'
import { analyze } from '../src/investigation/analyzer.ts'
import { ensStub } from './ens-stub.ts'

/**
 * The self-check must PASS when the chain agrees with the API and FAIL when it does not.
 * Snapshots here mirror the live Sepolia state (verified with scripts/verify-live.mjs); the
 * tampered variants prove each check can actually fail.
 */
const config = loadConfig({ NODE_ENV: 'test' })
const records = ChainRecords.load()
const { world } = buildWorld(config)
const [theCase] = analyze(world)

function honest(): ChainSnapshot {
  const receipts = Object.fromEntries(records.entries.filter((e) => e.kind === 'transaction' && e.hash).map((e) => [e.hash!, { status: e.status!, block: e.block ?? 0 }]))
  return {
    checkedAt: new Date().toISOString(),
    blockNumber: 1,
    receipts,
    account: {
      address: CONTRACTS.governedAccount,
      owner: PRINCIPALS.officer,
      broadcasters: [PRINCIPALS.broadcaster],
      recovery: PRINCIPALS.recovery,
      timeLockSec: 86400,
      roles: { PROCESSOR_AGENT_ROLE: [AGENT_ACCOUNTS['processor.milkchain.eth']], DISTRIBUTOR_AGENT_ROLE: [AGENT_ACCOUNTS['distributor.milkchain.eth']], INVESTIGATOR_AGENT_ROLE: [AGENT_ACCOUNTS['investigator.milkchain.eth']] },
    },
    registry: {
      address: CONTRACTS.registry,
      governor: CONTRACTS.governedAccount,
      lotRoots: { 'MC-BLR-2026-001': world.lots.get('MC-BLR-2026-001')!.merkleRoot!, 'MC-BLR-2026-002': `0x${'0'.repeat(64)}` as Hex },
      labEvidence: { 'MB-BLR-2026-001': world.tests.get('QT-001')!.evidenceHash as Hex },
      proposals: [{ caseId: theCase.caseId, evidenceRoot: keccak256(toHex(JSON.stringify(theCase.evidence.map((e) => e.id).sort()))), action: 'x', proposedAt: 1 }],
    },
  }
}

let snap: ChainSnapshot = honest()
const verifier: ChainVerifierLike = { snapshot: () => snap, lastError: () => null }
let server: Server
let base: string

beforeAll(async () => {
  const { app } = await createApp(config, { ens: ensStub(), generate: null, verifier })
  await new Promise<void>((res) => {
    server = app.listen(0, res)
  })
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
})
afterAll(() => new Promise((res) => server.close(res)))

const check = async () => (await fetch(`${base}/chain/verification`)).json() as Promise<{ passed: boolean; checks: { check: string; pass: boolean }[] }>
const failing = async () => (await check()).checks.filter((c) => !c.pass).map((c) => c.check)

describe('GET /chain/verification', () => {
  it('passes every check when the chain agrees', async () => {
    snap = honest()
    const v = await check()
    expect(v.passed).toBe(true)
    expect(v.checks.length).toBeGreaterThanOrEqual(10)
  })

  it('fails when the on-chain lot root differs from the backend root', async () => {
    snap = honest()
    snap.registry.lotRoots['MC-BLR-2026-001'] = keccak256(toHex('tampered'))
    expect(await failing()).toEqual(['Lot MC-BLR-2026-001 root on-chain equals the backend Merkle root'])
  })

  it('fails when the registry governor or owner is wrong', async () => {
    snap = honest()
    snap.registry.governor = PRINCIPALS.broadcaster
    snap.account.owner = PRINCIPALS.broadcaster
    expect(await failing()).toEqual(expect.arrayContaining(['Registry is governed only by the Bloxchain account', 'Governed account owner is the food-safety officer']))
  })

  it('fails when a Bloxchain role is held by an address other than the one ENS resolves to', async () => {
    snap = honest()
    snap.account.roles.DISTRIBUTOR_AGENT_ROLE = [PRINCIPALS.broadcaster]
    expect(await failing()).toEqual(['DISTRIBUTOR_AGENT_ROLE is held by the address distributor.milkchain.eth resolves to'])
  })

  it('fails when a logged transaction is missing on-chain or has another status', async () => {
    snap = honest()
    const first = Object.keys(snap.receipts)[0]
    snap.receipts[first] = null
    expect((await failing()).some((c) => c.startsWith('All '))).toBe(true)
  })

  it('serves governance roles read from the chain snapshot', async () => {
    snap = honest()
    const g = await (await fetch(`${base}/governance`)).json()
    expect(g.rolesSource).toMatch(/read from the governed account/)
    expect(g.executions.every((e: { confirmedOnChain: boolean }) => e.confirmedOnChain === true)).toBe(true)
  })
})
