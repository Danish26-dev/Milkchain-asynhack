import { useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { IconBell, IconClose, IconMenu } from '../../components/Icons'
import { ModeBanner } from '../../components/ModeBanner'
import { Badge, Drawer, EmptyState } from '../../components/ui'
import '../../components/ui/ui.css'
import { Wordmark } from '../../components/Wordmark'
import { ROLE_LABEL, relativeTime } from '../../lib/format'
import { useGovernance, useInvestigations } from '../../services/queries'
import { navFor } from './nav'
import { SessionProvider, useSession } from './session'
import { NetworkStatus, RoleSwitcher, WalletButton, WrongNetworkBanner } from './web3/WalletUI'
import { Web3Provider } from './web3/Web3Provider'
import './app.css'

export default function AppLayout() {
  return (
    <Web3Provider>
      <SessionProvider>
        <Shell />
      </SessionProvider>
    </Web3Provider>
  )
}

function Shell() {
  const s = useSession()
  const [menu, setMenu] = useState(false)
  const loc = useLocation()
  const groups = navFor(s.viewRole)

  useEffect(() => setMenu(false), [loc.pathname])

  // send people to the screen that fits their role
  if (loc.pathname === '/app' || loc.pathname === '/app/') {
    const officer = s.viewRole === 'food_safety_officer' || s.viewRole === 'administrator'
    return <Navigate to={officer ? '/app/overview' : '/app/dashboard'} replace />
  }

  return (
    <div className={`app ${menu ? 'app--menu' : ''}`}>
      <a className="skip-link" href="#app-main">
        Skip to content
      </a>
      <aside className="app__side" aria-label="Application">
        <div className="app__brand">
          <Link to="/app" aria-label="Milk Chain app home">
            <Wordmark tone="light" />
          </Link>
          <button className="app__close ibtn ibtn--icon" onClick={() => setMenu(false)} aria-label="Close menu">
            <IconClose width={18} height={18} />
          </button>
        </div>
        <nav className="app__nav" aria-label="Primary">
          {groups.map((g) => (
            <div key={g.label} className="app__group">
              <p className="app__group-label">{g.label}</p>
              <ul>
                {g.items.map(({ to, label, Icon }) => (
                  <li key={to}>
                    <NavLink to={to} className={({ isActive }) => `app__link ${isActive ? 'is-active' : ''}`}>
                      <Icon width={18} height={18} />
                      {label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="app__side-foot">
          <Link to="/consumer/home">Consumer app</Link>
          <Link to="/">About Milk Chain</Link>
        </div>
      </aside>
      <div className="app__scrim" onClick={() => setMenu(false)} aria-hidden="true" />

      <div className="app__body">
        <ModeBanner />
        <header className="app__top">
          <button className="ibtn ibtn--icon app__menu" onClick={() => setMenu(true)} aria-label="Open menu" aria-expanded={menu}>
            <IconMenu width={18} height={18} />
          </button>
          <div className="app__who">
            {s.viewRole ? (
              <>
                <span className="app__role">{ROLE_LABEL[s.viewRole]}</span>
                <Badge tone={s.viewRoleSource === 'backend' ? 'green' : 'outline'} title={s.viewRoleSource === 'backend' ? 'Role confirmed by the Milk Chain backend for your address' : 'Preview only. Grants no permissions.'}>
                  {s.viewRoleSource === 'backend' ? 'Verified role' : 'Preview'}
                </Badge>
              </>
            ) : (
              <span className="app__role muted">{s.connected ? (s.rolesLoading ? 'Checking role…' : 'No registered role') : 'Not connected'}</span>
            )}
          </div>
          <div className="app__tools">
            <RoleSwitcher />
            <NetworkStatus />
            <Notifications />
            <WalletButton />
          </div>
        </header>
        <WrongNetworkBanner />
        <main id="app-main" className="app__main">
          <Outlet />
        </main>
      </div>
      <ScrollRestoration />
    </div>
  )
}

function Notifications() {
  const [open, setOpen] = useState(false)
  const inv = useInvestigations({ status: 'open', pageSize: 50 })
  const rev = useInvestigations({ status: 'under_review', pageSize: 50 })
  const gov = useGovernance()
  const items = [
    ...[...(inv.data?.items ?? []), ...(rev.data?.items ?? [])].filter((i) => i.risk === 'high').map((i) => ({ id: i.caseId, at: i.openedAt, title: `${i.caseId}: high-risk investigation`, body: i.title, to: `/app/investigations/${i.caseId}` })),
    ...(gov.data?.proposals ?? []).filter((p) => p.status === 'pending').map((p) => ({ id: p.id, at: p.proposedAt, title: `${p.id} awaits human approval`, body: p.action, to: '/app/governance' })),
  ].sort((a, b) => b.at.localeCompare(a.at))

  return (
    <>
      <button className="ibtn ibtn--icon app__bell" onClick={() => setOpen(true)} aria-label={`Notifications, ${items.length} items`}>
        <IconBell width={18} height={18} />
        {items.length > 0 && <span className="app__bell-count">{items.length}</span>}
      </button>
      <Drawer open={open} onClose={() => setOpen(false)} title="Notifications">
        {items.length ? (
          <ul className="notif">
            {items.map((n) => (
              <li key={n.id}>
                <Link to={n.to} onClick={() => setOpen(false)} className="notif__item">
                  <span className="notif__title">{n.title}</span>
                  <span className="small muted">{n.body}</span>
                  <span className="small muted">{relativeTime(n.at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="All clear" body="No high-risk cases or pending approvals." />
        )}
      </Drawer>
    </>
  )
}
