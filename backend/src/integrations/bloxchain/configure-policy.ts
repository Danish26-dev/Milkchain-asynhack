import type { Address, Hex } from 'viem'
import {
  EngineBlox,
  GUARD_CONTROLLER_FUNCTION_SELECTORS as GC,
  GUARD_CONTROLLER_OPERATION_TYPES as GC_OP,
  GuardConfigActionType,
  RUNTIME_RBAC_FUNCTION_SELECTORS as RB,
  RUNTIME_RBAC_OPERATION_TYPES as RB_OP,
  RoleConfigActionType,
  TxAction,
  createBitmapFromActions,
  encodeAddFunctionToRole,
  encodeAddTargetToWhitelist,
  encodeAddWallet,
  encodeCreateRole,
  encodeRegisterFunction,
  getBitValue,
  guardConfigBatchExecutionParams,
  resolveHandlerForSelectors,
  roleConfigBatchExecutionParams,
  type GuardConfigAction,
  type RoleConfigAction,
} from '@bloxchain/sdk'
import { addressOf, publicClient, record } from '../common.ts'
import { AGENT_ROLES, FUNCTIONS, GUARD_DEFS, RBAC_DEFS, addresses, guardAs, rbacAs, roleHash, selector, signNew, type FnName } from './lib.ts'

/**
 * Step 2: on-chain policy for the governed account. Read-before-write: only missing pieces are sent.
 *
 *   Function                      Request (sign)              Approval                 Execute
 *   registerLot                   PROCESSOR_AGENT (1 sig)     (same signature)         BROADCASTER
 *   commitLabEvidence             PROCESSOR_AGENT (1 sig)     (same signature)         BROADCASTER
 *   proposeInvestigationAction    INVESTIGATOR (on-chain)     OWNER = officer (signed)  BROADCASTER
 *
 * DISTRIBUTOR_AGENT may sign requests (it holds the request-and-approve gate) but holds NO
 * permission on commitLabEvidence, so its attempt is refused by the account itself.
 * Run: npm run blox:policy
 */
/**
 * GAS_ENVELOPE.guardConfigBatch (1M) is sized for one or two actions. A 6-action batch used 970,973
 * of 1,000,000 and reverted out of gas (recorded in docs/deployments.json). Batches are therefore
 * split into small chunks, each with a larger explicit outer limit and inner execution limit.
 */
const OUTER_GAS = 6_000_000n
const INNER_GAS = 5_000_000n
const CHUNK = 2
const chunks = <T,>(xs: T[]) => Array.from({ length: Math.ceil(xs.length / CHUNK) }, (_, i) => xs.slice(i * CHUNK, i * CHUNK + CHUNK))

const { account, registry } = addresses()
const owner = 'OFFICER' as const
const broadcaster = addressOf('BROADCASTER')
const guard = guardAs('BROADCASTER', account)
const rbac = rbacAs('BROADCASTER', account)

async function submitGuardBatch(label: string, actions: GuardConfigAction[]) {
  const signed = await signNew({
    account, signer: owner, handlerSelector: GC.GUARD_CONFIG_BATCH_META_SELECTOR, action: TxAction.SIGN_META_REQUEST_AND_APPROVE,
    target: account, gasLimit: INNER_GAS, operationType: GC_OP.CONTROLLER_CONFIG_BATCH,
    executionSelector: GC.GUARD_CONFIG_BATCH_EXECUTE_SELECTOR, executionParams: guardConfigBatchExecutionParams(publicClient as never, GUARD_DEFS, actions),
  })
  const res = await guard.guardConfigBatchRequestAndApprove(signed, { from: broadcaster, gas: OUTER_GAS, simulationMode: 'warn-only' })
  return finish(label, res)
}

async function submitRoleBatch(label: string, actions: RoleConfigAction[]) {
  const signed = await signNew({
    account, signer: owner, handlerSelector: RB.ROLE_CONFIG_BATCH_META_SELECTOR, action: TxAction.SIGN_META_REQUEST_AND_APPROVE,
    target: account, gasLimit: INNER_GAS, operationType: RB_OP.ROLE_CONFIG_BATCH,
    executionSelector: RB.ROLE_CONFIG_BATCH_EXECUTE_SELECTOR, executionParams: roleConfigBatchExecutionParams(publicClient as never, RBAC_DEFS, actions),
  })
  const res = await rbac.roleConfigBatchRequestAndApprove(signed, { from: broadcaster, gas: OUTER_GAS, simulationMode: 'warn-only' })
  return finish(label, res)
}

/** A mined batch is not proof it applied: assert the inner record reached COMPLETED. */
async function finish(label: string, res: { hash: Hex }) {
  let status: 'success' | 'reverted' = 'success'
  let receipt
  try {
    receipt = await guard.waitForTransactionAndAssertInner(res as never)
  } catch (e) {
    status = 'reverted'
    receipt = await publicClient.waitForTransactionReceipt({ hash: res.hash })
    record({ step: label, kind: 'transaction', hash: res.hash, status, block: Number(receipt.blockNumber), detail: { error: (e as Error).message.split('\n')[0].slice(0, 200) } })
    throw new Error(`${label} failed: ${(e as Error).message.split('\n')[0]}`)
  }
  record({ step: label, kind: 'transaction', hash: res.hash, status, block: Number(receipt.blockNumber) })
  console.log(`OK  ${label}\n   https://sepolia.etherscan.io/tx/${res.hash}`)
}

/* ---------------------------- 1. guard batch ---------------------------- */

const supported = new Set((await guard.getSupportedFunctions(broadcaster)).map((s) => s.toLowerCase()))
const guardActions: GuardConfigAction[] = []
for (const fn of Object.keys(FUNCTIONS) as FnName[]) {
  const sel = selector(fn)
  if (!supported.has(sel.toLowerCase())) {
    guardActions.push({ actionType: GuardConfigActionType.REGISTER_FUNCTION, data: encodeRegisterFunction(publicClient as never, GUARD_DEFS, FUNCTIONS[fn].signature, FUNCTIONS[fn].operation, [...FUNCTIONS[fn].actions]) })
  }
  const targets = await guard.getFunctionWhitelistTargets(sel, broadcaster).catch(() => [] as Address[])
  if (!targets.some((t) => t.toLowerCase() === registry.toLowerCase())) {
    guardActions.push({ actionType: GuardConfigActionType.ADD_TARGET_TO_WHITELIST, data: encodeAddTargetToWhitelist(publicClient as never, GUARD_DEFS, sel, registry) })
  }
}
const guardChunks = chunks(guardActions)
for (const [i, c] of guardChunks.entries()) await submitGuardBatch(`Bloxchain guard batch ${i + 1}/${guardChunks.length}: register registry functions and allowlist the registry (${c.length} actions)`, c)
if (!guardActions.length) console.log('skip guard batch: functions registered and registry allowlisted')

/* --------------------------- 2. roles + wallets -------------------------- */

const roles = new Set((await rbac.getSupportedRoles(broadcaster)).map((r) => r.toLowerCase()))
const roleActions: RoleConfigAction[] = []
for (const [name, wallet] of Object.entries(AGENT_ROLES)) {
  if (roles.has(roleHash(name).toLowerCase())) continue
  roleActions.push(
    { actionType: RoleConfigActionType.CREATE_ROLE, data: encodeCreateRole(publicClient as never, RBAC_DEFS, name, 1n) },
    { actionType: RoleConfigActionType.ADD_WALLET, data: encodeAddWallet(publicClient as never, RBAC_DEFS, roleHash(name), addressOf(wallet)) },
  )
}
const roleChunks = chunks(roleActions)
for (const [i, c] of roleChunks.entries()) await submitRoleBatch(`Bloxchain role batch ${i + 1}/${roleChunks.length}: create an agent role and add its wallet`, c)
if (!roleActions.length) console.log('skip role batch: agent roles exist')

const after = new Set((await rbac.getSupportedRoles(broadcaster)).map((r) => r.toLowerCase()))
for (const name of Object.keys(AGENT_ROLES)) if (!after.has(roleHash(name).toLowerCase())) throw new Error(`role ${name} hash ${roleHash(name)} not found after creation`)

/* ----------------------------- 3. permissions ---------------------------- */

const R = { owner: EngineBlox.OWNER_ROLE as Hex, broadcaster: EngineBlox.BROADCASTER_ROLE as Hex, processor: roleHash('PROCESSOR_AGENT_ROLE'), distributor: roleHash('DISTRIBUTOR_AGENT_ROLE'), investigator: roleHash('INVESTIGATOR_AGENT_ROLE') }
const grants: { role: Hex; label: string; sel: Hex; actions: TxAction[] }[] = [
  // processor: routine, one signature + broadcaster
  { role: R.processor, label: 'processor signs registerLot', sel: selector('registerLot'), actions: [TxAction.SIGN_META_REQUEST_AND_APPROVE] },
  { role: R.processor, label: 'processor signs commitLabEvidence', sel: selector('commitLabEvidence'), actions: [TxAction.SIGN_META_REQUEST_AND_APPROVE] },
  { role: R.processor, label: 'processor gate: request-and-approve handler', sel: GC.REQUEST_AND_APPROVE_EXECUTION_SELECTOR as Hex, actions: [TxAction.SIGN_META_REQUEST_AND_APPROVE] },
  // distributor: holds the handler gate only. No function permission on lab evidence.
  { role: R.distributor, label: 'distributor gate: request-and-approve handler', sel: GC.REQUEST_AND_APPROVE_EXECUTION_SELECTOR as Hex, actions: [TxAction.SIGN_META_REQUEST_AND_APPROVE] },
  // investigator: may only REQUEST a proposal on-chain; it can never approve or execute it
  { role: R.investigator, label: 'investigator requests proposeInvestigationAction', sel: selector('proposeInvestigationAction'), actions: [TxAction.EXECUTE_TIME_DELAY_REQUEST] },
  { role: R.investigator, label: 'investigator gate: executeWithTimeLock handler', sel: GC.EXECUTE_WITH_TIMELOCK_SELECTOR as Hex, actions: [TxAction.EXECUTE_TIME_DELAY_REQUEST] },
  // officer (owner) approves investigator proposals by signature
  { role: R.owner, label: 'officer signs approval of proposeInvestigationAction', sel: selector('proposeInvestigationAction'), actions: [TxAction.SIGN_META_APPROVE] },
  // broadcaster submits, never authorises
  { role: R.broadcaster, label: 'broadcaster executes registerLot', sel: selector('registerLot'), actions: [TxAction.EXECUTE_META_REQUEST_AND_APPROVE] },
  { role: R.broadcaster, label: 'broadcaster executes commitLabEvidence', sel: selector('commitLabEvidence'), actions: [TxAction.EXECUTE_META_REQUEST_AND_APPROVE] },
  { role: R.broadcaster, label: 'broadcaster executes approved proposals', sel: selector('proposeInvestigationAction'), actions: [TxAction.EXECUTE_META_APPROVE] },
]

const permActions: RoleConfigAction[] = []
for (const g of grants) {
  const existing = ((await rbac.getActiveRolePermissions(g.role, broadcaster)) as { functionSelector: string }[]).some((p) => p.functionSelector.toLowerCase() === g.sel.toLowerCase())
  if (existing) {
    console.log(`skip grant: ${g.label}`)
    continue
  }
  const handlerForSelectors = await resolveHandlerForSelectors(guard as never, g.sel)
  permActions.push({ actionType: RoleConfigActionType.ADD_FUNCTION_TO_ROLE, data: encodeAddFunctionToRole(publicClient as never, RBAC_DEFS, g.role, { functionSelector: g.sel, grantedActionsBitmap: getBitValue(createBitmapFromActions(g.actions)), handlerForSelectors }) })
  console.log(`queue grant: ${g.label}`)
}
const permChunks = chunks(permActions)
for (const [i, c] of permChunks.entries()) await submitRoleBatch(`Bloxchain permission batch ${i + 1}/${permChunks.length}: per-step permissions and gates (${c.length} grants)`, c)
if (!permActions.length) console.log('skip permissions: all grants present')

/* -------------------------------- read-back ------------------------------ */

for (const fn of Object.keys(FUNCTIONS) as FnName[]) {
  const t = await guard.getFunctionWhitelistTargets(selector(fn), broadcaster)
  console.log(`${fn.padEnd(28)} ${selector(fn)} allowlist: ${t.join(', ')}`)
}
for (const [name, h] of Object.entries(R)) {
  const p = (await rbac.getActiveRolePermissions(h, broadcaster)) as { functionSelector: string }[]
  const ours = p.filter((x) => (Object.keys(FUNCTIONS) as FnName[]).some((f) => selector(f).toLowerCase() === x.functionSelector.toLowerCase()))
  console.log(`${name.padEnd(12)} holds ${ours.length} registry-function grant(s): ${ours.map((x) => x.functionSelector).join(', ') || '-'}`)
}
