# Ripple for Android

Native shell (`app.zer0.ripple`, minSdk 26, target 35) around the Ripple canvas web app. The canvas build is bundled into the APK
and served from `https://appassets.androidplatform.net/` through a `WebViewAssetLoader` path handler mounted at `/` (so Vite's
default `/assets/*` URLs and `application/wasm` work with no vite.config change).

## Features
- Room (`/index.html#<secret>`), Desk (`?mode=desk&board=<id>&theme=taku`), Dock (`?mode=dock`) and a widget route
  (`?mode=desk&board=taku&widget=1&theme=taku`).
- Deep links `ripple://room[#secret]`, `ripple://desk[/board]`, `ripple://widget`, `ripple://connect?url=…` (asks for confirmation).
- Optional remote server URL (settings dialog). https anywhere; http only for loopback, RFC1918, 100.64/10, `*.ts.net`, `*.local`, `*.localhost`.
- Share sheet in (`text/plain` → `window.__rippleIncomingShare`) and out (`shareRoomLink`).
- Stylus: pressure, tilt (degrees), hover, eraser and barrel button forwarded in batches to `window.__rippleStylus`; events are never consumed.
- Camera/mic grants only for trusted origins, behind the runtime permission prompt.
- Home-screen widget with Room and Desk shortcuts.

## Layout
`RippleRouter` (pure URL/deep-link/share/asset logic), `TakuGuard` (fail-closed Taku call policy), `StylusSerializer`, `TakuBridge`
(`window.__rippleAndroid`), `WwwPathHandler`, `MainActivity`, `RippleWidgetProvider`. Web side: `canvas/src/androidBridge.ts`.

## Taku hooks
`callFeed` → `content://org.agentos.agent.home-feed` (`feed/generate|get|list|publish|retract`; publish/retract ids must start `ripple.`).
`callWorkspace` → `content://org.agentos.assistant.open-access` (allowlisted `workspaces/*` methods; any display id that is not a whole
number ≥ 1 is rejected as `display_0_forbidden`). **Not verified on a device or emulator**; only the JVM unit tests and CI build exist.

## Build
APKs build only on GitHub Actions (`.github/workflows/android-apk.yml`): download the `ripple-android-debug-apk` artifact from the run.
There is no Gradle wrapper jar; CI uses Gradle 8.11.1. Do not build locally on the Mac Studio.

## Known edge cases
- JS-interface calls are checked against the top-level page origin; iframes (MCP app cards) inside a trusted page can still reach the interface.
- Below API 30 the IME inset is approximated.
- Stylus `timestampMs` is `SystemClock.uptimeMillis`-based, not wall clock.
- Share-to-card wiring is not done: the web side emits `ripple:android-share` / `ripple:android-stylus` CustomEvents, but no canvas card consumes them yet.
- `*.local` hosts are spoofable on a hostile LAN.
- The widget URL adds `mode=desk&board=taku` to the brief's `?widget=1&theme=taku`, because Desk mode needs both.
