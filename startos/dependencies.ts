import { T } from '@start9labs/start-sdk'
import { configJson } from './fileModels/config.json'
import { sdk } from './sdk'

// Requirements driven by the selected config: LND is always required (no
// alternative); exactly one indexer and exactly one Mempool flavor become
// required by the user's selection.
//
// The selected-or-not choices are optional entries whose `enabled` reads the
// config, so only the selected one is published as a requirement.
//
// Version ranges are placeholders to confirm against the versions installed on
// the target servers. Dependency health-check ids likewise must match the
// installed package's real ids; we require `running` only to stay robust until
// confirmed.

const config = (effects: T.Effects) =>
  configJson
    .read((c) => ({
      indexer: c.indexer,
      mempool: c.mempool,
    }))
    .const(effects)

const indexerDescription =
  'Electrum indexer used for on-chain address and fee lookups.'

const lnd = sdk.Dependency.required('lnd', {
  description: 'The Lightning node Agent Wallet connects to and controls.',
  metadata: {
    title: 'LND',
    icon: 'https://raw.githubusercontent.com/Start9Labs/lnd-startos/master/icon.svg',
  },
  kind: 'running',
  versionRange: '>=0.18:0',
  healthChecks: [],
})

const electrs = sdk.Dependency.optional('electrs', {
  description: indexerDescription,
  metadata: {
    title: 'Electrs',
    icon: 'https://raw.githubusercontent.com/Start9-Community/electrs-startos/master/icon.svg',
  },
  kind: 'running',
  versionRange: '>=0.10:0',
  healthChecks: [],
  enabled: async ({ effects }) =>
    (await config(effects))?.indexer === 'electrs',
})

// Fulcrum is the default: anything other than an explicit Electrs choice.
const fulcrum = sdk.Dependency.optional('fulcrum', {
  description: indexerDescription,
  metadata: {
    title: 'Fulcrum',
    icon: 'https://raw.githubusercontent.com/Start9Labs/fulcrum-startos/master/icon.png',
  },
  kind: 'running',
  versionRange: '>=1.9:0',
  healthChecks: [],
  enabled: async ({ effects }) =>
    (await config(effects))?.indexer !== 'electrs',
})

// Exactly one Mempool, the one selected. The official one is the default.
const mempoolSelected = async (effects: T.Effects) =>
  (await config(effects))?.mempool ?? 'mempool'

const mempool = sdk.Dependency.optional('mempool', {
  description: 'Local Mempool explorer queried for fees and chain data.',
  metadata: {
    title: 'Mempool',
    icon: 'https://raw.githubusercontent.com/Start9Labs/mempool-startos/master/icon.svg',
  },
  kind: 'running',
  versionRange: '>=3:0',
  healthChecks: [],
  enabled: async ({ effects }) =>
    (await mempoolSelected(effects)) === 'mempool',
})

const mempoolPruned = sdk.Dependency.optional('mempool-pruned', {
  description:
    'Mempool explorer for a pruned node, queried for fees and chain data. It must follow the same chain as LND.',
  metadata: {
    title: 'Mempool Pruned',
    icon: 'https://raw.githubusercontent.com/paulscode/mempool-pruned-startos/master/icon.png',
  },
  kind: 'running',
  versionRange: '>=3:0',
  healthChecks: [],
  enabled: async ({ effects }) =>
    (await mempoolSelected(effects)) === 'mempool-pruned',
})

export const dependencies = sdk.Dependencies.of()
  .addDependency(lnd)
  .addDependency(electrs)
  .addDependency(fulcrum)
  .addDependency(mempool)
  .addDependency(mempoolPruned)
