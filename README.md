# Milk Chain

**Consumer-Verified Dairy Authenticity & Investigation Network**

*Know Your Milk. Trace Every Link.*

Milk Chain lets consumers verify their dairy products and helps authorities identify where suspicious products enter the supply chain. This repository contains the product landing page.

## What the landing page covers

| Section | Contents |
| --- | --- |
| Hero | Interactive 3D milk pouch (React Three Fiber) with a decorative identity panel, verification ring, scan beam and supply-chain nodes. Static SVG fallback without WebGL. |
| Problem | Where trust breaks after production, and three problem areas. |
| Solution | Digital product identity, traceability, consumer verification, intelligent investigation. |
| How it works | Seven-stage journey with a scroll-linked progress rail. |
| Product demo | Interactive verification screen with expandable journey stages and a suspicious-product report form. |
| Counterfeit detection | Copied-QR scenario on a stylised Bengaluru map. |
| Master Investigation Agent | Signal-to-case diagram and a mock investigation report. |
| Network | Simulated participant network with layer highlighting. |
| Technology | ENS, Bloxchain and AI agent network pillars with their current status. |

## Live features vs simulated data

All data on the page is **synthetic**, and every demo surface is labelled. In particular:

- The product, package, batch, retailer, distributor and case IDs are invented.
- The QR graphics are decorative. They encode nothing and will not scan.
- The report form validates input in the browser and **sends nothing**. It is not a complaint to FSSAI or any authority.
- The maps are stylised and not to scale. The network is not a real deployment, and Milk Chain has no partnership or integration with KMF, Nandini or FSSAI.
- ENS, Bloxchain and the AI agent network are **not integrated** in this repository. They are shown as *Planned* / *In design*.

## Tech stack

- [Vite](https://vite.dev) + React 19 + TypeScript
- [Framer Motion](https://motion.dev) for page, scroll and interaction animation (respects `prefers-reduced-motion`)
- [Three.js](https://threejs.org) + [React Three Fiber](https://r3f.docs.pmnd.rs) for the hero scene, lazy-loaded in its own chunk
- Plain CSS with design tokens in `src/styles/tokens.css`

## Getting started

```bash
npm install
npm run dev        # http://localhost:5173
```

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Type-check and production build to `dist/` |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | ESLint |
| `npm run preview` | Serve the production build |

Append `?webgl=0` to the URL to preview the non-WebGL hero fallback.

## Project structure

```
src/
  components/   Shared UI: Nav, Button, SectionHeader, Wordmark, icons, map base
  data/         Synthetic demo data and site config
  lib/          Motion presets, WebGL detection, decorative QR generator
  sections/     One folder or file per landing-page section
  styles/       Design tokens and global styles
```

## Brand

| Colour | Hex |
| --- | --- |
| Cobalt Blue | `#1546D9` |
| Sun Yellow | `#F9B318` |
| Warm Beige | `#EDECE6` |
| Deep Navy | `#101C36` |
| White | `#FFFFFF` |

The header and footer use a typographic wordmark until the official logo asset is added to the repository.

## License

See [LICENSE](./LICENSE).
