import { ChainRecords } from '../chain-records.ts'
import { AgentDirectory } from '../../api/agents.ts'
import { liveEnsReader } from './fleet.ts'

/**
 * Prints the agent fleet exactly as the API discovers it: names registered under milkchain.eth on
 * Sepolia, each with its ENSIP-26 context, ENSIP-28 consent, ENSIP-31 payment preferences and ERC-8004 entry.
 * Usage: npm run ens:fleet
 */
const deploy = ChainRecords.load().entries.find((e) => e.step.startsWith('Deploy subname registry proxy') && e.status === 'success' && e.block)
if (!deploy?.block) throw new Error('No subname registry deployment block in docs/deployments.json')

const directory = new AgentDirectory(liveEnsReader(BigInt(deploy.block)))
const agents = await directory.list()
console.log(`Discovered ${agents.length} agent(s) under milkchain.eth (scan from block ${deploy.block}):`)
for (const a of agents) {
  console.log(`\n${a.ensName}  [${a.status}]`)
  console.log(`  role:         ${a.role}`)
  console.log(`  account:      ${a.account}`)
  console.log(`  consent:      ${a.accountConsent}`)
  console.log(`  capabilities: ${a.capabilities.join(', ')}`)
  console.log(`  mcp:          ${a.mcpEndpoint}`)
  console.log(`  registryId:   ${a.registryId ?? '-'}`)
  console.log(`  payments:     ${a.paymentPreferences.map((p) => p.asset).join(' > ') || '-'}`)
}
process.exitCode = agents.length && agents.every((a) => a.status === 'online') ? 0 : 1
