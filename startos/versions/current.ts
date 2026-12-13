import { readFile, writeFile } from 'fs/promises'
import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'
import { sdk } from '../sdk'

// Read a JSON file on the main volume as a plain object (null when missing or
// unreadable). The migration edits the raw files: merging through the file
// models cannot delete a key.
const readRaw = async (subpath: string) =>
  readFile(sdk.volumes.main.subpath(subpath), 'utf8')
    .then((t) => JSON.parse(t) as Record<string, unknown>)
    .catch(() => null)

const writeRaw = (subpath: string, data: Record<string, unknown>) =>
  writeFile(sdk.volumes.main.subpath(subpath), JSON.stringify(data))

export const current = VersionInfo.of({
  version: '0.5.0:0',
  releaseNotes: {
    en_US:
      'Requires StartOS 0.4.3. Before updating, finish or cancel any Braiins ' +
      'deposit. ' +
      'Swaps now go to SATS Routing, then Middle Way; Boltz stays only for swaps ' +
      'made with it. Each swap shows its service, limits come from the services ' +
      '(up to 10,000,000 sats), and you never pay a service more than the fee you ' +
      'were shown. ' +
      'Removed: Braiins deposits (a banner offers a refund for any old deposit ' +
      'still in a swap lockup), the Liquid option in Anonymize (it never actually ' +
      'routed through Liquid, so no funds are affected), and Mempool BIP-110 (an ' +
      'install still using it moves to the official Mempool, which needs to be ' +
      'installed; until it is, chain data comes from your indexer only and ' +
      'explorer links use mempool.space). ' +
      'Anonymize amount sizes are 100,000 to 2,000,000 sats, and a failed ' +
      'Anonymize startup check no longer stops the wallet.',
  },
  migrations: {
    // Drop the settings of the removed features, and move an install still on
    // the removed Mempool BIP-110 / RDTS to the official Mempool. Idempotent.
    up: async ({ effects }) => {
      const cfg = await readRaw('/config.json')
      if (cfg) {
        let changed = false
        for (const key of ['liquid', 'braiinsDeposit']) {
          if (key in cfg) {
            delete cfg[key]
            changed = true
          }
        }
        if (cfg.mempool === 'mempool-rdts') {
          cfg.mempool = 'mempool'
          changed = true
        }
        if (changed) await writeRaw('/config.json', cfg)
      }
      const store = await readRaw('/store.json')
      const anon = store?.anonymize as Record<string, unknown> | undefined
      if (store && anon && 'liquidSeedFernet' in anon) {
        delete anon.liquidSeedFernet
        await writeRaw('/store.json', store)
      }
    },
    down: IMPOSSIBLE,
  },
})
