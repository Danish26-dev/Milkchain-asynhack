import './Wordmark.css'

/** Milk Chain logo mark plus the MILK CHAIN wordmark. */
export function Wordmark({ tone = 'dark', mark = true }: { tone?: 'dark' | 'light'; mark?: boolean }) {
  return (
    <span className={`wordmark wordmark--${tone}`}>
      {mark && <img className="wordmark__mark" src="/brand/milkchain-logo-128.png" alt="" width={102} height={128} decoding="async" />}
      <span className="wordmark__text">
        <span className="wordmark__milk">Milk</span> <span className="wordmark__chain">Chain</span>
      </span>
    </span>
  )
}
