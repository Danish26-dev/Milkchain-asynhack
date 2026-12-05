import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { concat, encodeAbiParameters, encodeFunctionData, getCreate2Address, keccak256, namehash, parseAbi, parseEventLogs, stringToHex, toHex, type Address, type Hex } from 'viem'
import { addressOf, publicClient, record, sendAndRecord, wallet } from '../common.ts'
import { ALL_ROLES, ENS, erc20Abi, ethRegistrarAbi, factoryAbi, registryInitAbi, resolverInitAbi } from './contracts.ts'

/**
 * Registers milkchain.eth on Sepolia ENSv2 with a per-account Permissioned Resolver and a
 * per-name subname registry, in this order:
 *   1. mint MockUSDC (public on testnet) to pay the fee
 *   2. deploy the owner's resolver proxy via the Verifiable Factory
 *   3. deploy milkchain.eth's subname registry proxy via the Verifiable Factory
 *   4. commit -> wait -> register (commit-reveal), passing both proxies
 * Every step is idempotent, so the script can be re-run after an interruption.
 * Run: npm run ens:register
 */
const LABEL = 'milkchain'
const NAME = `${LABEL}.eth`
const DURATION = 31_536_000n // 1 year
const ZERO_BYTES32 = `0x${'0'.repeat(64)}` as Hex
const STATE = new URL('../../../ens-state.local', import.meta.url) // gitignored by the *.local rule

const owner = addressOf('DEPLOYER')
const w = wallet('DEPLOYER')
const account = w.account!

const proxyLogicAbi = parseAbi(['function proxyLogic() view returns (address)'])

async function predictProxy(salt: bigint): Promise<Address> {
  const proxyLogic = await publicClient.readContract({ address: ENS.verifiableFactory, abi: proxyLogicAbi, functionName: 'proxyLogic' })
  const outerSalt = keccak256(encodeAbiParameters([{ type: 'address' }, { type: 'uint256' }], [owner, salt]))
  const initCode = concat(['0x3d604d80600a3d3981f3363d3d373d3d3d363d73', proxyLogic, '0x5af43d82803e903d91602b57fd5bf3', outerSalt])
  return getCreate2Address({ from: ENS.verifiableFactory, salt: outerSalt, bytecodeHash: keccak256(initCode) })
}

const hasCode = async (a: Address) => ((await publicClient.getCode({ address: a })) ?? '0x') !== '0x'

async function deployProxy(step: string, implementation: Address, salt: bigint, data: Hex): Promise<Address> {
  const predicted = await predictProxy(salt)
  if (await hasCode(predicted)) {
    console.log(`skip ${step}: already deployed at ${predicted}`)
    return predicted
  }
  const receipt = await sendAndRecord(step, () => w.writeContract({ account, chain: w.chain, address: ENS.verifiableFactory, abi: factoryAbi, functionName: 'deployProxy', args: [implementation, salt, data] }))
  if (receipt.status !== 'success') throw new Error(`${step} reverted`)
  const [log] = parseEventLogs({ abi: factoryAbi, eventName: 'ProxyDeployed', logs: receipt.logs })
  if (log.args.proxyAddress.toLowerCase() !== predicted.toLowerCase()) throw new Error(`address mismatch: predicted ${predicted}, got ${log.args.proxyAddress}`)
  record({ step: `${step} (address)`, kind: 'contract', address: log.args.proxyAddress })
  return log.args.proxyAddress
}

// 1. fee token
const [base, premium] = await publicClient.readContract({ address: ENS.ethRegistrar, abi: ethRegistrarAbi, functionName: 'getRegisterPrice', args: [LABEL, DURATION, ENS.mockUsdc] })
const price = base + premium

const available = await publicClient.readContract({ address: ENS.ethRegistrar, abi: ethRegistrarAbi, functionName: 'isAvailable', args: [LABEL] })
if (!available) {
  console.log(`${NAME} is not available. It may already be registered by this script; check the log in docs/deployments.json.`)
  process.exit(0)
}
console.log(`${NAME} is available. Price for 1 year: ${price} MockUSDC units (6 decimals)`)

const balance = await publicClient.readContract({ address: ENS.mockUsdc, abi: erc20Abi, functionName: 'balanceOf', args: [owner] })
if (balance < price) {
  await sendAndRecord('Mint MockUSDC for the ENS registration fee', () => w.writeContract({ account, chain: w.chain, address: ENS.mockUsdc, abi: erc20Abi, functionName: 'mint', args: [owner, 50_000_000n] }), { amount: '50 MockUSDC (testnet mock token)' })
}

// 2. resolver proxy: salt scheme keccak256("OwnedResolver", owner, version)
const resolverSalt = BigInt(keccak256(encodeAbiParameters([{ type: 'bytes32' }, { type: 'address' }, { type: 'uint256' }], [keccak256(stringToHex('OwnedResolver')), owner, 0n])))
const resolverData = encodeFunctionData({ abi: resolverInitAbi, functionName: 'initialize', args: [[{ account: owner, roleBitmap: ALL_ROLES }], []] })
const resolver = await deployProxy('Deploy Permissioned Resolver proxy for the project owner', ENS.permissionedResolverImpl, resolverSalt, resolverData)

// 3. subname registry proxy: salt scheme keccak256("UserRegistry", namehash, version)
const registrySalt = BigInt(keccak256(encodeAbiParameters([{ type: 'bytes32' }, { type: 'bytes32' }, { type: 'uint256' }], [keccak256(stringToHex('UserRegistry')), namehash(NAME), 0n])))
const registryData = encodeFunctionData({ abi: registryInitAbi, functionName: 'initialize', args: [[{ account: owner, roleBitmap: ALL_ROLES }]] })
const subRegistry = await deployProxy(`Deploy subname registry proxy for ${NAME}`, ENS.userRegistryImpl, registrySalt, registryData)

// 4. commit -> reveal
const secret: Hex = existsSync(STATE) ? (JSON.parse(readFileSync(STATE, 'utf8')).secret as Hex) : (toHex(crypto.getRandomValues(new Uint8Array(32))) as Hex)
writeFileSync(STATE, JSON.stringify({ secret }))

const commitment = await publicClient.readContract({ address: ENS.ethRegistrar, abi: ethRegistrarAbi, functionName: 'makeCommitment', args: [LABEL, owner, secret, subRegistry, resolver, DURATION, ZERO_BYTES32] })
const committedAt = await publicClient.readContract({ address: ENS.ethRegistrar, abi: ethRegistrarAbi, functionName: 'commitmentAt', args: [commitment] })
if (committedAt === 0n) {
  await sendAndRecord(`ENS commit for ${NAME}`, () => w.writeContract({ account, chain: w.chain, address: ENS.ethRegistrar, abi: ethRegistrarAbi, functionName: 'commit', args: [commitment] }))
} else {
  console.log('skip commit: already committed')
}

const minAge = await publicClient.readContract({ address: ENS.ethRegistrar, abi: ethRegistrarAbi, functionName: 'MIN_COMMITMENT_AGE' })
const at = await publicClient.readContract({ address: ENS.ethRegistrar, abi: ethRegistrarAbi, functionName: 'commitmentAt', args: [commitment] })
const waitMs = Math.max(0, (Number(at) + Number(minAge) + 5) * 1000 - Date.now())
if (waitMs > 0) {
  console.log(`waiting ${Math.ceil(waitMs / 1000)}s for the commitment to mature`)
  await new Promise((r) => setTimeout(r, waitMs))
}

const allowance = await publicClient.readContract({ address: ENS.mockUsdc, abi: erc20Abi, functionName: 'allowance', args: [owner, ENS.ethRegistrar] })
if (allowance < price) {
  await sendAndRecord('Approve the ENS registrar to spend MockUSDC', () => w.writeContract({ account, chain: w.chain, address: ENS.mockUsdc, abi: erc20Abi, functionName: 'approve', args: [ENS.ethRegistrar, price * 2n] }))
}

const receipt = await sendAndRecord(`Register ${NAME} on ENSv2 (Sepolia)`, () =>
  w.writeContract({ account, chain: w.chain, address: ENS.ethRegistrar, abi: ethRegistrarAbi, functionName: 'register', args: [LABEL, owner, secret, subRegistry, resolver, DURATION, ENS.mockUsdc, ZERO_BYTES32] }),
{ name: NAME, owner, resolver, subnameRegistry: subRegistry },
)
if (receipt.status !== 'success') throw new Error('registration reverted')

record({ step: `${NAME} resolver`, kind: 'contract', address: resolver, detail: { role: 'Permissioned Resolver proxy' } })
record({ step: `${NAME} subname registry`, kind: 'contract', address: subRegistry, detail: { role: 'UserRegistry proxy' } })
console.log(`\n${NAME} registered.\n  owner      ${owner}\n  resolver   ${resolver}\n  subnames   ${subRegistry}`)
