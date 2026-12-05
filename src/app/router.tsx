import { createBrowserRouter, Navigate } from 'react-router'
import { NotFound, RouteError } from './RouteError'

/** Lazy route helper: each screen is its own chunk. */
const page = (load: () => Promise<{ default: React.ComponentType }>) => async () => ({ Component: (await load()).default })

export const router = createBrowserRouter([
  { path: '/', lazy: page(() => import('../App')), errorElement: <RouteError /> },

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

  { path: '*', element: <NotFound /> },
])
