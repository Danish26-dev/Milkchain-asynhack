import { Nav } from './components/Nav'
import { Hero } from './sections/hero/Hero'

export default function App() {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Nav />
      <main id="main">
        <Hero />
      </main>
    </>
  )
}
