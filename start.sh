#!/usr/bin/env sh
cd "$(dirname "$0")" || exit 1
echo "Starting YT-MP3 Player on http://localhost:3456 ..."
node server.js
