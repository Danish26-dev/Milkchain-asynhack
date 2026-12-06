/**
 * Anonymous per-browser scan session (docs/API.md, POST /scans).
 *
 * The backend groups scans by this value, so one person re-opening a package page counts as one
 * device, not many. It must therefore stay the same for this browser: a fresh value per page load
 * would make a genuine pack look scanned by many phones. It identifies nothing about the person
 * and the backend stores only a keyed hash of it.
 */
const KEY = 'mc-scan-session-v1'
const VALID = /^[A-Za-z0-9_-]{8,100}$/

function randomId() {
  const c: Crypto = globalThis.crypto
  // randomUUID needs a secure context; getRandomValues works everywhere
  if (typeof c.randomUUID === 'function') return `mcs-${c.randomUUID()}`
  const bytes = new Uint8Array(16)
  c.getRandomValues(bytes)
  return `mcs-${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`
}

export function getScanSessionId(storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): string {
  try {
    const existing = storage?.getItem(KEY)
    if (existing && VALID.test(existing)) return existing
    const id = randomId()
    storage?.setItem(KEY, id)
    return id
  } catch {
    // storage blocked (private mode): still send a valid id for this page
    return randomId()
  }
}
