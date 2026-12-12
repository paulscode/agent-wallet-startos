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
    // DRAFT for Paul's review before release.
    en_US:
      'Requires StartOS 0.4.3. ' +
      'Swaps use SATS Routing and Middle Way, with Boltz kept for swaps made ' +
      'with it. The Liquid option in Anonymize and the Braiins deposit feature ' +
      'are removed; finish or cancel any Braiins deposit before updating. ' +
      'Mempool BIP-110 is no longer offered: an install still using it is ' +
      'moved to the official Mempool, which needs to be installed.',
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
