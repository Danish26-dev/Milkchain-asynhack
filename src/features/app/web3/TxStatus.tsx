import { BaseError, UserRejectedRequestError, type Hash } from 'viem'
import { useWaitForTransactionReceipt } from 'wagmi'
import { TransactionLink } from '../../../components/proof/Proof'
import { Badge } from '../../../components/ui'
import { appChain } from '../../../config/chain'

export type TxPhase = 'idle' | 'awaiting_signature' | 'pending' | 'confirmed' | 'reverted' | 'rejected' | 'error'

export function explainTxError(e: unknown): { phase: 'rejected' | 'error'; message: string } {
  if (e instanceof BaseError && e.walk((x) => x instanceof UserRejectedRequestError)) return { phase: 'rejected', message: 'You rejected the request in your wallet. Nothing was sent.' }
  const msg = e instanceof BaseError ? e.shortMessage : (e as Error)?.message
  return { phase: 'error', message: msg || 'The transaction could not be sent.' }
}

/** Shows the real state of a transaction: signature, pending, receipt, revert or rejection. */
export function TxStatus({ hash, signing, error }: { hash?: Hash; signing: boolean; error: unknown }) {
  const receipt = useWaitForTransactionReceipt({ hash, chainId: appChain.id, query: { enabled: !!hash } })
  let phase: TxPhase = 'idle'
  let note = ''
  if (signing) phase = 'awaiting_signature'
  else if (error) {
    const x = explainTxError(error)
    phase = x.phase
    note = x.message
  } else if (hash && receipt.isPending) phase = 'pending'
  else if (receipt.data) phase = receipt.data.status === 'success' ? 'confirmed' : 'reverted'
  else if (receipt.error) {
    phase = 'error'
    note = (receipt.error as BaseError).shortMessage ?? 'Could not fetch the receipt.'
  }
  if (phase === 'idle') return null

  const badge = {
    awaiting_signature: <Badge tone="blue" dot>Confirm in your wallet</Badge>,
    pending: <Badge tone="blue" dot>Pending confirmation</Badge>,
    confirmed: <Badge tone="green" dot>Confirmed on {appChain.name}</Badge>,
    reverted: <Badge tone="red" dot>Reverted on-chain</Badge>,
    rejected: <Badge tone="neutral">Rejected in wallet</Badge>,
    error: <Badge tone="red">Failed</Badge>,
  }[phase]

  return (
    <div className="tx-status" role="status" aria-live="polite">
      <div className="row">
        {badge}
        {hash && <TransactionLink chainRef={{ txHash: hash, chainId: appChain.id, blockNumber: receipt.data ? Number(receipt.data.blockNumber) : undefined }} />}
      </div>
      {receipt.data && (
        <p className="small muted">
          Block {receipt.data.blockNumber.toString()} · gas used {receipt.data.gasUsed.toString()}
          {phase === 'reverted' && '. The governed account rejected this call.'}
        </p>
      )}
      {note && <p className="small">{note}</p>}
    </div>
  )
}
