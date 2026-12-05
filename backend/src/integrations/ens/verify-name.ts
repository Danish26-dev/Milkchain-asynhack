import { keccak256, toHex } from 'viem'
import { addressOf, publicClient } from '../common.ts'
import { ENS, registryAbi } from './contracts.ts'

/** Independent read-back of milkchain.eth from the ENSv2 ETH registry. Run: npm run ens:verify */
const LABEL = process.argv[2] ?? 'milkchain'
const id = BigInt(keccak256(toHex(LABEL)))
const s = await publicClient.readContract({ address: ENS.ethRegistry, abi: registryAbi, functionName: 'getState', args: [id] })
const STATUS = ['AVAILABLE', 'RESERVED', 'REGISTERED'] as const

console.log(`${LABEL}.eth`)
console.log('  status      ', STATUS[s.status])
console.log('  owner       ', s.latestOwner, s.latestOwner.toLowerCase() === addressOf('DEPLOYER').toLowerCase() ? '(matches DEPLOYER)' : '(NOT the deployer)')
console.log('  expires     ', new Date(Number(s.expiry) * 1000).toISOString())
console.log('  subregistry ', await publicClient.readContract({ address: ENS.ethRegistry, abi: registryAbi, functionName: 'getSubregistry', args: [LABEL] }))
console.log('  resolver    ', await publicClient.readContract({ address: ENS.ethRegistry, abi: registryAbi, functionName: 'getResolver', args: [LABEL] }))
