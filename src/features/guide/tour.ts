import type { GuideCommand, GuideEvent } from './events'

/** MOO's interaction states. */
export type MooMood = 'idle' | 'entering' | 'greeting' | 'listening' | 'explaining' | 'thinking' | 'celebrating' | 'concerned' | 'leaving'

export type TourCtx = { packageId: string }

export type TourStep = {
  /** Route to open when the step starts. Omit to stay where the judge is. */
  route?: (c: TourCtx) => string
  /** `data-moo-target` value to spotlight. */
  target?: string
  mood: MooMood
  title: string
  say: string
  /** Short emphasis shown under the message. */
  callout?: string
  /** Optional interaction the judge is invited to perform. Continue still works without it. */
  await?: { event: GuideEvent; hint: string; ack: string; tone?: 'warn'; match?: (d: Record<string, unknown> | undefined) => boolean }
  /** Element to bring into view once the interaction succeeds (e.g. a result that appears below). */
  revealOnAck?: string
  /** Optional helper button in the panel. */
  action?: { label: string; command: GuideCommand }
  /** Used when the target is not on screen, so the walkthrough never breaks. */
  fallback?: string
}

export type TourStage = { id: string; title: string; steps: TourStep[] }

export const STAGES: TourStage[] = [
  {
    id: 'journey',
    title: 'Dairy Journey',
    steps: [
      {
        route: (c) => `/app/network?trace=${c.packageId}`,
        target: 'supply-chain-map',
        mood: 'explaining',
        title: 'Let’s begin at the source',
        say: 'Let’s begin at the source! Milk passes through multiple hands before reaching your home. Milk Chain connects these participants so we can understand its entire journey.',
        callout: 'Watch the yellow marker: one milk batch travelling from farm to retailer across the simulated Bengaluru network.',
        fallback: 'The network map shows farmers, collection centres, the processor, distributors and retailers, and the route one batch took between them.',
      },
      {
        target: 'network-legend',
        mood: 'explaining',
        title: 'Every participant matters',
        say: 'Farmers, collection centres, the processor, distributors and retailers each hand the product on. Every participant matters.',
        callout: 'A weakness anywhere in the distribution network can affect consumer trust.',
      },
      {
        target: 'processor-node',
        mood: 'listening',
        title: 'Find the processor',
        say: 'Your turn. Select the processor in the list or on the map. It is the blue node where milk batches become packaged products.',
        await: { event: 'processor-selected', hint: 'Select “Registered Demo Processor”.', ack: 'Perfect! We have identified the processor responsible for this production journey. Close the details panel when you’re ready.' },
        fallback: 'The processor turns tested milk batches into production lots and gives every package its identity.',
      },
    ],
  },
  {
    id: 'identity',
    title: 'Product Identity',
    steps: [
      {
        route: () => '/app/batches/MC-BLR-2026-001',
        target: 'batch-summary',
        mood: 'explaining',
        title: 'Every package has an identity',
        say: 'Before products enter distribution, Milk Chain connects their identities to the original production batch.',
        fallback: 'Production batch MC-BLR-2026-001 combines three tested milk batches into 12,000 packages.',
      },
      {
        target: 'lab-evidence',
        mood: 'explaining',
        title: 'Evidence before identity',
        say: 'Here is the recorded laboratory evidence for the milk that went into this batch, and the processor’s production authorisation.',
        callout: 'Lab results are recorded evidence. They are kept separate from the package identity itself.',
      },
      {
        target: 'carton-assembly',
        mood: 'explaining',
        title: 'Packages join cartons',
        say: 'Each consumer package gets its own identity, while distributors can manage thousands of packages through grouped carton identities.',
        callout: 'Watch the serialised packages join their carton.',
      },
      {
        target: 'package-list',
        mood: 'listening',
        title: 'Pick a package',
        say: 'Select any package identity in this carton.',
        await: { event: 'package-selected', hint: 'Select one of the MC-PKG identities.', ack: 'Great! Now we know exactly which production batch this package belongs to. We’ll follow it from here.' },
      },
    ],
  },
  {
    id: 'verify',
    title: 'Consumer Verification',
    steps: [
      {
        route: (c) => `/verify/${c.packageId}`,
        target: 'verification-status',
        mood: 'explaining',
        title: 'Let’s verify your milk',
        say: 'Imagine you’ve purchased a milk packet. You shouldn’t have to blindly trust what’s printed on it. Let’s verify its recorded journey.',
        fallback: 'Scanning the package QR opens this verification page.',
      },
      {
        target: 'package-identity',
        mood: 'explaining',
        title: 'No wallet needed',
        say: 'One scan gives consumers access to the product’s recorded history, without requiring a crypto wallet.',
        callout: 'Package, processor, batch and recorded retailer, straight from the package identity.',
      },
      {
        target: 'test-evidence',
        mood: 'thinking',
        title: 'Identity is not a lab test',
        say: 'Careful here: a verified identity proves where this package came from. It does not prove what is inside. Testing evidence is shown separately, exactly as the lab recorded it.',
        fallback: 'Lab results for the input milk batches are listed separately from the identity check.',
      },
      {
        target: 'journey-timeline',
        mood: 'listening',
        title: 'Open the journey',
        say: 'Now expand any step of the recorded journey to see who recorded it and what evidence is attached.',
        await: { event: 'journey-stage-expanded', hint: 'Tap one of the journey steps.', ack: 'That is a recorded custody step: participant, place, time, agent and evidence, each labelled with where the record lives.' },
      },
    ],
  },
  {
    id: 'counterfeit',
    title: 'Counterfeit Detection',
    steps: [
      {
        target: 'counterfeit-lab',
        mood: 'concerned',
        title: 'Something is wrong!',
        say: 'Uh-oh! What happens when someone copies the identity of a genuine milk packet and puts it on a counterfeit product?',
        action: { label: 'Simulate counterfeit infiltration', command: 'run-counterfeit-simulation' },
        await: { event: 'counterfeit-simulated', tone: 'warn', hint: 'Press “Simulate counterfeit infiltration”.', ack: 'Look! The same package identity has appeared in geographically inconsistent locations. Milk Chain has detected a suspicious pattern.' },
        revealOnAck: 'counterfeit-result',
        fallback: 'The simulation copies a genuine identity and scans it from another part of Bengaluru.',
      },
      {
        target: 'counterfeit-result',
        mood: 'thinking',
        title: 'Repeat visit or second package?',
        say: 'Notice the second scan from the same phone was treated as a repeat visit, not a duplicate. Only a different device, far away within minutes, raised the flag.',
        callout: 'A repeated scan alone does not prove counterfeiting. It becomes a lead for investigators.',
      },
    ],
  },
  {
    id: 'feedback',
    title: 'Consumer Feedback',
    steps: [
      {
        route: (c) => `/consumer/complaints/new/${c.packageId}`,
        target: 'complaint-prefill',
        mood: 'explaining',
        title: 'Consumers can speak up',
        say: 'But detection is only one part of the solution. Consumers should also have a voice.',
        callout: 'Package ID, batch, product and processor are filled in automatically from the package identity.',
      },
      {
        target: 'complaint-form',
        mood: 'listening',
        title: 'File a report',
        say: 'Let me fill in a sample report as a shopper would. Review it, then press Submit report.',
        action: { label: 'Fill a sample report', command: 'fill-complaint' },
        await: { event: 'complaint-submitted', hint: 'Press “Submit report” at the bottom of the form.', ack: 'Complaint recorded. Now this report becomes another piece of evidence for our investigation system.' },
      },
      {
        target: 'complaint-recorded',
        mood: 'celebrating',
        title: 'Complaint recorded',
        say: 'Now this report becomes another piece of evidence for our investigation system.',
        callout: 'It goes to Milk Chain’s investigation queue. It is not a complaint to FSSAI.',
      },
    ],
  },
  {
    id: 'investigation',
    title: 'AI Investigation',
    steps: [
      {
        route: () => '/app/investigations/MC-INV-001',
        target: 'investigation-correlation',
        mood: 'thinking',
        title: 'Meet our investigator',
        say: 'Now comes the interesting part! Our Master Investigation Agent connects the dots.',
        action: { label: 'Replay correlation', command: 'replay-correlation' },
        callout: 'Duplicate QR events, consumer complaints, distribution movements, retailer locations and related batches, all in one case.',
      },
      {
        target: 'investigation-report',
        mood: 'explaining',
        title: 'Case MC-INV-001',
        say: 'Instead of investigating disconnected complaints one by one, Milk Chain helps authorities identify suspicious patterns and prioritise where they should look.',
      },
      {
        target: 'investigation-map',
        mood: 'explaining',
        title: 'The cluster and the distributor',
        say: 'Here is the geographical cluster: copied identities scanned at outlets supplied by DIST-014, far from where those packages were actually delivered.',
      },
      {
        target: 'investigation-recommendations',
        mood: 'thinking',
        title: 'Leads, not verdicts',
        say: 'The agent recommends where to inspect. It never declares anyone guilty or orders enforcement. A human officer decides.',
      },
    ],
  },
  {
    id: 'governance',
    title: 'Identity & Governance',
    steps: [
      {
        route: () => '/app/agents',
        target: 'agent-investigator',
        mood: 'explaining',
        title: 'Trusted agents',
        say: 'Finally, let’s see how Milk Chain keeps its AI agents accountable. ENS gives our specialised agents discoverable identities, so other systems can identify and connect with them.',
        callout: 'The resolution badge is read live from Sepolia. It only says “resolved” when the name really resolves on-chain.',
      },
      {
        route: () => '/app/governance',
        target: 'governance-proposal',
        mood: 'explaining',
        title: 'Controlled actions',
        say: 'Our agents can investigate and recommend actions, but sensitive operations remain protected by explicit permissions and authorised review.',
        callout: 'Approval is signed in the food-safety officer’s own wallet. This page only shows the result and its transaction evidence; it never approves on anyone’s behalf.',
      },
      {
        target: 'governance-results',
        mood: 'thinking',
        title: 'Allowed and rejected',
        say: 'Here an authorised processor operation succeeds and an unauthorised distributor call is rejected by policy. In this demo they are labelled demo records, not on-chain transactions.',
        callout: 'In the live app, these rows are the real Bloxchain account on Sepolia: two allowed operations and two refusals, each re-checked from its transaction.',
      },
    ],
  },
]

export const TOTAL_STAGES = STAGES.length

export const WELCOME =
  'Hey there! Welcome to Milk Chain! I’m Moo, your guide. I’ll show you how we help consumers verify their dairy products and help food-safety teams uncover suspicious activity across the supply chain.'

/** Route-aware suggestions for the launcher. */
export function suggestionFor(path: string): { text: string; stage: number; step?: number } | null {
  if (path.startsWith('/verify/')) return { text: 'Want to know how this package’s identity is verified?', stage: 2 }
  if (path.startsWith('/app/investigations')) return { text: 'Shall I show you how these complaints connect to a suspicious distributor?', stage: 5 }
  if (path.startsWith('/app/agents')) return { text: 'Let’s inspect how our agents identify themselves.', stage: 6 }
  if (path.startsWith('/app/governance')) return { text: 'Want to see how sensitive actions stay under human control?', stage: 6, step: 1 }
  if (path.startsWith('/app/network')) return { text: 'Shall I trace a milk batch across the network?', stage: 0 }
  if (path.startsWith('/app/batches') || path.startsWith('/app/lots') || path.startsWith('/app/packages')) return { text: 'Want to see how packages get their identities?', stage: 1 }
  if (path.startsWith('/consumer/complaints/new')) return { text: 'Shall I show you how a consumer report becomes evidence?', stage: 4 }
  if (path.startsWith('/consumer/scan')) return { text: 'Want to verify a demo package with me?', stage: 2 }
  return null
}
