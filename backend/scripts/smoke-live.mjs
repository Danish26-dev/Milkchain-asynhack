// Live smoke test against a running backend (default http://localhost:8787/api).
// Usage: node scripts/smoke-live.mjs [baseUrl]
const base = process.argv[2] ?? 'http://localhost:8787/api'
const get = async (p) => {
  const r = await fetch(base + p)
  if (!r.ok) throw new Error(`${p} -> HTTP ${r.status}`)
  return r.json()
}

const agents = await get('/agents')
for (const a of agents.items) console.log(`${a.ensName.padEnd(28)} registered=${a.registered} status=${a.status} account=${a.account}`)
console.log('investigator registryId:', agents.items.find((a) => a.ensName === 'investigator.milkchain.eth').registryId)

const g = await get('/governance')
console.log(`\ngovernedAccount=${g.governedAccount} executions=${g.executions.length} proposals=${g.proposals.length}`)
for (const e of g.executions) console.log(`  ${e.outcome.padEnd(20)} ${e.actorRole.padEnd(20)} ${e.chainRef?.txHash}`)

const lot = await get('/lots/MC-BLR-2026-001')
console.log(`\nlot commitment=${lot.commitment?.txHash} provenance=${lot.provenance}`)
const c = await get('/investigations/MC-CASE-2026-001')
console.log(`case humanReview=${c.humanReview.status} reviewer=${c.humanReview.reviewer}`)
