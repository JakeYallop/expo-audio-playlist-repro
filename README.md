# expo-audio `useAudioPlaylist` auto-advance repro

Minimal reproducible example for an `expo-audio` bug: `useAudioPlaylist` does not
auto-advance to the next track on iOS. When the first track finishes,
`currentIndex` stays `0`, `trackChanged` never fires, and playback stops as if
the whole queue ended.

See [`ISSUE.md`](./ISSUE.md) for the full write-up to file against
[expo/expo](https://github.com/expo/expo/issues).

## Versions

```
expo:        ~55.0.23
expo-audio:  ~55.0.14
react:        19.2.0
react-native: 0.83.6
```

## Run it

This is a **native** bug, so it needs a development build — not Expo Go, and not
the web preview (web uses a different `<audio>`-element implementation that does
not exhibit the bug).

```bash
npm install
npx expo prebuild
npx expo run:ios     # or: npx expo run:android
```

`app.json` already enables cleartext traffic (iOS `NSAllowsArbitraryLoads`,
Android `usesCleartextTraffic`) so the one plain-`http://` source loads; that
source is only there to show the bug is independent of http vs https.

## Reproduce

1. Tap **Play (from track 0)**.
2. Watch the on-screen `currentIndex` and the Metro console.

**Expected:** track 0 → track 1 → track 2 automatically, `currentIndex` advancing
`0 → 1 → 2`, with a `[trackChanged]` log at each boundary.

**Actual:** track 0 plays, finishes, emits `didJustFinish: true` /
`playing: false` at `currentIndex: 0`, and stops. No `[trackChanged]`. Tracks 1
and 2 never play.

Tapping **Manual `next()`** *does* advance and play track 1 — so the queue and
sources are valid; only the automatic advance on finish is broken.
