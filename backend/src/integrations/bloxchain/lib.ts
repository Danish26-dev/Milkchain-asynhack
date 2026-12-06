import { keccak256, toFunctionSelector, toHex, type Address, type Hex } from 'viem'
import { sepolia } from 'viem/chains'
import official from '@bloxchain/contracts/official-deployed-addresses.json' with { type: 'json' }
import { GuardController, MetaTransactionSigner, RuntimeRBAC, TxAction, assertNetworkIsOfficial, getOfficialAddress, metaTxDeadlineFor, resolveOfficialNetwork } from '@bloxchain/sdk'
import { addressOf, publicClient, readLog, wallet, type RoleName } from '../common.ts'

export const REGISTRY_STEP = 'MilkChainRegistry contract'
export const ACCOUNT_STEP = 'Bloxchain governed account (BasicAccount)'

export function loggedAddress(step: string): Address | null {
  const hit = readLog().filter((e) => e.kind === 'contract' && e.step === step).at(-1)
  return (hit?.address as Address | undefined) ?? null
}

/**
 * Shared Bloxchain pieces for the Milk Chain governed account. The SDK classes are typed against
 * their own viem copy, so clients are passed through `as never`; runtime objects are identical.
 */
export const network = resolveOfficialNetwork(official as never, sepolia.id)
assertNetworkIsOfficial(network)
export const GUARD_DEFS = getOfficialAddress(network, 'GuardControllerDefinitions')
export const RBAC_DEFS = getOfficialAddress(network, 'RuntimeRBACDefinitions')

export function addresses() {
  const account = loggedAddress(ACCOUNT_STEP)
  const registry = loggedAddress(REGISTRY_STEP)
  if (!account || !registry) throw new Error('Run npm run blox:account first')
  return { account, registry }
}

/** Registry functions governed by the account, with the protocol steps each one supports. */
export const FUNCTIONS = {
  registerLot: {
    signature: 'registerLot(string,bytes32)',
    operation: 'MC_REGISTER_LOT',
    actions: [TxAction.SIGN_META_REQUEST_AND_APPROVE, TxAction.EXECUTE_META_REQUEST_AND_APPROVE],
  },
  commitLabEvidence: {
    signature: 'commitLabEvidence(string,bytes32)',
    operation: 'MC_COMMIT_LAB_EVIDENCE',
    actions: [TxAction.SIGN_META_REQUEST_AND_APPROVE, TxAction.EXECUTE_META_REQUEST_AND_APPROVE],
  },
  proposeInvestigationAction: {
    signature: 'proposeInvestigationAction(string,bytes32,string)',
    operation: 'MC_INVESTIGATION_ACTION',
    actions: [TxAction.EXECUTE_TIME_DELAY_REQUEST, TxAction.SIGN_META_APPROVE, TxAction.EXECUTE_META_APPROVE],
  },
} as const
export type FnName = keyof typeof FUNCTIONS
export const selector = (fn: FnName) => toFunctionSelector(`function ${FUNCTIONS[fn].signature}`) as Hex
export const operationType = (fn: FnName) => keccak256(toHex(FUNCTIONS[fn].operation))

/** Custom agent roles. The role hash is keccak256 of its name (verified against getSupportedRoles after creation). */
export const AGENT_ROLES = {
  PROCESSOR_AGENT_ROLE: 'PROCESSOR_AGENT',
  DISTRIBUTOR_AGENT_ROLE: 'DISTRIBUTOR_AGENT',
  INVESTIGATOR_AGENT_ROLE: 'INVESTIGATOR_AGENT',
} as const satisfies Record<string, RoleName>
export const roleHash = (name: string) => keccak256(toHex(name))

export function privateKey(role: RoleName): Hex {
  const k = process.env[`${role}_PRIVATE_KEY`]
  if (!k) throw new Error(`${role}_PRIVATE_KEY missing`)
  return k as Hex
}

export const guardAs = (role: RoleName, account: Address) => new GuardController(publicClient as never, wallet(role) as never, account, sepolia)
export const rbacAs = (role: RoleName, account: Address) => new RuntimeRBAC(publicClient as never, wallet(role) as never, account, sepolia)
export const signerFor = (account: Address) => new MetaTransactionSigner(publicClient as never, undefined, account, sepolia)

/**
 * Builds and signs a NEW meta-transaction in process (request-and-approve or a config batch).
 * The contract produces the EIP-712 digest; the key signs that raw digest (no EIP-191 prefix).
 */
export async function signNew(opts: {
  account: Address
  signer: RoleName
  handlerSelector: Hex
  action: TxAction
  target: Address
  gasLimit: bigint
  operationType: Hex
  executionSelector: Hex
  executionParams: Hex
}) {
  const from = addressOf(opts.signer)
  const reader = new GuardController(publicClient as never, undefined, opts.account, sepolia)
  const params = await reader.createMetaTxParams(opts.account, opts.handlerSelector, opts.action, await metaTxDeadlineFor(publicClient as never, 900), 0n, from)
  const unsigned = await signerFor(opts.account).createUnsignedMetaTransactionForNew(
    { requester: from, target: opts.target, value: 0n, gasLimit: opts.gasLimit, operationType: opts.operationType, executionSelector: opts.executionSelector, executionParams: opts.executionParams },
    params,
  )
  return signerFor(opts.account).signMetaTransaction(unsigned, from, privateKey(opts.signer))
}

/** Signs an approval for an EXISTING pending record (Signed-approval path). */
export async function signApproval(account: Address, txId: bigint, signer: RoleName, handlerSelector: Hex) {
  const from = addressOf(signer)
  const reader = new GuardController(publicClient as never, undefined, account, sepolia)
  const params = await reader.createMetaTxParams(account, handlerSelector, TxAction.SIGN_META_APPROVE, await metaTxDeadlineFor(publicClient as never, 900), 0n, from)
  const unsigned = await reader.generateUnsignedMetaTransactionForExisting(txId, params)
  return signerFor(account).signMetaTransaction(unsigned, from, privateKey(signer))
}
