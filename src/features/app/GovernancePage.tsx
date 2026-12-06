import { useState } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import type { Hash } from 'viem'
import { IconExternal } from '../../components/Icons'
import { ProvenanceTag, TransactionLink } from '../../components/proof/Proof'
import { Badge, Card, DataTable, EmptyState, ErrorState, KV, LoadingBlock, Modal, Notice, PageHeader, Stat } from '../../components/ui'
import { addressUrl, appChain, chainName, publicClient } from '../../config/chain'
import { contracts } from '../../config/contracts'
import { fmtDateTime, ROLE_LABEL, shortHex } from '../../lib/format'
import type { ChainRef, GovernanceExecution, GovernanceProposal } from '../../services/api/schemas'
import { useGovernance } from '../../services/queries'
import { StatusBadge, useParticipantIndex } from './common'

/**
 * Read-only view of the Bloxchain governed account. Approval is a meta-transaction signed by the
 * officer's own wallet and submitted by the broadcaster; this page shows the outcome and its
 * transaction evidence, it never approves. (The account has no approveProposal(bytes32) function.)
 */
export default function GovernancePage() {
  const q = useGovernance()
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
  const demo = g.provenance === 'demo'
  const by = (st: GovernanceProposal['status']) => g.proposals.filter((p) => p.status === st)
  const account = g.governedAccount ?? contracts.governedAccount?.address ?? null
  const kinds = g.executions.map(classify)
  const count = (k: ExecKind) => kinds.filter((x) => x === k).length

  return (
    <>
      <PageHeader eyebrow="Web3 · Bloxchain" title="Governance" desc="Sensitive actions run through a governed smart account. An agent requests, an authorised officer approves with their own wallet, and the contract enforces who may do what." />

      <Notice tone="info">
        This page is read-only. Approval is signed by the food-safety officer&rsquo;s own wallet as a meta-transaction and submitted by the broadcaster, so no approval button exists here. Every outcome below links to its {demo ? 'demo record' : `transaction on ${appChain.name}`}.
      </Notice>

      <div className="grid grid--stats" style={{ marginTop: 'var(--sp-4)' }}>
        <Stat label="Executed on-chain" value={count('executed_onchain')} />
        <Stat label="Refused by policy (on-chain)" value={count('refused_onchain')} />
        <Stat label="Pending" value={count('pending')} />
        <Stat label="Proposals executed" value={by('executed').length} />
      </div>

      <div className="grid grid--2" style={{ marginTop: 'var(--sp-4)' }}>
        <Card title="Governed account">
          <KV
            items={[
              ['Account', account ? <a className="hash" href={addressUrl(account, g.chainId) ?? '#'} target="_blank" rel="noopener noreferrer">{account}</a> : <span className="muted">Not configured yet</span>],
              ['Type', 'Bloxchain BasicAccount (governed account)'],
              ['Network', chainName(g.chainId)],
              ['Role holders read from', g.rolesSource ? titleSource(g.rolesSource) : demo ? 'Demo records' : 'Backend'],
              ['Record', <ProvenanceTag value={g.provenance} />],
            ]}
          />
          <h3 className="card__title" style={{ margin: 'var(--sp-4) 0 var(--sp-2)' }}>
            Owner and configured roles
          </h3>
          <KV
            items={g.roles.map((r) => [
              r.role,
              r.holders.length ? (
                <span className="stack" style={{ gap: 2 }}>
                  {r.holders.map((h) =>
                    /^0x[0-9a-fA-F]{40}$/.test(h) ? (
                      <a key={h} className="hash" href={addressUrl(h, g.chainId) ?? '#'} target="_blank" rel="noopener noreferrer">
                        {shortHex(h, 5)}
                      </a>
                    ) : (
                      <span key={h} className="mono small">
                        {h}
                      </span>
                    ),
                  )}
                </span>
              ) : (
                <span className="muted">Not reported</span>
              ),
            ])}
          />
        </Card>
        <Card title="Permitted operations">
          <p className="small muted" style={{ marginBottom: 'var(--sp-3)' }}>
            The governed account allows each function only for the listed roles. Anything else is refused on-chain.
          </p>
          <DataTable
            caption="Permitted operations"
            rows={g.allowedOperations}
            rowKey={(o) => o.operation}
            columns={[
              { key: 'o', header: 'Operation', render: (o) => <span className="mono small">{o.operation}</span> },
              { key: 'r', header: 'Allowed roles', render: (o) => o.allowedRoles.map((r) => ROLE_LABEL[r] ?? r).join(', ') },
            ]}
          />
        </Card>
      </div>

      <h2 className="gov-h2">Policy enforcement results</h2>
      <p className="small muted" style={{ marginBottom: 'var(--sp-3)' }}>
        Where a transaction hash exists, its receipt is re-read from {appChain.name} here instead of being taken on trust. A refusal shows as a reverted transaction on the explorer: that revert is the account enforcing its policy, not an error.
      </p>
      <Card flush mooTarget="governance-results">
        <DataTable
          caption="Governed account execution results"
          rows={g.executions}
          rowKey={(e) => e.id}
          columns={[
            { key: 'op', header: 'Operation', render: (e) => <span className="small">{e.operation}</span> },
            { key: 'who', header: 'Actor', render: (e) => <Actor e={e} chainId={g.chainId} /> },
            { key: 'o', header: 'Outcome', render: (e) => <OutcomeBadge e={e} /> },
            { key: 'why', header: 'Reason', render: (e) => <span className="small mono">{e.reason ?? '—'}</span> },
            { key: 'at', header: 'When', render: (e) => fmtDateTime(e.at), className: 'nowrap' },
            {
              key: 'tx',
              header: 'Transaction',
              render: (e) => (e.chainRef ? <ChainCheck chainRef={e.chainRef} expectRevert={classify(e) === 'refused_onchain'} /> : <span className="small muted">{e.provenance === 'demo' ? 'Demo · no transaction' : 'No transaction'}</span>),
            },
          ]}
        />
      </Card>
      {demo && <Notice tone="info">These are demo records illustrating the scenario: an authorised processor operation succeeds and an unauthorised distributor call is refused by the governed account. They are not on-chain transactions.</Notice>}

      <h2 className="gov-h2">Investigation proposals</h2>
      {g.proposals.length ? (
        <div className="stack">
          {[...by('pending'), ...g.proposals.filter((p) => p.status !== 'pending')].map((p) => (
            <ProposalCard key={p.id} p={p} name={idx.name} spotlight={p.id === (by('pending')[0] ?? g.proposals[0])?.id} />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState title="No proposals" />
        </Card>
      )}
    </>
  )
}

type ExecKind = 'executed_onchain' | 'executed_offchain' | 'refused_onchain' | 'refused_app' | 'reverted' | 'pending' | 'demo'

/** Keeps the four kinds of outcome apart, so an app-side refusal is never presented as an on-chain rejection. */
function classify(e: GovernanceExecution): ExecKind {
  if (e.provenance === 'demo') return 'demo'
  if (e.outcome === 'pending') return 'pending'
  if (e.outcome === 'reverted') return 'reverted'
  const onchain = e.confirmedOnChain ?? (!!e.chainRef && e.provenance === 'onchain')
  if (e.outcome === 'rejected_by_policy') return onchain && e.chainRef ? 'refused_onchain' : 'refused_app'
  return onchain && e.chainRef ? 'executed_onchain' : 'executed_offchain'
}

const OUTCOME: Record<ExecKind, { tone: 'green' | 'red' | 'blue' | 'yellow' | 'neutral'; label: string; hint: string }> = {
  executed_onchain: { tone: 'green', label: 'Executed on-chain', hint: 'The governed account performed this call.' },
  executed_offchain: { tone: 'neutral', label: 'Executed (off-chain record)', hint: 'Reported by the backend without an on-chain transaction.' },
  refused_onchain: { tone: 'red', label: 'Refused by policy', hint: 'Rejected on-chain by the account’s permissions.' },
  refused_app: { tone: 'yellow', label: 'Refused by application policy', hint: 'Refused by Milk Chain before reaching the chain. Not an on-chain rejection.' },
  reverted: { tone: 'red', label: 'Reverted', hint: 'The transaction failed on-chain.' },
  pending: { tone: 'blue', label: 'Pending', hint: 'Requested; awaiting the required approval.' },
  demo: { tone: 'neutral', label: 'Demo record', hint: 'Illustrative demo data, not a transaction.' },
}

function OutcomeBadge({ e }: { e: GovernanceExecution }) {
  const k = classify(e)
  // demo rows keep their scenario outcome visible, clearly marked as demo
  const label = k === 'demo' ? (e.outcome === 'rejected_by_policy' ? 'Refused by policy · demo' : e.outcome === 'executed' ? 'Executed · demo' : `${e.outcome} · demo`) : OUTCOME[k].label
  return (
    <span className="stack" style={{ gap: 2 }} data-outcome={k}>
      <Badge tone={k === 'demo' ? (e.outcome === 'rejected_by_policy' ? 'red' : 'green') : OUTCOME[k].tone} dot>
        {label}
      </Badge>
      <span className="small muted">{OUTCOME[k].hint}</span>
    </span>
  )
}

function Actor({ e, chainId }: { e: GovernanceExecution; chainId: number }) {
  const role = ROLE_LABEL[e.actorRole] ?? e.actorRole.replace(/_/g, ' ')
  return /^0x[0-9a-fA-F]{40}$/.test(e.actor) ? (
    <span className="stack" style={{ gap: 2 }}>
      <span className="small">{role}</span>
      <a className="hash" href={addressUrl(e.actor, chainId) ?? '#'} target="_blank" rel="noopener noreferrer">
        {shortHex(e.actor, 4)}
      </a>
    </span>
  ) : (
    <span className="small">
      {e.actor} ({role})
    </span>
  )
}

function titleSource(s: string) {
  return s === 'chain' || s === 'onchain' ? `Read live from ${appChain.name}` : s
}

/** Re-reads a reported transaction's receipt from the chain. An intended policy revert is not shown as an error. */
function ChainCheck({ chainRef, expectRevert }: { chainRef: ChainRef; expectRevert?: boolean }) {
  // getTransactionReceipt returns reverted receipts as-is; wagmi's wait hook throws on them, which
  // would hide exactly the refusals this page must prove.
  const r = useQuery({
    queryKey: ['txReceipt', chainRef.chainId, chainRef.txHash],
    enabled: chainRef.chainId === appChain.id,
    staleTime: Infinity,
    retry: 2,
    queryFn: () => publicClient.getTransactionReceipt({ hash: chainRef.txHash as Hash }),
  })
  const status = r.data?.status
  return (
    <span className="stack" style={{ gap: 4 }}>
      <TransactionLink chainRef={chainRef} />
      {r.isPending && chainRef.chainId === appChain.id ? (
        <span className="small muted">Checking chain…</span>
      ) : r.isError ? (
        <Badge tone="yellow">{/not be found|not found/i.test((r.error as Error).message) ? 'Not found on chain' : 'Could not reach the chain'}</Badge>
      ) : !r.data ? (
        <Badge tone="yellow">Not checked (different network)</Badge>
      ) : expectRevert ? (
        <Badge tone={status === 'reverted' ? 'neutral' : 'yellow'}>{status === 'reverted' ? 'Reverted on-chain, as the policy requires' : 'Unexpected: succeeded on-chain'}</Badge>
      ) : (
        <Badge tone={status === 'success' ? 'green' : 'red'}>{status === 'success' ? 'Success on-chain' : 'Reverted on-chain'}</Badge>
      )}
    </span>
  )
}

function ProposalCard({ p, name, spotlight }: { p: GovernanceProposal; name: (id: string) => string; spotlight?: boolean }) {
  const [evidence, setEvidence] = useState(false)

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
          ['Related production batches', p.batchIds.join(', ') || '—'],
          ['Required approval', p.requiredApproval],
          ['Proposed by', <span className="mono">{p.proposedBy}</span>],
          ['Proposed', fmtDateTime(p.proposedAt)],
          ['On-chain record', p.onchainId ? <span className="hash">{shortHex(p.onchainId, 8)}</span> : 'Not on-chain'],
          ['Transaction', <TransactionLink chainRef={p.chainRef} fallback="None" />],
        ]}
      />
      <div className="row proposal__actions">
        <button className="ibtn" onClick={() => setEvidence(true)}>
          View evidence
        </button>
      </div>
      {p.status === 'pending' && <p className="small muted">Awaiting the officer&rsquo;s signature in their own wallet. Milk Chain cannot approve on anyone&rsquo;s behalf.</p>}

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
