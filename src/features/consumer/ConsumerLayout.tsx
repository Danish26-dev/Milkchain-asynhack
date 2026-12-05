import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router'
import { IconCamera, IconHistory, IconHome, IconUser, IconWifiOff, IconAlert } from '../../components/Icons'
import { ModeBanner } from '../../components/ModeBanner'
import { Wordmark } from '../../components/Wordmark'
import '../../components/ui/ui.css'
import { useOnline } from '../../hooks/useOnline'
import { useDraftSync } from './draftSync'
import './consumer.css'

const TABS = [
  { to: '/consumer/home', label: 'Home', Icon: IconHome },
  { to: '/consumer/history', label: 'History', Icon: IconHistory },
  { to: '/consumer/scan', label: 'Scan', Icon: IconCamera, primary: true },
  { to: '/consumer/complaints', label: 'Reports', Icon: IconAlert },
  { to: '/consumer/profile', label: 'Profile', Icon: IconUser },
]

export default function ConsumerLayout() {
  const online = useOnline()
  useDraftSync()

  return (
    <div className="cx">
      <a className="skip-link" href="#cx-main">
        Skip to content
      </a>
      <ModeBanner compact />
      <header className="cx__top">
        <Link to="/consumer/home" className="cx__brand" aria-label="Milk Chain consumer home">
          <Wordmark />
        </Link>
        <span className={`cx__net ${online ? 'is-online' : 'is-offline'}`} role="status" aria-live="polite">
          {online ? <span className="cx__net-dot" aria-hidden="true" /> : <IconWifiOff width={14} height={14} />}
          {online ? 'Online' : 'Offline'}
        </span>
      </header>
      {!online && (
        <p className="cx__offline" role="status">
          You are offline. You can still scan, read saved results and write reports. Reports are sent when you reconnect.
        </p>
      )}

      <main id="cx-main" className="cx__main">
        <Outlet />
      </main>

      <nav className="cx__tabs" aria-label="Consumer app">
        {TABS.map(({ to, label, Icon, primary }) => (
          <NavLink key={to} to={to} className={({ isActive }) => `cx__tab ${primary ? 'cx__tab--primary' : ''} ${isActive ? 'is-active' : ''}`}>
            <span className="cx__tab-icon">
              <Icon width={primary ? 26 : 22} height={primary ? 26 : 22} />
            </span>
            <span className="cx__tab-label">{label}</span>
          </NavLink>
        ))}
      </nav>
      <ScrollRestoration />
    </div>
  )
}
