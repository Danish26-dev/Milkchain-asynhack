import { decodeErrorResult, type Hex } from 'viem'
import { ALL_ERROR_ABI, GAS_ENVELOPE } from '@bloxchain/sdk'
import { publicClient } from './common.ts'

/**
 * Explains a failed Sepolia transaction: gas used versus limit (out-of-gas shows as used ~= limit),
 * then replays it as a call at the parent block and decodes the revert with the Bloxchain error ABI.
 * Usage: npm run diagnose:tx -- 0x<hash>
 */
const hash = process.argv[2] as Hex
if (!/^0x[0-9a-fA-F]{64}$/.test(hash ?? '')) throw new Error('usage: npm run diagnose:tx -- 0x<transaction hash>')
const tx = await publicClient.getTransaction({ hash })
const rc = await publicClient.getTransactionReceipt({ hash })
console.log('gas limit', tx.gas, 'gas used', rc.gasUsed, 'envelope', GAS_ENVELOPE.guardConfigBatch)
try {
  await publicClient.call({ account: tx.from, to: tx.to!, data: tx.input, gas: tx.gas, blockNumber: rc.blockNumber - 1n })
  console.log('replay at parent block: no revert')
} catch (e) {
  const data = (e as { cause?: { data?: Hex; raw?: Hex } }).cause?.data ?? (e as { cause?: { raw?: Hex } }).cause?.raw ?? ((e as Error).message.match(/0x[0-9a-fA-F]{8,}/)?.[0] as Hex | undefined)
  console.log('raw revert', data?.slice(0, 200))
  try {
    const d = decodeErrorResult({ abi: ALL_ERROR_ABI as never, data: data! })
    console.log('decoded', d.errorName, JSON.stringify(d.args, (_, v) => (typeof v === 'bigint' ? v.toString() : v)))
  } catch {
    console.log('message', (e as Error).message.split('\n').slice(0, 4).join(' | '))
  }
}
