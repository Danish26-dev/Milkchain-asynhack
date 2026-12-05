import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import { createEVM, type EVM } from '@ethereumjs/evm'
import { Common, Hardfork, Mainnet } from '@ethereumjs/common'
import { createAddressFromString } from '@ethereumjs/util'
import { decodeFunctionResult, encodeDeployData, encodeFunctionData, keccak256, toHex, type Abi, type Address, type Hex } from 'viem'

// Runs the compiled MilkChainRegistry in an in-process EVM to guard the access rules locally.
// Behaviour on the real chain is verified separately by the Sepolia deployment's read-backs.
const artifact = JSON.parse(readFileSync(fileURLToPath(new URL('../../contracts/build/MilkChainRegistry.json', import.meta.url)), 'utf8')) as { abi: Abi; bytecode: Hex }

const deployer = '0x00000000000000000000000000000000000000d1' as Address
const governor = '0x00000000000000000000000000000000000000a1' as Address
const stranger = '0x00000000000000000000000000000000000000b2' as Address
const ZERO = '0x0000000000000000000000000000000000000000' as Address
const root = keccak256(toHex('merkle-root'))
const hash = keccak256(toHex('evidence'))

let evm: EVM
let registry: Address

const bytes = (hex: Hex) => Uint8Array.from(Buffer.from(hex.slice(2), 'hex'))

async function call(from: Address, functionName: string, args: unknown[] = []) {
  const data = encodeFunctionData({ abi: artifact.abi, functionName, args } as never)
  const r = await evm.runCall({ caller: createAddressFromString(from), to: createAddressFromString(registry), data: bytes(data), gasLimit: 10_000_000n })
  const reverted = !!r.execResult.exceptionError
  const ret = `0x${Buffer.from(r.execResult.returnValue).toString('hex')}` as Hex
  return { reverted, value: reverted || ret === '0x' ? undefined : decodeFunctionResult({ abi: artifact.abi, functionName, data: ret } as never) }
}
const read = async (fn: string, args: unknown[] = []) => (await call(deployer, fn, args)).value

beforeAll(async () => {
  evm = await createEVM({ common: new Common({ chain: Mainnet, hardfork: Hardfork.Cancun }) })
  const data = encodeDeployData({ abi: artifact.abi, bytecode: artifact.bytecode, args: [] })
  const r = await evm.runCall({ caller: createAddressFromString(deployer), data: bytes(data), gasLimit: 10_000_000n })
  expect(r.execResult.exceptionError).toBeUndefined()
  registry = r.createdAddress!.toString() as Address
})

describe('MilkChainRegistry access control', () => {
  it('rejects every write before a governor is bound', async () => {
    expect((await call(governor, 'registerLot', ['MC-BLR-2026-001', root])).reverted).toBe(true)
    expect(await read('batchRoot', ['MC-BLR-2026-001'])).toBe(`0x${'0'.repeat(64)}`)
  })

  it('only the deployer can bind the governor, and only once', async () => {
    expect((await call(stranger, 'bindGovernor', [governor])).reverted).toBe(true)
    expect((await call(deployer, 'bindGovernor', [ZERO])).reverted).toBe(true)
    expect((await call(deployer, 'bindGovernor', [governor])).reverted).toBe(false)
    expect(String(await read('governor')).toLowerCase()).toBe(governor)
    expect((await call(deployer, 'bindGovernor', [stranger])).reverted).toBe(true)
    expect(String(await read('governor')).toLowerCase()).toBe(governor)
  })

  it('the deployer has no write power after binding', async () => {
    expect((await call(deployer, 'registerLot', ['MC-BLR-2026-009', root])).reverted).toBe(true)
  })

  it('a non-governor cannot write any commitment', async () => {
    for (const [fn, args] of [
      ['registerLot', ['MC-BLR-2026-002', root]],
      ['commitLabEvidence', ['MB-BLR-2026-001', hash]],
      ['recordShipment', ['MC-SHP-0001', hash]],
      ['proposeInvestigationAction', ['MC-CASE-2026-001', root, 'Flag identities']],
    ] as const) {
      expect((await call(stranger, fn, [...args])).reverted, fn).toBe(true)
    }
  })
})

describe('MilkChainRegistry commitments (via the governor)', () => {
  it('registers a lot root readable by the frontend call', async () => {
    expect((await call(governor, 'registerLot', ['MC-BLR-2026-001', root])).reverted).toBe(false)
    expect(await read('batchRoot', ['MC-BLR-2026-001'])).toBe(root)
  })

  it('is write-once: a lot root cannot be overwritten', async () => {
    expect((await call(governor, 'registerLot', ['MC-BLR-2026-001', hash])).reverted).toBe(true)
    expect(await read('batchRoot', ['MC-BLR-2026-001'])).toBe(root)
  })

  it('lab evidence is write-once so it cannot be modified later', async () => {
    expect((await call(governor, 'commitLabEvidence', ['MB-BLR-2026-001', hash])).reverted).toBe(false)
    expect((await call(governor, 'commitLabEvidence', ['MB-BLR-2026-001', root])).reverted).toBe(true)
    expect(await read('labEvidence', ['MB-BLR-2026-001'])).toBe(hash)
  })

  it('rejects empty identifiers', async () => {
    expect((await call(governor, 'registerLot', ['', root])).reverted).toBe(true)
  })

  it('records shipments and investigation proposals', async () => {
    expect((await call(governor, 'recordShipment', ['MC-SHP-0001', hash])).reverted).toBe(false)
    expect(await read('shipmentHash', ['MC-SHP-0001'])).toBe(hash)
    expect((await call(governor, 'proposeInvestigationAction', ['MC-CASE-2026-001', root, 'Flag identities'])).reverted).toBe(false)
    expect(await read('proposalCount')).toBe(1n)
    const p = (await read('proposalAt', [0n])) as readonly unknown[]
    expect(p.slice(0, 3)).toEqual(['MC-CASE-2026-001', root, 'Flag identities'])
  })
})
