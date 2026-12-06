import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from './api'
import type { MilkChainApi } from './api/types'

type Args<K extends keyof MilkChainApi> = MilkChainApi[K] extends (...a: infer A) => unknown ? A : never

/** Query keys are the method name plus its arguments, so caching follows the API surface. */
type QueryMethod = Exclude<keyof MilkChainApi, 'kind' | 'resetDemo' | 'submitComplaint' | 'recordScan' | 'submitScan'>

/** Cache key of useVerification, so a scan response can refresh the page with the backend's latest view. */
export const verificationKey = (packageId: string, token?: string | null) => ['verifyPackage', packageId, { token }] as const

function useApi<K extends QueryMethod>(method: K, args: Args<K>, opts: { enabled?: boolean; staleTime?: number } = {}) {
  return useQuery({
    queryKey: [method, ...args],
    queryFn: () => (api[method] as (...a: unknown[]) => Promise<Awaited<ReturnType<MilkChainApi[K]>>>)(...(args as unknown[])),
    placeholderData: keepPreviousData,
    ...opts,
  })
}

export const useVerification = (packageId: string | undefined, token?: string | null) =>
  useApi('verifyPackage', [packageId ?? '', { token }], { enabled: !!packageId, staleTime: 60_000 })
export const useComplaint = (id: string | undefined) => useApi('getComplaint', [id ?? ''], { enabled: !!id })
export const useComplaints = (q: Args<'listComplaints'>[0]) => useApi('listComplaints', [q])
export const useMe = (address: string | undefined) => useApi('getMe', [address ?? ''], { enabled: !!address })
export const useParticipants = (q: Args<'listParticipants'>[0] = {}) => useApi('listParticipants', [q], { staleTime: 60_000 })
export const useParticipant = (id: string | undefined) => useApi('getParticipant', [id ?? ''], { enabled: !!id })
export const useBatches = (q: Args<'listBatches'>[0] = {}) => useApi('listBatches', [q])
export const useQualityTests = (q: Args<'listQualityTests'>[0] = {}) => useApi('listQualityTests', [q])
export const useLots = (q: Args<'listLots'>[0] = {}) => useApi('listLots', [q])
export const useShipments = (q: Args<'listShipments'>[0] = {}) => useApi('listShipments', [q])
export const useOverview = () => useApi('getOverview', [])
export const useInvestigations = (q: Args<'listInvestigations'>[0] = {}) => useApi('listInvestigations', [q])
export const useInvestigation = (caseId: string | undefined) => useApi('getInvestigation', [caseId ?? ''], { enabled: !!caseId })
export const useAgents = () => useApi('listAgents', [], { staleTime: 5 * 60_000 })
export const useGovernance = () => useApi('getGovernance', [])
export const useLotCartons = (lotId: string | undefined, q: Args<'listLotCartons'>[1] = {}) => useApi('listLotCartons', [lotId ?? '', q], { enabled: !!lotId })
export const useLot = (id: string | undefined) => useApi('getLot', [id ?? ''], { enabled: !!id })
export const useActivity = (q: Args<'listActivity'>[0] = {}) => useApi('listActivity', [q])
