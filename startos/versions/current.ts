import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '0.4.20:0',
  releaseNotes: {
    en_US:
      'Requires StartOS 0.4.3. ' +
      'A swap Boltz has already locked up can now be finished without Boltz. ' +
      'The fallback claim and refund find the swap on chain when Boltz cannot ' +
      'be asked, a swap you already paid is no longer marked failed when Boltz ' +
      'stops answering, and a failed fallback claim can be tried again. ' +
      "Restarts no longer hand Anonymize swaps to the wallet's own swap " +
      'processor, or Braiins deposits paid from another wallet to your node. ' +
      'Anonymize can now refund an on-chain swap, also after its operator goes ' +
      'away. Its claims go out through its own operator and connection after ' +
      'its checks and delay, and a claim the operator does not take is sent ' +
      'anyway. Claims and refunds pay a current fee rate, with a cap. ' +
      "A swap's timeout is checked before the wallet pays or funds it, and " +
      'before a claim reveals your preimage the lockup must be on chain in ' +
      'full. ' +
      'Boltz is still the only swap service in this version and may not ' +
      'complete swaps until it is fully back. If it never locks up a swap ' +
      'you paid, the Lightning payment comes back when the swap times out. ' +
      'Support for other swap services is planned for the next release.',
  },
  migrations: {
    // Nothing on disk changes shape. A blank Mempool URL stored as '' becomes
    // null in init (seedFiles.ts), which runs on every update. The app's own
    // database migration (052) runs at start.
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
