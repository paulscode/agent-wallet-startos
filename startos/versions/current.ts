import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '0.4.19:0',
  releaseNotes: {
    en_US:
      'Requires StartOS 0.4.3. ' +
      'Boltz swap terms are now checked in full before the wallet funds or ' +
      'pays a swap. ' +
      'Boltz claims are no longer reported as failed after they broadcast, ' +
      'and the fallback claim and refund for when Boltz will not co-sign now ' +
      'build valid transactions, including in Anonymize. Bitcoin claims and ' +
      'refunds are also broadcast through your own LND. ' +
      'Security updates: Python, Node and Rust dependencies with published ' +
      'advisories, Node 24, and current Python and Debian images. ' +
      'Updates the Lightning library behind the BOLT 12 gateway with fixes ' +
      'for crashes and denial-of-service bugs in onion messages. ' +
      'The gateway gets its list of peer addresses again, which it needs to ' +
      'reply to a BOLT 12 payer it is not connected to, and no longer fills ' +
      'the log with hundreds of lines a second. ' +
      'Reaches LND, the indexer and Mempool at their StartOS 0.4.3 bridge ' +
      'addresses. ' +
      'Stop, updates and restarts can no longer be held up by a status ' +
      'check that never finishes. ' +
      'Uses version 5 of the packaging SDK.',
  },
  migrations: {
    // Nothing on disk changes shape. A blank Mempool URL stored as '' becomes
    // null in init (seedFiles.ts), which runs on every update.
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
