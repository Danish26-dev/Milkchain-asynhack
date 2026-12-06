import { encodeAbiParameters, encodeFunctionData, toHex, type Address, type Hex } from 'viem'
import { packetToBytes } from 'viem/ens'
import { addressOf, publicClient, sendAndRecord, wallet, type RoleName } from '../common.ts'
import { ENS, registryAbi, resolverAbi } from './contracts.ts'
import { ensData } from './resolve.ts'
import { ACCOUNTS_CHAINS_KEY, PAYMENT_KEY, accountsKey, consentDomain, consentMessage, consentTypes, encodeAccounts, encodePaymentPreference, encodeProof, parsePaymentPreference, proofKey, verifyOwnedAccounts, type PaymentEntry } from './agent-records.ts'

/**
 * Publishes, for milkchain.eth and every agent name:
 *   - ENSIP-28 owned accounts: `accounts[11155111]` + a consent proof SIGNED BY EACH ACCOUNT'S OWN KEY
 *   - `accounts-chains`
 *   - ENSIP-31 `payment-preference`: Circle USDC on Sepolia first, then native Sepolia ETH
 * One resolver multicall per name. Idempotent: a name whose records already verify is skipped.
 * Run: npm run ens:accounts
 */
const SEPOLIA = 11155111
const USDC_SEPOLIA = '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238' as Address // Circle's Sepolia USDC (verified on-chain)
const PAYMENTS: PaymentEntry[] = [
  { chainId: SEPOLIA, token: USDC_SEPOLIA },
  { chainId: SEPOLIA, token: null },
]
const CONSENT_DAYS = 180

/** Which accounts each name operates, and whose key signs each consent. */
const PLAN: Record<string, RoleName[]> = {
  'milkchain.eth': ['DEPLOYER', 'BROADCASTER'],
  'processor.milkchain.eth': ['PROCESSOR_AGENT'],
  'distributor.milkchain.eth': ['DISTRIBUTOR_AGENT'],
  'retailer.milkchain.eth': ['DEPLOYER'],
  'investigator.milkchain.eth': ['INVESTIGATOR_AGENT'],
}

const resolver = (await publicClient.readContract({ address: ENS.ethRegistry, abi: registryAbi, functionName: 'getResolver', args: ['milkchain'] })) as Address
const owner = wallet('DEPLOYER')
const expected = encodePaymentPreference(PAYMENTS)

async function status(name: string) {
  const owned = await verifyOwnedAccounts({ name, recordsChainId: SEPOLIA, accountChainId: SEPOLIA, readData: (k) => ensData(name, k), client: publicClient })
  const pay = await ensData(name, PAYMENT_KEY)
  return { owned, pay, ok: owned.length === PLAN[name].length && owned.every((o) => o.verified) && pay === expected }
}

for (const [name, roles] of Object.entries(PLAN)) {
  if ((await status(name)).ok) {
    console.log(`skip ${name}: records already verify`)
    continue
  }
  const accounts = roles.map(addressOf)
  const expiresAt = BigInt(Math.floor(Date.now() / 1000) + CONSENT_DAYS * 86400)
  const dns = toHex(packetToBytes(name))
  const calls: Hex[] = [
    encodeFunctionData({ abi: resolverAbi, functionName: 'setData', args: [dns, accountsKey(SEPOLIA), encodeAccounts(accounts)] }),
    encodeFunctionData({ abi: resolverAbi, functionName: 'setData', args: [dns, ACCOUNTS_CHAINS_KEY, encodeAbiParameters([{ type: 'uint256' }], [BigInt(SEPOLIA)])] }),
    encodeFunctionData({ abi: resolverAbi, functionName: 'setData', args: [dns, PAYMENT_KEY, expected] }),
  ]
  for (const role of roles) {
    // The ACCOUNT signs its own consent; the name owner cannot produce this.
    const signature = await wallet(role).signTypedData({ account: wallet(role).account!, domain: consentDomain(SEPOLIA), types: consentTypes, primaryType: 'Consent', message: consentMessage(name, SEPOLIA, addressOf(role), expiresAt) })
    calls.push(encodeFunctionData({ abi: resolverAbi, functionName: 'setData', args: [dns, proofKey(SEPOLIA, addressOf(role)), encodeProof(expiresAt, signature)] }))
  }
  await sendAndRecord(`ENSIP-28 + ENSIP-31 records on ${name}`, () => owner.writeContract({ account: owner.account!, chain: owner.chain, address: resolver, abi: resolverAbi, functionName: 'multicall', args: [calls] }), { name, accounts: accounts.join(' '), consentExpires: new Date(Number(expiresAt) * 1000).toISOString() })
}

let failed = 0
for (const name of Object.keys(PLAN)) {
  const s = await status(name)
  const prefs = parsePaymentPreference(s.pay)
  const line = s.owned.map((o) => `${o.account.slice(0, 8)}… ${o.verified ? `verified (${o.method})` : `NOT verified: ${o.reason}`}`).join('; ')
  console.log(`${s.ok ? 'PASS' : 'FAIL'}  ${name}\n      accounts: ${line}\n      payment-preference: ${prefs ? prefs.map((p) => (p.token ? `token ${p.token}` : 'native') + ` @${p.chainId}`).join(', ') : 'malformed'}`)
  if (!s.ok) failed++
}
if (failed) process.exit(1)
