import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { useAccount } from 'wagmi'
import { appChain } from '../../config/chain'
import { isDemo } from '../../config/env'
import type { Role } from '../../services/api/schemas'
import { useMe } from '../../services/queries'

/**
 * Who is using the dApp.
 * - Live mode: roles come ONLY from the backend for the connected address. Nothing is read from storage.
 * - Demo mode: a "preview role" changes which screens are shown. It is held in memory, grants no
 *   permission, and every privileged action still requires a wallet, a backend role and on-chain policy.
 */
type Session = {
  address?: `0x${string}`
  connected: boolean
  wrongNetwork: boolean
  /** Roles the backend confirmed for this address. Empty in demo mode. */
  verifiedRoles: Role[]
  /** Participant the backend links to this address. In demo preview, a fixed synthetic participant per role. */
  participantId: string | null
  rolesLoading: boolean
  rolesError: unknown
  /** Role used to shape navigation and dashboards. */
  viewRole: Role | null
  viewRoleSource: 'backend' | 'preview' | 'none'
  setPreviewRole: (r: Role) => void
  canAct: (role: Role) => boolean
}

/** Demo preview only: which synthetic participant each role is shown as. */
const PREVIEW_PARTICIPANT: Partial<Record<Role, string>> = { farmer: 'FARM-001', collection_centre: 'CC-01', processor: 'PROC-01', distributor: 'DIST-014', retailer: 'RTL-0231' }

const Ctx = createContext<Session | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const { address, isConnected, chainId } = useAccount()
  const me = useMe(isConnected ? address : undefined)
  const [preview, setPreview] = useState<Role>('food_safety_officer')
  const [chosen, setChosen] = useState<Role | null>(null)

  const value = useMemo<Session>(() => {
    const verifiedRoles = me.data?.roles ?? []
    let viewRole: Role | null = null
    let viewRoleSource: Session['viewRoleSource'] = 'none'
    if (verifiedRoles.length) {
      viewRole = chosen && verifiedRoles.includes(chosen) ? chosen : verifiedRoles[0]
      viewRoleSource = 'backend'
    } else if (isDemo) {
      viewRole = preview
      viewRoleSource = 'preview'
    }
    const participantId = viewRoleSource === 'backend' ? (me.data?.participantId ?? null) : viewRole ? (PREVIEW_PARTICIPANT[viewRole] ?? null) : null
    return {
      participantId,
      address,
      connected: isConnected,
      wrongNetwork: isConnected && chainId !== appChain.id,
      verifiedRoles,
      rolesLoading: me.isFetching,
      rolesError: me.error,
      viewRole,
      viewRoleSource,
      setPreviewRole: (r) => (verifiedRoles.length ? setChosen(r) : setPreview(r)),
      canAct: (role) => isConnected && chainId === appChain.id && verifiedRoles.includes(role),
    }
  }, [address, isConnected, chainId, me.data, me.isFetching, me.error, preview, chosen])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSession() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useSession must be used inside SessionProvider')
  return s
}
