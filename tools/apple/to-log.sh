#!/bin/bash
# Prints the test's pictures and a build into the log, for where a workflow's files can't be downloaded: a small
# sheet of the pictures, and the app without the game's own files, which anyone can build (npm run build:apple).
#   bash tools/apple/to-log.sh <name> <folder with pictures> <the app>
set -u
sheet=$(mktemp).jpg
if ls "$2"/*.jpg > /dev/null 2>&1; then
  montage "$2"/*.jpg -tile 5x -geometry '420x420>+4+4' -quality 62 "$sheet"
  echo "SHEET $1"
  base64 -i "$sheet" | fold -w 4000
  echo "END SHEET"
fi
if [ -d "$3" ]; then
  echo "APP $1"
  tar -C "$(dirname "$3")" --exclude www -cf - "$(basename "$3")" | xz -9 | base64 | fold -w 4000
  echo "END APP"
fi
