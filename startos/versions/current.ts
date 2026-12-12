import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '0.4.21:0',
  releaseNotes: {
    en_US:
      'Requires StartOS 0.4.3. ' +
      'Fixes new installs of 0.4.20, which stopped at the database setup on ' +
      'their first start. Installs that updated to 0.4.20 were not affected. ' +
      'Also carries everything in 0.4.20: a swap Boltz has already locked up ' +
      'can be finished without Boltz, your preimage only goes out for a lockup ' +
      'that is on chain in full, Anonymize can refund on-chain swaps and sends ' +
      'claims through its own connection, and claims and refunds pay a current ' +
      'fee rate, with a cap. Boltz is still the only swap service in this ' +
      'version; support for other swap services is planned for the next release.',
  },
  migrations: {
    // Nothing on disk changes shape. A blank Mempool URL stored as '' becomes
    // null in init (seedFiles.ts), which runs on every update. The app's own
    // database migration (052) runs at start.
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
