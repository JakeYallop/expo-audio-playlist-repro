# expo-audio `useAudioPlaylist` auto-advance repro

Minimal reproducible example for an `expo-audio` bug: `useAudioPlaylist`
auto-advances from track 0 to track 1 on iOS, but then **stalls on track 1** and
never advances to track 2. The first `[trackChanged]` (`0 → 1`) fires, after
which `currentIndex` stays `1`, no further `[trackChanged]` fires, and no
terminal `didJustFinish` is emitted — even though audio keeps playing.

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
pnpm install
npx expo prebuild
npx expo run:ios
```

## Reproduce

1. Tap **Play (from track 0)**.
2. Watch the on-screen `currentIndex` and the Metro console.

**Expected:** track 0 → track 1 → track 2 automatically, `currentIndex` advancing
`0 → 1 → 2`, with a `[trackChanged]` log at each boundary.

**Actual:** track 0 plays and auto-advances to track 1 (`[trackChanged]
{ currentIndex: 1 }` fires) — but it then stalls: `currentIndex` stays `1`, no
`[trackChanged] { currentIndex: 2 }` fires, and no terminal `didJustFinish` is
emitted. Track 2 never plays via auto-advance, despite audio still playing in
the background.

Tapping **Manual `next()`** *does* advance and play the next track — so the queue
and sources are valid; only the automatic advance past the first transition is
broken.
