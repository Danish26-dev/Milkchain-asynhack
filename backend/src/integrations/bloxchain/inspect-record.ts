import { sepolia } from 'viem/chains'
import { GuardController, explainError, txStatusName } from '@bloxchain/sdk'
import { addressOf, publicClient } from '../common.ts'
import { addresses } from './lib.ts'

/** Prints a governed-account record: status, gas limit and decoded result. Usage: npm run blox:record -- <txId> */
const txId = BigInt(process.argv[2] ?? '0')
const { account } = addresses()
const reader = new GuardController(publicClient as never, undefined, account, sepolia, addressOf('BROADCASTER'))
const r = (await reader.getTransaction(txId)) as unknown as Record<string, unknown> & { params: Record<string, unknown>; result: `0x${string}`; status: number }
console.log('status   ', txStatusName(Number(r.status)))
console.log('gasLimit ', String(r.params.gasLimit))
console.log('target   ', r.params.target, 'selector', r.params.executionSelector)
console.log('result   ', String(r.result).slice(0, 200))
if (r.result && r.result !== '0x') {
  const x = explainError({ data: r.result })
  console.log('decoded  ', x.errorName, JSON.stringify(x.args, (_, v) => (typeof v === 'bigint' ? v.toString() : v)))
}
