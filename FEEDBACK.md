# Developer Feedback

Feedback from building the Milk Chain backend integrations on Ethereum Sepolia (December 2026). Every point comes from something that happened during the build; the transactions are in `docs/deployments.json`.

## Bloxchain (ParticleCS)

The Bloxchain Builder Feedback form (https://forms.gle/DKkTisEkeEeh7nay7) was submitted on 5 December 2026. This section is the full version of that feedback.

**What worked well**

- The separation of Owner, Broadcaster and Recovery maps cleanly onto a real governance story: a human officer authorises, a service submits, and neither can act alone.
- Refusals are enforced by the account, and they are real on-chain events. A distributor agent's attempt to alter lab evidence reverted with `SignerNotAuthorized`, which made the "rejected operation" demonstration trivial to prove.
- `waitForTransactionAndAssertInner` and `readInnerOutcomes` are the right primitives. A mined outer receipt is not a result, and the SDK says so.
- The published address catalog (`official-deployed-addresses.json`) and `resolveOfficialNetwork` removed any guessing about which factory to use.
- The `scripts/sanity-sdk/` suites in the Protocol repository were the most useful documentation: the ERC-20 mint test showed the exact 3-step request / sign-approve / execute flow with the right handler selectors.

**What cost us time**

1. **Gas envelopes are too small on current Sepolia.** `GAS_ENVELOPE.guardConfigBatch` (1M) ran out on a 6-action batch (970,973 used). `requestAndApproveExecution` needed ~1.45M. A guarded call storing two short strings needed ~1.14M, so a 300k inner limit produced a `FAILED` record that could not be retried. Suggestion: a helper that estimates the inner call as the account (we did it with `estimateContractGas({ account: <governed account> })`) and recommends both limits, plus a note that limits must be re-checked after gas schedule changes.
2. **Out-of-gas looks like a refusal.** Both revert with no useful data. We added a check (gas used versus limit) so a demo never presents an out-of-gas as a policy rejection. Worth documenting, and `explainError` could flag "gas used ≈ limit".
3. **Handler-selector rules are subtle.** Self-registered functions must self-reference `handlerForSelectors`, built-ins point elsewhere. `resolveHandlerForSelectors` solved it; it deserves a more prominent place in the configuration guide.
4. **Deadline semantics.** `createMetaTxParams` takes a duration while `MetaTransactionBuilder` takes an absolute timestamp. The docs explain it, but it is easy to get wrong.
5. **Typing with a second viem copy.** The SDK's `PublicClient` type comes from its own viem dependency, so passing an application client needed casts.
6. **The time-lock floor.** BasicAccount's 1-day minimum would rule out a same-day human-approval demo, except that the meta-approval path intentionally skips `releaseTime` (documented in `EngineBlox.sol`). That behaviour is a feature for agent workflows and should be stated in the "three execution paths" page.

## ENS (ENSv2)

**What worked well**

- ENSv2 on Sepolia was complete: registrar, Verifiable Factory, Permissioned Resolver, UserRegistry and the Universal Resolver all worked as documented, and viem's `getEnsText` / `getEnsAddress` worked unchanged with `universalResolverAddress`.
- Predicting proxy addresses before deployment (documented salt schemes) made the registration script idempotent.
- `grantSetterRoles` for a single text key is the most compelling agent feature: an agent key that can update only its own `agent-context`. The two refused writes (`EACUnauthorizedAccountRoles`) were easy to demonstrate.
- ENSIP-25 is small and precise; the mainnet example let us test our ERC-7930 encoding byte for byte.

**What cost us time**

1. **Resolver roles are per resolver, not per name.** A key granted `agent-context` can write that key on every name the resolver serves. That is documented, but it is the opposite of what "delegate one agent's record" suggests. An example with one resolver per agent would help.
2. **Gas for text records.** A ~700-byte `agent-context` ran out of gas at a fixed 300k limit.
3. **Discovering current addresses.** The ENSv2 Sepolia table on the deployments page was the only reliable source; a machine-readable file (like Bloxchain's catalog) would remove copy-paste risk.
4. **ENSIP-26 endpoint records need a public URL.** We did not publish `agent-endpoint[mcp]` because a localhost URL would be misleading. Guidance on staging / testnet endpoints would help.

## Frontend integration (Danish)

Points from wiring the browser app to the same Sepolia deployments.

1. **Bloxchain refusals disappear behind wagmi's receipt hook.** `useWaitForTransactionReceipt` (wagmi `waitForTransactionReceipt`) throws when a receipt is `reverted`, so the two policy refusals first showed as "not found on chain". Reading them with viem's `getTransactionReceipt` returns the reverted receipt as it is. Since a refusal is the evidence a governed account exists to produce, a short note in the Bloxchain docs on presenting refused records in a UI (outer receipt reverted, or inner record `FAILED`) would help frontend developers.
2. **An approval button needs a browser example.** The officer's approval is a meta-transaction signed by the officer's wallet. We did not find an example of producing that signature from an injected browser wallet, so the app shows governance read-only rather than offer a button we could not back. An SDK example for that step would let dApps offer approval directly.
3. **Two Universal Resolvers on Sepolia.** viem's built-in Sepolia `ensUniversalResolver` is `0xeeee…eeee`, while the ENSv2 docs use `0x24e1d8e068620b647ca097f961a61055f4f42d72`. Both returned the same records for our names, but it was unclear which a new app should use, so we pass the ENSv2 address explicitly to match the backend.

## General

- Both ETHGlobal prize pages returned HTTP 403 to automated fetches, so an AI-assisted build could not read the qualification text directly.
