import { FileHelper, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'

// User-facing settings. main.ts reads these (plus the generated secrets in
// store.json) and passes them to the container entrypoint as environment.
//
// The dashboard password lives here (not in store.json) because it is the one
// secret the user is meant to see and change — it is surfaced on the Properties
// page and seeded with a random value on first init when left blank.
export const configJson = FileHelper.json(
  {
    base: sdk.volumes.main,
    subpath: '/config.json',
  },
  z.looseObject({
    // Defaults to the official Mempool. (Mempool BIP-110 / RDTS was removed in
    // 0.5.0; its migration moves an install still on it to the official one.)
    mempool: z.enum(['mempool', 'mempool-pruned']).catch('mempool'),
    // Defaults to Fulcrum (see actions/config.ts).
    indexer: z.enum(['electrs', 'fulcrum']).catch('fulcrum'),
    // start-sdk 5 text fields reject '', so blank is null. init normalizes an
    // '' stored by an older version (seedFiles.ts).
    mempoolExplorerUrl: z.string().nullable().catch(null),
    dashboardPassword: z.string().catch(''),
    bolt12: z.boolean().catch(true),
    anonymize: z.boolean().catch(false),
    logLevel: z.enum(['ERROR', 'WARN', 'INFO', 'DEBUG', 'TRACE']).catch('INFO'),
  }),
)
