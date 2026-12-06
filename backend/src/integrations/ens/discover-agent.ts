import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { ensAddress, ensText } from './resolve.ts'

/**
 * Agent discovery from nothing but an ENS name, the way an outside AI agent would do it:
 *   1. resolve the name on Sepolia (ENSv2 Universal Resolver): addr, agent-context, agent-endpoint[mcp]
 *   2. connect to the advertised MCP endpoint with the official MCP client
 *   3. list the tools and call one
 * No URL is hardcoded. Run: npm run ens:discover -- investigator.milkchain.eth
 */
const name = process.argv[2] ?? 'investigator.milkchain.eth'

const [address, context, mcp] = await Promise.all([ensAddress(name), ensText(name, 'agent-context'), ensText(name, 'agent-endpoint[mcp]')])
console.log(`1. ENS ${name}`)
console.log(`   addr                 ${address}`)
console.log(`   agent-context        ${context?.split('\n')[0] ?? '(none)'}`)
console.log(`   agent-endpoint[mcp]  ${mcp ?? '(none)'}`)
if (!mcp) throw new Error(`${name} advertises no MCP endpoint`)

const client = new Client({ name: 'milkchain-discovery', version: '1.0.0' })
await client.connect(new StreamableHTTPClientTransport(new URL(mcp)))
const { tools } = await client.listTools()
console.log(`\n2. Connected to ${mcp}\n   tools: ${tools.map((t) => t.name).join(', ')}`)

const list = await client.callTool({ name: 'list_investigations', arguments: {} })
const cases = JSON.parse((list.content as { text: string }[])[0].text) as { caseId: string; risk: string; suspectedDistributorId: string | null; title: string }[]
console.log(`\n3. list_investigations -> ${cases.length} case(s)`)
for (const c of cases) console.log(`   ${c.caseId}  risk=${c.risk}  suspect=${c.suspectedDistributorId}  "${c.title}"`)
await client.close()
