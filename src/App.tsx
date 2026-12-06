import { Nav } from './components/Nav'
import { Agent } from './sections/agent/Agent'
import { CloneDetection } from './sections/clone/CloneDetection'
import { FinalCta, Footer } from './sections/Closing'
import { ProductDemo } from './sections/demo/ProductDemo'
import { Hero } from './sections/hero/Hero'
import { Journey } from './sections/Journey'
import { Network } from './sections/network/Network'
import { Problem } from './sections/Problem'
import { Solution } from './sections/Solution'
import { TrustInfrastructure } from './sections/trust/TrustInfrastructure'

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
        <TrustInfrastructure />
        <Network />
        <FinalCta />
      </main>
      <Footer />
    </>
  )
}
