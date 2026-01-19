#!/bin/bash
set -euo pipefail

export PATH="$HOME/.local/bin:$PATH"
exec uvx pocket-tts serve
