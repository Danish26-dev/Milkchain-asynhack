import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import type { Hash, Hex } from 'viem'
import { useWaitForTransactionReceipt, useWriteContract } from 'wagmi'
import { IconExternal } from '../../components/Icons'
import { ProvenanceTag, TransactionLink } from '../../components/proof/Proof'
import { Badge, Card, DataTable, EmptyState, ErrorState, KV, LoadingBlock, Modal, Notice, PageHeader, Stat } from '../../components/ui'
import { addressUrl, appChain, chainName } from '../../config/chain'
import { contracts } from '../../config/contracts'
import { fmtDateTime, ROLE_LABEL, shortHex, titleCase } from '../../lib/format'
import type { ChainRef, GovernanceExecution, GovernanceProposal } from '../../services/api/schemas'
import { useGovernance } from '../../services/queries'
import { StatusBadge, useParticipantIndex } from './common'
import { useSession } from './session'
import { TxStatus } from './web3/TxStatus'
import { ConnectPrompt } from './web3/WalletUI'

export default function GovernancePage() {
  const q = useGovernance()
  const s = useSession()
  const idx = useParticipantIndex()

  if (q.isPending)
    return (
      <Card>
        <LoadingBlock rows={6} />
      </Card>
    )
  if (q.isError)
    return (
      <Card>
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </Card>
    )
  const g = q.data
  const by = (st: GovernanceProposal['status']) => g.proposals.filter((p) => p.status === st)
  const account = g.governedAccount ?? contracts.governedAccount?.address ?? null

  return (
    <>
      <PageHeader eyebrow="Web3 · Bloxchain" title="Governance" desc="Sensitive actions run through a governed smart account. The agent proposes, an authorised officer approves with their wallet, and the contract enforces who may do what." />

      {!s.connected && <ConnectPrompt reason="Connect an authorised officer wallet to approve or reject proposals." />}

      <div className="grid grid--stats" style={{ marginTop: 'var(--sp-4)' }}>
        <Stat label="Pending proposals" value={by('pending').length} alert={by('pending').length > 0} />
        <Stat label="Approved" value={by('approved').length + by('executed').length} />
        <Stat label="Rejected" value={by('rejected').length} />
        <Stat label="Executions recorded" value={g.executions.length} />
      </div>

      <div className="grid grid--2" style={{ marginTop: 'var(--sp-4)' }}>
        <Card title="Governed account">
          <KV
            items={[
              ['Account', account ? <a className="hash" href={addressUrl(account, g.chainId) ?? '#'} target="_blank" rel="noopener noreferrer">{account}</a> : <span className="muted">Not configured yet</span>],
              ['Network', chainName(g.chainId)],
              ['Contract interface', contracts.governedAccount ? 'Configured in this build' : 'Awaiting address and ABI from Omkar'],
              ['Record', <ProvenanceTag value={g.provenance} />],
            ]}
          />
          <h3 className="card__title" style={{ margin: 'var(--sp-4) 0 var(--sp-2)' }}>
            Account roles
          </h3>
          <KV items={g.roles.map((r) => [r.role, r.holders.length ? r.holders.map((h) => shortHex(h, 4)).join(', ') : <span className="muted">Not reported</span>])} />
        </Card>
        <Card title="Your access">
          <KV
            items={[
              ['Connected wallet', s.address ? <span className="hash">{s.address}</span> : 'Not connected'],
              ['Network', s.connected ? (s.wrongNetwork ? <Badge tone="red">Wrong network</Badge> : <Badge tone="green">{appChain.name}</Badge>) : '—'],
              ['Permission role (backend)', s.verifiedRoles.length ? s.verifiedRoles.map((r) => ROLE_LABEL[r]).join(', ') : 'None'],
            ]}
          />
          <h3 className="card__title" style={{ margin: 'var(--sp-4) 0 var(--sp-2)' }}>
            Allowed operations
          </h3>
          <DataTable
            caption="Allowed operations"
            rows={g.allowedOperations}
            rowKey={(o) => o.operation}
            columns={[
              { key: 'o', header: 'Operation', render: (o) => <span className="mono small">{o.operation}</span> },
              { key: 'r', header: 'Allowed roles', render: (o) => o.allowedRoles.map((r) => ROLE_LABEL[r] ?? r).join(', ') },
            ]}
          />
        </Card>
      </div>

      <h2 className="gov-h2">Investigation proposals</h2>
      {g.proposals.length ? (
        <div className="stack">
          {[...by('pending'), ...g.proposals.filter((p) => p.status !== 'pending')].map((p) => (
            <ProposalCard key={p.id} p={p} name={idx.name} spotlight={p.id === g.proposals.find((x) => x.status === 'pending')?.id} />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState title="No proposals" />
        </Card>
      )}

      <h2 className="gov-h2">Policy enforcement results</h2>
      <p className="small muted" style={{ marginBottom: 'var(--sp-3)' }}>
        The allowed and rejected operations below are reported by the backend. Where a transaction hash exists, its outcome is re-read from {appChain.name} here instead of being taken on trust.
      </p>
      <Card flush mooTarget="governance-results">
        <DataTable
          caption="Governed account execution results"
          rows={g.executions}
          rowKey={(e) => e.id}
          columns={[
            { key: 'op', header: 'Operation', render: (e) => <span className="mono small">{e.operation}</span> },
            { key: 'who', header: 'Actor', render: (e) => `${e.actor} (${ROLE_LABEL[e.actorRole] ?? e.actorRole})` },
            { key: 'o', header: 'Outcome', render: (e) => <OutcomeBadge e={e} /> },
            { key: 'why', header: 'Reason', render: (e) => <span className="small">{e.reason ?? '—'}</span> },
            { key: 'at', header: 'When', render: (e) => fmtDateTime(e.at), className: 'nowrap' },
            { key: 'tx', header: 'Transaction', render: (e) => (e.chainRef ? <ChainCheck chainRef={e.chainRef} /> : <span className="small muted">{e.provenance === 'demo' ? 'Demo · no transaction' : 'None'}</span>) },
          ]}
        />
      </Card>
      {g.provenance === 'demo' && <Notice tone="info">These results are demo records illustrating the required scenario: an authorised processor operation succeeds, and an unauthorised distributor call is rejected by the governed account. They become real once Omkar's contracts report actual transactions.</Notice>}
    </>
  )
}

function OutcomeBadge({ e }: { e: GovernanceExecution }) {
  const t = { executed: 'green', rejected_by_policy: 'red', reverted: 'red', pending: 'blue' } as const
  return (
    <Badge tone={t[e.outcome]} dot>
      {e.outcome === 'rejected_by_policy' ? 'Rejected by policy' : titleCase(e.outcome)}
    </Badge>
  )
}

/** Re-reads a reported transaction's receipt from the chain. */
function ChainCheck({ chainRef }: { chainRef: ChainRef }) {
  const r = useWaitForTransactionReceipt({ hash: chainRef.txHash as Hash, chainId: chainRef.chainId })
  return (
    <span className="stack" style={{ gap: 4 }}>
      <TransactionLink chainRef={chainRef} />
      {r.isPending ? <span className="small muted">Checking chain…</span> : r.data ? <Badge tone={r.data.status === 'success' ? 'green' : 'red'}>{r.data.status === 'success' ? 'Success on-chain' : 'Reverted on-chain'}</Badge> : <Badge tone="yellow">Not found on chain</Badge>}
    </span>
  )
}

function ProposalCard({ p, name, spotlight }: { p: GovernanceProposal; name: (id: string) => string; spotlight?: boolean }) {
  const s = useSession()
  const qc = useQueryClient()
  const [confirm, setConfirm] = useState<'approve' | 'reject' | null>(null)
  const [evidence, setEvidence] = useState(false)
  const write = useWriteContract()
  const c = contracts.governedAccount

  const blockers: string[] = []
  if (p.status !== 'pending') blockers.push('This proposal is no longer pending.')
  if (!c) blockers.push('The governed account contract is not configured in this build.')
  if (!p.onchainId) blockers.push('This proposal has no on-chain proposal ID.')
  if (!s.connected) blockers.push('Connect your wallet.')
  else if (s.wrongNetwork) blockers.push(`Switch your wallet to ${appChain.name}.`)
  if (s.connected && !s.verifiedRoles.includes('food_safety_officer')) blockers.push('The backend has not registered this wallet as a food safety officer.')
  const can = blockers.length === 0

  const send = (kind: 'approve' | 'reject') => {
    setConfirm(null)
    write.writeContract(
      { address: c!.address, abi: c!.abi, functionName: kind === 'approve' ? 'approveProposal' : 'rejectProposal', args: [p.onchainId as Hex], chainId: appChain.id },
      { onSettled: () => qc.invalidateQueries({ queryKey: ['getGovernance'] }) },
    )
  }

  return (
    <article className={`card proposal proposal--${p.status}`} data-moo-target={spotlight ? 'governance-proposal' : undefined}>
      <header className="proposal__head">
        <div>
          <p className="mono small muted">
            {p.id}
            {p.caseId && (
              <>
                {' · '}
                <Link to={`/app/investigations/${p.caseId}`}>{p.caseId}</Link>
              </>
            )}
          </p>
          <h3 className="proposal__action">{p.action}</h3>
        </div>
        <div className="row">
          <StatusBadge status={p.status} />
          <ProvenanceTag value={p.provenance} />
        </div>
      </header>
      <KV
        items={[
          ['Risk explanation', p.riskExplanation],
          ['Affected distributor', p.distributorId ? name(p.distributorId) : '—'],
          ['Related production batches', p.batchIds.join(', ')],
          ['Required approval', p.requiredApproval],
          ['Proposed by', <span className="mono">{p.proposedBy}</span>],
          ['Proposed', fmtDateTime(p.proposedAt)],
          ['On-chain proposal', p.onchainId ? <span className="hash">{shortHex(p.onchainId, 8)}</span> : 'Not on-chain'],
          ['Transaction', <TransactionLink chainRef={p.chainRef} fallback="None" />],
        ]}
      />
      <div className="row proposal__actions">
        <button className="ibtn ibtn--primary" disabled={!can || write.isPending} onClick={() => setConfirm('approve')}>
          Approve
        </button>
        <button className="ibtn ibtn--danger" disabled={!can || write.isPending} onClick={() => setConfirm('reject')}>
          Reject
        </button>
        <button className="ibtn" onClick={() => setEvidence(true)}>
          View evidence
        </button>
      </div>
      {!can && p.status === 'pending' && (
        <ul className="blockers">
          {blockers.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      )}
      <TxStatus hash={write.data} signing={write.isPending} error={write.error} />

      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm === 'approve' ? 'Approve this proposal?' : 'Reject this proposal?'}
        footer={
          <>
            <button className="ibtn" onClick={() => setConfirm(null)}>
              Cancel
            </button>
            <button className={`ibtn ${confirm === 'approve' ? 'ibtn--primary' : 'ibtn--danger'}`} onClick={() => confirm && send(confirm)}>
              Open wallet to {confirm}
            </button>
          </>
        }
      >
        <p>{p.action}</p>
        <KV
          items={[
            ['Contract', c ? <span className="hash">{c.address}</span> : '—'],
            ['Function', <span className="mono">{confirm === 'approve' ? 'approveProposal' : 'rejectProposal'}(bytes32)</span>],
            ['Proposal ID', <span className="hash">{p.onchainId}</span>],
            ['Network', appChain.name],
            ['From', <span className="hash">{s.address}</span>],
          ]}
        />
        <p className="small muted">Your wallet will show the transaction and ask you to confirm. Milk Chain never signs for you. The contract decides whether your role may perform this action.</p>
      </Modal>

      <Modal open={evidence} onClose={() => setEvidence(false)} title={`Evidence for ${p.id}`}>
        <ul className="evidence">
          {p.evidenceRefs.map((e) => (
            <li key={e}>
              <span className="mono small">{e}</span>
              <span className="small">Referenced in {p.caseId ?? 'this proposal'}</span>
              <span />
            </li>
          ))}
        </ul>
        {p.caseId && (
          <Link className="ibtn" to={`/app/investigations/${p.caseId}`}>
            Open {p.caseId} <IconExternal width={13} height={13} />
          </Link>
        )}
      </Modal>
    </article>
  )
}
