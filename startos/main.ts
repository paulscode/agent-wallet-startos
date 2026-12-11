import { readFile, readdir } from 'fs/promises'
import { configJson } from './fileModels/config.json'
import { storeJson } from './fileModels/store.json'
import { fernetKey, urlsafe } from './secrets'
import { sdk } from './sdk'
import {
  bounded,
  dashboardPort,
  elementsElectrsAddress,
  indexerAddress,
  lndMountpoint,
  lndRestAddress,
  mempoolAddress,
  unanswered,
} from './utils'

export const main = sdk.setupMain(async ({ effects }) => {
  const cfg = await configJson.read().const(effects)
  if (!cfg) throw new Error('config.json not found')
  const store = await storeJson.read().const(effects)
  if (!store) throw new Error('store.json not found')

  // Generate the Anonymize key bundle the first time Anonymize is enabled, then
  // persist it so it is stable across restarts and captured in backups.
  let anon = store.anonymize
  if (cfg.anonymize && !anon.reuseDetectionKeyFernet) {
    anon = {
      reuseDetectionKeyFernet: fernetKey(),
      hopIdempotencyKeyFernet: fernetKey(),
      quoteTokenHmacKeyFernet: fernetKey(),
      quoteCacheSigningKeyFernet: fernetKey(),
      stepupCookieHmacKeyFernet: fernetKey(),
      decoySeedFernet: fernetKey(),
      decoySeedAccountKey: urlsafe(32),
      liquidSeedFernet: fernetKey(),
    }
    await storeJson.merge(effects, { anonymize: anon })
  }

  // Mount our data volume read-write and LND's data volume read-only (for its
  // TLS cert + admin macaroon). If the SDK requires the LND manifest type on
  // mountDependency, add `lnd-startos` to package.json and pass it as the generic.
  const mounts = sdk.Mounts.of()
    .mountVolume({
      volume: sdk.volumes.main,
      subpath: null,
      mountpoint: '/data',
      readonly: false,
    })
    .mountDependency({
      dependencyId: 'lnd',
      volumeId: 'main',
      subpath: null,
      mountpoint: lndMountpoint,
      readonly: true,
    })

  const container = sdk.SubContainer.of(
    effects,
    { imageId: 'main' },
    mounts,
    'agent-wallet',
  )

  // Read LND credentials from the mounted volume. Detect the network subdir
  // (mainnet/testnet/signet/regtest) rather than hardcoding mainnet.
  const lndRoot = `${await container.rootfs}${lndMountpoint}`
  const tlsCertB64 = await readFile(`${lndRoot}/tls.cert`)
    .then((b) => b.toString('base64'))
    .catch(() => '')
  const chainDir = `${lndRoot}/data/chain/bitcoin`
  const networks = await readdir(chainDir).catch(() => [] as string[])
  const network = networks.includes('mainnet')
    ? 'mainnet'
    : (networks[0] ?? 'mainnet')
  const macaroonHex = await readFile(`${chainDir}/${network}/admin.macaroon`)
    .then((b) => b.toString('hex'))
    .catch(() => '')

  // Dependencies' bridge addresses (`startos.internal:<port>`), read reactively
  // (see utils.ts). A dependency that is not installed or not bound yet
  // resolves to null, and the wallet starts with that backend unset (its
  // health check says so) rather than failing to start; once it binds, main
  // restarts with its address.
  const lndRest = await lndRestAddress(effects)
  const indexer = await indexerAddress(effects, cfg.indexer)
  const mempoolApi = await mempoolAddress(effects, cfg.mempool)
  const elementsElectrs =
    cfg.anonymize && cfg.liquid ? await elementsElectrsAddress(effects) : null

  // User-facing Mempool explorer URL for the dashboard's clickable links. The
  // internal LND_MEMPOOL_URL (startos.internal) is not browser-reachable, so resolve, in
  // order: an explicit operator override, the installed Mempool's own address
  // (auto-detected from the dependency's exported interface — LAN/.local
  // preferred, then its .onion), then the public mempool.space. Read once (not
  // reactive) so a later address change doesn't bounce the service.
  const mempoolPkgId = cfg.mempool
  let autoMempoolUrl = ''
  try {
    // Every Mempool flavor exports `webui` from its `main` host. Find the binding
    // that carries it rather than assuming its internal port.
    autoMempoolUrl = await sdk.host
      .get(effects, { hostId: 'main', packageId: mempoolPkgId }, (host) => {
        const si = Object.values(host?.bindings ?? {})
          .map((b) => b.interfaces['webui'])
          .find((i) => !!i)
        const lan = si?.addressInfo?.filter({ kind: 'mdns' }).format() ?? []
        const onion = si?.addressInfo?.public.format() ?? []
        return (lan[0] ?? onion[0] ?? '') as string
      })
      .once()
  } catch (_e) {
    autoMempoolUrl = ''
  }
  const mempoolPublicUrl =
    (cfg.mempoolExplorerUrl ?? '').trim() ||
    autoMempoolUrl ||
    'https://mempool.space'

  // Dynamic / secret / config-derived environment. Static in-image infrastructure
  // (DATABASE_URL, REDIS_URL, Tor-on-localhost, API_HOST, COOKIE_SECURE, etc.) is
  // set by docker_entrypoint_040.sh, which consumes the passwords passed here.
  const env: Record<string, string> = {
    // StartOS 0.4.0.2 gives every service process the server's language as
    // LANG (en_US.UTF-8, say) unless the package sets one. This image has only
    // the C locales, and Redis 8 exits at startup on a locale it cannot load,
    // so s6 restarted it every second and the wallet never got its queue.
    LANG: 'C.UTF-8',
    LOG_LEVEL: cfg.logLevel,
    BITCOIN_NETWORK: network === 'mainnet' ? 'bitcoin' : network,

    SECRET_KEY: store.secretKey,
    POSTGRES_PASSWORD: store.postgresPassword,
    REDIS_PASSWORD: store.redisPassword,
    TOR_CONTROL_PASSWORD: store.torControlPassword,
    DASHBOARD_TOKEN: cfg.dashboardPassword,
    // Braiins / Pool Deposit tab (default on); the dashboard shows/hides the tab.
    BRAIINS_DEPOSIT_ENABLED: String(cfg.braiinsDeposit),
    BOLT12_GATEWAY_TOKEN: store.bolt12GatewayToken,
    // BOLT 12 toggle (default on): point the wallet at the co-resident gateway
    // over loopback when enabled; empty keeps both the wallet runtime and the
    // gateway s6 service idle.
    BOLT12_GATEWAY_GRPC: cfg.bolt12 ? '127.0.0.1:50061' : '',

    LND_REST_URL: lndRest ? `https://${lndRest}` : '',
    LND_MACAROON_HEX: macaroonHex,
    LND_TLS_CERT: tlsCertB64,

    LND_ELECTRUM_URL: indexer ? `tcp://${indexer}` : '',
    LND_MEMPOOL_URL: mempoolApi ? `http://${mempoolApi}` : '',
    MEMPOOL_PUBLIC_URL: mempoolPublicUrl,

    ANONYMIZE_ENABLED: String(cfg.anonymize),
    ANONYMIZE_LIQUID_ENABLED: String(cfg.anonymize && cfg.liquid),
  }

  if (cfg.anonymize) {
    Object.assign(env, {
      ANONYMIZE_REUSE_DETECTION_KEY_FERNET: anon.reuseDetectionKeyFernet,
      ANONYMIZE_HOP_IDEMPOTENCY_KEY_FERNET: anon.hopIdempotencyKeyFernet,
      ANONYMIZE_QUOTE_TOKEN_HMAC_KEY_FERNET: anon.quoteTokenHmacKeyFernet,
      ANONYMIZE_QUOTE_CACHE_SIGNING_KEY_FERNET: anon.quoteCacheSigningKeyFernet,
      ANONYMIZE_STEPUP_COOKIE_HMAC_KEY_FERNET: anon.stepupCookieHmacKeyFernet,
      ANONYMIZE_DECOY_SEED_FERNET: anon.decoySeedFernet,
      ANONYMIZE_DECOY_SEED_ACCOUNT_KEY: anon.decoySeedAccountKey,
    })
    if (cfg.liquid) {
      Object.assign(env, {
        ANONYMIZE_LIQUID_SEED_FERNET: anon.liquidSeedFernet,
        ANONYMIZE_LIQUID_INTEGRATION_VERIFIED: 'true',
        ANONYMIZE_LIQUID_ELECTRUM_URL: elementsElectrs
          ? `tcp://${elementsElectrs}`
          : '',
      })
    }
  }

  return (
    sdk.Daemons.of(effects)
      // The dashboard being reachable is the MAIN ready signal — it must not
      // depend on LND, so a locked/syncing LND doesn't strand the package.
      .addDaemon('main', {
        subcontainer: container,
        exec: {
          command: ['/usr/local/bin/docker_entrypoint_040.sh'],
          env,
          runAsInit: true,
          sigtermTimeout: 120_000,
        },
        ready: {
          display: 'Web Interface',
          fn: bounded(
            () =>
              sdk.healthCheck.checkPortListening(effects, dashboardPort, {
                successMessage: 'The dashboard is ready',
                errorMessage: 'The dashboard is starting',
              }),
            unanswered,
          ),
        },
        requires: [],
      })
      // Node/DB connectivity is a SEPARATE, non-blocking health check: a locked
      // or syncing LND shows as degraded without blocking the package.
      .addHealthCheck('node-connectivity', {
        ready: {
          display: 'Node Connectivity',
          fn: bounded(async (signal) => {
            const res = await container
              .exec(
                [
                  'curl',
                  '-fsS',
                  '-o',
                  '/dev/null',
                  `http://127.0.0.1:${dashboardPort}/ready`,
                ],
                { abort: signal },
              )
              .catch(() => null)
            if (res && res.exitCode === 0) {
              return {
                result: 'success',
                message: 'LND and database reachable',
              }
            }
            return {
              result: 'loading',
              message:
                'Waiting on LND / database (the dashboard may already be usable)',
            }
          }, unanswered),
        },
        requires: [],
      })
  )
})
