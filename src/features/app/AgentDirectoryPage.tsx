import { useMemo, useState } from 'react'
import { IconExternal, IconSearch } from '../../components/Icons'
import { ProvenanceTag } from '../../components/proof/Proof'
import { Badge, Card, CopyButton, Drawer, EmptyState, ErrorState, KV, LoadingBlock, Notice, PageHeader } from '../../components/ui'
import { addressUrl, appChain, chainName } from '../../config/chain'
import { env } from '../../config/env'
import { fmtDateTime, shortHex } from '../../lib/format'
import type { Agent } from '../../services/api/schemas'
import { useAgents } from '../../services/queries'
import { AgentStatus } from './AgentNetworkPage'
import { ensState, useEnsRecords } from './ens'

const ensAppUrl = (name: string) => `https://${appChain.id === 11155111 ? 'sepolia.' : ''}app.ens.domains/${name}`

export default function AgentDirectoryPage() {
  const q = useAgents()
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<Agent | null>(null)
  const rows = useMemo(() => (q.data ?? []).filter((a) => !search || `${a.ensName} ${a.role} ${a.description} ${a.capabilities.join(' ')}`.toLowerCase().includes(search.toLowerCase())), [q.data, search])

  return (
    <>
      <PageHeader eyebrow="Web3" title="ENS Agent Directory" desc={`Human-readable identities for Milk Chain agents under ${env.ensParentName}. Each name is resolved on ${appChain.name} by this page, independently of what the backend reports.`} />
      <Notice tone="info">Omkar owns ENS registration and records. This directory only reads them. A name shows as resolved only when the ENS Universal Resolver returns it on-chain.</Notice>
      <div className="toolbar" style={{ marginTop: 'var(--sp-4)' }}>
        <label className="search">
          <IconSearch width={16} height={16} />
          <span className="visually-hidden">Search agents</span>
          <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, role or capability" />
        </label>
      </div>
      {q.isPending ? (
        <Card>
          <LoadingBlock />
        </Card>
      ) : q.isError ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : rows.length ? (
        <div className="grid grid--2">
          {rows.map((a) => (
            <AgentCard key={a.id} a={a} onInspect={() => setOpen(a)} />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState title="No agents match" />
        </Card>
      )}
      <AgentDrawer agent={open} onClose={() => setOpen(null)} />
    </>
  )
}

function AgentCard({ a, onInspect }: { a: Agent; onInspect: () => void }) {
  const ens = useEnsRecords(a.ensName)
  const st = ensState(ens, a.account)
  const mcp = ens.data?.texts['com.milkchain.mcp'] ?? a.mcpEndpoint
  return (
    <article className="card agent-card" data-moo-target={`agent-${a.ensName.split('.')[0]}`}>
      <header className="agent-card__head">
        <div>
          <h2 className="agent-card__name mono">{a.ensName}</h2>
          <p className="small muted">{a.role}</p>
        </div>
        <CopyButton value={a.ensName} label="Copy ENS name" />
      </header>
      <div className="row">
        <ResolutionBadge state={st} />
        <AgentStatus a={a} />
        <ProvenanceTag value={a.provenance} />
      </div>
      <p className="small">{ens.data?.texts.description ?? a.description}</p>
      <KV
        items={[
          ['Agent role', ens.data?.texts['com.milkchain.role'] ?? a.role],
          ['Agent context', ens.data?.texts['com.milkchain.context'] ?? <span className="muted">No context record</span>],
          ['MCP endpoint', mcp ? <span className="hash">{mcp}</span> : <span className="muted">Not published</span>],
          ['Associated account', ens.data?.address ? <span className="hash">{shortHex(ens.data.address, 5)}</span> : a.account ? <span className="hash">{shortHex(a.account, 5)} (backend)</span> : <span className="muted">None</span>],
          ['Registry ID', ens.data?.texts['com.milkchain.registry'] ?? a.registryId ?? <span className="muted">None</span>],
          ['Network', chainName(a.chainId)],
        ]}
      />
      <div className="row">
        <button className="ibtn ibtn--primary" onClick={onInspect}>
          Inspect identity
        </button>
        <button className="ibtn" onClick={() => ens.refetch()} disabled={ens.isFetching}>
          {ens.isFetching ? 'Resolving…' : 'Resolve ENS records'}
        </button>
        <a className="ibtn" href={ensAppUrl(a.ensName)} target="_blank" rel="noopener noreferrer">
          ENS app <IconExternal width={13} height={13} />
        </a>
      </div>
    </article>
  )
}

function ResolutionBadge({ state }: { state: ReturnType<typeof ensState> }) {
  const map = {
    resolving: <Badge tone="blue" dot>Resolving…</Badge>,
    resolved: <Badge tone="green" dot>Resolved on {appChain.name}</Badge>,
    no_address: <Badge tone="yellow" dot>Registered · no address</Badge>,
    not_registered: <Badge tone="neutral" dot>Not registered on {appChain.name}</Badge>,
    error: <Badge tone="red" dot>Resolution failed</Badge>,
    mismatch: <Badge tone="red" dot>Account mismatch</Badge>,
  }
  return map[state]
}

function AgentDrawer({ agent: a, onClose }: { agent: Agent | null; onClose: () => void }) {
  const ens = useEnsRecords(a?.ensName)
  const st = ensState(ens, a?.account)
  const mcpEns = ens.data?.texts['com.milkchain.mcp']
  return (
    <Drawer open={!!a} onClose={onClose} title={a?.ensName ?? ''}>
      {a && (
        <>
          <div className="row">
            <ResolutionBadge state={st} />
            <AgentStatus a={a} />
          </div>
          {st === 'not_registered' && (
            <Notice>
              {a.ensName} does not resolve on {appChain.name} yet. {a.registered ? 'The backend reports it as registered; the chain disagrees, so it is shown as unregistered.' : 'The backend also reports it as not yet registered.'}
            </Notice>
          )}
          {st === 'mismatch' && <Notice tone="danger">ENS resolves to {ens.data?.address}, but the backend lists {a.account}. Treat this identity as unverified until they agree.</Notice>}

          <h3 className="card__title">On-chain ENS records</h3>
          <KV
            items={[
              ['Normalised name', ens.data?.name ?? a.ensName],
              ['Resolver', ens.data?.resolver ? <span className="hash">{ens.data.resolver}</span> : '—'],
              ['Address record', ens.data?.address ? <a className="hash" href={addressUrl(ens.data.address) ?? '#'} target="_blank" rel="noopener noreferrer">{ens.data.address}</a> : '—'],
              ...(Object.entries(ens.data?.texts ?? {}) as [string, string][]).map(([k, v]) => [k, <span className="hash">{v}</span>] as [string, React.ReactNode]),
            ]}
          />
          <h3 className="card__title">Backend agent record</h3>
          <KV
            items={[
              ['Role', a.role],
              ['Registered (per backend)', a.registered ? 'Yes' : 'No'],
              ['Account', a.account ?? '—'],
              ['MCP endpoint', a.mcpEndpoint ?? '—'],
              ['Registry ID (ERC-8004)', a.registryId ?? '—'],
              ['Last active', fmtDateTime(a.lastActiveAt)],
            ]}
          />
          <h3 className="card__title">Capabilities</h3>
          <ul className="caps">
            {a.capabilities.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <h3 className="card__title">MCP endpoint discovery</h3>
          {mcpEns || a.mcpEndpoint ? (
            <div className="row">
              <span className="hash">{mcpEns ?? a.mcpEndpoint}</span>
              <CopyButton value={(mcpEns ?? a.mcpEndpoint)!} label="Copy MCP endpoint" />
              <Badge tone={mcpEns ? 'green' : 'neutral'}>{mcpEns ? 'From ENS record' : 'From backend only'}</Badge>
            </div>
          ) : (
            <p className="small muted">No MCP endpoint is published in ENS (text record com.milkchain.mcp) or by the backend.</p>
          )}
          <div className="row">
            <CopyButton value={a.ensName} label="Copy identity" />
            <a className="ibtn" href={ensAppUrl(a.ensName)} target="_blank" rel="noopener noreferrer">
              Open in ENS app <IconExternal width={13} height={13} />
            </a>
          </div>
        </>
      )}
    </Drawer>
  )
}
