import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { Wordmark } from '../components/Wordmark'
import '../components/ui/ui.css'

export function RouteError() {
  const err = useRouteError()
  const notFound = isRouteErrorResponse(err) && err.status === 404
  // a failed lazy chunk usually means the app was updated or the device went offline
  const chunk = err instanceof Error && /dynamically imported module|Loading chunk|Importing a module script failed/i.test(err.message)
  return <ErrorScreen title={notFound ? 'Page not found' : chunk ? 'This screen could not load' : 'Something went wrong'} body={notFound ? 'The address you opened does not exist.' : chunk ? (navigator.onLine ? 'A newer version may be available. Reload to continue.' : 'You are offline and this screen is not saved on your device yet.') : 'An unexpected error stopped this screen from loading.'} reload={!notFound} />
}

export function NotFound() {
  return <ErrorScreen title="Page not found" body="The address you opened does not exist." />
}

function ErrorScreen({ title, body, reload }: { title: string; body: string; reload?: boolean }) {
  return (
    <main className="state" style={{ minHeight: '100dvh', alignContent: 'center' }}>
      <Wordmark />
      <h1 className="state__title" style={{ fontSize: 'var(--fs-xl)', marginTop: 'var(--sp-5)' }}>
        {title}
      </h1>
      <p className="state__body">{body}</p>
      <div className="row" style={{ justifyContent: 'center' }}>
        {reload && (
          <button className="ibtn ibtn--primary" onClick={() => location.reload()}>
            Reload
          </button>
        )}
        <Link className="ibtn" to="/consumer/home">
          Consumer app
        </Link>
        <Link className="ibtn" to="/">
          Home page
        </Link>
      </div>
    </main>
  )
}
