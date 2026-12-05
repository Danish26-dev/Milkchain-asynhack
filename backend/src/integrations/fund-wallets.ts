import { parseEther } from 'viem'
import { addressOf, eth, publicClient, sendAndRecord, wallet, type RoleName } from './common.ts'

/**
 * Splits the deployer's Sepolia ETH across the project wallets. Amounts are small because
 * Sepolia gas is tiny (a Bloxchain account mint measured ~0.00007 ETH at the time of writing).
 * Idempotent: a wallet already at or above its target is skipped.
 */
const TARGETS: Partial<Record<RoleName, string>> = {
  OFFICER: '0.01', // owns the governed account and sends the mint
  BROADCASTER: '0.01', // submits every governed transaction
  INVESTIGATOR_AGENT: '0.004', // ERC-8004 registration + ENS record updates
  PROCESSOR_AGENT: '0.002',
  DISTRIBUTOR_AGENT: '0.002',
}

const deployer = wallet('DEPLOYER')
console.log(`Deployer ${addressOf('DEPLOYER')} balance: ${eth(await publicClient.getBalance({ address: addressOf('DEPLOYER') }))}`)

for (const [role, amount] of Object.entries(TARGETS) as [RoleName, string][]) {
  const to = addressOf(role)
  const have = await publicClient.getBalance({ address: to })
  const want = parseEther(amount)
  if (have >= want) {
    console.log(`skip ${role}: already ${eth(have)}`)
    continue
  }
  await sendAndRecord(`Fund ${role} wallet`, () => deployer.sendTransaction({ account: deployer.account!, chain: deployer.chain, to, value: want - have }), { wallet: to, role })
}

console.log('\nBalances:')
for (const role of ['DEPLOYER', ...Object.keys(TARGETS)] as RoleName[]) console.log(`  ${role.padEnd(20)} ${eth(await publicClient.getBalance({ address: addressOf(role) }))}`)
