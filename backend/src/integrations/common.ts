import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPublicClient, createWalletClient, http, type Account, type Hex, type PublicClient, type WalletClient } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { sepolia } from 'viem/chains'

/**
 * Shared helpers for the on-chain scripts. Keys come from backend/.env (gitignored) via
 * `node --env-file=.env`. They are never printed, logged or written anywhere.
 * Every transaction is appended to docs/deployments.json with its hash, so the repository
 * carries a verifiable record of exactly what was executed on-chain.
 */
export const ROLES = ['DEPLOYER', 'BROADCASTER', 'RECOVERY', 'OFFICER', 'PROCESSOR_AGENT', 'DISTRIBUTOR_AGENT', 'INVESTIGATOR_AGENT'] as const
export type RoleName = (typeof ROLES)[number]

export const EXPLORER = 'https://sepolia.etherscan.io'
const RPC = process.env.SEPOLIA_RPC_URL ?? 'https://ethereum-sepolia-rpc.publicnode.com'

export const publicClient: PublicClient = createPublicClient({ chain: sepolia, transport: http(RPC) })

export function account(role: RoleName): Account {
  const key = process.env[`${role}_PRIVATE_KEY`]
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) throw new Error(`${role}_PRIVATE_KEY is missing or malformed in backend/.env`)
  return privateKeyToAccount(key as Hex)
}

export const wallet = (role: RoleName): WalletClient => createWalletClient({ account: account(role), chain: sepolia, transport: http(RPC) })

export const addressOf = (role: RoleName) => account(role).address

/* ------------------------------ deployment log ----------------------------- */

const LOG = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'docs', 'deployments.json')

export type LogEntry = { step: string; kind: 'transaction' | 'contract' | 'note'; hash?: Hex; address?: string; status?: 'success' | 'reverted'; block?: number; link?: string; detail?: Record<string, string>; at: string }

export function readLog(): LogEntry[] {
  return existsSync(LOG) ? (JSON.parse(readFileSync(LOG, 'utf8')) as { entries: LogEntry[] }).entries : []
}

export function record(entry: Omit<LogEntry, 'at' | 'link'>): LogEntry {
  const full: LogEntry = { ...entry, at: new Date().toISOString(), link: entry.hash ? `${EXPLORER}/tx/${entry.hash}` : entry.address ? `${EXPLORER}/address/${entry.address}` : undefined }
  mkdirSync(dirname(LOG), { recursive: true })
  writeFileSync(LOG, JSON.stringify({ network: 'Ethereum Sepolia', chainId: sepolia.id, entries: [...readLog(), full] }, null, 2) + '\n')
  return full
}

/** Sends a transaction, waits for the receipt, logs the real outcome and returns it. Never claims success without a receipt. */
export async function sendAndRecord(step: string, send: () => Promise<Hex>, detail?: Record<string, string>) {
  const hash = await send()
  const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 180_000 })
  record({ step, kind: 'transaction', hash, status: receipt.status, block: Number(receipt.blockNumber), detail })
  console.log(`${receipt.status === 'success' ? 'OK ' : 'REVERTED'} ${step}\n   ${EXPLORER}/tx/${hash}`)
  return receipt
}

export const eth = (wei: bigint) => `${Number(wei) / 1e18} ETH`
