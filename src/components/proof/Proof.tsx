import type { ReactNode } from 'react'
import { appChain, chainName, txUrl } from '../../config/chain'
import type { ProofResult } from '../../hooks/useProofCheck'
import { fmtDateTime, shortHex } from '../../lib/format'
import type { ChainRef, Provenance, Verification } from '../../services/api/schemas'
import { IconExternal } from '../Icons'
import { Badge, KV, type Tone } from '../ui'
import './Proof.css'

export type BadgeState = 'onchain_verified' | 'pending_confirmation' | 'offchain_record' | 'proof_invalid' | 'revoked' | 'demo_data'

const BADGE: Record<BadgeState, { tone: Tone; label: string; title: string }> = {
  onchain_verified: { tone: 'green', label: 'On-chain verified', title: 'A Merkle proof was checked on this device against a root read from the blockchain.' },
  pending_confirmation: { tone: 'blue', label: 'Pending confirmation', title: 'Submitted on-chain and awaiting confirmation.' },
  offchain_record: { tone: 'neutral', label: 'Off-chain record', title: 'Stored by the Milk Chain backend. Not a blockchain transaction.' },
  proof_invalid: { tone: 'red', label: 'Proof invalid', title: 'The cryptographic proof did not verify.' },
  revoked: { tone: 'red', label: 'Revoked', title: 'This identity has been revoked.' },
  demo_data: { tone: 'outline', label: 'Demo data', title: 'Synthetic demonstration record. Nothing here is on a blockchain.' },
}

export function VerificationBadge({ state }: { state: BadgeState }) {
  const b = BADGE[state]
  return (
    <Badge tone={b.tone} dot={state !== 'demo_data'} title={b.title}>
      {b.label}
    </Badge>
  )
}

const PROVENANCE: Record<Provenance, { tone: Tone; label: string; title: string }> = {
  onchain: { tone: 'green', label: 'On-chain', title: 'Recorded in a blockchain transaction.' },
  offchain: { tone: 'neutral', label: 'Off-chain', title: 'Recorded by the Milk Chain backend only.' },
  signed: { tone: 'blue', label: 'Signed', title: 'Signed by the participant’s key but not submitted on-chain.' },
  demo: { tone: 'outline', label: 'Demo', title: 'Synthetic demonstration record.' },
}

/** Where a record comes from. Only "On-chain" records have transactions. */
export function ProvenanceTag({ value }: { value: Provenance }) {
  const p = PROVENANCE[value]
  return (
    <Badge tone={p.tone} title={p.title}>
      {p.label}
    </Badge>
  )
}

/** Links to the configured chain's explorer. Renders nothing for records without a real transaction hash. */
export function TransactionLink({ chainRef, fallback = '—' }: { chainRef: ChainRef | null | undefined; fallback?: ReactNode }) {
  if (!chainRef) return <span className="muted">{fallback}</span>
  const url = txUrl(chainRef.txHash, chainRef.chainId)
  const text = shortHex(chainRef.txHash, 5)
  if (!url) return <span className="hash" title={`${chainRef.txHash} on ${chainName(chainRef.chainId)}`}>{text}</span>
  return (
    <a className="tx-link" href={url} target="_blank" rel="noopener noreferrer" title={`${chainRef.txHash} on ${chainName(chainRef.chainId)}`}>
      {text}
      <IconExternal width={13} height={13} />
      <span className="visually-hidden"> (opens block explorer in a new tab)</span>
    </a>
  )
}

type CheckState = 'pass' | 'warn' | 'fail' | 'pending' | 'na'

const CHECK_TONE: Record<CheckState, Tone> = { pass: 'green', warn: 'yellow', fail: 'red', pending: 'blue', na: 'neutral' }

export type IndicatorRow = { label: string; state: CheckState; value: string; detail?: string }

/** Separate indicators for identity, batch, proof, commitment, history and duplicates. */
export function buildIndicators(v: Verification, r: ProofResult): IndicatorRow[] {
  const demo = v.provenance === 'demo'
  const identity: IndicatorRow =
    v.status === 'verified' || v.status === 'suspicious'
      ? { label: 'Package identity', state: 'pass', value: 'Issued', detail: 'This identity was issued by a registered processor.' }
      : v.status === 'revoked'
        ? { label: 'Package identity', state: 'fail', value: 'Revoked' }
        : { label: 'Package identity', state: 'fail', value: 'Not recognised' }

  const batch: IndicatorRow = v.lotId ? { label: 'Batch association', state: 'pass', value: v.lotId } : { label: 'Batch association', state: 'na', value: 'None' }

  const proof: IndicatorRow = r.proof.ok
    ? { label: 'Merkle inclusion proof', state: 'pass', value: 'Valid', detail: demo ? 'Checked on this device against the demo lot root.' : 'Checked on this device.' }
    : r.proof.reason === 'no_proof'
      ? { label: 'Merkle inclusion proof', state: 'na', value: v.lotId ? 'Awaiting proof' : 'Not applicable' }
      : r.proof.reason === 'scheme_unsupported'
        ? { label: 'Merkle inclusion proof', state: 'warn', value: 'Unsupported scheme', detail: `This app cannot check proofs of type "${v.proof?.scheme}".` }
        : { label: 'Merkle inclusion proof', state: 'fail', value: 'Invalid', detail: r.proof.reason === 'leaf_mismatch' ? 'The proof is for a different package.' : 'The proof does not reach the stated root.' }

  const o = r.onchain
  const commitment: IndicatorRow =
    o.state === 'match'
      ? { label: 'On-chain batch commitment', state: 'pass', value: 'Root matches', detail: `Read from ${appChain.name}.` }
      : o.state === 'mismatch'
        ? { label: 'On-chain batch commitment', state: 'fail', value: 'Root differs', detail: 'The committed root does not match this proof.' }
        : o.state === 'not_committed'
          ? { label: 'On-chain batch commitment', state: 'warn', value: 'Not committed', detail: 'No root is committed for this lot yet.' }
          : o.state === 'loading'
            ? { label: 'On-chain batch commitment', state: 'pending', value: 'Checking…' }
            : o.state === 'error'
              ? { label: 'On-chain batch commitment', state: 'warn', value: 'Could not read', detail: o.message }
              : { label: 'On-chain batch commitment', state: 'na', value: 'Awaiting verification', detail: 'The batch registry contract is not configured in this build.' }

  const history: IndicatorRow = !v.journey.length
    ? { label: 'Supply-chain history', state: 'na', value: 'No records' }
    : v.status === 'suspicious'
      ? { label: 'Supply-chain history', state: 'warn', value: 'Inconsistent', detail: 'Scans do not match the recorded route.' }
      : { label: 'Supply-chain history', state: 'pass', value: `${v.journey.length} recorded steps` }

  const d = v.duplicateAssessment
  const dup: IndicatorRow = !d
    ? { label: 'Duplicate-scan assessment', state: 'na', value: 'Not assessed' }
    : { label: 'Duplicate-scan assessment', state: d.assessment === 'normal' ? 'pass' : d.assessment === 'watch' ? 'warn' : 'fail', value: d.assessment === 'normal' ? 'No concerns' : d.assessment === 'watch' ? 'Watch' : 'Suspicious', detail: d.explanation }

  return [identity, batch, proof, commitment, history, dup]
}

export function Indicators({ rows }: { rows: IndicatorRow[] }) {
  return (
    <ul className="indicators">
      {rows.map((r) => (
        <li key={r.label} className={`indicator indicator--${r.state}`}>
          <span className="indicator__mark" aria-hidden="true" />
          <span className="indicator__label">{r.label}</span>
          <Badge tone={CHECK_TONE[r.state]}>{r.value}</Badge>
          {r.detail && <span className="indicator__detail">{r.detail}</span>}
        </li>
      ))}
    </ul>
  )
}

export function proofBadgeState(v: Verification, r: ProofResult): BadgeState {
  if (v.status === 'revoked') return 'revoked'
  if (v.proof && !r.proof.ok && r.proof.reason !== 'no_proof' && r.proof.reason !== 'scheme_unsupported') return 'proof_invalid'
  if (r.onchainVerified) return 'onchain_verified'
  if (v.provenance === 'demo') return 'demo_data'
  return 'offchain_record'
}

export function ProofDetails({ v, r }: { v: Verification; r: ProofResult }) {
  return (
    <div className="stack">
      <div className="row">
        <VerificationBadge state={proofBadgeState(v, r)} />
        {v.provenance === 'demo' && <span className="small muted">The proof math runs for real; the data and root are synthetic.</span>}
      </div>
      <KV
        items={[
          ['Package identity', <span className="hash">{v.packageId}</span>],
          ['Parent production batch', v.lotId ?? '—'],
          ['Merkle proof', r.proof.ok ? 'Valid (checked on this device)' : r.proof.reason === 'no_proof' ? 'Awaiting verification' : 'Did not verify'],
          ['Proof scheme', v.proof ? <span className="hash">{v.proof.scheme}</span> : '—'],
          ['Proof length', v.proof ? `${v.proof.proof.length} sibling hashes` : '—'],
          ['Leaf', v.proof ? <span className="hash">{shortHex(v.proof.leaf, 10)}</span> : '—'],
          ['Root in proof', v.proof ? <span className="hash">{shortHex(v.proof.root, 10)}</span> : '—'],
          ['Committed root', r.onchain.state === 'match' || r.onchain.state === 'mismatch' ? <span className="hash">{shortHex(r.onchain.root, 10)}</span> : r.onchain.state === 'not_configured' ? 'Contract not configured' : r.onchain.state === 'not_committed' ? 'None committed' : r.onchain.state === 'loading' ? 'Reading…' : 'Unavailable'],
          ['Verification time', fmtDateTime(new Date().toISOString())],
          ['Transaction reference', <TransactionLink chainRef={v.batchCommitment?.chainRef} fallback="None" />],
        ]}
      />
    </div>
  )
}
