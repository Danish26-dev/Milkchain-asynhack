import { TransactionReceiptNotFoundError, createPublicClient, http, keccak256, parseAbi, toHex, type Address, type Hex, type PublicClient } from 'viem'
import { sepolia } from 'viem/chains'
import { GuardController } from '@bloxchain/sdk'
import { CONTRACTS, PRINCIPALS } from './agent-accounts.ts'
import type { ChainRecords } from './chain-records.ts'

/**
 * Reads the real state of the Milk Chain deployment from Ethereum Sepolia, on a timer, so the API
 * reports what the chain says now rather than what a log file says happened:
 *   - every logged transaction receipt (status, block)
 *   - the governed account: owner, broadcasters, recovery, time lock, holders of each agent role
 *   - the registry: governor, committed lot roots, lab-evidence hashes, approved proposals
 * Reads only; no key is involved. If Sepolia is unreachable the previous snapshot is kept and the
 * error is reported, never hidden.
 */
export type ChainSnapshot = {
  checkedAt: string
  blockNumber: number
  receipts: Record<string, { status: 'success' | 'reverted'; block: number } | null>
  account: { address: Address; owner: Address; broadcasters: Address[]; recovery: Address; timeLockSec: number; roles: Record<string, Address[]> }
  registry: { address: Address; governor: Address; lotRoots: Record<string, Hex>; labEvidence: Record<string, Hex>; proposals: { caseId: string; evidenceRoot: Hex; action: string; proposedAt: number }[] }
}

export interface ChainVerifierLike {
  snapshot(): ChainSnapshot | null
  lastError(): string | null
}

const registryAbi = parseAbi([
  'function governor() view returns (address)',
  'function batchRoot(string lotId) view returns (bytes32)',
  'function labEvidence(string batchId) view returns (bytes32)',
  'function proposalCount() view returns (uint256)',
  'function proposalAt(uint256 id) view returns (string caseId, bytes32 evidenceRoot, string action, uint64 proposedAt)',
])

export const AGENT_ROLE_NAMES = ['PROCESSOR_AGENT_ROLE', 'DISTRIBUTOR_AGENT_ROLE', 'INVESTIGATOR_AGENT_ROLE'] as const

export class ChainVerifier implements ChainVerifierLike {
  private snap: ChainSnapshot | null = null
  private error: string | null = null
  private timer: NodeJS.Timeout | null = null
  private running: Promise<ChainSnapshot | null> | null = null
  private readonly client: PublicClient

  constructor(
    private readonly records: ChainRecords,
    private readonly lotIds: string[],
    private readonly batchIds: string[],
    rpcUrl = process.env.SEPOLIA_RPC_URL ?? 'https://ethereum-sepolia-rpc.publicnode.com',
  ) {
    this.client = createPublicClient({ chain: sepolia, transport: http(rpcUrl, { timeout: 15_000, retryCount: 2 }) }) as PublicClient
  }

  snapshot() {
    return this.snap
  }
  lastError() {
    return this.error
  }

  start(intervalMs = 5 * 60_000) {
    void this.refresh()
    this.timer = setInterval(() => void this.refresh(), intervalMs)
    this.timer.unref()
    return this
  }
  stop() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  /** One refresh at a time: a slow RPC must not stack overlapping runs. */
  refresh(): Promise<ChainSnapshot | null> {
    this.running ??= this.doRefresh().finally(() => {
      this.running = null
    })
    return this.running
  }

  private async doRefresh(): Promise<ChainSnapshot | null> {
    try {
      const c = this.client
      const reg = CONTRACTS.registry as Address
      const read = <T>(functionName: string, args: unknown[] = []) => c.readContract({ address: reg, abi: registryAbi, functionName, args } as never) as Promise<T>

      const hashes = [...new Set(this.records.entries.filter((e) => e.kind === 'transaction' && e.hash).map((e) => e.hash!))]
      // Only "receipt not found" means the transaction is missing. Any other error (timeout, 429) aborts this
      // refresh so the last good snapshot is kept, instead of reporting real transactions as missing.
      // Fetched 10 at a time to stay under public-RPC rate limits.
      const receiptList: (readonly [Hex, { status: 'success' | 'reverted'; block: number } | null])[] = []
      for (let i = 0; i < hashes.length; i += 10) {
        receiptList.push(
          ...(await Promise.all(
            hashes.slice(i, i + 10).map((h) =>
              c.getTransactionReceipt({ hash: h }).then(
                (r) => [h, { status: r.status, block: Number(r.blockNumber) }] as const,
                (e: unknown) => {
                  if (e instanceof TransactionReceiptNotFoundError) return [h, null] as const
                  throw e
                },
              ),
            ),
          )),
        )
      }

      // Role-gated views on the governed account are read "as" the broadcaster (an eth_call sender, no key).
      const gc = new GuardController(c as never, undefined, CONTRACTS.governedAccount, sepolia, PRINCIPALS.broadcaster)
      const [owner, broadcasters, recovery, timeLock, ...roleHolders] = await Promise.all([
        gc.owner(),
        gc.getBroadcasters(),
        gc.getRecovery(),
        gc.getTimeLockPeriodSec(),
        // No catch: an RPC failure must not look like "this role has no holders".
        ...AGENT_ROLE_NAMES.map((n) => gc.getAuthorizedWallets(keccak256(toHex(n)), PRINCIPALS.broadcaster)),
      ])

      const [governor, count, blockNumber] = await Promise.all([read<Address>('governor'), read<bigint>('proposalCount'), c.getBlockNumber()])
      const lotRoots = Object.fromEntries(await Promise.all(this.lotIds.map(async (id) => [id, await read<Hex>('batchRoot', [id])] as const)))
      const labEvidence = Object.fromEntries(await Promise.all(this.batchIds.map(async (id) => [id, await read<Hex>('labEvidence', [id])] as const)))
      const proposals = await Promise.all(
        Array.from({ length: Number(count) }, async (_, i) => {
          const [caseId, evidenceRoot, action, proposedAt] = await read<readonly [string, Hex, string, bigint]>('proposalAt', [BigInt(i)])
          return { caseId, evidenceRoot, action, proposedAt: Number(proposedAt) }
        }),
      )

      this.snap = {
        checkedAt: new Date().toISOString(),
        blockNumber: Number(blockNumber),
        receipts: Object.fromEntries(receiptList),
        account: { address: CONTRACTS.governedAccount, owner, broadcasters, recovery, timeLockSec: Number(timeLock), roles: Object.fromEntries(AGENT_ROLE_NAMES.map((n, i) => [n, roleHolders[i] as Address[]])) },
        registry: { address: reg, governor, lotRoots, labEvidence, proposals },
      }
      this.error = null
    } catch (e) {
      this.error = `${new Date().toISOString()}: ${(e as Error).message.split('\n')[0].slice(0, 200)}`
      // With no snapshot yet, /chain/verification answers 503; retry soon rather than at the next 5-minute tick.
      if (!this.snap && this.timer) setTimeout(() => void this.refresh(), 30_000).unref()
    }
    return this.snap
  }
}
