import { appendFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { encodeAbiParameters, encodeFunctionData, keccak256, toHex, type Address, type Hex } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { packetToBytes } from 'viem/ens'
import { publicClient, sendAndRecord, wallet } from '../common.ts'
import { ENS, registryAbi, resolverAbi } from './contracts.ts'
import { ensText } from './resolve.ts'
import { ACCOUNTS_CHAINS_KEY, PAYMENT_KEY, accountsKey, consentDomain, consentMessage, consentTypes, encodeAccounts, encodePaymentPreference, encodeProof, proofKey } from './agent-records.ts'

/**
 * Adds an agent to the Milk Chain fleet by doing only ENS operations: no code or configuration changes.
 * After it runs, GET /api/agents lists the new agent (the API discovers the fleet from the subtree).
 *
 *   npm run ens:spawn -- <label> <role> "<description>" "<cap1,cap2,...>"
 *
 * 1. Creates a new key for the agent, kept only in backend/.env (gitignored, never printed).
 * 2. Registers <label>.milkchain.eth, owned by that key.
 * 3. One resolver multicall: addr, ENSIP-26 agent-context and agent-endpoint[mcp], ENSIP-28 owned account
 *    with a consent signature made by the NEW key, ENSIP-31 payment preference.
 * Joining the fleet gives identity and discovery only. It grants no Bloxchain role: on-chain authority
 * still needs the food-safety officer. Idempotent: rerunning with the same label reuses the key and skips done steps.
 */
const [label, role, description, caps] = process.argv.slice(2)
if (!label || !/^[a-z0-9-]{1,32}$/.test(label) || !role || !/^[a-z_]{1,32}$/.test(role) || !description || !caps) {
  console.error('Usage: npm run ens:spawn -- <label> <role> "<description>" "<cap1,cap2,...>"   (label: a-z 0-9 -, role: a-z _)')
  process.exit(2)
}
const capabilities = caps.split(',').map((s) => s.trim()).filter((s) => /^[a-z_]{1,48}$/.test(s))
if (!capabilities.length) throw new Error('Capabilities must be comma-separated snake_case words.')

const PARENT = 'milkchain.eth'
const name = `${label}.${PARENT}`
const SEPOLIA = 11155111
const USDC_SEPOLIA = '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238' as Address
const CONSENT_DAYS = 180
const dns = (n: string) => toHex(packetToBytes(n))

/* 1. The agent's own key. */
const envVar = `AGENT_${label.toUpperCase().replace(/-/g, '_')}_PRIVATE_KEY`
let key = process.env[envVar] as Hex | undefined
if (!key) {
  key = generatePrivateKey()
  appendFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '.env'), `\n${envVar}=${key}\n`)
  console.log(`New key for ${name} saved to backend/.env as ${envVar}`)
}
const agent = privateKeyToAccount(key)
console.log(`${name} account: ${agent.address}`)

const owner = wallet('DEPLOYER')
const subRegistry = (await publicClient.readContract({ address: ENS.ethRegistry, abi: registryAbi, functionName: 'getSubregistry', args: ['milkchain'] })) as Address
const resolverAddr = (await publicClient.readContract({ address: ENS.ethRegistry, abi: registryAbi, functionName: 'getResolver', args: ['milkchain'] })) as Address

/* 2. Subname. */
const status = Number(await publicClient.readContract({ address: subRegistry, abi: registryAbi, functionName: 'getStatus', args: [BigInt(keccak256(toHex(label)))] }))
if (status !== 2) {
  const expiry = BigInt(Math.floor(Date.now() / 1000) + CONSENT_DAYS * 86_400)
  // roleBitmap 0: the agent owns its name but cannot reassign it; the project keeps registry authority.
  await sendAndRecord(`Spawn agent: register subname ${name}`, () => owner.writeContract({ account: owner.account!, chain: owner.chain, address: subRegistry, abi: registryAbi, functionName: 'register', args: [label, agent.address, '0x0000000000000000000000000000000000000000', resolverAddr, 0n, expiry] }), { name, owner: agent.address })
} else console.log(`skip subname ${name}: already registered`)

/* 3. Records. */
const context = [
  `# ${name}`,
  '',
  `**Role:** ${role} agent in the Milk Chain dairy authenticity network (Bengaluru **simulation**).`,
  '',
  description,
  '',
  `**Capabilities:** ${capabilities.join(', ')}`,
  `**Account:** ${agent.address} (Ethereum Sepolia)`,
  '',
  'Joined the fleet through ENS alone (npm run ens:spawn). It has an identity and is discoverable, but holds no Bloxchain role: it cannot write to the Milk Chain registry unless the food-safety officer grants one.',
  'All participants and laboratory evidence are simulated.',
].join('\n')
const parentContext = [
  '# milkchain.eth',
  '',
  'Namespace for the Milk Chain dairy authenticity and investigation network (Bengaluru simulation, ETHGlobal Agentic Markets 2026).',
  '',
  "Agents: every name registered under milkchain.eth. Discover them from this name's subname registry; each agent's role, endpoint, owned accounts (ENSIP-28) and payment preference (ENSIP-31) are in its own records.",
  'Synthetic demonstration. No official KMF, Nandini or FSSAI partnership or data.',
].join('\n')
// The MCP endpoint is copied from the parent's on-chain record, not written in code.
const mcp = await ensText(PARENT, 'agent-endpoint[mcp]')
if (!mcp) throw new Error(`${PARENT} has no agent-endpoint[mcp] record; run npm run ens:endpoints first.`)

const expiresAt = BigInt(Math.floor(Date.now() / 1000) + CONSENT_DAYS * 86_400)
// ENSIP-28 consent: signed by the agent's own key. The name owner cannot produce this signature.
const signature = await agent.signTypedData({ domain: consentDomain(SEPOLIA), types: consentTypes, primaryType: 'Consent', message: consentMessage(name, SEPOLIA, agent.address, expiresAt) })
const n = dns(name)
const calls: Hex[] = [
  encodeFunctionData({ abi: resolverAbi, functionName: 'setAddress', args: [n, 60n, agent.address] }),
  encodeFunctionData({ abi: resolverAbi, functionName: 'setText', args: [n, 'agent-context', context] }),
  encodeFunctionData({ abi: resolverAbi, functionName: 'setText', args: [n, 'agent-endpoint[mcp]', mcp] }),
  encodeFunctionData({ abi: resolverAbi, functionName: 'setData', args: [n, accountsKey(SEPOLIA), encodeAccounts([agent.address])] }),
  encodeFunctionData({ abi: resolverAbi, functionName: 'setData', args: [n, ACCOUNTS_CHAINS_KEY, encodeAbiParameters([{ type: 'uint256' }], [BigInt(SEPOLIA)])] }),
  encodeFunctionData({ abi: resolverAbi, functionName: 'setData', args: [n, proofKey(SEPOLIA, agent.address), encodeProof(expiresAt, signature)] }),
  encodeFunctionData({ abi: resolverAbi, functionName: 'setData', args: [n, PAYMENT_KEY, encodePaymentPreference([{ chainId: SEPOLIA, token: USDC_SEPOLIA }, { chainId: SEPOLIA, token: null }])] }),
]
if ((await ensText(PARENT, 'agent-context').catch(() => null)) !== parentContext) calls.push(encodeFunctionData({ abi: resolverAbi, functionName: 'setText', args: [dns(PARENT), 'agent-context', parentContext] }))

if ((await ensText(name, 'agent-context').catch(() => null)) === context) console.log(`skip records ${name}: unchanged`)
else await sendAndRecord(`Spawn agent: records for ${name} (addr, ENSIP-26, ENSIP-28 consent, ENSIP-31)`, () => owner.writeContract({ account: owner.account!, chain: owner.chain, address: resolverAddr, abi: resolverAbi, functionName: 'multicall', args: [calls] }), { name, account: agent.address, consentExpires: new Date(Number(expiresAt) * 1000).toISOString() })

console.log(`\nDone. ${name} is now part of the fleet. Check: npm run ens:fleet  or  GET /api/agents (cached up to 60 s)`)
