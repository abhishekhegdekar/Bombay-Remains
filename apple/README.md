# Bombay Remains for Mac, iPhone and iPad

One small Swift app around the game's own files, for all three. It has no libraries, and the game can't reach the internet from it. App id `com.abhishekhegdekar.bombayremains`; macOS 14, iOS 17 and iPadOS 17 or newer; on the Mac, Apple Silicon only.

## The Mac app, without Xcode

You need Node 22 and Apple's Command Line Tools (`xcode-select --install`).

```sh
npm ci
npm run build:apple                  # the game, into dist-apple/
bash tools/apple/build-mac.sh        # dist-mac/Bombay Remains.app
```

It is signed "ad hoc": it runs on the Mac that built it. A Mac that got it as a download asks once, under System Settings, Privacy & Security, "Open Anyway".

## iPhone, iPad and the App Store

1. `npm ci && npm run build:apple`
2. Open `apple/BombayRemains.xcodeproj` in Xcode 26 or newer.
3. Under Signing & Capabilities pick your team. A free Apple ID will do for your own devices (the app then runs for 7 days before Xcode has to install it again).
4. Choose your device at the top and press Run.

For the App Store or TestFlight you need the paid Apple Developer Program. Choose Product, Archive, then Distribute App. Raise the version first, in the target's General tab and in `package.json`.

## How it holds its frame rate

- `Device.swift` tells the game the chip, its number of graphics cores and its generation. `src/systems/apple.ts` turns that into the most dots each graphics level may draw, so High and Ultra come out at 60 pictures a second on small chips and in full sharpness on big ones.
- The game still watches its own frame times and goes down a step if a busy scene needs it (`src/systems/frameRate.ts`).
- When a Mac gets really hot, the picture gets a little softer before anything else happens. In Low Power Mode the system itself gives the game 30 pictures a second.

## Where things are

| File | What it does |
|---|---|
| `BombayRemainsApp.swift` | The one window or screen, and the Mac's menus |
| `GameView.swift` | The web view, and what happens when the system ends the page |
| `GameFiles.swift` | Hands the page its files out of the app |
| `GameBridge.swift`, `bridge.js` | What the game can ask for; the page's side is `src/platform/nativeApp.ts` |
| `Saves.swift`, `Motors.swift`, `Device.swift` | The saves; controllers' and iPhones' motors; facts about the device |
| `SelfTest.swift` | Debug builds only: lets a script play the game |

The Razorpay button and all talk of donations are left out, as in the Android app (`LINKS` in `src/config.ts`).

## Try it by script

`node tools/apple/play.mjs mac "<path>/Bombay Remains.app" shots` plays a debug build (`build-mac.sh debug`) and says what works; with `measure` at the end it drives for minutes and prints the frame rate. The Apple workflow plays it on a Mac, a virtual iPhone and a virtual iPad for every pull request.
