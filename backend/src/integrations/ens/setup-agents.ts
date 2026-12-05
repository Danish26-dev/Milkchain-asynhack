import { keccak256, toHex, type Address } from 'viem'
import { packetToBytes } from 'viem/ens'
import { addressOf, publicClient, sendAndRecord, wallet, type RoleName } from '../common.ts'
import { AGENT_DEFS } from '../../api/agents.ts'
import { ENS, registryAbi, resolverAbi } from './contracts.ts'
import { ensAddress, ensText } from './resolve.ts'

/**
 * Creates processor/distributor/retailer/investigator.milkchain.eth and writes their ENS records
 * (addr + ENSIP-26 agent-context). Idempotent. Run: npm run ens:agents
 *
 * Endpoint records (agent-endpoint[mcp|web]) are written by a separate step once the backend has a
 * public URL: a record pointing at localhost would be worse than no record.
 */
const PARENT = 'milkchain.eth'
const REGISTRY_STATE = ['AVAILABLE', 'RESERVED', 'REGISTERED'] as const

const subRegistry = (await publicClient.readContract({ address: ENS.ethRegistry, abi: registryAbi, functionName: 'getSubregistry', args: ['milkchain'] })) as Address
const resolver = (await publicClient.readContract({ address: ENS.ethRegistry, abi: registryAbi, functionName: 'getResolver', args: ['milkchain'] })) as Address
if (subRegistry === '0x0000000000000000000000000000000000000000') throw new Error('milkchain.eth has no subname registry. Run npm run ens:register first.')

const w = wallet('DEPLOYER')
const account = w.account!
const dns = (name: string) => toHex(packetToBytes(name))

/** Which wallet owns each agent's name (ENSIP-28 style: the agent's own account owns its identity). */
const OWNER: Record<string, RoleName> = { processor: 'PROCESSOR_AGENT', distributor: 'DISTRIBUTOR_AGENT', retailer: 'DEPLOYER', investigator: 'INVESTIGATOR_AGENT' }

const contextFor = (role: string, ens: string, description: string, capabilities: readonly string[], owner: Address) =>
  [
    `# ${ens}`,
    '',
    `**Role:** ${role} agent in the Milk Chain dairy authenticity network (Bengaluru **simulation**).`,
    '',
    description,
    '',
    `**Capabilities:** ${capabilities.join(', ')}`,
    `**Account:** ${owner} (Ethereum Sepolia)`,
    '',
    'All participants and laboratory evidence are simulated. No KMF, Nandini or FSSAI integration exists.',
    'This agent proposes or records; it never enforces. Sensitive actions require a human officer.',
  ].join('\n')

async function setRecord(name: string, key: string, value: string) {
  if ((await ensText(name, key).catch(() => null)) === value) return console.log(`skip ${name} ${key}: unchanged`)
  await sendAndRecord(`ENS record ${name} ${key}`, () => w.writeContract({ account, chain: w.chain, address: resolver, abi: resolverAbi, functionName: 'setText', args: [dns(name), key, value] }), { name, key })
}

for (const def of AGENT_DEFS) {
  const label = def.ensName.split('.')[0]
  const name = def.ensName
  const ownerRole = OWNER[label]
  const owner = addressOf(ownerRole)

  // 1. subname
  const status = await publicClient.readContract({ address: subRegistry, abi: registryAbi, functionName: 'getStatus', args: [BigInt(keccak256(toHex(label)))] })
  if (REGISTRY_STATE[status] !== 'REGISTERED') {
    const expiry = BigInt(Math.floor(Date.now() / 1000) + 180 * 86_400)
    // roleBitmap 0: the agent owns its name but cannot reassign it. The project owner keeps registry authority.
    await sendAndRecord(`Register subname ${name}`, () => w.writeContract({ account, chain: w.chain, address: subRegistry, abi: registryAbi, functionName: 'register', args: [label, owner, '0x0000000000000000000000000000000000000000', resolver, 0n, expiry] }), { name, owner })
  } else console.log(`skip subname ${name}: already registered`)

  // 2. addr record (agent account association)
  if ((await ensAddress(name).catch(() => null))?.toLowerCase() !== owner.toLowerCase()) {
    await sendAndRecord(`ENS addr ${name}`, () => w.writeContract({ account, chain: w.chain, address: resolver, abi: resolverAbi, functionName: 'setAddress', args: [dns(name), 60n, owner] }), { name, address: owner })
  } else console.log(`skip addr ${name}: unchanged`)

  // 3. ENSIP-26 agent-context
  await setRecord(name, 'agent-context', contextFor(def.role, name, def.description, def.capabilities, owner))
}

await setRecord(PARENT, 'agent-context', ['# milkchain.eth', '', 'Namespace for the Milk Chain dairy authenticity and investigation network (Bengaluru simulation, ETHGlobal Agentic Markets 2026).', '', 'Agents: processor, distributor, retailer, investigator.', 'Synthetic demonstration. No official KMF, Nandini or FSSAI partnership or data.'].join('\n'))
console.log('\nDone. Verify with: npm run ens:check')
