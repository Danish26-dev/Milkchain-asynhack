import { createApp } from './app.ts'
import { loadConfig } from './config.ts'

const config = loadConfig()
const { app, state } = await createApp(config)

app.listen(config.PORT, () => {
  const w = state.world
  console.log(`Milk Chain API on http://localhost:${config.PORT}/api  (${config.NODE_ENV})`)
  console.log(`Simulation seeded: ${w.participants.size} participants, ${w.packages.size} packages, ${w.scans.length} scans, ${w.complaints.length} complaints, ${state.cases.size} case(s)`)
  console.log(`On-chain records loaded: ${state.chain.entries.length} (docs/deployments.json)`)
})
