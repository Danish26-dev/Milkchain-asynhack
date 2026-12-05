// Compiles contracts/MilkChainRegistry.sol with the pinned solc and writes ABI + bytecode to
// contracts/build/MilkChainRegistry.json. Usage: npm run compile:registry
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const solc = require('solc')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const file = 'MilkChainRegistry.sol'
const source = readFileSync(resolve(root, 'contracts', file), 'utf8')

const input = {
  language: 'Solidity',
  sources: { [file]: { content: source } },
  settings: {
    optimizer: { enabled: true, runs: 200 },
    evmVersion: 'cancun',
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'] } },
  },
}

const out = JSON.parse(solc.compile(JSON.stringify(input)))
const errors = (out.errors ?? []).filter((e) => e.severity === 'error')
for (const e of out.errors ?? []) console.error(`${e.severity}: ${e.formattedMessage}`)
if (errors.length) process.exit(1)

const c = out.contracts[file].MilkChainRegistry
mkdirSync(resolve(root, 'contracts', 'build'), { recursive: true })
const artifact = {
  contractName: 'MilkChainRegistry',
  compiler: `solc ${solc.version()}`,
  abi: c.abi,
  bytecode: `0x${c.evm.bytecode.object}`,
}
writeFileSync(resolve(root, 'contracts', 'build', 'MilkChainRegistry.json'), JSON.stringify(artifact, null, 2) + '\n')
console.log(`Compiled with ${artifact.compiler}: ${(artifact.bytecode.length - 2) / 2} bytes, ${c.abi.length} ABI entries`)
