import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import type { AppState } from '../state.ts'
import { AgentDirectory } from '../api/agents.ts'
import { presentInvestigation, presentInvestigationSummary, presentVerification } from '../api/presenters.ts'

/**
 * Milk Chain MCP server (Model Context Protocol, Streamable HTTP, stateless).
 *
 * READ-ONLY by design: every tool is annotated readOnlyHint and none can change supply-chain state,
 * record a scan, file a complaint or propose a governance action. An external agent can discover a
 * Milk Chain agent through ENS (agent-context / agent-endpoint[mcp]) and query evidence here, but
 * anything with consequences still requires the governed on-chain flow and a human officer.
 */
const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const
const json = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }] })
const fail = (message: string) => ({ content: [{ type: 'text' as const, text: message }], isError: true })

export function buildMcpServer(state: AppState, directory: AgentDirectory): McpServer {
  const server = new McpServer({ name: 'milkchain', version: '0.1.0' }, { instructions: 'Milk Chain dairy authenticity network (Bengaluru simulation). Read-only tools: investigation leads with cited evidence, package verification and agent ENS resolution. Investigations are leads for a food-safety officer, not findings of wrongdoing. Laboratory evidence is simulated.' })

  server.registerTool(
    'list_investigations',
    { title: 'List investigation cases', description: 'Open investigation leads produced by the Master Investigation Agent.', annotations: readOnly },
    async () => json([...state.cases.values()].map(presentInvestigationSummary)),
  )

  server.registerTool(
    'get_investigation',
    {
      title: 'Get an investigation case',
      description: 'Full case: risk, suspected distributor, affected retailers and lots, reasoning that cites record ids, the evidence list, recommendations and the human review state.',
      inputSchema: { caseId: z.string().regex(/^MC-CASE-\d{4}-\d{3}$/).describe('e.g. MC-CASE-2026-001') },
      annotations: readOnly,
    },
    async ({ caseId }) => {
      const c = state.cases.get(caseId)
      return c ? json(presentInvestigation(c, state.narrator.cached(c))) : fail(`No case ${caseId}.`)
    },
  )

  server.registerTool(
    'verify_package',
    {
      title: 'Verify a package identity',
      description: 'Verification status, recorded journey, simulated test evidence, Merkle proof and duplicate assessment for a package id. Does not record a scan.',
      inputSchema: { packageId: z.string().regex(/^MC-PKG-\d{6}$/).describe('e.g. MC-PKG-000003') },
      annotations: readOnly,
    },
    async ({ packageId }) => json(presentVerification(state, packageId, null)),
  )

  server.registerTool(
    'resolve_agent',
    {
      title: 'Resolve a Milk Chain agent on ENS',
      description: 'Live ENSv2 resolution (Sepolia) of a *.milkchain.eth agent: address and agent records.',
      inputSchema: { ensName: z.string().describe('e.g. investigator.milkchain.eth') },
      annotations: { ...readOnly, openWorldHint: true },
    },
    async ({ ensName }) => {
      const name = ensName.toLowerCase()
      if (!AgentDirectory.isOurs(name)) return fail('Only names under milkchain.eth can be resolved.')
      let known: boolean
      try {
        known = await directory.isKnown(name)
      } catch (e) {
        return fail(`Could not read the agent fleet from ENS: ${(e as Error).message.split('\n')[0].slice(0, 160)}`)
      }
      if (!known) return fail(`${name} is not a registered Milk Chain agent.`)
      const r = await directory.resolve(name)
      return r.error ? fail(`ENS resolution failed: ${r.error}`) : json(r)
    },
  )

  return server
}
