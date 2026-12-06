// Live smoke test against a running backend (default http://localhost:8787/api).
// Usage: node scripts/smoke-live.mjs [baseUrl]
const base = process.argv[2] ?? 'http://localhost:8787/api'
const get = async (p) => {
  const r = await fetch(base + p)
  if (!r.ok) throw new Error(`${p} -> HTTP ${r.status}`)
  return r.json()
}

const h = await get('/health')
console.log(`health: ${h.status} packages=${h.packages} scans=${h.scans} cases=${h.cases}\n`)

const agents = await get('/agents')
for (const a of agents.items) console.log(`${a.ensName.padEnd(28)} registered=${a.registered} status=${a.status} account=${a.account}`)
console.log(`agents discovered: ${agents.total}`)
console.log('investigator registryId:', agents.items.find((a) => a.ensName === 'investigator.milkchain.eth')?.registryId ?? 'NOT FOUND (investigator missing from /agents)')

const g = await get('/governance')
console.log(`\ngovernedAccount=${g.governedAccount} executions=${g.executions.length} proposals=${g.proposals.length}`)
for (const e of g.executions) console.log(`  ${e.outcome.padEnd(20)} ${e.actorRole.padEnd(20)} ${e.chainRef?.txHash}`)

const lot = await get('/lots/MC-BLR-2026-001')
console.log(`\nlot commitment=${lot.commitment?.txHash} provenance=${lot.provenance}`)
const c = await get('/investigations/MC-CASE-2026-001')
console.log(`case humanReview=${c.humanReview.status} reviewer=${c.humanReview.reviewer}`)
console.log(`narrative source=${c.narrative?.source} model=${c.narrative?.model} rejected=${c.narrative?.rejectedReason ?? '-'}`)
console.log(`summary: ${c.summary.slice(0, 160)}...`)

const mcp = await fetch(base + '/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) })
const tools = (await mcp.json()).result?.tools?.map((t) => t.name) ?? []
console.log(`\nmcp tools: ${tools.join(', ')}`)
const nonce = await get('/auth/nonce')
console.log(`siwe nonce issued: ${nonce.nonce ? 'yes' : 'no'} (domain ${nonce.domain})`)
