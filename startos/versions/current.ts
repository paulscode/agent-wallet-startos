import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '0.4.18:5',
  releaseNotes: {
    en_US:
      'Updates the Lightning library behind the BOLT 12 gateway with fixes ' +
      'for crashes and denial-of-service bugs in onion messages. ' +
      'Rebuilds the images on current Python and system libraries, with ' +
      'security fixes and current CA certificates. ' +
      'Uses version 3.1.0 of the packaging SDK.',
  },
  migrations: {
    // Nothing to migrate: the images and the SDK changed, and nothing on disk does.
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
