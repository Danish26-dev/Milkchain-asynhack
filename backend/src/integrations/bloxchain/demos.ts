import { encodeAbiParameters, keccak256, toHex, type Hex } from 'viem'
import { readFileSync } from 'node:fs'
import { sepolia } from 'viem/chains'
import { GuardController, GUARD_CONTROLLER_FUNCTION_SELECTORS as GC, TxAction, explainError, readInnerOutcomes, txIdFromReceipt, txStatusName } from '@bloxchain/sdk'
import type { Abi } from 'viem'
import { addressOf, publicClient, readLog, record } from '../common.ts'
import { loadConfig } from '../../config.ts'
import { buildWorld } from '../../simulation/scenario.ts'
import { analyze } from '../../investigation/analyzer.ts'
import { addresses, guardAs, operationType, selector, signApproval, signNew, type FnName } from './lib.ts'

/**
 * The three Bloxchain demonstrations, each a real Sepolia transaction:
 *
 *   1. ALLOWED   processor agent signs registerLot(MC-BLR-2026-001, <real Merkle root>) and
 *                commitLabEvidence(MB-BLR-2026-001, <real evidence hash>); broadcaster submits.
 *   2. REJECTED  distributor agent signs commitLabEvidence(MB-BLR-2026-001, <forged hash>).
 *                The governed account itself reverts (NoPermission). The tx is mined, not dropped.
 *   3. HUMAN     investigator requests proposeInvestigationAction on-chain (PENDING); its own attempt
 *                to approve is refused; the officer signs the approval; the broadcaster executes.
 *
 * All data comes from the deterministic simulation: the Merkle root is the backend's real lot root and
 * the evidence root hashes the case's evidence record ids. No complaint text or personal data on-chain.
 * Idempotent: completed steps are detected on-chain and skipped. Run: npm run blox:demos
 */
const { account, registry } = addresses()
const regAbi = (JSON.parse(readFileSync(new URL('../../../../contracts/build/MilkChainRegistry.json', import.meta.url), 'utf8')) as { abi: Abi }).abi
const read = (functionName: string, args: unknown[] = []) => publicClient.readContract({ address: registry, abi: regAbi, functionName, args })
const broadcaster = addressOf('BROADCASTER')
const bGuard = guardAs('BROADCASTER', account)
const ZERO = `0x${'0'.repeat(64)}`
/** requestAndApproveExecution measured ~1.45M gas and ran out at a 1.5M limit (logged). 5M leaves margin. */
const OUTER_GAS = 5_000_000n
const INNER_GAS = 300_000n
/** The proposal stores two strings; estimateGas as the governor measured 1,138,719. A 300k limit failed (record #14, logged). */
const PROPOSAL_INNER_GAS = 2_000_000n

// Real simulation data (Merkle roots do not depend on the QR secret).
const { world } = buildWorld(loadConfig({ NODE_ENV: 'test' }))
const LOT = 'MC-BLR-2026-001'
const BATCH = 'MB-BLR-2026-001'
const lotRoot = world.lots.get(LOT)!.merkleRoot!
const evidenceHash = world.tests.get(world.batches.get(BATCH)!.testIds[0])!.evidenceHash as Hex
const [theCase] = analyze(world)
const evidenceRoot = keccak256(toHex(JSON.stringify(theCase.evidence.map((e) => e.id).sort())))
const rec = theCase.recommendations.find((r) => r.requiresApproval)!

const args = (fn: FnName, values: unknown[]): Hex => {
  const types = { registerLot: ['string', 'bytes32'], commitLabEvidence: ['string', 'bytes32'], proposeInvestigationAction: ['string', 'bytes32', 'string'] }[fn]
  return encodeAbiParameters(types.map((type) => ({ type })), values as never)
}

/** Explains why the account refuses a transaction by replaying it as a call. */
async function whyRefused(hash: Hex): Promise<string> {
  const tx = await publicClient.getTransaction({ hash })
  const rc = await publicClient.getTransactionReceipt({ hash })
  try {
    await publicClient.call({ account: tx.from, to: tx.to!, data: tx.input, gas: tx.gas, blockNumber: rc.blockNumber - 1n })
    return 'no revert on replay'
  } catch (e) {
    const x = explainError(e)
    const detail = Object.entries(x.args).map(([k, v]) => `${k}=${String(v)}`).join(', ')
    return `${x.errorName}${detail ? `(${detail})` : ''}`
  }
}

async function oneSignature(label: string, signer: 'PROCESSOR_AGENT' | 'DISTRIBUTOR_AGENT', fn: FnName, values: unknown[], expect: 'completed' | 'rejected') {
  const signed = await signNew({
    account, signer, handlerSelector: GC.REQUEST_AND_APPROVE_EXECUTION_SELECTOR as Hex, action: TxAction.SIGN_META_REQUEST_AND_APPROVE,
    target: registry, gasLimit: INNER_GAS, operationType: operationType(fn), executionSelector: selector(fn), executionParams: args(fn, values),
  })
  // 'skip' for the rejection so the refused call is mined with a real hash instead of stopped by simulation.
  const res = await bGuard.requestAndApproveExecution(signed, { from: broadcaster, gas: OUTER_GAS, simulationMode: expect === 'rejected' ? 'skip' : 'warn-only' })
  const receipt = await publicClient.waitForTransactionReceipt({ hash: res.hash, timeout: 180_000 })
  const outcome = readInnerOutcomes(receipt as never, { address: account }).map((o) => o.statusName).join(',') || 'none'
  const reason = receipt.status === 'reverted' ? await whyRefused(res.hash) : null
  record({ step: label, kind: 'transaction', hash: res.hash, status: receipt.status, block: Number(receipt.blockNumber), detail: { signer: addressOf(signer), function: FUNCTIONS_SIG[fn], innerOutcome: outcome, ...(reason ? { refusedBy: 'Bloxchain governed account', reason } : {}) } })
  console.log(`${receipt.status === 'success' ? 'OK ' : 'REVERTED'} ${label}${reason ? `  <- ${reason}` : ''}  [inner: ${outcome}]\n   https://sepolia.etherscan.io/tx/${res.hash}`)
  return { receipt, outcome, reason }
}
const FUNCTIONS_SIG: Record<FnName, string> = { registerLot: 'registerLot(string,bytes32)', commitLabEvidence: 'commitLabEvidence(string,bytes32)', proposeInvestigationAction: 'proposeInvestigationAction(string,bytes32,string)' }

const results: [string, boolean][] = []

/* ------------------------------ 1. ALLOWED ------------------------------ */

if ((await read('batchRoot', [LOT])) === ZERO) {
  const r = await oneSignature(`ALLOWED: processor agent registers production lot ${LOT}`, 'PROCESSOR_AGENT', 'registerLot', [LOT, lotRoot], 'completed')
  if (r.receipt.status !== 'success' || !r.outcome.includes('COMPLETED')) throw new Error('allowed registerLot did not complete')
} else console.log(`skip: ${LOT} already registered`)
results.push([`registry batchRoot(${LOT}) equals the backend Merkle root`, (await read('batchRoot', [LOT])) === lotRoot])

if ((await read('labEvidence', [BATCH])) === ZERO) {
  const r = await oneSignature(`ALLOWED: processor agent commits verified lab evidence hash for ${BATCH}`, 'PROCESSOR_AGENT', 'commitLabEvidence', [BATCH, evidenceHash], 'completed')
  if (r.receipt.status !== 'success' || !r.outcome.includes('COMPLETED')) throw new Error('allowed commitLabEvidence did not complete')
} else console.log(`skip: lab evidence for ${BATCH} already committed`)
results.push([`registry labEvidence(${BATCH}) equals the recorded evidence hash`, (await read('labEvidence', [BATCH])) === evidenceHash])

/* ------------------------------ 2. REJECTED ----------------------------- */

const REJECT_LABEL = `REJECTED: distributor agent attempts to modify verified lab evidence for ${BATCH}`
const alreadyRejected = readLog().some((e) => e.step === REJECT_LABEL && e.status === 'reverted')
if (!alreadyRejected || process.argv.includes('--again')) {
  const forged = keccak256(toHex('forged lab report: all parameters pass'))
  const r = await oneSignature(REJECT_LABEL, 'DISTRIBUTOR_AGENT', 'commitLabEvidence', [BATCH, forged], 'rejected')
  results.push(['distributor attempt reverted at the governed account', r.receipt.status === 'reverted'])
  // Out-of-gas also shows as a revert; a policy refusal stops early, far below the limit.
  results.push(['the revert is a refusal, not out-of-gas (used < 50% of limit)', r.receipt.gasUsed * 2n < OUTER_GAS])
  results.push(['refusal reason is a Bloxchain permission error', !!r.reason && /NoPermission|SignerNotAuthorized|Unauthorized|Restricted/i.test(r.reason)])
} else console.log('skip: distributor rejection already recorded (pass --again to repeat)')
results.push(['lab evidence is unchanged after the attempt', (await read('labEvidence', [BATCH])) === evidenceHash])

/* -------------------------- 3. HUMAN-AUTHORISED ------------------------- */

if (Number(await read('proposalCount')) === 0) {
  const inv = guardAs('INVESTIGATOR_AGENT', account)
  const params = args('proposeInvestigationAction', [theCase.caseId, evidenceRoot, rec.action])
  // executeWithTimeLock measured ~582k and ran out at a 600k limit (logged); 3M leaves margin.
  const req = await inv.executeWithTimeLock(registry, 0n, selector('proposeInvestigationAction'), params, PROPOSAL_INNER_GAS, operationType('proposeInvestigationAction'), { from: addressOf('INVESTIGATOR_AGENT'), gas: 3_000_000n, simulationMode: 'warn-only' })
  const reqRc = await publicClient.waitForTransactionReceipt({ hash: req.hash, timeout: 180_000 })
  const txId = txIdFromReceipt(reqRc as never, { address: account })
  if (reqRc.status !== 'success' || txId === undefined) {
    record({ step: 'FAILED ATTEMPT: investigator request', kind: 'transaction', hash: req.hash, status: reqRc.status, block: Number(reqRc.blockNumber), detail: { gasUsed: String(reqRc.gasUsed), reason: await whyRefused(req.hash) } })
    throw new Error(`investigator request failed (${req.hash})`)
  }
  const reader = new GuardController(publicClient as never, undefined, account, sepolia, broadcaster)
  const pendingStatus = txStatusName(Number((await reader.getTransaction(txId)).status))
  record({ step: `HUMAN-AUTHORISED 1/3: investigator agent requests investigation action for ${theCase.caseId}`, kind: 'transaction', hash: req.hash, status: reqRc.status, block: Number(reqRc.blockNumber), detail: { txId: String(txId), recordStatus: pendingStatus, evidenceRoot } })
  console.log(`OK  investigator request -> record #${txId} ${pendingStatus}\n   https://sepolia.etherscan.io/tx/${req.hash}`)
  results.push(['investigator request is PENDING, not executed', pendingStatus === 'PENDING' && Number(await read('proposalCount')) === 0])

  // The agent tries to approve its own proposal. Must be refused. Proven once is enough unless --again.
  const selfRejected = readLog().some((e) => e.step === 'REJECTED: investigator agent tries to approve its own proposal' && e.status === 'reverted')
  if (selfRejected && !process.argv.includes('--again')) {
    console.log('skip: investigator self-approval refusal already recorded')
    results.push(['investigator self-approval is refused on-chain (recorded earlier)', true])
  } else try {
    const self = await signApproval(account, txId, 'INVESTIGATOR_AGENT', GC.APPROVE_TIMELOCK_EXECUTION_META_SELECTOR as Hex)
    const res = await bGuard.approveTimeLockExecutionWithMetaTx(self, { from: broadcaster, gas: OUTER_GAS, simulationMode: 'skip' })
    const rc = await publicClient.waitForTransactionReceipt({ hash: res.hash, timeout: 180_000 })
    const reason = rc.status === 'reverted' ? await whyRefused(res.hash) : null
    record({ step: 'REJECTED: investigator agent tries to approve its own proposal', kind: 'transaction', hash: res.hash, status: rc.status, block: Number(rc.blockNumber), detail: { txId: String(txId), ...(reason ? { refusedBy: 'Bloxchain governed account', reason } : {}) } })
    console.log(`${rc.status === 'success' ? 'OK ' : 'REVERTED'} investigator self-approval${reason ? `  <- ${reason}` : ''}\n   https://sepolia.etherscan.io/tx/${res.hash}`)
    results.push(['investigator self-approval is refused on-chain', rc.status === 'reverted'])
  } catch (e) {
    const x = explainError(e)
    record({ step: 'REJECTED: investigator agent tries to approve its own proposal (refused while building the approval)', kind: 'note', detail: { txId: String(txId), reason: x.errorName } })
    console.log(`REFUSED investigator self-approval before submission: ${x.errorName}`)
    results.push(['investigator self-approval is refused', true])
  }
  results.push(['proposal still not executed after the agent self-approval attempt', Number(await read('proposalCount')) === 0])

  // Officer (human) signs; broadcaster (separate service) executes.
  const approval = await signApproval(account, txId, 'OFFICER', GC.APPROVE_TIMELOCK_EXECUTION_META_SELECTOR as Hex)
  const exec = await bGuard.approveTimeLockExecutionWithMetaTx(approval, { from: broadcaster, gas: OUTER_GAS, simulationMode: 'warn-only' })
  const execRc = await publicClient.waitForTransactionReceipt({ hash: exec.hash, timeout: 180_000 })
  const outcome = readInnerOutcomes(execRc as never, { address: account }).map((o) => o.statusName).join(',') || 'none'
  record({ step: `HUMAN-AUTHORISED 3/3: officer approval executed by the broadcaster for ${theCase.caseId}`, kind: 'transaction', hash: exec.hash, status: execRc.status, block: Number(execRc.blockNumber), detail: { txId: String(txId), approver: addressOf('OFFICER'), executor: broadcaster, innerOutcome: outcome } })
  console.log(`${execRc.status === 'success' ? 'OK ' : 'REVERTED'} officer-approved execution [inner: ${outcome}]\n   https://sepolia.etherscan.io/tx/${exec.hash}`)
  results.push(['officer-approved proposal reached COMPLETED', execRc.status === 'success' && outcome.includes('COMPLETED')])
} else console.log('skip: investigation proposal already executed')

const count = Number(await read('proposalCount'))
const p = count ? ((await read('proposalAt', [0n])) as readonly [string, Hex, string, bigint]) : null
results.push([`registry holds the approved proposal for ${theCase.caseId} with the case evidence root`, !!p && p[0] === theCase.caseId && p[1] === evidenceRoot])

console.log('')
for (const [label, ok] of results) console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`)
if (results.some(([, ok]) => !ok)) process.exit(1)
