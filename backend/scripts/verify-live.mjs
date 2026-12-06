// Prints the backend's self-check against Ethereum Sepolia (GET /chain/verification).
// Usage: node scripts/verify-live.mjs [baseUrl]   (retries while the first chain read completes)
const base = process.argv[2] ?? 'http://localhost:8787/api'

async function main() {
  for (let i = 0; i < 20; i++) {
    const r = await fetch(`${base}/chain/verification`)
    if (r.status === 503) {
      await new Promise((res) => setTimeout(res, 3000))
      continue
    }
    const v = await r.json().catch(() => null)
    if (!r.ok || !Array.isArray(v?.checks)) {
      console.error(`GET /chain/verification -> HTTP ${r.status}: ${v?.message ?? 'unexpected response'}`)
      return 2
    }
    console.log(`${v.network} block ${v.blockNumber}, checked ${v.checkedAt}\n`)
    for (const c of v.checks) console.log(`${c.pass ? 'PASS' : 'FAIL'}  ${c.check}\n      ${c.detail}`)
    console.log(`\noverall: ${v.passed ? 'ALL PASS' : 'FAILURES'}`)
    return v.passed ? 0 : 1
  }
  console.error('chain verification did not complete')
  return 2
}

// exitCode instead of process.exit(): lets open sockets close first (avoids a libuv assertion on Windows).
process.exitCode = await main()
