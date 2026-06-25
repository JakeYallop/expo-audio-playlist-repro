# `expo-audio`: `useAudioPlaylist` auto-advance stalls after the first track — advances 0 → 1 but never 1 → 2 (iOS, SDK 55)

## Summary

When using `useAudioPlaylist` with a queue of three sources and the default
`loop: 'none'`, the playlist plays track 0 and **does** auto-advance to track 1
— but it then **stalls on track 1** and never advances to track 2.

Concretely, after a single `play()`:

- the first auto-advance works: `trackChanged { currentIndex: 1, previousIndex: 0 }` fires,
- after that `currentIndex` stays `1` for the lifetime of the queue,
- no further `trackChanged` is emitted (`currentIndex: 2` never arrives),
- no terminal `didJustFinish: true` is emitted for the queue,

even though audio is still audibly playing in the background. So a 3-track
playlist only ever sequences through the first two tracks; the third never plays
via automatic advance.

This looks related to #43819, which was closed as `needs-mre`. This issue
includes a complete, self-contained MRE that uses **publicly hosted remote
sources** so it can be reproduced without any proprietary audio files.

A runnable repository for this MRE is available here: <!-- TODO: add repo URL -->

### Which package versions

```sh
expo:       ~55.0.23
expo-audio: ~55.0.14   (also reproduces on 55.0.8)
react:       19.2.0
react-native: 0.83.6
```

- **Platform that fails:** iOS (physical device + simulator)

### Expected behavior

With three sources and `loop: 'none'`, calling `play()` once should:

1. play track 0,
2. when track 0 finishes, advance to track 1 — emitting `trackChanged` and a
   status update with `currentIndex: 1, playing: true`,
3. when track 1 finishes, advance to track 2 — emitting `trackChanged` and a
   status update with `currentIndex: 2, playing: true`,
4. only after track 2 finishes emit the terminal `didJustFinish: true` with
   `playing: false`.

### Actual behavior

1. Track 0 plays.
2. Track 0 finishes → the playlist advances to track 1: `trackChanged
   { currentIndex: 1, previousIndex: 0 }` fires and the status updates to
   `currentIndex: 1, playing: true`. ✅ **This first transition works.**
3. Track 1 plays, but it then **stalls**: `currentIndex` stays `1`, no
   `trackChanged { currentIndex: 2 }` is ever emitted, and no terminal
   `didJustFinish: true` is emitted. Track 2 never plays via auto-advance —
   despite audio still playing in the background.

Tapping **Manual `next()`** *does* move forward and play the next track, so the
queue itself is intact and the sources are valid — only the **automatic**
advance past the first transition is broken.

---

## Minimal reproducible example

Clone the repro repo and install:

```bash
git clone <!-- TODO: repo URL --> expo-audio-playlist-repro
cd expo-audio-playlist-repro
pnpm install
```

This needs a development build (config-plugin / native config), not Expo Go:

```bash
npx expo prebuild
npx expo run:ios
```

### `App.tsx`

```tsx
import { useEffect, useRef } from "react";
import { Button, SafeAreaView, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useAudioPlaylist, useAudioPlaylistStatus } from "expo-audio";

// Short public-domain clips so auto-advance is observable within seconds.
// (samplelib.com serves these over https.)
const SOURCES = [
  { uri: "https://download.samplelib.com/mp3/sample-3s.mp3" },
  { uri: "https://download.samplelib.com/mp3/sample-5s.mp3" },
  { uri: "https://download.samplelib.com/mp3/sample-9s.mp3" },
];

export default function App() {
  const playlist = useAudioPlaylist({ sources: SOURCES, loop: "none" });
  const status = useAudioPlaylistStatus(playlist);

  // Log every distinct native status change + every trackChanged event.
  const lastSig = useRef("");
  useEffect(() => {
    const statusSub = playlist.addListener("playlistStatusUpdate", (s) => {
      const sig = `${s.currentIndex}|${s.playing}|${s.didJustFinish}|${s.isLoaded}`;
      if (sig === lastSig.current) return;
      lastSig.current = sig;
      console.log("[status]", {
        currentIndex: s.currentIndex,
        trackCount: s.trackCount,
        playing: s.playing,
        didJustFinish: s.didJustFinish,
        isLoaded: s.isLoaded,
      });
    });
    // trackChanged fires once for the first auto-advance (0 -> 1) but never
    // again — playback stalls at track 1 and never advances to 2. That's the bug.
    const trackSub = playlist.addListener("trackChanged", (d) =>
      console.log("[trackChanged]", d),
    );
    return () => {
      statusSub.remove();
      trackSub.remove();
    };
  }, [playlist]);

  return (
    <SafeAreaView
      style={{ flex: 1, justifyContent: "center", gap: 24, padding: 24 }}
    >
      <StatusBar style="auto" />
      <View style={{ gap: 4 }}>
        <Text>currentIndex: {status.currentIndex}</Text>
        <Text>trackCount: {status.trackCount}</Text>
        <Text>playing: {String(status.playing)}</Text>
        <Text>didJustFinish: {String(status.didJustFinish)}</Text>
      </View>

      <Button
        title="Play (from track 0)"
        onPress={() => {
          playlist.skipTo(0);
          playlist.play();
        }}
      />
      <Button title="Pause" onPress={() => playlist.pause()} />
      <Button title="Manual next()" onPress={() => playlist.next()} />
    </SafeAreaView>
  );
}
```

### Steps to reproduce

1. Run the dev build on iOS.
2. Tap **Play (from track 0)**.
3. Watch the on-screen `currentIndex` and the Metro console.

### Observed console output

Track 0 plays, auto-advances to track 1, then playback stalls on track 1:
`currentIndex` stays `1`, and neither `trackChanged { currentIndex: 2 }` nor a
terminal `didJustFinish` is ever emitted.

```text
[status]       { currentIndex: 0, didJustFinish: false, isLoaded: false, playing: false, trackCount: 3 }
[trackChanged] { currentIndex: 0, previousIndex: 0 }
[status]       { currentIndex: 0, didJustFinish: false, isLoaded: true,  playing: false, trackCount: 3 }
[status]       { currentIndex: 0, didJustFinish: false, isLoaded: true,  playing: true,  trackCount: 3 }
[trackChanged] { currentIndex: 1, previousIndex: 0 }   # <-- 0 -> 1 auto-advance works
[status]       { currentIndex: 1, didJustFinish: false, isLoaded: true,  playing: true,  trackCount: 3 }
[status]       { currentIndex: 1, didJustFinish: false, isLoaded: true,  playing: false, trackCount: 3 }
[status]       { currentIndex: 1, didJustFinish: false, isLoaded: true,  playing: true,  trackCount: 3 }
[status]       { currentIndex: 1, didJustFinish: false, isLoaded: true,  playing: false, trackCount: 3 }
[status]       { currentIndex: 1, didJustFinish: false, isLoaded: true,  playing: true,  trackCount: 3 }
[status]       { currentIndex: 1, didJustFinish: false, isLoaded: false, playing: false, trackCount: 3 }
# ...nothing further. No currentIndex: 2. No second [trackChanged]. Track 2 never auto-plays.
```

### Additional notes

- The first auto-advance (0 → 1) works; only the second (1 → 2) is broken.
- Tapping **Manual `next()`** advances correctly, confirming the queue and the
  sources are valid.
- Audio is audibly still playing in the background while `currentIndex` remains
  stuck at `1`.
- Happy to test patches / provide additional logs.
