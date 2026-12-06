import { toHex, type Address } from 'viem'
import { packetToBytes } from 'viem/ens'
import { publicClient, sendAndRecord, wallet } from '../common.ts'
import { PARENT } from '../../api/agents.ts'
import { ChainRecords } from '../chain-records.ts'
import { ENS, registryAbi, resolverAbi } from './contracts.ts'
import { liveEnsReader } from './fleet.ts'
import { ensText } from './resolve.ts'

/**
 * Publishes ENSIP-26 endpoint records on every Milk Chain name, then reads them back.
 *   agent-endpoint[mcp] -> <api>/mcp   (the public read-only MCP server)
 *   agent-endpoint[web] -> <app>       (only when a public frontend URL is given)
 * Idempotent. Run: npm run ens:endpoints -- https://<api-host>/api [https://<frontend>]
 */
const api = process.argv[2]?.replace(/\/+$/, '')
const web = process.argv[3]?.replace(/\/+$/, '')
if (!api || !/^https:\/\//.test(api)) throw new Error('usage: npm run ens:endpoints -- https://<api-host>/api [https://<frontend-host>]')
if (web && !/^https:\/\//.test(web)) throw new Error('the web endpoint must be an https URL')

const resolver = (await publicClient.readContract({ address: ENS.ethRegistry, abi: registryAbi, functionName: 'getResolver', args: ['milkchain'] })) as Address
const owner = wallet('DEPLOYER')
// Every name currently registered under milkchain.eth, discovered from the subtree like the API does.
const deploy = ChainRecords.load().entries.find((e) => e.step.startsWith('Deploy subname registry proxy') && e.status === 'success' && e.block)
if (!deploy?.block) throw new Error('No subname registry deployment block in docs/deployments.json')
const names = [PARENT, ...(await liveEnsReader(BigInt(deploy.block)).subnames!(PARENT)).sort()]
const records: [string, string][] = [['agent-endpoint[mcp]', `${api}/mcp`], ...(web ? ([['agent-endpoint[web]', web]] as [string, string][]) : [])]

for (const name of names) {
  for (const [key, value] of records) {
    if ((await ensText(name, key).catch(() => null)) === value) {
      console.log(`skip ${name} ${key}: already ${value}`)
      continue
    }
    await sendAndRecord(`ENS record ${name} ${key}`, () => owner.writeContract({ account: owner.account!, chain: owner.chain, address: resolver, abi: resolverAbi, functionName: 'setText', args: [toHex(packetToBytes(name)), key, value] }), { name, key, value })
  }
}

let failed = 0
for (const name of names) for (const [key, value] of records) {
  const got = await ensText(name, key)
  const ok = got === value
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${key} = ${got}`)
}
process.exitCode = failed ? 1 : 0
