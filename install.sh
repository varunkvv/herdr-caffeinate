#!/bin/sh
# Install (or update) the Caffeinate mod in the Herdr desktop app.
# Copies the mod into the app's mods folder and runs `herdr-app check`.
set -eu

here=$(cd "$(dirname "$0")" && pwd)
app="${HERDR_APP_HOME:-$HOME/.config/herdr-app}"
dest="$app/mods/caffeinate"

if [ ! -d "$app" ]; then
  echo "No Herdr app home at $app. Open the Herdr app once first." >&2
  exit 1
fi

mkdir -p "$dest"
cp -R "$here/mods/caffeinate/." "$dest/"

herdr-app check "$dest" >/dev/null
echo "Installed caffeinate in $dest"
