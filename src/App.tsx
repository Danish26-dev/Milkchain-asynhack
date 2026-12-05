import { Nav } from './components/Nav'
import { Agent } from './sections/agent/Agent'
import { CloneDetection } from './sections/clone/CloneDetection'
import { ProductDemo } from './sections/demo/ProductDemo'
import { Hero } from './sections/hero/Hero'
import { Journey } from './sections/Journey'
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
        <Journey />
        <ProductDemo />
        <CloneDetection />
        <Agent />
      </main>
    </>
  )
}
