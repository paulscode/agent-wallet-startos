# agent-wallet-startos

A StartOS service package for **Agent Wallet** — a self-custodial Bitcoin & Lightning wallet that connects to your own LND node and exposes a dashboard plus an automation API for AI agents.

This is the **wrapper** repo; the application itself lives at
[paulscode/agent-wallet](https://github.com/paulscode/agent-wallet) and its native
`docker-compose` deployment is unchanged by this package.

> ⚠️ Agent Wallet can move real funds and is designed to let AI agents initiate
> payments within configured limits. Anyone with the dashboard password or an
> issued API key can spend from the connected node. Treat those like hot-wallet keys.

## What it bundles

The package runs the app's multi-process stack in one image under **s6-overlay**:
PostgreSQL, Redis, Tor, the FastAPI dashboard/API, the Celery worker, and a
bare-LDK BOLT 12 onion-message gateway (for publishing offers / receiving
payouts). It integrates with installed StartOS services as prerequisites:

- **LND** (always) — over REST, using the cert + macaroon from LND's mounted volume.
- **One indexer** — Electrs *or* Fulcrum (selected in config).
- **One Mempool explorer** — official `mempool` (default), `mempool-pruned`, or the retired `mempool-rdts`, kept for installs already using it (selected in config).
- **elements-electrs** (the Liquid Electrum Server) — only when the experimental
  Liquid hop in Anonymize is enabled.

On StartOS 0.4.x the package reports two health checks: **Web Interface** (the
dashboard's port is listening; the readiness signal) and **Node Connectivity**
(the dashboard's `/ready` answers, meaning LND and the database are reachable;
it never blocks the package). Every run of both goes through `bounded` in
`startos/utils.ts`. start-sdk awaits a check's run with no limit, and a stop
waits for every check before the wallet is signalled, so one run that never
returned (a subcontainer `exec` waiting on its mounts) would hold up Stop,
updates and restarts. A run still pending after a minute is left behind: the
check repeats its last result twice, then reads _This check has not finished
after a minute_ (`starting`, never `failure`). No second run starts while one is
pending, and a run that finishes late is the next call's answer. A minute is
twice the 30 s after which `exec` kills Node Connectivity's curl.

## Supported StartOS versions

- `agent-wallet-040.s9pk`: StartOS **0.4.3** or later (start-sdk 5; sources in
  `startos/`). Dependencies are reached at their bridge addresses
  (`startos.internal:<port>`), which 0.4.3 introduced.

StartOS 0.3.5.1 is end of life; 0.4.18:4 was the last release with a package for it, and
its sources are gone from this repository (they are in git history).

## Building

Prerequisites: `start-cli` (3.0.0 or later), `docker buildx`, Node.js/`npm`.

The wrapper image is built `FROM` two images published from the app repo (the
same binaries native users run):

- `paulscode/agent-wallet` — the application; Postgres/Redis/Tor are layered on
  top under s6-overlay.
- `paulscode/agent-wallet-bolt12-gateway` — the bare-LDK BOLT 12 gateway binary,
  copied into the image.

`start-cli`'s buildx pulls both from the registry, so they must be **pushed** (a
local-only image isn't visible to its builder). Build both multi-arch from the
app repo:

```
docker buildx build --platform linux/amd64,linux/arm64 \
  -t paulscode/agent-wallet:edge --push .
docker buildx build --platform linux/amd64,linux/arm64 \
  -f Dockerfile.gateway -t paulscode/agent-wallet-bolt12-gateway:edge --push .
```

Releases pin both images **by digest** in the `Dockerfile` (`APP_IMAGE` /
`GATEWAY_IMAGE`) so an install is reproducible from a fixed, tested image set; a
dev build can override them, e.g. `--build-arg APP_IMAGE=paulscode/agent-wallet:edge`.

| Command | Result |
|---------|--------|
| `make 040-x86_64` | x86_64 only, the fast dev loop |
| `make release` | the universal (x86_64 + aarch64) package → `builds/<version>/` + `SHA256SUMS` |
| `make install-040-x86_64` | install the matching build to your StartOS server |
| `make clean` | remove build artifacts |

## Releases

Built artifacts — the universal (`x86_64` + `aarch64`) `.s9pk`s plus
`SHA256SUMS` — are attached to each tagged
[GitHub Release](https://github.com/paulscode/agent-wallet-startos/releases).
The released packages pin the base and gateway images by digest, so an install
is reproducible from a fixed, tested set of images.

## License

MIT — see [LICENSE](LICENSE).
