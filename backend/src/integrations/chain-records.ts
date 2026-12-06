import { existsSync, readFileSync } from 'node:fs'
import type { ChainRef } from '../domain/types.ts'
import { SEPOLIA } from './agent-accounts.ts'

/**
 * Read-only view of docs/deployments.json: the committed record of every transaction the
 * on-chain scripts sent, written from real receipts. The API uses it to attach transaction
 * references to records. It never invents one: a missing or failed step simply yields null, and
 * the frontend re-reads every receipt from the chain itself.
 */
export type LogEntry = { step: string; kind: string; hash?: `0x${string}`; address?: string; status?: 'success' | 'reverted'; block?: number; at: string; detail?: Record<string, string> }

export class ChainRecords {
  constructor(readonly entries: LogEntry[]) {}

  static load(path = new URL('../../../docs/deployments.json', import.meta.url)): ChainRecords {
    if (!existsSync(path)) return new ChainRecords([])
    return new ChainRecords((JSON.parse(readFileSync(path, 'utf8')) as { entries: LogEntry[] }).entries)
  }

  /** Latest transaction whose step starts with `prefix` and has the wanted receipt status. */
  tx(prefix: string, status: 'success' | 'reverted' = 'success'): LogEntry | null {
    return this.entries.filter((e) => e.kind === 'transaction' && e.hash && e.status === status && e.step.startsWith(prefix)).at(-1) ?? null
  }

  static ref(e: LogEntry | null): ChainRef | null {
    return e?.hash ? { txHash: e.hash, chainId: SEPOLIA, ...(e.block ? { blockNumber: e.block } : {}) } : null
  }
}
