import { ConnectButton, useConnectModal } from '@rainbow-me/rainbowkit'
import { useState } from 'react'
import { formatEther } from 'viem'
import { useAccount, useBalance, useDisconnect, useEnsName, useSwitchChain } from 'wagmi'
import { IconAlert, IconExternal, IconWallet } from '../../../components/Icons'
import { Badge, CopyButton, Drawer, KV, Notice } from '../../../components/ui'
import { addressUrl, appChain } from '../../../config/chain'
import { isDemo } from '../../../config/env'
import { ROLE_LABEL, shortHex } from '../../../lib/format'
import type { Role } from '../../../services/api/schemas'
import { PREVIEW_ROLES } from '../nav'
import { useSession } from '../session'

/** ENS name for an address, shown only when it genuinely resolves on the app chain. */
export function useResolvedName(address?: `0x${string}`) {
  return useEnsName({ address, chainId: appChain.id, query: { enabled: !!address, staleTime: 10 * 60_000 } })
}

export function WalletButton() {
  const s = useSession()
  const [open, setOpen] = useState(false)
  const ens = useResolvedName(s.address)
  return (
    <>
      <ConnectButton.Custom>
        {({ account, mounted, openConnectModal }) => {
          if (!mounted) return <span className="ibtn" aria-hidden="true" style={{ opacity: 0 }} />
          if (!account)
            return (
              <button className="ibtn ibtn--primary" onClick={openConnectModal}>
                <IconWallet width={16} height={16} /> Connect wallet
              </button>
            )
          return (
            <button className={`ibtn wallet-btn ${s.wrongNetwork ? 'is-wrong' : ''}`} onClick={() => setOpen(true)} aria-label={`Wallet ${ens.data ?? account.address}. Open account details`}>
              <span className="wallet-btn__dot" aria-hidden="true" />
              <span className="mono">{ens.data ?? shortHex(account.address, 4)}</span>
            </button>
          )
        }}
      </ConnectButton.Custom>
      <AccountDrawer open={open} onClose={() => setOpen(false)} />
    </>
  )
}

export function NetworkStatus() {
  const { isConnected, chain } = useAccount()
  const s = useSession()
  if (!isConnected) return <Badge tone="neutral">{appChain.name}</Badge>
  if (s.wrongNetwork)
    return (
      <Badge tone="red" dot title={`Connected to ${chain?.name ?? 'an unsupported network'}`}>
        Wrong network
      </Badge>
    )
  return (
    <Badge tone="green" dot>
      {appChain.name}
    </Badge>
  )
}

export function WrongNetworkBanner() {
  const s = useSession()
  const { chain } = useAccount()
  const { switchChain, isPending, error } = useSwitchChain()
  if (!s.wrongNetwork) return null
  return (
    <div className="app-banner app-banner--danger" role="alert">
      <IconAlert width={16} height={16} />
      <span>
        Your wallet is on <strong>{chain?.name ?? 'an unsupported network'}</strong>. Milk Chain runs on <strong>{appChain.name}</strong>. Transactions are disabled until you switch.
        {error && <span> ({error.message.split('\n')[0]})</span>}
      </span>
      <button className="ibtn" onClick={() => switchChain({ chainId: appChain.id })} disabled={isPending}>
        {isPending ? 'Check your wallet…' : `Switch to ${appChain.name}`}
      </button>
    </div>
  )
}

function AccountDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useSession()
  const { chain, connector } = useAccount()
  const { disconnect } = useDisconnect()
  const ens = useResolvedName(s.address)
  const bal = useBalance({ address: s.address, chainId: appChain.id, query: { enabled: !!s.address } })
  const explorer = s.address ? addressUrl(s.address) : null

  return (
    <Drawer open={open} onClose={onClose} title="Account">
      {s.address && (
        <KV
          items={[
            [
              'Address',
              <span className="row" style={{ flexWrap: 'nowrap' }}>
                <span className="hash">{s.address}</span>
                <CopyButton value={s.address} label="Copy address" />
              </span>,
            ],
            ['ENS name', ens.isFetching ? 'Resolving…' : ens.data ?? 'No primary name set'],
            ['Balance', bal.data ? `${Number(formatEther(bal.data.value)).toFixed(4)} ${bal.data.symbol}` : bal.isError ? 'Unavailable' : 'Loading…'],
            ['Network', s.wrongNetwork ? <Badge tone="red">{chain?.name ?? 'Unsupported'}</Badge> : <Badge tone="green">{appChain.name}</Badge>],
            ['Wallet', connector?.name ?? '—'],
            [
              'Roles (from backend)',
              s.rolesLoading ? 'Checking…' : s.verifiedRoles.length ? s.verifiedRoles.map((r) => ROLE_LABEL[r]).join(', ') : isDemo ? 'None (demo mode has no backend)' : 'No role registered for this address',
            ],
          ]}
        />
      )}
      {explorer && (
        <a className="ibtn" href={explorer} target="_blank" rel="noopener noreferrer">
          View on explorer <IconExternal width={14} height={14} />
        </a>
      )}
      <Notice tone="info">Milk Chain never asks for a seed phrase or private key, and never sends a transaction without your confirmation in the wallet.</Notice>
      <button
        className="ibtn ibtn--danger"
        onClick={() => {
          disconnect()
          onClose()
        }}
      >
        Disconnect
      </button>
    </Drawer>
  )
}

export function RoleSwitcher() {
  const s = useSession()
  const options: Role[] = s.viewRoleSource === 'backend' ? s.verifiedRoles : PREVIEW_ROLES
  if (s.viewRoleSource === 'none' || options.length < 2) return null
  return (
    <label className="role-switch">
      <span className="role-switch__label">{s.viewRoleSource === 'preview' ? 'Preview as' : 'Acting as'}</span>
      <select className="select" value={s.viewRole ?? ''} onChange={(e) => s.setPreviewRole(e.target.value as Role)}>
        {options.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABEL[r]}
          </option>
        ))}
      </select>
      {s.viewRoleSource === 'preview' && <span className="role-switch__note">Changes the view only. Grants no permissions.</span>}
    </label>
  )
}

export function ConnectPrompt({ reason }: { reason: string }) {
  const { openConnectModal } = useConnectModal()
  return (
    <div className="notice notice--info" role="note">
      <IconWallet width={16} height={16} />
      <div className="row" style={{ justifyContent: 'space-between', flex: 1 }}>
        <span>{reason}</span>
        {openConnectModal && (
          <button className="ibtn ibtn--primary" onClick={openConnectModal}>
            Connect wallet
          </button>
        )}
      </div>
    </div>
  )
}
