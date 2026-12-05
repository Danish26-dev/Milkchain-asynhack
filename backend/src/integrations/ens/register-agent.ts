import { parseAbi, parseEventLogs, toHex, type Address } from 'viem'
import { packetToBytes } from 'viem/ens'
import { addressOf, publicClient, record, sendAndRecord, wallet } from '../common.ts'
import { ENS, registryAbi, resolverAbi } from './contracts.ts'
import { agentRegistrationKey } from './erc7930.ts'
import { ensAddress, ensText } from './resolve.ts'

/**
 * Registers the Master Investigation Agent in the ERC-8004 Identity Registry on Sepolia, then links
 * it to investigator.milkchain.eth with the ENSIP-25 record and verifies both directions.
 * Idempotent. Run: npm run ens:erc8004
 *
 * The registration file is stored fully on-chain as a base64 `data:` URI, which the ERC-8004 spec
 * allows, so nothing depends on a hosted URL.
 */
export const IDENTITY_REGISTRY = '0x8004A818BFB912233c491871b3d84c89A494BD9e' as Address
const CHAIN_ID = 11155111
const NAME = 'investigator.milkchain.eth'

const identityAbi = parseAbi([
  'function register(string agentURI) returns (uint256 agentId)',
  'function setAgentURI(uint256 agentId, string newURI)',
  'function tokenURI(uint256 tokenId) view returns (string)',
  'function ownerOf(uint256 tokenId) view returns (address)',
  'function balanceOf(address owner) view returns (uint256)',
  'function getAgentWallet(uint256 agentId) view returns (address)',
  'event Registered(uint256 indexed agentId, string agentURI, address indexed owner)',
])

const agent = wallet('INVESTIGATOR_AGENT')
const agentAccount = agent.account!
const agentAddress = addressOf('INVESTIGATOR_AGENT')

const registrationFile = (agentId?: bigint) => ({
  type: 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1',
  name: 'Milk Chain Master Investigation Agent',
  description:
    'Correlates duplicate QR verification events, consumer complaints and distribution records from a simulated Bengaluru dairy supply chain into evidence-cited investigation leads. It proposes; a human food-safety officer approves. It does not enforce, and all supply-chain data and laboratory evidence are simulated.',
  services: [{ name: 'ENS', endpoint: NAME, version: 'v1' }],
  ...(agentId === undefined ? {} : { registrations: [{ agentId: Number(agentId), agentRegistry: `eip155:${CHAIN_ID}:${IDENTITY_REGISTRY}` }] }),
  supportedTrust: [],
})

const toDataUri = (o: unknown) => `data:application/json;base64,${Buffer.from(JSON.stringify(o)).toString('base64')}`

// Find an existing registration for this agent (idempotency).
let agentId: bigint | undefined
const logs = await publicClient.getContractEvents({ address: IDENTITY_REGISTRY, abi: identityAbi, eventName: 'Registered', args: { owner: agentAddress }, fromBlock: 0n, toBlock: 'latest' }).catch(() => [])
if (logs.length) agentId = logs[logs.length - 1].args.agentId

if (agentId === undefined) {
  const receipt = await sendAndRecord('ERC-8004 register Master Investigation Agent', () => agent.writeContract({ account: agentAccount, chain: agent.chain, address: IDENTITY_REGISTRY, abi: identityAbi, functionName: 'register', args: [toDataUri(registrationFile())] }), { agent: agentAddress })
  if (receipt.status !== 'success') throw new Error('registration reverted')
  agentId = parseEventLogs({ abi: identityAbi, eventName: 'Registered', logs: receipt.logs })[0].args.agentId
  record({ step: 'ERC-8004 agent', kind: 'note', detail: { agentId: String(agentId), registry: IDENTITY_REGISTRY, owner: agentAddress } })
  // Now that the id is known, embed the back-reference (registry + id) in the registration file.
  await sendAndRecord('ERC-8004 setAgentURI with registrations back-reference', () => agent.writeContract({ account: agentAccount, chain: agent.chain, address: IDENTITY_REGISTRY, abi: identityAbi, functionName: 'setAgentURI', args: [agentId!, toDataUri(registrationFile(agentId))] }), { agentId: String(agentId) })
} else console.log(`skip registration: agent ${agentId} already registered`)

// ENSIP-25: the ENS name owner attests the association. The project owner holds the resolver roles.
const key = agentRegistrationKey(CHAIN_ID, IDENTITY_REGISTRY, agentId)
if ((await ensText(NAME, key).catch(() => null)) !== '1') {
  const owner = wallet('DEPLOYER')
  const resolver = (await publicClient.readContract({ address: ENS.ethRegistry, abi: registryAbi, functionName: 'getResolver', args: ['milkchain'] })) as Address
  await sendAndRecord('ENSIP-25 agent-registration record on investigator.milkchain.eth', () => owner.writeContract({ account: owner.account!, chain: owner.chain, address: resolver, abi: resolverAbi, functionName: 'setText', args: [toHex(packetToBytes(NAME)), key, '1'] }), { key })
} else console.log('skip ENSIP-25 record: already set')

// Verification, both directions (ENSIP-25 flow starting from the registry entry).
const registryOwner = await publicClient.readContract({ address: IDENTITY_REGISTRY, abi: identityAbi, functionName: 'ownerOf', args: [agentId] })
const uri = await publicClient.readContract({ address: IDENTITY_REGISTRY, abi: identityAbi, functionName: 'tokenURI', args: [agentId] })
const file = JSON.parse(Buffer.from(uri.split(',')[1], 'base64').toString('utf8'))
const claimedName = file.services?.find((s: { name: string }) => s.name === 'ENS')?.endpoint as string | undefined
const ensRecord = claimedName ? await ensText(claimedName, key) : null
const ensAccount = claimedName ? await ensAddress(claimedName) : null

const checks: [string, boolean][] = [
  ['registry owner is the investigator agent account', registryOwner.toLowerCase() === agentAddress.toLowerCase()],
  [`registration file claims ${NAME}`, claimedName === NAME],
  ['registration file back-references registry and agentId', file.registrations?.[0]?.agentId === Number(agentId) && file.registrations?.[0]?.agentRegistry === `eip155:${CHAIN_ID}:${IDENTITY_REGISTRY}`],
  ['ENSIP-25 record on the ENS name is non-empty', !!ensRecord],
  ['ENS addr record equals the registry owner', ensAccount?.toLowerCase() === registryOwner.toLowerCase()],
]
for (const [label, ok] of checks) console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`)
if (checks.some(([, ok]) => !ok)) process.exit(1)
console.log(`\nVerified: ${NAME} <-> ERC-8004 agent #${agentId} on registry ${IDENTITY_REGISTRY}`)
