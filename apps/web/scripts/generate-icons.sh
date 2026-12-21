#!/usr/bin/env sh
# Regenerate the PWA icons from the SVG sources (needs rsvg-convert, from librsvg).
set -eu
cd "$(dirname "$0")/../public"
rsvg-convert -w 192 -h 192 favicon.svg -o icons/icon-192.png
rsvg-convert -w 512 -h 512 favicon.svg -o icons/icon-512.png
# Full-bleed with the logo inside the 80% safe zone, for Android masks and iOS.
rsvg-convert -w 512 -h 512 icons/maskable.svg -o icons/maskable-512.png
rsvg-convert -w 180 -h 180 icons/maskable.svg -o icons/apple-touch-icon.png
