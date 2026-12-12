import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

// 0.4.18:2 stays a node of its own in the version graph; its migration is a
// no-op since 0.5.0 (see below).
export const v0_4_18_2 = VersionInfo.of({
  version: '0.4.18:2',
  releaseNotes: {
    en_US:
      'The Mempool Explorer setting now defaults to the official Mempool, and ' +
      'offers Mempool Pruned for a pruned node. Mempool BIP-110 / RDTS is ' +
      'retired along with the soft fork it was built to visualise, and is no ' +
      'longer offered for new installs. If you already use it, nothing changes: ' +
      'your setting is kept, and you can move to another Mempool from the ' +
      'Configure action whenever you like. ' +
      'Same app version as 0.4.18:1 otherwise.',
  },
  migrations: {
    // This migration pinned an install that never saved a Mempool choice to the
    // old default, mempool-rdts. 0.5.0 removed that option and moves anyone on
    // it to the official Mempool, so the pin would be undone at once; it is a
    // no-op now. The node stays so the version graph still knows 0.4.18:2.
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
