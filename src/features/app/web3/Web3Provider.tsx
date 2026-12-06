import '@rainbow-me/rainbowkit/styles.css'
import { connectorsForWallets, lightTheme, RainbowKitProvider } from '@rainbow-me/rainbowkit'
import { coinbaseWallet, injectedWallet, metaMaskWallet, rainbowWallet, walletConnectWallet } from '@rainbow-me/rainbowkit/wallets'
import type { ReactNode } from 'react'
import { createConfig, WagmiProvider } from 'wagmi'
import { appChain, appTransport } from '../../../config/chain'
import { env } from '../../../config/env'

/**
 * Wallet stack for the supply-chain / authority dApp only.
 * Consumers never load this. WalletConnect-based wallets are offered only when a
 * project ID is configured, so we never show a connector that cannot work.
 */
const projectId = env.walletConnectProjectId

const connectors = connectorsForWallets(
  projectId
    ? [
        { groupName: 'Recommended', wallets: [metaMaskWallet, rainbowWallet, coinbaseWallet] },
        { groupName: 'Other', wallets: [walletConnectWallet, injectedWallet] },
      ]
    : [{ groupName: 'Browser wallets', wallets: [injectedWallet, coinbaseWallet] }],
  { appName: 'Milk Chain', projectId: projectId ?? 'walletconnect-not-configured' },
)

export const wagmiConfig = createConfig({
  chains: [appChain],
  connectors,
  // same fallback across public RPCs as the read client (config/chain.ts)
  transports: { [appChain.id]: appTransport() },
  ssr: false,
})

const theme = lightTheme({ accentColor: '#1546D9', accentColorForeground: '#FFFFFF', borderRadius: 'medium', fontStack: 'system' })

export function Web3Provider({ children }: { children: ReactNode }) {
  return (
    <WagmiProvider config={wagmiConfig}>
      <RainbowKitProvider theme={theme} initialChain={appChain} appInfo={{ appName: 'Milk Chain', disclaimer: Disclaimer }}>
        {children}
      </RainbowKitProvider>
    </WagmiProvider>
  )
}

function Disclaimer({ Text }: { Text: React.ComponentType<{ children: ReactNode }> }) {
  return <Text>Milk Chain never asks for your seed phrase or private key. Every transaction needs your confirmation in your wallet.</Text>
}
