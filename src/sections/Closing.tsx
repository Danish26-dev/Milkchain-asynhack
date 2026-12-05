import { motion } from 'framer-motion'
import { Button } from '../components/Button'
import { IconGithub } from '../components/Icons'
import { Wordmark } from '../components/Wordmark'
import { GITHUB_URL, NAV_LINKS } from '../data/site'
import { fadeUp, inView, stagger } from '../lib/motion'
import './Closing.css'

export function FinalCta() {
  return (
    <section className="section section--dark cta" aria-labelledby="cta-title">
      <motion.div className="container cta__inner" variants={stagger(0.1)} {...inView}>
        <motion.p className="cta__eyebrow mono" variants={fadeUp}>
          Know your milk. Trace every link.
        </motion.p>
        <motion.h2 id="cta-title" className="cta__title" variants={fadeUp}>
          Make Every Dairy Product Accountable.
        </motion.h2>
        <motion.p className="cta__body" variants={fadeUp}>
          Join us in building a more transparent and trustworthy dairy supply chain.
        </motion.p>
        <motion.div className="cta__actions" variants={fadeUp}>
          <Button href="#network" variant="sun" icon>
            Explore the Network
          </Button>
          <Button href="#demo" variant="secondary" className="on-dark">
            View Product Demo
          </Button>
        </motion.div>
      </motion.div>
    </section>
  )
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer__top">
          <div className="footer__brand">
            <Wordmark tone="light" />
            <p>Consumer-verified dairy authenticity and investigation network. From the dairy to your doorstep, Milk Chain makes every product's journey verifiable and suspicious distribution activity easier to investigate.</p>
          </div>
          <nav aria-label="Footer">
            <p className="footer__heading mono">Product</p>
            <ul>
              {NAV_LINKS.map((l) => (
                <li key={l.id}>
                  <a href={`#${l.id}`}>{l.label}</a>
                </li>
              ))}
              <li>
                <a href="#network">Network</a>
              </li>
              <li>
                <a href="/consumer/home">Consumer app</a>
              </li>
              <li>
                <a href="/app">Supply chain &amp; authority app</a>
              </li>
            </ul>
          </nav>
          <div>
            <p className="footer__heading mono">Project</p>
            <ul>
              <li>
                <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" className="footer__gh">
                  <IconGithub width={16} height={16} />
                  GitHub repository
                  <span className="visually-hidden"> (opens in a new tab)</span>
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="footer__bottom">
          <p>© {new Date().getFullYear()} Milk Chain. All rights reserved.</p>
          <p>All products, records, maps and cases on this page are simulated for demonstration. No affiliation with KMF, Nandini or FSSAI.</p>
        </div>
      </div>
    </footer>
  )
}
