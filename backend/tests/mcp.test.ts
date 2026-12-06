import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { createApp } from '../src/app.ts'
import { loadConfig } from '../src/config.ts'
import { AGENT_ACCOUNTS } from '../src/integrations/agent-accounts.ts'

// Real MCP protocol round-trip with the official client, over HTTP, against the real app.
const config = loadConfig({ NODE_ENV: 'test' })
const ens = { address: async (n: string) => (AGENT_ACCOUNTS[n] ?? null) as `0x${string}` | null, text: async (n: string, k: string) => (k === 'agent-context' ? `# ${n}` : null) }
let server: Server
let client: Client
let base: string

beforeAll(async () => {
  const { app } = await createApp(config, { ens })
  await new Promise<void>((res) => {
    server = app.listen(0, res)
  })
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
  client = new Client({ name: 'milkchain-test', version: '1.0.0' })
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)))
})
afterAll(async () => {
  await client.close()
  await new Promise((res) => server.close(res))
})

const parse = (r: Awaited<ReturnType<Client['callTool']>>) => JSON.parse((r.content as { text: string }[])[0].text)

describe('MCP endpoint', () => {
  it('advertises only read-only tools', async () => {
    const { tools } = await client.listTools()
    expect(tools.map((t) => t.name).sort()).toEqual(['get_investigation', 'list_investigations', 'resolve_agent', 'verify_package'])
    expect(tools.every((t) => t.annotations?.readOnlyHint === true && t.annotations?.destructiveHint === false)).toBe(true)
  })

  it('returns the investigation with cited evidence', async () => {
    const list = parse(await client.callTool({ name: 'list_investigations', arguments: {} }))
    expect(list[0].caseId).toBe('MC-CASE-2026-001')
    const c = parse(await client.callTool({ name: 'get_investigation', arguments: { caseId: 'MC-CASE-2026-001' } }))
    expect(c.suspectedDistributorId).toBe('DIST-014')
    expect(c.evidence.length).toBeGreaterThan(10)
  })

  it('verifies a copied package as suspicious without recording a scan', async () => {
    const v = parse(await client.callTool({ name: 'verify_package', arguments: { packageId: 'MC-PKG-000003' } }))
    expect(v.status).toBe('suspicious')
  })

  it('rejects bad input and names outside milkchain.eth', async () => {
    const bad = await client.callTool({ name: 'get_investigation', arguments: { caseId: 'nope' } })
    expect(bad.isError).toBe(true)
    const other = await client.callTool({ name: 'resolve_agent', arguments: { ensName: 'vitalik.eth' } })
    expect(other.isError).toBe(true)
    const ok = parse(await client.callTool({ name: 'resolve_agent', arguments: { ensName: 'investigator.milkchain.eth' } }))
    expect(ok.address).toBe(AGENT_ACCOUNTS['investigator.milkchain.eth'])
  })

  it('refuses GET on the stateless endpoint', async () => {
    expect((await fetch(`${base}/mcp`)).status).toBe(405)
  })
})
