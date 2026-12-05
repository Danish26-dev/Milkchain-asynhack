const dtf = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })
const df = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
const nf = new Intl.NumberFormat('en-IN')

export const fmtDateTime = (iso: string | null | undefined) => (iso ? dtf.format(new Date(iso)) : '—')
export const fmtDate = (iso: string | null | undefined) => (iso ? df.format(new Date(iso)) : '—')
export const fmtNum = (n: number | null | undefined) => (n === null || n === undefined ? '—' : nf.format(n))
export const shortHex = (h: string, n = 6) => (h.length > 2 * n + 2 ? `${h.slice(0, n + 2)}…${h.slice(-n)}` : h)

export function relativeTime(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return fmtDate(iso)
}

export const ROLE_LABEL: Record<string, string> = {
  farmer: 'Farmer',
  collection_centre: 'Collection Centre',
  processor: 'Processor',
  distributor: 'Distributor',
  retailer: 'Retailer',
  food_safety_officer: 'Food Safety Officer',
  administrator: 'Administrator',
  consumer: 'Consumer',
}

export const titleCase = (s: string) => s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
