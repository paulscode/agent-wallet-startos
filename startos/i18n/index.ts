import { setupI18n } from '@start9labs/start-sdk'

// start-sdk 5's buildManifest needs the package's i18n setup for its default
// locale. This package's strings are English only, so the dictionaries are
// empty.
export const i18n = setupI18n({}, {}, 'en_US')
