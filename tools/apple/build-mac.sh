#!/bin/bash
# Builds the Mac app without Xcode: Apple's Command Line Tools (xcode-select --install) and Node are enough.
#   bash tools/apple/build-mac.sh [release|debug] [folder to put it in]
# Debug can be played by tools/apple/play.mjs. The app is signed for this kind of use only ("ad hoc"), not with a developer's name.
set -euo pipefail
kind=${1:-release}
cd "$(dirname "$0")/../.."
to=${2:-dist-mac}
app="$to/Bombay Remains.app"
[ -f dist-apple/index.html ] || { echo "Build the game first: npm ci && npm run build:apple"; exit 1; }
rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"

flags=(-O -wmo)
sign=(--options runtime --entitlements apple/BombayRemains.entitlements)
if [ "$kind" = debug ]; then
  flags=(-Onone -D DEBUG)
  sign=()
fi
swiftc "${flags[@]}" -swift-version 5 -parse-as-library -module-name BombayRemains -target arm64-apple-macos14.0 \
  -sdk "$(xcrun --sdk macosx --show-sdk-path)" apple/App/*.swift -o "$app/Contents/MacOS/Bombay Remains"

rsync -a --exclude sw.js --exclude manifest.webmanifest dist-apple/ "$app/Contents/Resources/www/"
cp apple/App/bridge.js apple/App/PrivacyInfo.xcprivacy "$app/Contents/Resources/"
set_=$(mktemp -d)/AppIcon.iconset
mkdir -p "$set_"
for n in 16 32 128 256 512; do
  cp "apple/App/Assets.xcassets/AppIcon.appiconset/mac-$n.png" "$set_/icon_${n}x$n.png"
  cp "apple/App/Assets.xcassets/AppIcon.appiconset/mac-$((n * 2)).png" "$set_/icon_${n}x$n@2x.png"
done
iconutil -c icns "$set_" -o "$app/Contents/Resources/AppIcon.icns"

plist="$app/Contents/Info.plist"
cp apple/Info.plist "$plist"
version=$(node -p "require('./package.json').version")
put() { plutil -replace "$1" "$2" "$3" "$plist"; }
put CFBundleIdentifier -string com.abhishekhegdekar.bombayremains
put CFBundleName -string "Bombay Remains"
put CFBundleDisplayName -string "Bombay Remains"
put CFBundleExecutable -string "Bombay Remains"
put CFBundleIconFile -string AppIcon
put CFBundlePackageType -string APPL
put CFBundleInfoDictionaryVersion -string 6.0
put CFBundleDevelopmentRegion -string en
put CFBundleShortVersionString -string "$version"
put CFBundleVersion -string "$version"
put LSMinimumSystemVersion -string 14.0
put LSApplicationCategoryType -string public.app-category.adventure-games
put NSHighResolutionCapable -bool true
put NSPrincipalClass -string NSApplication
put NSHumanReadableCopyright -string "Game and story by Abhishek Hegdekar"
printf 'APPL????' > "$app/Contents/PkgInfo"

codesign --force --sign - ${sign[@]+"${sign[@]}"} "$app"
codesign --verify --strict "$app"
echo "$app"
