import { readFileSync } from 'node:fs'
import { formatEther, type Abi, type Address, type Hex } from 'viem'
import { sepolia } from 'viem/chains'
import official from '@bloxchain/contracts/official-deployed-addresses.json' with { type: 'json' }
import { BasicFactory, SecureOwnable, assertNetworkIsOfficial, assertOwnedAccount, basicFactorySendGasLimit, getOfficialBasicMint, resolveOfficialNetwork } from '@bloxchain/sdk'
import { addressOf, publicClient, readLog, record, sendAndRecord, wallet } from '../common.ts'

/**
 * Step 1 of the Bloxchain integration (Sepolia):
 *   a. deploy MilkChainRegistry (the governed target; stores only hashes and roots)
 *   b. mint a BasicAccount through the official BasicFactory, read from the published catalog:
 *        Owner = OFFICER (human food-safety officer), Broadcaster = BROADCASTER, Recovery = RECOVERY
 *   c. bind the registry to the account, so only the governed account can ever write to it
 * Idempotent: each part is detected on-chain and skipped when already done. Run: npm run blox:account
 */
export const REGISTRY_STEP = 'MilkChainRegistry contract'
export const ACCOUNT_STEP = 'Bloxchain governed account (BasicAccount)'
const TIMELOCK_SEC = 86_400n // BasicAccount minimum. The demo uses the meta-approval path, which the protocol does not time-lock.

const artifact = JSON.parse(readFileSync(new URL('../../../../contracts/build/MilkChainRegistry.json', import.meta.url), 'utf8')) as { abi: Abi; bytecode: Hex }
const hasCode = async (a: Address) => ((await publicClient.getCode({ address: a })) ?? '0x') !== '0x'

export function loggedAddress(step: string): Address | null {
  const hit = readLog().filter((e) => e.kind === 'contract' && e.step === step).at(-1)
  return (hit?.address as Address | undefined) ?? null
}

// a. registry
let registry = loggedAddress(REGISTRY_STEP)
if (registry && (await hasCode(registry))) console.log(`skip registry: ${registry}`)
else {
  const d = wallet('DEPLOYER')
  const receipt = await sendAndRecord('Deploy MilkChainRegistry', () => d.deployContract({ account: d.account!, chain: d.chain, abi: artifact.abi, bytecode: artifact.bytecode, args: [] }))
  if (receipt.status !== 'success' || !receipt.contractAddress) throw new Error('registry deployment failed')
  registry = receipt.contractAddress
  record({ step: REGISTRY_STEP, kind: 'contract', address: registry, detail: { deployer: addressOf('DEPLOYER') } })
}

// b. governed account
const network = resolveOfficialNetwork(official as never, sepolia.id)
assertNetworkIsOfficial(network)
const { factory: factoryAddress, implementation } = getOfficialBasicMint(network)
const officer = addressOf('OFFICER')
const officerWallet = wallet('OFFICER')
const factory = new BasicFactory(publicClient as never, officerWallet as never, factoryAddress, sepolia, basicFactorySendGasLimit(network))
const predicted = BasicFactory.computeCloneAddress(factoryAddress, implementation, { deployer: officer, initialOwner: officer, index: 0n })

let account: Address
if (await hasCode(predicted)) {
  console.log(`skip mint: account already at ${predicted}`)
  account = predicted
} else {
  const gas = basicFactorySendGasLimit(network)
  const fees = await publicClient.estimateFeesPerGas()
  const worst = gas * fees.maxFeePerGas
  const balance = await publicClient.getBalance({ address: officer })
  console.log(`mint needs up to ${formatEther(worst)} ETH (gas ${gas} x maxFee ${fees.maxFeePerGas} wei); officer has ${formatEther(balance)} ETH`)
  if (balance < worst) throw new Error('Officer wallet cannot cover the mint gas. Top it up from the deployer first.')
  const res = await factory.cloneBloxDeterministic(
    { initialOwner: officer, broadcaster: addressOf('BROADCASTER'), recovery: addressOf('RECOVERY'), timeLockPeriodSec: TIMELOCK_SEC, index: 0n },
    // The clone payload defeats eth_estimateGas on public nodes (per the Bloxchain provisioner).
    { from: officer, gas, simulationMode: 'warn-only' },
  )
  const receipt = await publicClient.waitForTransactionReceipt({ hash: res.hash, timeout: 300_000 })
  record({ step: 'Mint Bloxchain BasicAccount via official BasicFactory', kind: 'transaction', hash: res.hash, status: receipt.status, block: Number(receipt.blockNumber), detail: { owner: officer, factory: factoryAddress } })
  console.log(`${receipt.status === 'success' ? 'OK ' : 'REVERTED'} mint\n   https://sepolia.etherscan.io/tx/${res.hash}`)
  if (receipt.status !== 'success') throw new Error('mint reverted')
  const minted = factory.cloneAddressFromReceipt(receipt as never)
  if (!minted || minted.toLowerCase() !== predicted.toLowerCase()) throw new Error(`mint address ${minted} != predicted ${predicted}`)
  account = minted
}
await assertOwnedAccount(publicClient as never, account, officer)
if (!loggedAddress(ACCOUNT_STEP)) record({ step: ACCOUNT_STEP, kind: 'contract', address: account, detail: { owner: officer, broadcaster: addressOf('BROADCASTER'), recovery: addressOf('RECOVERY') } })

// c. bind registry -> account
const governor = (await publicClient.readContract({ address: registry, abi: artifact.abi, functionName: 'governor' })) as Address
if (governor === '0x0000000000000000000000000000000000000000') {
  const d = wallet('DEPLOYER')
  const r = await sendAndRecord('Bind MilkChainRegistry to the governed account (one-shot)', () => d.writeContract({ account: d.account!, chain: d.chain, address: registry!, abi: artifact.abi, functionName: 'bindGovernor', args: [account] }), { registry: registry!, governor: account })
  if (r.status !== 'success') throw new Error('bindGovernor reverted')
} else if (governor.toLowerCase() !== account.toLowerCase()) throw new Error(`registry is bound to ${governor}, not ${account}`)
else console.log('skip bind: registry already bound to the account')

// read-back
const so = new SecureOwnable(publicClient as never, undefined, account, sepolia)
const [owner, broadcasters, recovery, timelock] = await Promise.all([so.owner(), so.getBroadcasters(), so.getRecovery(), so.getTimeLockPeriodSec()])
console.log(`\nGoverned account ${account}\n  owner       ${owner}\n  broadcaster ${broadcasters.join(', ')}\n  recovery    ${recovery}\n  timelock    ${timelock}s\nRegistry     ${registry}\n  governor    ${await publicClient.readContract({ address: registry, abi: artifact.abi, functionName: 'governor' })}`)
