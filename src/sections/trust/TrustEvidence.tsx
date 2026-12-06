import { addressUrl, appChain, txUrl } from '../../config/chain'
import { contracts } from '../../config/contracts'
import { env } from '../../config/env'
import { GITHUB_URL } from '../../data/site'
import { AGENT_CONTEXT_KEY, AGENT_MCP_KEY, AGENT_WEB_KEY, agentRegistrationKey, parseRegistryId } from '../../lib/ensAgent'
import { shortHex } from '../../lib/format'
import type { Agent, GovernanceExecution } from '../../services/api/schemas'
import { useAgents, useGovernance } from '../../services/queries'
import { ensState, useEnsRecords } from '../../features/app/ens'
import { classify, useContractDeployed, useReceipt } from '../../features/app/governanceEvidence'

/*
 * Live integration evidence for the landing page. Nothing here is hard-coded: names and records are
 * resolved from the chain, governance records come from the Milk Chain API, and every transaction is
 * re-read from Sepolia before it is labelled. A status label appears only when its condition holds.
 */

const DEPLOYMENTS_DOC = `${GITHUB_URL}/blob/main/docs/DEPLOYMENTS.md`
const ensAppUrl = (name: string) => `https://${appChain.id === 11155111 ? 'sepolia.' : ''}app.ens.domains/${name}`

type Tone = 'live' | 'ok' | 'no' | 'muted' | 'demo'
function Status({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={`trust-status trust-status--${tone}`}>{children}</span>
}

function Ext({ href, children }: { href: string | null; children: React.ReactNode }) {
  if (!href) return <>{children}</>
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="visually-hidden"> (opens in a new tab)</span>
    </a>
  )
}

export default function TrustEvidence({ kind }: { kind: 'ens' | 'blox' }) {
  return kind === 'ens' ? <EnsEvidence /> : <BloxchainEvidence />
}

/* ---------------------------------- ENS ---------------------------------- */

function EnsEvidence() {
  const agents = useAgents()
  const investigator: Agent | undefined = agents.data?.find((a) => a.ensName.split('.')[0] === 'investigator')
  const name = investigator?.ensName ?? `investigator.${env.ensParentName}`
  const ref = parseRegistryId(investigator?.registryId)
  const regKey = ref ? agentRegistrationKey(ref) : null
  const ens = useEnsRecords(name, regKey ? [regKey] : [])
  const st = ensState(ens, investigator?.account)
  const texts = ens.data?.texts ?? {}
  const context = texts[AGENT_CONTEXT_KEY]
  const mcp = texts[AGENT_MCP_KEY]
  const web = texts[AGENT_WEB_KEY]
  const linked = !!(regKey && texts[regKey])
  const resolved = st === 'resolved'
  // an RPC failure means "unknown", never "no record"
  const missing = ens.isPending ? '…' : ens.isError ? 'Unknown (not resolved)' : 'No record'

  return (
    <div className="trust-ev" data-testid="trust-ens-evidence">
      <div className="trust-ev__labels">
        {st === 'resolving' && <Status tone="muted">Resolving on {appChain.name}…</Status>}
        {resolved && <Status tone="live">Live on-chain</Status>}
        {resolved && <Status tone="ok">Resolvable</Status>}
        {resolved && context && <Status tone="ok">Registered</Status>}
        {st === 'not_registered' && <Status tone="muted">Not found on {appChain.name}</Status>}
        {st === 'mismatch' && <Status tone="no">Address differs from the agent registry</Status>}
        {st === 'error' && <Status tone="muted">ENS resolution unavailable right now</Status>}
      </div>
      <dl className="trust-ev__list">
        <div>
          <dt>Agent name</dt>
          <dd className="mono">
            <Ext href={resolved ? ensAppUrl(name) : null}>{name}</Ext>
          </dd>
        </div>
        <div>
          <dt>Network</dt>
          <dd>{appChain.name} · ENSv2</dd>
        </div>
        <div>
          <dt>Address record</dt>
          <dd className="mono">{ens.data?.address ? <Ext href={addressUrl(ens.data.address)}>{shortHex(ens.data.address, 6)}</Ext> : <span className="trust-ev__muted">{ens.isError ? missing : ens.isPending ? '…' : 'Not set'}</span>}</dd>
        </div>
        <div>
          <dt>agent-context</dt>
          <dd>{context ? firstLine(context) : <span className="trust-ev__muted">{missing}</span>}</dd>
        </div>
        <div>
          <dt>agent-endpoint[mcp]</dt>
          <dd className="mono trust-ev__wrap">{mcp ?? <span className="trust-ev__muted">{missing}</span>}</dd>
        </div>
        <div>
          <dt>agent-endpoint[web]</dt>
          <dd className="mono trust-ev__wrap">{web ? <Ext href={/^https:\/\//.test(web) ? web : null}>{web}</Ext> : <span className="trust-ev__muted">{missing}</span>}</dd>
        </div>
        <div>
          <dt>Registry</dt>
          <dd>
            {ref ? (
              <>
                ERC-8004 agent #{ref.agentId} {linked ? <Status tone="ok">Linked in ENS (ENSIP-25)</Status> : <Status tone="muted">{ens.isPending ? 'Checking link…' : ens.isError ? 'Link not checked' : 'No ENS link record'}</Status>}
              </>
            ) : (
              <span className="trust-ev__muted">{agents.isError ? 'Registry reference comes from the agent API, which is unavailable right now' : agents.isPending ? '…' : 'None reported'}</span>
            )}
          </dd>
        </div>
      </dl>
      {agents.data && agents.data.length > 0 && (
        <p className="trust-ev__fleet">
          <span className="trust-ev__muted">{agents.data.length} agent names in the registry: </span>
          {agents.data.map((a, i) => (
            <span key={a.id} className="mono">
              {i > 0 && ', '}
              {a.ensName}
            </span>
          ))}
        </p>
      )}
      {agents.isError && <p className="trust-ev__muted">The Milk Chain agent API could not be reached, so the records above were read directly from {appChain.name}.</p>}
    </div>
  )
}

/** First meaningful line of the markdown agent-context record. */
function firstLine(md: string) {
  const line = md
    .split('\n')
    .map((l) => l.replace(/^#+\s*/, '').replace(/\*\*/g, '').trim())
    .find((l) => l && !/\.eth$/i.test(l))
  return line && line.length > 150 ? `${line.slice(0, 147)}…` : (line ?? '')
}

/* ------------------------------- Bloxchain ------------------------------- */

function BloxchainEvidence() {
  const gov = useGovernance()
  const g = gov.data
  const demo = g?.provenance === 'demo'
  const account = (g && !demo ? g.governedAccount : null) ?? contracts.governedAccount?.address ?? null
  const deployed = useContractDeployed(demo ? null : account)

  const execs = g && !demo ? g.executions : []
  const authorised = execs.find((e) => classify(e) === 'executed_onchain' && e.actorRole !== 'food_safety_officer')
  const refused = execs.find((e) => classify(e) === 'refused_onchain')
  const approved = execs.find((e) => classify(e) === 'executed_onchain' && e.actorRole === 'food_safety_officer')

  return (
    <div className="trust-ev" data-testid="trust-blox-evidence">
      <div className="trust-ev__labels">
        {deployed.data === true && <Status tone="live">Live on-chain</Status>}
        {deployed.data === true && <Status tone="ok">Governed account</Status>}
        {demo && <Status tone="demo">Demo records · not on-chain</Status>}
        {deployed.isPending && !!account && !demo && <Status tone="muted">Checking {appChain.name}…</Status>}
      </div>
      <dl className="trust-ev__list">
        <div>
          <dt>Governed account</dt>
          <dd className="mono">{account ? <Ext href={addressUrl(account)}>{shortHex(account, 6)}</Ext> : <span className="trust-ev__muted">Not configured in this build</span>}</dd>
        </div>
        <div>
          <dt>Network</dt>
          <dd>{appChain.name}</dd>
        </div>
        <div>
          <dt>Roles</dt>
          <dd>{g && !demo && g.roles.length ? g.roles.map((r) => r.role).join(' · ') : <span className="trust-ev__muted">{gov.isPending ? '…' : demo ? 'Demo records only' : 'Unavailable right now'}</span>}</dd>
        </div>
      </dl>

      {g && !demo && (
        <ul className="trust-ev__txs">
          {authorised && <Evidence e={authorised} expect="success" label="Authorised action" />}
          {refused && <Evidence e={refused} expect="reverted" label="Unauthorised action" />}
          {approved && <Evidence e={approved} expect="success" label="Officer-approved action" />}
          {!authorised && !refused && <li className="trust-ev__muted">No on-chain executions are reported yet.</li>}
        </ul>
      )}
      {demo && <p className="trust-ev__muted">This build runs on the labelled demo dataset, so its governance records are illustrations. The live site shows the real account and its transactions.</p>}
      {gov.isError && (
        <p className="trust-ev__muted">
          Governance records could not be loaded from the Milk Chain API right now. Every address and transaction is listed in{' '}
          <a href={DEPLOYMENTS_DOC} target="_blank" rel="noopener noreferrer">
            docs/DEPLOYMENTS.md
          </a>
          .
        </p>
      )}
    </div>
  )
}

/** One reported execution, labelled only after its receipt is read back from the chain. */
function Evidence({ e, expect, label }: { e: GovernanceExecution; expect: 'success' | 'reverted'; label: string }) {
  const r = useReceipt(e.chainRef)
  const status = r.data?.status
  const confirmed = status === expect
  return (
    <li className={`trust-tx trust-tx--${expect === 'success' ? 'ok' : 'no'}`}>
      <span className="trust-tx__k">{label}</span>
      <span className="trust-tx__op">{e.operation}</span>
      {e.reason && expect === 'reverted' && <span className="trust-tx__why mono">{e.reason}</span>}
      <span className="trust-tx__foot">
        {r.isPending ? (
          <Status tone="muted">Checking receipt…</Status>
        ) : confirmed ? (
          <Status tone={expect === 'success' ? 'ok' : 'no'}>{expect === 'success' ? 'Action executed' : 'Action rejected'}</Status>
        ) : (
          <Status tone="muted">{r.isError ? 'Receipt unavailable right now' : `Unexpected receipt status: ${status}`}</Status>
        )}
        {e.chainRef && (
          <a className="mono" href={txUrl(e.chainRef.txHash, e.chainRef.chainId) ?? '#'} target="_blank" rel="noopener noreferrer">
            {shortHex(e.chainRef.txHash, 6)}
            <span className="visually-hidden"> (transaction on {appChain.name}, opens in a new tab)</span>
          </a>
        )}
      </span>
    </li>
  )
}
