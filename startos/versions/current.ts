import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '0.4.18:6',
  releaseNotes: {
    en_US:
      'Stop, updates and restarts can no longer be held up by a status ' +
      'check that never finishes: a check still unanswered after a minute ' +
      'says so, and no longer keeps the service from stopping. ' +
      'Updates the Lightning library behind the BOLT 12 gateway with fixes ' +
      'for crashes and denial-of-service bugs in onion messages. ' +
      'Rebuilds the images on current Python and system libraries, with ' +
      'security fixes and current CA certificates. ' +
      'Uses version 3.1.0 of the packaging SDK.',
  },
  migrations: {
    // Nothing to migrate: nothing on disk changes.
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
