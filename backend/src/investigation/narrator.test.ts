import { describe, expect, it, vi } from 'vitest'
import { loadConfig } from '../config.ts'
import { buildWorld } from '../simulation/scenario.ts'
import { analyze } from './analyzer.ts'
import { Narrator, guard, promptFor } from './narrator.ts'

const [c] = analyze(buildWorld(loadConfig({ NODE_ENV: 'test' })).world)
const ids = c.reasoning.join(' ').match(/\b(?:SCAN-\d{6}|CMP-\d{6}|MC-SHP-\d{4}|QT-\d{3})\b/g)!.slice(0, 4)
const good = {
  summary: `An investigation lead points at the retail network of ${c.suspectedDistributorId}. It is not a finding of wrongdoing.`,
  reasoning: [`Copied identities were seen in two places [${ids[0]}, ${ids[1]}].`, `Complaints match the same retailers [${ids[2]}].`, `Simulated lab evidence shows no failures [${ids[3]}].`],
}
const gen = (out: unknown) => async () => JSON.stringify(out)

describe('narration guard', () => {
  it('accepts a faithful rewording', () => {
    expect(guard(c, good)).toBeNull()
  })
  it('rejects an invented record id', () => {
    expect(guard(c, { ...good, reasoning: [...good.reasoning, 'See also [SCAN-999999].'] })).toMatch(/do not exist: SCAN-999999/)
  })
  it('rejects verdict language', () => {
    expect(guard(c, { ...good, summary: `${c.suspectedDistributorId} is guilty of fraud.` })).toMatch(/forbidden wording/)
    expect(guard(c, { ...good, reasoning: [...good.reasoning, 'Officers should raid the warehouse.'] })).toMatch(/forbidden wording/)
  })
  it('rejects output that drops the suspect or the citations', () => {
    expect(guard(c, { ...good, summary: 'A distributor may be involved.', reasoning: good.reasoning.map((r) => r.replace(c.suspectedDistributorId!, 'someone')) })).toMatch(/does not name/)
    expect(guard(c, { ...good, reasoning: ['No citations here at all.', 'Still none.', 'None.'] })).toMatch(/dropped the supporting citations/)
  })
  it('rejects malformed output', () => {
    expect(guard(c, { summary: 1, reasoning: 'x' })).toBe('malformed response')
    expect(guard(c, { ...good, reasoning: ['one'] })).toMatch(/expected 3-8/)
  })
  it('the prompt carries the evidence list and the no-verdict rule', () => {
    const p = promptFor(c)
    expect(p).toContain(c.evidence[0].id)
    expect(p).toMatch(/never say anyone is guilty/i)
  })
})

describe('Narrator', () => {
  it('uses Gemini text when it passes, and caches it', async () => {
    let calls = 0
    const n = new Narrator(async () => (calls++, JSON.stringify(good)), 'test-model')
    const a = await n.narrate(c)
    expect(a.source).toBe('gemini')
    expect(a.summary).toBe(good.summary)
    await n.narrate(c)
    expect(calls).toBe(1)
    expect(n.cached(c)?.source).toBe('gemini')
  })
  it('falls back to deterministic text, with the reason, when the guard rejects', async () => {
    const a = await new Narrator(gen({ ...good, summary: `${c.suspectedDistributorId} is guilty.` }), 'm').narrate(c)
    expect(a.source).toBe('deterministic')
    expect(a.summary).toBe(c.summary)
    expect(a.rejectedReason).toMatch(/citation guard/)
  })
  it('does not cache a failed model call, so it is retried', async () => {
    let fail = true
    const n = new Narrator(async () => {
      if (fail) throw new Error('quota')
      return JSON.stringify(good)
    }, 'm')
    expect((await n.narrate(c)).rejectedReason).toMatch(/quota/)
    expect(n.cached(c)).toBeNull()
    fail = false
    expect((await n.narrate(c)).source).toBe('gemini')
  })
  it('background re-analysis makes at most one model call per case per minute, then catches up', async () => {
    vi.useFakeTimers()
    try {
      let calls = 0
      const n = new Narrator(async () => (calls++, JSON.stringify(good)), 'm')
      // Each public complaint changes the case content; simulate three quick versions.
      const v = (i: number) => ({ ...c, evidence: [...c.evidence, { ...c.evidence[0], id: `${c.evidence[0].id}-v${i}` }] })
      await n.narrate(v(1), { background: true })
      expect((await n.narrate(v(2), { background: true })).rejectedReason).toMatch(/once a minute/)
      await n.narrate(v(3), { background: true })
      expect(calls).toBe(1)
      // After the interval the newest version is narrated once, not every version in between.
      await vi.advanceTimersByTimeAsync(60_000)
      expect(calls).toBe(2)
      // An explicit (officer) request is never throttled.
      await n.narrate(v(4))
      expect(calls).toBe(3)
    } finally {
      vi.useRealTimers()
    }
  })
  it('is disabled without a generator', async () => {
    const n = new Narrator(null, null)
    expect(n.enabled).toBe(false)
    expect((await n.narrate(c)).source).toBe('deterministic')
  })
})
