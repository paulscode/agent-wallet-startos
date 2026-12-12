# agent-wallet — StartOS wrapper
#
# Builds the StartOS 0.4 package (start-sdk, startos/ + start-cli) ->
# agent-wallet-040.s9pk, universal (x86_64 + aarch64 in one file) or per-arch
# (much faster to iterate). The StartOS 0.3.5.1 package is no longer built:
# 0.3.5.1 is end of life, and 0.4.19:0 was the first release without it.
#
# Common targets:
#   make / make 040            universal package
#   make 040-x86_64            single arch (the fast dev loop)
#   make 040-aarch64           single arch (slow: arm64 via QEMU)
#   make release               universal package -> builds/<version>/ + SHA256SUMS
#   make install-040[-x86_64]  install the matching build to your StartOS server
#   make format               format startos/ with the SDK's prettier config
#   make clean
#
# Prerequisites: start-cli, docker buildx, node/npm.

# Package id comes from the manifest.
PKG_ID := $(shell awk -F"'" '/id:/ {print $$2; exit}' startos/manifest/index.ts)
# Release version, dotted: '0.4.19:0' in startos/versions/current.ts -> 0.4.19.0.
PKG_VERSION := $(shell sed -n "s/^ *version: '\([^']*\)'.*/\1/p" startos/versions/current.ts | head -1 | tr ':' '.')
BUILD_DIR := builds/$(PKG_VERSION)

STARTOS_FILES := $(shell find startos -type f 2>/dev/null)
# Anything that affects the bundled image (invalidates a repack when changed).
IMAGE_FILES := Dockerfile docker_entrypoint_040.sh \
               assets/scripts/lnd_rest_target.py \
               $(wildcard rootfs/**/*) $(wildcard rootfs/*)

.DELETE_ON_ERROR:
.PHONY: all 040 040-x86_64 040-aarch64 release \
        install-040 install-040-x86_64 install-040-aarch64 \
        check-init clean format

all: 040

# ───────────────────────────── 0.4.x (start-sdk) ─────────────────────────
040:         $(PKG_ID)-040.s9pk
040-x86_64:  $(PKG_ID)-040-x86_64.s9pk
040-aarch64: $(PKG_ID)-040-aarch64.s9pk

$(PKG_ID)-040.s9pk: javascript/index.js $(IMAGE_FILES) | check-init
	start-cli s9pk pack --icon icon.svg -o $@

$(PKG_ID)-040-x86_64.s9pk: javascript/index.js $(IMAGE_FILES) | check-init
	start-cli s9pk pack --icon icon.svg --arch=x86_64 -o $@

$(PKG_ID)-040-aarch64.s9pk: javascript/index.js $(IMAGE_FILES) | check-init
	start-cli s9pk pack --icon icon.svg --arch=aarch64 -o $@

# The same gate as the SDK's s9pk.mk: type check, SDK lint, format check, bundle.
# The SDK supplies typescript, prettier and ncc.
SDK_DIR := node_modules/@start9labs/start-sdk
PRETTIER_CONFIG := $(SDK_DIR)/prettier.config.json

javascript/index.js: $(STARTOS_FILES) tsconfig.json node_modules
	npx tsc --noEmit
	node $(SDK_DIR)/lint.mjs
	npx prettier --config $(PRETTIER_CONFIG) --check startos
	rm -rf javascript && npx ncc build startos/index.ts -o javascript

format: | node_modules
	npx prettier --config $(PRETTIER_CONFIG) --write startos

node_modules: package.json
	npm i

# ──────────────────────────────────── Release ────────────────────────────
# The universal package into builds/<version>/ + SHA256SUMS.
release: javascript/index.js | check-init
	@test -n "$(PKG_VERSION)" || { echo "ERROR: could not read the version from startos/versions/current.ts."; exit 1; }
	@# The app image pinned in both Dockerfiles must be the release's own core
	@# version (x.y.z of x.y.z.N): a forgotten pin ships the previous app.
	@./assets/scripts/check-app-pin.sh "$(PKG_VERSION)" Dockerfile Dockerfile.umbrel
	rm -rf $(BUILD_DIR) && mkdir -p $(BUILD_DIR)
	start-cli s9pk pack --icon icon.svg -o $(BUILD_DIR)/$(PKG_ID)-040.s9pk
	cd $(BUILD_DIR) && sha256sum *.s9pk > SHA256SUMS
	@echo ""
	@echo "Release builds in $(BUILD_DIR):"
	@ls -lh $(BUILD_DIR)/
	@echo ""
	@cat $(BUILD_DIR)/SHA256SUMS

# ─────────────────────────────────── Install ─────────────────────────────
install-040:         $(PKG_ID)-040.s9pk
	start-cli package install -s $(PKG_ID)-040.s9pk
install-040-x86_64:  $(PKG_ID)-040-x86_64.s9pk
	start-cli package install -s $(PKG_ID)-040-x86_64.s9pk
install-040-aarch64: $(PKG_ID)-040-aarch64.s9pk
	start-cli package install -s $(PKG_ID)-040-aarch64.s9pk

# Ensure a StartOS developer key exists before packing (start-cli needs it).
check-init:
	@test -f ~/.startos/developer.key.pem || start-cli init-key

clean:
	rm -rf docker-images javascript node_modules
	rm -f $(PKG_ID)-040*.s9pk
