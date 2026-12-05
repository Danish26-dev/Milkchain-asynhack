/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

interface ImportMetaEnv {
  /** `demo` uses labelled in-browser fixtures. `live` uses Omkar's backend and deployed contracts only. */
  readonly VITE_APP_MODE?: 'demo' | 'live'
  /** Base URL of Omkar's Milk Chain backend, e.g. https://api.example.com/v1 */
  readonly VITE_API_BASE_URL?: string
  readonly VITE_CHAIN_ID?: string
  readonly VITE_RPC_URL?: string
  readonly VITE_WALLETCONNECT_PROJECT_ID?: string
  readonly VITE_ENS_PARENT_NAME?: string
  readonly VITE_BATCH_REGISTRY_ADDRESS?: string
  readonly VITE_GOVERNED_ACCOUNT_ADDRESS?: string
  readonly VITE_MAP_TILE_URL?: string
  readonly VITE_MAP_TILE_ATTRIBUTION?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare const __APP_VERSION__: string
