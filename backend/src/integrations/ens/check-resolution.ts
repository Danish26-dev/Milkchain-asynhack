import { addressOf } from '../common.ts'
import { AGENT_DEFS } from '../../api/agents.ts'
import { ensAddress, ensText } from './resolve.ts'

/**
 * Resolves every Milk Chain name through the ENSv2 Universal Resolver, the way an external client
 * would, and compares the answers with the wallets this project controls. Exits non-zero on any
 * mismatch. Run: npm run ens:check
 */
const EXPECTED: Record<string, Parameters<typeof addressOf>[0]> = {
  'processor.milkchain.eth': 'PROCESSOR_AGENT',
  'distributor.milkchain.eth': 'DISTRIBUTOR_AGENT',
  'retailer.milkchain.eth': 'DEPLOYER',
  'investigator.milkchain.eth': 'INVESTIGATOR_AGENT',
}

let failures = 0
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`)
  if (!ok) failures++
}

const parent = await ensText('milkchain.eth', 'agent-context').catch((e: Error) => `ERR ${e.message.split('\n')[0]}`)
check(!!parent && !parent.startsWith('ERR'), `milkchain.eth agent-context resolves${parent?.startsWith('ERR') ? ` (${parent})` : ''}`)

for (const def of AGENT_DEFS) {
  const name = def.ensName
  const addr = await ensAddress(name).catch(() => null)
  const want = addressOf(EXPECTED[name])
  check(addr?.toLowerCase() === want.toLowerCase(), `${name} -> ${addr ?? 'unresolved'} (expected ${want})`)
  const ctx = await ensText(name, 'agent-context').catch(() => null)
  check(!!ctx && ctx.includes(name), `${name} agent-context present (${ctx ? ctx.length : 0} chars)`)
}

if (failures) {
  console.error(`\n${failures} check(s) failed`)
  process.exit(1)
}
console.log('\nAll names resolve on-chain to the expected accounts and records.')
