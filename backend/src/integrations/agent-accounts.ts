import type { Address } from 'viem'

/**
 * PUBLIC on-chain identifiers of the Milk Chain deployment on Ethereum Sepolia. These are addresses,
 * not keys: the backend server never holds a private key. Every value can be checked against
 * docs/deployments.json and on https://sepolia.etherscan.io.
 */
export const SEPOLIA = 11155111

export const AGENT_ACCOUNTS: Record<string, Address> = {
  'processor.milkchain.eth': '0x7310E541c512EBCd6349d5eC4eA7DED7A34fA726',
  'distributor.milkchain.eth': '0xa2d756577165EaBCD03e17162177e95ABe0dc696',
  'retailer.milkchain.eth': '0x34684de67245333c6b72F0828e172Ff7782cCF80',
  'investigator.milkchain.eth': '0x12c64432613987dA1f095df19aF80865E893d4D9',
}

export const CONTRACTS = {
  governedAccount: '0x281F96AF02a2dA86B2505D53441694bf3DEDe306',
  registry: '0x9bfba648cda3f51d48070b81e34b8976a7d7ef31',
  erc8004IdentityRegistry: '0x8004A818BFB912233c491871b3d84c89A494BD9e',
  ensUniversalResolver: '0x24e1d8e068620b647ca097f961a61055f4f42d72',
} as const satisfies Record<string, Address>

export const PRINCIPALS = {
  officer: '0xF6685311B02a995eBC561be3B38c2E3e9B8C1Ef9',
  broadcaster: '0x2e150F32ba7bDb534F2033f0554cd5fA9780f1cf',
  recovery: '0xaACb6956b25e3d9387aB60e6293C929E47E5C2E0',
} as const satisfies Record<string, Address>

/** ERC-8004 agent id of the Master Investigation Agent (Sepolia Identity Registry). */
export const INVESTIGATOR_AGENT_ID = 11836
