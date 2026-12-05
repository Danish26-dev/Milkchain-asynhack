import { createBrowserRouter, Navigate } from 'react-router'
import RootLayout from './RootLayout'
import { NotFound, RouteError } from './RouteError'

/** Lazy route helper: each screen is its own chunk. */
const page = (load: () => Promise<{ default: React.ComponentType }>) => async () => ({ Component: (await load()).default })

export const router = createBrowserRouter([
  {
    // root layout hosts the optional judge guide across every screen
    element: <RootLayout />,
    errorElement: <RouteError />,
    children: [
  { path: '/', lazy: page(() => import('../App')), errorElement: <RouteError /> },
  { path: '/demo/judge', lazy: page(() => import('../features/guide/JudgeDemoPage')), errorElement: <RouteError /> },

  {
    // consumer PWA: no wallet required anywhere below
    lazy: page(() => import('../features/consumer/ConsumerLayout')),
    errorElement: <RouteError />,
    children: [
      { path: '/consumer', element: <Navigate to="/consumer/home" replace /> },
      { path: '/consumer/home', lazy: page(() => import('../features/consumer/HomePage')) },
      { path: '/consumer/scan', lazy: page(() => import('../features/consumer/ScanPage')) },
      { path: '/verify/:packageId', lazy: page(() => import('../features/consumer/VerifyPage')) },
      { path: '/consumer/history', lazy: page(() => import('../features/consumer/HistoryPage')) },
      { path: '/consumer/complaints', lazy: page(() => import('../features/consumer/ComplaintsPage')) },
      { path: '/consumer/complaints/new/:packageId', lazy: page(() => import('../features/consumer/NewComplaintPage')) },
      { path: '/consumer/complaints/:complaintId', lazy: page(() => import('../features/consumer/ComplaintDetailPage')) },
      { path: '/consumer/profile', lazy: page(() => import('../features/consumer/ProfilePage')) },
    ],
  },

  {
    // supply-chain and authority dApp: wallet providers load here only
    path: '/app',
    lazy: page(() => import('../features/app/AppLayout')),
    errorElement: <RouteError />,
    children: [
      { index: true, element: null },
      { path: 'overview', lazy: page(() => import('../features/app/OverviewPage')) },
      { path: 'investigations', lazy: page(() => import('../features/app/InvestigationsPage')) },
      { path: 'investigations/:caseId', lazy: page(() => import('../features/app/InvestigationDetailPage')) },
      { path: 'agent-network', lazy: page(() => import('../features/app/AgentNetworkPage')) },
      { path: 'dashboard', lazy: page(() => import('../features/app/DashboardPage')) },
      { path: 'network', lazy: page(() => import('../features/app/NetworkPage')) },
      { path: 'participants', lazy: page(() => import('../features/app/ParticipantsPage')) },
      { path: 'batches', lazy: page(() => import('../features/app/BatchesPage')) },
      { path: 'batches/:batchId', lazy: page(() => import('../features/app/BatchDetailPage')) },
      { path: 'lots', lazy: page(() => import('../features/app/LotsPage')) },
      { path: 'packages', lazy: page(() => import('../features/app/PackagesPage')) },
      { path: 'shipments', lazy: page(() => import('../features/app/ShipmentsPage')) },
      { path: 'inventory', lazy: page(() => import('../features/app/InventoryPage')) },
      { path: 'retailers', lazy: page(() => import('../features/app/RetailersPage')) },
      { path: 'agents', lazy: page(() => import('../features/app/AgentDirectoryPage')) },
      { path: 'governance', lazy: page(() => import('../features/app/GovernancePage')) },
      { path: 'activity', lazy: page(() => import('../features/app/ActivityPage')) },
      { path: '*', element: <NotFound /> },
    ],
  },

  { path: '*', element: <NotFound /> },
    ],
  },
])
