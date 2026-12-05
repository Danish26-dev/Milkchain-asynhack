import type { ComponentType, SVGProps } from 'react'
import {
  IconActivity,
  IconBox,
  IconGavel,
  IconGrid,
  IconIdentity,
  IconInvestigate,
  IconLayers,
  IconMap,
  IconShield,
  IconTrace,
  IconTruck,
  IconUsers,
} from '../../components/Icons'
import type { Role } from '../../services/api/schemas'

type Icon = ComponentType<SVGProps<SVGSVGElement>>
export type NavItem = { to: string; label: string; Icon: Icon; roles?: Role[] }
export type NavGroup = { label: string; items: NavItem[] }

const AUTH: Role[] = ['food_safety_officer', 'administrator']
const PRODUCTION: Role[] = ['farmer', 'collection_centre', 'processor', ...AUTH]
const DISTRIBUTION: Role[] = ['processor', 'distributor', 'retailer', ...AUTH]

/** Navigation shown per role. The backend and contracts still decide what each role may do. */
export const NAV: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { to: '/app/overview', label: 'Intelligence', Icon: IconShield, roles: AUTH },
      { to: '/app/dashboard', label: 'Dashboard', Icon: IconGrid },
    ],
  },
  {
    label: 'Supply network',
    items: [
      { to: '/app/network', label: 'Network Map', Icon: IconMap },
      { to: '/app/participants', label: 'Participants', Icon: IconUsers },
    ],
  },
  {
    label: 'Production',
    items: [
      { to: '/app/batches', label: 'Milk Batches', Icon: IconLayers, roles: PRODUCTION },
      { to: '/app/lots', label: 'Production Lots', Icon: IconBox, roles: ['processor', ...AUTH] },
      { to: '/app/packages', label: 'Package Identity', Icon: IconIdentity, roles: ['processor', 'distributor', 'retailer', ...AUTH] },
    ],
  },
  {
    label: 'Distribution',
    items: [
      { to: '/app/shipments', label: 'Shipments', Icon: IconTruck, roles: DISTRIBUTION },
      { to: '/app/inventory', label: 'Inventory', Icon: IconBox, roles: DISTRIBUTION },
      { to: '/app/retailers', label: 'Retailers', Icon: IconUsers, roles: ['distributor', 'retailer', ...AUTH] },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { to: '/app/investigations', label: 'Investigations', Icon: IconInvestigate, roles: AUTH },
      { to: '/app/agent-network', label: 'Agent Network', Icon: IconTrace, roles: AUTH },
    ],
  },
  {
    label: 'Web3',
    items: [
      { to: '/app/agents', label: 'Agent Directory', Icon: IconIdentity },
      { to: '/app/governance', label: 'Governance', Icon: IconGavel },
      { to: '/app/activity', label: 'On-chain Activity', Icon: IconActivity },
    ],
  },
]

export function navFor(role: Role | null): NavGroup[] {
  return NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.roles || (role && i.roles.includes(role))) })).filter((g) => g.items.length)
}

export const PREVIEW_ROLES: Role[] = ['farmer', 'collection_centre', 'processor', 'distributor', 'retailer', 'food_safety_officer', 'administrator']
