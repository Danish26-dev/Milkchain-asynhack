import { parseAbi } from 'viem'

/**
 * ENSv2 contracts on Sepolia, copied from https://docs.ens.eth.limo/learn/deployments/
 * (checked 5 Dec 2026). ABIs are written from the function signatures in the ENSv2 docs
 * (ETH Registrar, Permissioned Registry, Permissioned Resolver, Verifiable Factory).
 */
export const ENS = {
  ethRegistrar: '0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3',
  ethRegistry: '0xd4ebcbbdf463c9c45784603db0ddd499bc44a8b4',
  universalResolverV2: '0x24e1d8e068620b647ca097f961a61055f4f42d72',
  verifiableFactory: '0xda70306c98e97ece36f997a21368e53298572991',
  permissionedResolverImpl: '0x115eb53f0c60696633855f90b138178fb40b2b2c',
  userRegistryImpl: '0x9bd8a88719068d09ecee662f36c0e3856708366a',
  /** Sepolia MockUSDC: the registrar accepts it, and `mint` is publicly callable on testnet. */
  mockUsdc: '0x240b0316df57887dbbe58b586508b19e633a14aa',
} as const

/** Grant every role and its admin counterpart (4-bit stride bitmap used throughout the ENSv2 docs). */
export const ALL_ROLES = 0x1111111111111111111111111111111111111111111111111111111111111111n

export const ethRegistrarAbi = parseAbi([
  'function isAvailable(string label) view returns (bool)',
  'function getRegisterPrice(string label, uint64 duration, address paymentToken) view returns (uint256 base, uint256 premium)',
  'function makeCommitment(string label, address owner, bytes32 secret, address subregistry, address resolver, uint64 duration, bytes32 referrer) pure returns (bytes32)',
  'function commit(bytes32 commitment)',
  'function register(string label, address owner, bytes32 secret, address subregistry, address resolver, uint64 duration, address paymentToken, bytes32 referrer) returns (uint256 tokenId)',
  'function MIN_COMMITMENT_AGE() view returns (uint64)',
  'function commitmentAt(bytes32 commitment) view returns (uint64)',
])

export const erc20Abi = parseAbi([
  'function mint(address to, uint256 amount)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function balanceOf(address) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
])

export const factoryAbi = parseAbi([
  'function deployProxy(address implementation, uint256 salt, bytes data) returns (address proxy)',
  'event ProxyDeployed(address indexed sender, address indexed proxyAddress, uint256 salt, address implementation)',
  'function verifyContract(address proxy) view returns (address implementation)',
])

export const resolverInitAbi = parseAbi(['function initialize((address account, uint256 roleBitmap)[] grants, bytes[] calls)'])
export const registryInitAbi = parseAbi(['function initialize((address account, uint256 roleBitmap)[] grants)'])

export const registryAbi = parseAbi([
  'function getState(uint256 anyId) view returns ((uint8 status, uint64 expiry, address latestOwner, uint256 tokenId, uint256 resource))',
  'function getStatus(uint256 anyId) view returns (uint8)',
  'function getSubregistry(string label) view returns (address)',
  'function getResolver(string label) view returns (address)',
  'function register(string label, address owner, address registry, address resolver, uint256 roleBitmap, uint64 expiry) returns (uint256)',
  'function setSubregistry(uint256 anyId, address registry)',
  'function setResolver(uint256 anyId, address resolver)',
  'function setParent(address parent, string label)',
  'function grantRoles(uint256 anyId, uint256 roleBitmap, address account) returns (bool)',
  'function hasRoles(uint256 anyId, uint256 roleBitmap, address account) view returns (bool)',
  'function ownerOf(uint256 tokenId) view returns (address)',
  'function findOwner(string label) view returns (address)',
])

export const resolverAbi = parseAbi([
  'function setText(bytes name, string key, string value)',
  'function setAddress(bytes name, uint256 coinType, bytes addressBytes)',
  'function setData(bytes name, string key, bytes value)',
  'function multicall(bytes[] calls) returns (bytes[] results)',
  'function grantRootRoles(uint256 roleBitmap, address account) returns (bool)',
  'function grantSetterRoles(bytes setter, address account) returns (bool)',
  'function hasRootRoles(uint256 roleBitmap, address account) view returns (bool)',
  'function hasRoles(uint256 resource, uint256 roleBitmap, address account) view returns (bool)',
])

/** Resolver roles (docs: Permissioned Resolver > EAC Integration). */
export const ROLE_SET_ADDRESS = 1n << 0n
export const ROLE_SET_TEXT = 1n << 4n
