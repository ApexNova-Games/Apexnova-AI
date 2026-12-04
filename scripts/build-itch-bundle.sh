#!/usr/bin/env bash
set -euo pipefail
# Delegates to cross-platform pure Node.js builder so Windows, macOS, and Linux behave identically.
node "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/build-itch-bundle.mjs"
