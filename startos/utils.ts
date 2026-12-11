import type { healthFns, T } from '@start9labs/start-sdk'
import { sdk } from './sdk'

// Shared constants for the 0.4.x sources. Sibling services are reached at
// their bridge addresses (`startos.internal:<port>`, StartOS 0.4.3), resolved
// from each dependency's binding; the `<id>.startos` names are deprecated.
// The dashboard is fronted on `dashboardPort`.

// The FastAPI dashboard/API listens here inside the container.
export const dashboardPort = 8100

// The bundled BOLT 12 gateway's gRPC surface (loopback, never exposed).
export const bolt12GatewayPort = 50061

// LND (always a dependency): its REST API, on the `control` host, which
// StartOS fronts with TLS (`protocol: 'https'` + `addSsl`). LND publishes a
// tls.cert whose chain includes the StartOS root CA, and that certificate
// names `startos.internal`, so the wallet still verifies the connection.
// Plus the read mount of LND's data volume for that cert and the macaroon.
export const lndRestPort = 8080
export const lndControlHostId = 'control'
export const lndMountpoint = '/mnt/lnd'

// Electrum indexers (exactly one selected): plaintext electrum protocol on the
// binding that also has a TLS leg, so ask for the plaintext one.
export const electrumPort = 50001
export const indexerHostIds = {
  electrs: 'electrum',
  fulcrum: 'main',
} as const

// Mempool explorer flavors (exactly one selected). Only the web UI is bound;
// its nginx serves the same `/api` paths as the backend's internal port 8999,
// which no longer resolves from another package.
export const mempoolFlavors = [
  'mempool',
  'mempool-pruned',
  // Retired with the BIP-110 soft fork it visualised. Kept so an install already
  // pointed at it keeps working; new installs default to the official Mempool.
  'mempool-rdts',
] as const
export type MempoolFlavor = (typeof mempoolFlavors)[number]

// The separate Liquid Electrum backend (required only with the Liquid hop).
export const elementsElectrsHostId = 'electrum'

/**
 * A dependency binding's bridge address (`startos.internal:<port>`), read
 * reactively: if it changes (the dependency is installed after the wallet
 * started, or its port is reassigned), main restarts with the new address.
 */
const bridge = (
  effects: T.Effects,
  packageId: string,
  hostId: string,
  internalPort: number,
  ssl?: boolean,
) =>
  sdk.host
    .getBridgeAddress(effects, { packageId, hostId, internalPort, ssl })
    .const()

export const lndRestAddress = (effects: T.Effects) =>
  bridge(effects, 'lnd', lndControlHostId, lndRestPort, true)

export const indexerAddress = (effects: T.Effects, indexer: Indexer) =>
  bridge(effects, indexer, indexerHostIds[indexer], electrumPort, false)

export const elementsElectrsAddress = (effects: T.Effects) =>
  bridge(
    effects,
    'elements-electrs',
    elementsElectrsHostId,
    electrumPort,
    false,
  )

/**
 * The selected Mempool's web UI, plaintext. Every flavor exports `webui` from
 * its `main` host; find the binding that carries it rather than assuming its
 * internal port, which differs between flavors.
 */
export const mempoolAddress = async (
  effects: T.Effects,
  flavor: MempoolFlavor,
) => {
  const internalPort = await sdk.host
    .get(effects, { hostId: 'main', packageId: flavor }, (host) => {
      const entry = Object.entries(host?.bindings ?? {}).find(
        ([, b]) => !!b.interfaces['webui'],
      )
      return entry ? Number(entry[0]) : null
    })
    .const()
  if (internalPort === null) return null
  return bridge(effects, flavor, 'main', internalPort, false)
}

export type Indexer = keyof typeof indexerHostIds

export const logLevels = ['ERROR', 'WARN', 'INFO', 'DEBUG', 'TRACE'] as const
export type LogLevel = (typeof logLevels)[number]

// ---- Bounded health checks ----

type Result = healthFns.HealthCheckResult

/**
 * How long one run of a health check may take before it is treated as
 * unanswered. One minute, because neither check here can legitimately take
 * more than about half of one: Web Interface reads the listening sockets from
 * /proc, which is instant, and Node Connectivity runs a single curl to the
 * dashboard's /ready in the subcontainer, which `exec` kills after its
 * default 30 s if it has not finished. A minute is twice that; it runs out
 * only when a call is not coming back (and a run that ended at `exec`'s kill
 * just after the bound is still reported on the next call, below). It is not
 * a limit on Agent Wallet: nothing is killed.
 */
export const CHECK_TIMEOUT_MS = 60_000

/**
 * How many runs in a row may go unanswered while the check keeps showing its
 * last real result. Anything but `success` pauses every daemon that
 * `requires` the check, so one slow answer must not stop them; a check
 * that stays unanswered must still say so.
 */
export const STALE_REPEATS = 2

/**
 * Wrap a health check's `fn` so a run that never returns cannot wedge it.
 *
 * Why this exists: start-sdk's `HealthDaemon.runHealthCheckLoop` awaits `fn()`
 * with no limit and only looks at its abort signal once `fn()` returns. When a
 * service stops, `Daemons` terms entries in reverse dependency order (`_term`,
 * and `stopEntries` when it reconciles), every check before the daemon it
 * requires, and each term waits for that loop to end. So one `fn()` that
 * never returns freezes its check at "Starting" for the life of the service,
 * and later blocks every stop, update and restart before the wallet is ever
 * signalled. In Bitcoin Knots (BLAKE2b) Companion that left the node running
 * while an update sat at "Installing 80%" and the OS Restart hung
 * (knots-blake2b-startos#4). Node Connectivity runs curl in the subcontainer,
 * and `SubContainer.exec`'s 30 s timeout is armed only after it has waited,
 * without a limit, for its file mounts to sync.
 *
 * At most one run is outstanding. If the previous one is still pending when
 * the check fires again, this waits on that run again rather than starting
 * another, so a call that never returns costs one pending promise, not one
 * per run. A run that finishes after it was given up on keeps its result for
 * the next call, which returns it rather than starting over, so a check that
 * always takes a little longer than the bound still reports.
 */
export function bounded(
  fn: (signal: AbortSignal) => Result | Promise<Result>,
  onTimeout: () => Result,
  ms: number = CHECK_TIMEOUT_MS,
): (signal: AbortSignal) => Promise<Result> {
  let inFlight: Promise<Result> | null = null
  let abandoned: Promise<Result> | null = null
  let late: Result | null = null
  let last: Result | null = null
  let misses = 0

  // `signal` (start-sdk 5) aborts when the check stops. A run started by an
  // earlier call keeps that call's signal; they all end with the same check.
  return async (signal: AbortSignal) => {
    if (!inFlight && late) {
      const res = late
      late = null
      misses = 0
      last = res
      return res
    }
    if (!inFlight) {
      const run = Promise.resolve()
        .then(() => fn(signal))
        .finally(() => {
          if (inFlight === run) inFlight = null
        })
      inFlight = run
      run.then(
        (res) => {
          if (abandoned === run) late = res
        },
        () => {},
      )
    }

    let timer: ReturnType<typeof setTimeout> | undefined
    const timedOut = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), ms)
    })
    const current = inFlight
    try {
      // The race also handles the run, so if it is abandoned here and rejects
      // later there is no unhandled rejection to take down the runtime.
      const res = await Promise.race([current, timedOut])
      if (res !== null) {
        // Answered here, so it is not kept for the next call as well.
        if (abandoned === current) abandoned = late = null
        misses = 0
        last = res
        return res
      }
    } catch (e) {
      // A thrown fn is the SDK's to report, exactly as before.
      misses = 0
      last = null
      throw e
    } finally {
      clearTimeout(timer)
    }

    abandoned = current
    misses += 1
    console.warn(
      `health check run unanswered after ${ms / 1000}s (${misses} in a row)`,
    )
    if (last && misses <= STALE_REPEATS) return last
    return onTimeout()
  }
}

// What a health check shows when a run of it has not finished in time:
// starting, never failure, so a slow answer does not read as a fault. The
// check shows its result again once that run finishes.
export const unanswered = () => ({
  result: 'starting' as const,
  message: 'This check has not finished after a minute',
})
