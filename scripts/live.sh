#!/usr/bin/env bash
# Build local-only guest images and serve the live dashboard. No npm install.
set -e
cd "$(dirname "${BASH_SOURCE[0]}")/.."
source scripts/qemu-env.sh
if ! command -v qcc >/dev/null || ! command -v mkifs >/dev/null || [[ -z "${QNX_TARGET:-}" ]]; then
    environment="${PARKPROOF_SDP:-$HOME/qnx800}/qnxsdp-env.sh"
    if [[ ! -f "$environment" ]]; then
        echo 'Live mode needs licensed QNX SDP 8.0 with x86-64 support.' >&2
        echo 'Set PARKPROOF_SDP to the SDK directory, or source qnxsdp-env.sh before launching.' >&2
        echo 'For the no-install demo, open ParkProof.html in a browser.' >&2
        exit 1
    fi
    source "$environment"
fi
for tool in make node qemu-system-x86_64 qcc mkifs; do
    if ! command -v "$tool" >/dev/null; then
        echo "Cannot start live mode. Missing $tool. See docs/guest.md for setup." >&2
        exit 1
    fi
done
if ! node -e 'process.exit(Number(process.versions.node.split(".")[0])>=24?0:1)'; then
    echo 'Use Node.js 24 or later, or open ParkProof.html for the recorded demo.' >&2
    exit 1
fi
make -C guest image sensors
echo 'Open the local URL below. Click the door switch to probe the QNX guest, or choose Shutdown and Go live.'
exec node scripts/dev.mjs
