# Source from Bash to enable the local image tools for this shell.
parkproof_bin="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/.parkproof/host/usr/bin"
if [[ -d "$parkproof_bin" && ":${PATH}:" != *":$parkproof_bin:"* ]]; then
    export PATH="$parkproof_bin:$PATH"
fi
unset parkproof_bin
