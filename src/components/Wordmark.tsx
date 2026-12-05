import './Wordmark.css'

/**
 * Typographic wordmark. The repository has no selected logo asset yet,
 * so this deliberately uses type only rather than inventing a symbol.
 * Replace with the official asset once it is added to /public.
 */
export function Wordmark({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  return (
    <span className={`wordmark wordmark--${tone}`}>
      <span className="wordmark__milk">Milk</span>{' '}
      <span className="wordmark__chain">Chain</span>
    </span>
  )
}
