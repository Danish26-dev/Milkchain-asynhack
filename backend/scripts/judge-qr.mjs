// Generates real, scannable QR links for judges from the DEPLOYED server (its own token secret).
// The processor key is read from the PROCESSOR_KEY env var, never printed. Output goes to a folder
// OUTSIDE the repository (QR links contain tokens and must not be published on GitHub).
// Usage: PROCESSOR_KEY=... node scripts/judge-qr.mjs <apiBase> <outDir> [MC-PKG-000002 MC-PKG-000003 ...]
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [base, outDir] = process.argv.slice(2)
const key = process.env.PROCESSOR_KEY
if (!base || !outDir || !key) throw new Error('usage: PROCESSOR_KEY=... node scripts/judge-qr.mjs <apiBase> <outDir>')
const auth = { Authorization: `Bearer ${key}` }

const links = new Map()
for (const lotId of ['MC-BLR-2026-001', 'MC-BLR-2026-002']) {
  const r = await fetch(`${base}/packages/generate`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ lotId }) })
  if (!r.ok) throw new Error(`generate ${lotId}: HTTP ${r.status}`)
  for (const i of (await r.json()).items) links.set(i.packageId, { ...i, lotId })
}

const verify = async (id) => {
  const r = await fetch(`${base}/packages/${id}/verification`)
  if (!r.ok) throw new Error(`verify ${id}: HTTP ${r.status}`)
  return r.json()
}

// Pick genuine, never-scanned packs from the committed lot, at a retailer outside the suspect network.
const picks = []
for (const [id, l] of links) {
  if (l.lotId !== 'MC-BLR-2026-001' || picks.length >= 3) continue
  const v = await verify(id)
  if (v.status === 'verified' && v.duplicateAssessment?.scanCount === 0 && v.batchCommitment && v.retailer) picks.push({ id, role: 'genuine', v })
}
const copied = { id: 'MC-PKG-000003', role: 'copied', v: await verify('MC-PKG-000003') }
if (copied.v.status !== 'suspicious') console.warn(`warning: MC-PKG-000003 is "${copied.v.status}", expected "suspicious" (seeded copied identity)`)
let uncommitted = null
for (const [id, l] of links) {
  if (l.lotId !== 'MC-BLR-2026-002') continue
  const v = await verify(id)
  if (v.status === 'verified' && v.duplicateAssessment?.scanCount === 0) {
    uncommitted = { id, role: 'uncommitted-lot', v }
    break
  }
}
// Optional explicit ids after <outDir> replace the automatic picks (e.g. the ids the frontend walkthrough uses).
const explicit = process.argv.slice(4).map((s) => s.toUpperCase())
const set = explicit.length
  ? await Promise.all(
      explicit.map(async (id) => {
        if (!links.has(id)) throw new Error(`${id} is not an issued package`)
        const v = await verify(id)
        return { id, role: v.status === 'suspicious' ? 'copied' : links.get(id).lotId === 'MC-BLR-2026-002' ? 'uncommitted-lot' : 'genuine', v }
      }),
    )
  : [...picks, copied, ...(uncommitted ? [uncommitted] : [])]

mkdirSync(outDir, { recursive: true })
let md = `# Judge QR set (generated from ${base})\n\n**Private: contains QR tokens. Do not commit or post publicly.**\n\nLinks use the server's PUBLIC_APP_URL (the production frontend), so a phone's normal camera app opens them directly. Each phone that opens a genuine link counts as one device; POST /simulation/reset (admin) undoes rehearsal scans.\n\n| Package | What it shows | Lot | Retailer | Status now |\n| --- | --- | --- | --- | --- |\n`
for (const p of set) {
  const what = { genuine: 'Genuine pack, lot committed on-chain: first scan = verified + ON-CHAIN VERIFIED', copied: 'Copied identity (seeded counterfeit): suspicious, linked to MC-CASE-2026-001', 'uncommitted-lot': 'Genuine pack from a lot NOT committed on-chain: verified, but no on-chain badge' }[p.role]
  md += `| \`${p.id}\` | ${what} | ${links.get(p.id).lotId} | ${p.v.retailer?.name ?? '-'} (${p.v.retailer?.area ?? '-'}) | ${p.v.status} |\n`
  const qr = await fetch(`${base}/packages/${p.id}/qr`, { headers: auth })
  // Never write an error body to disk as an .svg.
  if (!qr.ok || !qr.headers.get('content-type')?.includes('image/svg')) throw new Error(`qr ${p.id}: HTTP ${qr.status}`)
  const svg = await qr.text()
  writeFileSync(join(outDir, `${p.id}.svg`), svg)
}
md += `\n## Links\n\n${set.map((p) => `- \`${p.id}\`: ${links.get(p.id).qrLink}`).join('\n')}\n`
writeFileSync(join(outDir, 'README.md'), md)
console.log(`wrote ${set.length} QR codes to ${outDir}`)
for (const p of set) console.log(`  ${p.id}  ${p.role.padEnd(16)} ${p.v.status}`)
