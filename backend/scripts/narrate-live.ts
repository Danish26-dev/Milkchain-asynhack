// Dev-only: narrates the real case with Gemini on Vertex AI using your gcloud user login, and shows
// whether the output passes the citation guard. Production uses the Cloud Run service account instead.
// Usage: npx tsx scripts/narrate-live.ts [project] [model]
import { execSync } from 'node:child_process'
import { loadConfig } from '../src/config.ts'
import { buildWorld } from '../src/simulation/scenario.ts'
import { analyze } from '../src/investigation/analyzer.ts'
import { Narrator, type Generate } from '../src/investigation/narrator.ts'

const project = process.argv[2] ?? 'milkyway-515410'
const model = process.argv[3] ?? 'gemini-3.5-flash'
const token = execSync('gcloud auth print-access-token', { encoding: 'utf8' }).trim()

const generate: Generate = async (prompt) => {
  const url = `https://aiplatform.googleapis.com/v1/projects/${project}/locations/global/publishers/google/models/${model}:generateContent`
  const r = await fetch(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', properties: { summary: { type: 'STRING' }, reasoning: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['summary', 'reasoning'] } },
    }),
  })
  const j = await r.json()
  if (!r.ok) throw new Error(j.error?.message ?? `HTTP ${r.status}`)
  return j.candidates[0].content.parts.map((p: { text?: string }) => p.text ?? '').join('')
}

const [c] = analyze(buildWorld(loadConfig({ NODE_ENV: 'test' })).world)
const n = await new Narrator(generate, model).narrate(c)
console.log(`source: ${n.source}  model: ${n.model}  rejected: ${n.rejectedReason ?? '-'}\n`)
console.log('SUMMARY:', n.summary, '\n')
n.reasoning.forEach((r, i) => console.log(`${i + 1}. ${r}`))
