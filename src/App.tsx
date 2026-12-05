import { Nav } from './components/Nav'
import { Hero } from './sections/hero/Hero'
import { Problem } from './sections/Problem'
import { Solution } from './sections/Solution'

export default function App() {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Nav />
      <main id="main">
        <Hero />
        <Problem />
        <Solution />
      </main>
    </>
  )
}
