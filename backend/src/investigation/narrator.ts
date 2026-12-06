import { createHash } from 'node:crypto'
import { validateCitations, type InvestigationCase } from './analyzer.ts'

/**
 * Gemini narration for the Master Investigation Agent.
 *
 * The deterministic analyzer decides WHAT the case says (risk, suspect, evidence). Gemini may only
 * REWORD the summary and reasoning for a food-safety officer. Its output is accepted only if it
 * passes every guard below; otherwise the deterministic text is kept and the reason is reported.
 * Accepted text is cached by a hash of the case content, so a reset reproduces the same narrative.
 */
export type Generate = (prompt: string) => Promise<string>

export type Narrative = {
  source: 'gemini' | 'deterministic'
  model: string | null
  generatedAt: string
  summary: string
  reasoning: string[]
  /** Why Gemini's text was not used, if it was not. */
  rejectedReason: string | null
}

const BANNED = /\b(guilty|convicted|criminal|arrest|raid|prosecute|proven|proves that|definitely counterfeit|confirmed counterfeit|is adulterat)/i
const ID = /\b(?:SCAN-\d{6}|CMP-\d{6}|MC-SHP-\d{4}|QT-\d{3}|MC-BLR-\d{4}-\d{3})\b/g

export function promptFor(c: InvestigationCase): string {
  return [
    'You are the Master Investigation Agent of Milk Chain, a dairy authenticity network. The data is a SIMULATION of Bengaluru.',
    'Rewrite the case summary and reasoning below in clear, plain English for a food-safety officer deciding where to inspect.',
    '',
    'Hard rules:',
    '- Use ONLY facts stated below. Do not add numbers, places, names or events.',
    '- Keep record citations in square brackets, e.g. [SCAN-000093, CMP-000002]. Cite ONLY ids from the EVIDENCE list. Never invent an id.',
    '- Keep every reasoning point that has citations, with at least one of its ids.',
    '- This is an investigation lead, not a finding. Never say anyone is guilty, never recommend raids or arrests, never claim the product is proven counterfeit or adulterated.',
    '- Laboratory evidence is simulated; say so if you mention it.',
    `- Mention the suspected distributor ${c.suspectedDistributorId ?? '(none named)'} exactly as written.`,
    '- Return JSON: {"summary": string (max 90 words), "reasoning": string[] (3 to 8 items, each max 60 words)}.',
    '',
    `CASE ${c.caseId} | risk ${c.risk} | region ${c.region}`,
    `SUMMARY: ${c.summary}`,
    'REASONING:',
    ...c.reasoning.map((r, i) => `${i + 1}. ${r}`),
    'EVIDENCE:',
    ...c.evidence.map((e) => `${e.id} (${e.kind}): ${e.description}`),
  ].join('\n')
}

/** Returns null if the candidate is acceptable, otherwise the reason it was rejected. */
export function guard(c: InvestigationCase, candidate: { summary?: unknown; reasoning?: unknown }): string | null {
  if (typeof candidate.summary !== 'string' || !Array.isArray(candidate.reasoning) || !candidate.reasoning.every((r) => typeof r === 'string')) return 'malformed response'
  const reasoning = candidate.reasoning as string[]
  if (reasoning.length < 3 || reasoning.length > 8) return `expected 3-8 reasoning points, got ${reasoning.length}`
  if (candidate.summary.length > 900 || reasoning.some((r) => r.length > 600)) return 'too long'
  const v = validateCitations({ summary: candidate.summary, reasoning, evidence: c.evidence })
  if (!v.ok) return `cites records that do not exist: ${v.unknown.join(', ')}`
  const text = [candidate.summary, ...reasoning].join(' ')
  if (BANNED.test(text)) return `uses forbidden wording: "${text.match(BANNED)![0]}"`
  if (c.suspectedDistributorId && !text.includes(c.suspectedDistributorId)) return `does not name the suspected distributor ${c.suspectedDistributorId}`
  const originalIds = new Set(c.reasoning.join(' ').match(ID) ?? [])
  const keptIds = new Set(text.match(ID) ?? [])
  if (originalIds.size && [...keptIds].filter((id) => originalIds.has(id)).length < Math.min(3, originalIds.size)) return 'dropped the supporting citations'
  return null
}

export const caseHash = (c: InvestigationCase) => createHash('sha256').update(JSON.stringify({ s: c.summary, r: c.reasoning, e: c.evidence.map((e) => e.id), d: c.suspectedDistributorId, k: c.risk })).digest('hex').slice(0, 16)

const BACKGROUND_INTERVAL_MS = 60_000
const MAX_CACHED = 50

export class Narrator {
  private cache = new Map<string, Narrative>()
  private inflight = new Map<string, Promise<Narrative>>()
  private lastCall = new Map<string, number>()
  private pending = new Map<string, InvestigationCase>()

  constructor(private readonly generate: Generate | null, readonly model: string | null) {}

  get enabled() {
    return !!this.generate
  }

  cached(c: InvestigationCase): Narrative | null {
    return this.cache.get(caseHash(c)) ?? null
  }

  /**
   * Produces (or returns the cached) narrative. Never throws; failures fall back to deterministic text.
   * `background` calls (re-analysis after a public complaint or scan) make at most one model call per case
   * per minute, so anonymous submissions cannot turn into a stream of Gemini calls. Explicit calls
   * (the officer's narrate endpoint) are not throttled.
   */
  narrate(c: InvestigationCase, opts: { background?: boolean } = {}): Promise<Narrative> {
    const key = caseHash(c)
    const hit = this.cache.get(key)
    if (hit) return Promise.resolve(hit)
    const running = this.inflight.get(key)
    if (running) return running
    const deterministic = (reason: string | null): Narrative => ({ source: 'deterministic', model: null, generatedAt: new Date().toISOString(), summary: c.summary, reasoning: c.reasoning, rejectedReason: reason })
    const wait = BACKGROUND_INTERVAL_MS - (Date.now() - (this.lastCall.get(c.caseId) ?? 0))
    if (opts.background && wait > 0) {
      // Narrate the newest version of this case once the interval has passed (one timer per case).
      const firstPending = !this.pending.has(c.caseId)
      this.pending.set(c.caseId, c)
      if (firstPending)
        setTimeout(() => {
          const latest = this.pending.get(c.caseId)
          this.pending.delete(c.caseId)
          if (latest) void this.narrate(latest, { background: true })
        }, wait).unref()
      return Promise.resolve(deterministic('Narration is refreshed at most once a minute per case'))
    }
    this.lastCall.set(c.caseId, Date.now())
    const p = (async () => {
      if (!this.generate) return deterministic('Gemini is not configured')
      let parsed: { summary?: unknown; reasoning?: unknown }
      try {
        const raw = await this.generate(promptFor(c))
        parsed = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ''))
      } catch (e) {
        // Not cached: a transient model or network error should be retried next time.
        return deterministic(`Gemini call failed: ${(e as Error).message.split('\n')[0].slice(0, 160)}`)
      }
      const rejected = guard(c, parsed)
      const n: Narrative = rejected
        ? deterministic(`Gemini output rejected by the citation guard: ${rejected}`)
        : { source: 'gemini', model: this.model, generatedAt: new Date().toISOString(), summary: parsed.summary as string, reasoning: parsed.reasoning as string[], rejectedReason: null }
      this.cache.set(key, n)
      // Bounded: each new case version adds an entry; keep the most recent ones.
      if (this.cache.size > MAX_CACHED) this.cache.delete(this.cache.keys().next().value!)
      return n
    })().finally(() => this.inflight.delete(key))
    this.inflight.set(key, p)
    return p
  }
}

/** Gemini on Vertex AI via the official SDK. Uses Application Default Credentials (the Cloud Run service account). */
export async function vertexGenerate(project: string, location: string, model: string): Promise<Generate> {
  const { GoogleGenAI } = await import('@google/genai')
  const ai = new GoogleGenAI({ vertexai: true, project, location })
  return async (prompt) => {
    const r = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: { type: 'object', properties: { summary: { type: 'string' }, reasoning: { type: 'array', items: { type: 'string' } } }, required: ['summary', 'reasoning'] },
      },
    })
    if (!r.text) throw new Error('empty response')
    return r.text
  }
}
