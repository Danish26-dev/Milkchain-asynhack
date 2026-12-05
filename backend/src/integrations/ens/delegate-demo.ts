import { decodeErrorResult, encodeFunctionData, keccak256, parseAbi, toHex, type Address, type Hex } from 'viem'
import { packetToBytes } from 'viem/ens'
import { addressOf, publicClient, sendAndRecord, wallet } from '../common.ts'
import { ENS, registryAbi, resolverAbi, ROLE_SET_TEXT } from './contracts.ts'
import { ensText } from './resolve.ts'

/**
 * ENSv2 delegated permissions demo (Enhanced Access Control on the Permissioned Resolver).
 *
 *   1. The project owner grants the investigator agent ROLE_SET_TEXT for ONE key: `agent-context`.
 *   2. ALLOWED   - the investigator updates its own agent-context. Succeeds on-chain.
 *   3. REJECTED  - the investigator tries to change a different key (`description`). Mined and reverted.
 *   4. REJECTED  - the distributor agent, which holds no role, tries to change `agent-context`. Mined and reverted.
 *
 * Rejected writes are sent with an explicit gas limit so they are mined and have a real transaction
 * hash instead of being dropped at gas estimation. Run: npm run ens:delegate
 *
 * Known limit (ENSv2 design, documented upstream): resolver roles are per resolver instance, not per
 * name, so this grant covers `agent-context` on every name this resolver serves, not only the
 * investigator's. See docs/ENS_INTEGRATION.md.
 */
const eacErrors = parseAbi(['error EACUnauthorizedAccountRoles(uint256 resource, uint256 roleBitmap, address account)'])
const NAME = 'investigator.milkchain.eth'
const KEY = 'agent-context'
const OTHER_KEY = 'description'

const resolver = (await publicClient.readContract({ address: ENS.ethRegistry, abi: registryAbi, functionName: 'getResolver', args: ['milkchain'] })) as Address
const dns = toHex(packetToBytes(NAME))
const investigator = addressOf('INVESTIGATOR_AGENT')
const resource = BigInt(keccak256(toHex(KEY)))

// 1. grant (idempotent)
const granted = await publicClient.readContract({ address: resolver, abi: resolverAbi, functionName: 'hasRoles', args: [resource, ROLE_SET_TEXT, investigator] })
if (!granted) {
  const owner = wallet('DEPLOYER')
  const setter = encodeFunctionData({ abi: resolverAbi, functionName: 'setText', args: ['0x', KEY, ''] })
  await sendAndRecord(`ENSv2 grant setText(${KEY}) only to the investigator agent`, () => owner.writeContract({ account: owner.account!, chain: owner.chain, address: resolver, abi: resolverAbi, functionName: 'grantSetterRoles', args: [setter, investigator] }), { key: KEY, grantee: investigator })
} else console.log(`skip grant: investigator already holds setText(${KEY})`)

const agent = wallet('INVESTIGATOR_AGENT')
const distributor = wallet('DISTRIBUTOR_AGENT')

/**
 * `expectReject` writes are sent with a fixed gas limit so a failure is mined and has a real hash
 * instead of being dropped at gas estimation. Permitted writes use a real gas estimate: the
 * agent-context value is ~700 bytes of storage, which a fixed limit can run out of (this happened
 * once with 300k; see docs/deployments.json).
 */
async function tryWrite(w: ReturnType<typeof wallet>, key: string, value: string, expectReject: boolean) {
  const why = await publicClient.simulateContract({ account: w.account!, address: resolver, abi: resolverAbi, functionName: 'setText', args: [dns, key, value] }).then(
    () => 'would succeed',
    (e: { cause?: { raw?: Hex; data?: Hex }; message: string }) => {
      const raw = e.cause?.raw ?? e.cause?.data
      try {
        const d = decodeErrorResult({ abi: eacErrors, data: raw! })
        return `${d.errorName}(roleBitmap=${d.args[1]}, account=${d.args[2]})`
      } catch {
        return e.message.split('\n')[0]
      }
    },
  )
  const base = { account: w.account!, chain: w.chain, address: resolver, abi: resolverAbi, functionName: 'setText', args: [dns, key, value] } as const
  return { why, send: () => (expectReject ? w.writeContract({ ...base, gas: 300_000n }) : w.writeContract(base)) }
}

// 2. allowed
const before = await ensText(NAME, KEY)
const updated = `${before?.split('\n\n**Latest case:**')[0] ?? ''}\n\n**Latest case:** MC-CASE-2026-001 (high risk). Updated by this agent's own key, which holds permission for this record only.`
if (before !== updated) {
  const allowed = await tryWrite(agent, KEY, updated, false)
  console.log(`ALLOWED write pre-check: ${allowed.why}`)
  const r = await sendAndRecord(`ALLOWED: investigator updates its own ${KEY}`, allowed.send, { name: NAME, key: KEY, outcome: 'allowed' })
  if (r.status !== 'success') throw new Error('the permitted write unexpectedly reverted')
} else console.log('skip allowed write: already applied')
const after = await ensText(NAME, KEY)
console.log(`agent-context now ends: ...${after?.slice(-80).replace(/\n/g, ' ')}`)

// 3. rejected: wrong key
const wrongKey = await tryWrite(agent, OTHER_KEY, 'hijacked description', true)
console.log(`REJECTED write pre-check (investigator -> ${OTHER_KEY}): ${wrongKey.why}`)
const r1 = await sendAndRecord(`REJECTED: investigator tries to change ${OTHER_KEY} (not delegated)`, wrongKey.send, { name: NAME, key: OTHER_KEY, outcome: 'rejected', reason: wrongKey.why })

// 4. rejected: no role at all
const noRole = await tryWrite(distributor, KEY, 'distributor hijack', true)
console.log(`REJECTED write pre-check (distributor -> ${KEY}): ${noRole.why}`)
const r2 = await sendAndRecord(`REJECTED: distributor agent tries to change ${KEY} (no role)`, noRole.send, { name: NAME, key: KEY, outcome: 'rejected', reason: noRole.why })

// verification
const descAfter = await ensText(NAME, OTHER_KEY).catch(() => null)
const ctxAfter = await ensText(NAME, KEY)
const checks: [string, boolean][] = [
  ['permitted write took effect', ctxAfter === updated],
  ['wrong-key write reverted on-chain', r1.status === 'reverted'],
  ['wrong-key record was not changed', descAfter !== 'hijacked description'],
  ['no-role write reverted on-chain', r2.status === 'reverted'],
  ['no-role write did not change agent-context', ctxAfter !== 'distributor hijack'],
]
for (const [label, ok] of checks) console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`)
if (checks.some(([, ok]) => !ok)) process.exit(1)
