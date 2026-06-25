# `expo-audio`: `useAudioPlaylist` does not auto-advance — `currentIndex` / `trackChanged` never fire when a track finishes (iOS, SDK 55)

## Summary

When using `useAudioPlaylist` with a queue of multiple sources and the default
`loop: 'none'`, the playlist plays the **first** track but never advances to the
next one. When the first track finishes:

- `currentIndex` stays `0` for the lifetime of the queue,
- the `trackChanged` event is **never** emitted,
- `playlistStatusUpdate` emits a `didJustFinish: true` with `playing: false`
  (as if the **whole queue** ended) right after track 0 ends, rather than
  continuing on to track 1.

So a 3-track playlist behaves as if it only ever had 1 track. The native player
stops after the first source instead of sequencing through the queue.

This looks like the same underlying problem as #43819, but that report was
closed as `needs-mre`. This issue includes a complete, self-contained MRE that
uses **publicly hosted remote sources** so it can be reproduced without any
proprietary audio files.

A runnable repository for this MRE is available here: <!-- TODO: add repo URL -->

### Which package versions

```sh
expo:       ~55.0.23
expo-audio: ~55.0.14   (also reproduces on 55.0.8)
react:       19.2.0
react-native: 0.83.6
```

- **Platform that fails:** iOS (physical device + simulator)
- Reproduces with both `https://` and plain `http://` sources (see the note on
  cleartext below — make sure HTTP is actually allowed, otherwise the source
  silently fails to load and is easily mistaken for this bug).

### Expected behavior

With three sources and `loop: 'none'`, calling `play()` once should:

1. play track 0,
2. when track 0 finishes, automatically advance to track 1 — emitting
   `trackChanged` and a status update with `currentIndex: 1, playing: true`,
3. repeat for track 2,
4. only after track 2 finishes emit the terminal `didJustFinish: true` with
   `playing: false`.

### Actual behavior

1. Track 0 plays.
2. Track 0 finishes → status update fires with `currentIndex: 0`,
   `didJustFinish: true`, `playing: false`.
3. `currentIndex` never becomes `1`. `trackChanged` never fires. Tracks 1 and 2
   are never played. Playback stops.

---

## Minimal reproducible example

Clone the repro repo and install:

```bash
git clone <!-- TODO: repo URL --> expo-audio-playlist-repro
cd expo-audio-playlist-repro
npm install
```

Because the MRE uses one plain-`http://` source to show the bug is independent
of scheme, the included `app.json` already allows cleartext traffic (otherwise
iOS ATS / Android blocks the HTTP load and you'll see a *different* failure):

```jsonc
// app.json
{
  "expo": {
    "ios": {
      "infoPlist": {
        "NSAppTransportSecurity": { "NSAllowsArbitraryLoads": true }
      }
    },
    "android": {
      "usesCleartextTraffic": true
    }
  }
}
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
import { useAudioPlaylist, useAudioPlaylistStatus } from "expo-audio";

// Short public-domain clips so auto-advance is observable within seconds.
// Mixed schemes on purpose: the bug reproduces regardless of http vs https.
// (samplelib.com serves these over both http and https.)
const SOURCES = [
  { uri: "https://download.samplelib.com/mp3/sample-3s.mp3" }, // ~3s, https
  { uri: "http://download.samplelib.com/mp3/sample-6s.mp3" },  // ~6s, plain http
  { uri: "https://download.samplelib.com/mp3/sample-9s.mp3" }, // ~9s, https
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
    // This listener NEVER fires on iOS — that's the bug.
    const trackSub = playlist.addListener("trackChanged", (d) =>
      console.log("[trackChanged]", d)
    );
    return () => {
      statusSub.remove();
      trackSub.remove();
    };
  }, [playlist]);

  return (
    <SafeAreaView style={{ flex: 1, justifyContent: "center", gap: 24, padding: 24 }}>
      <View style={{ gap: 4 }}>
        <Text>currentIndex: {status.currentIndex}</Text>
        <Text>trackCount: {status.trackCount}</Text>
        <Text>playing: {String(status.playing)}</Text>
        <Text>didJustFinish: {String(status.didJustFinish)}</Text>
      </View>

      <Button title="Play (from track 0)" onPress={() => { playlist.skipTo(0); playlist.play(); }} />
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

Track 0 plays for ~3s, finishes, and playback stops. `currentIndex` stays `0`
and `trackChanged` never logs:

```text
[status] { currentIndex: 0, trackCount: 3, playing: false, didJustFinish: false, isLoaded: false }
[status] { currentIndex: 0, trackCount: 3, playing: true,  didJustFinish: false, isLoaded: true  }
[status] { currentIndex: 0, trackCount: 3, playing: false, didJustFinish: true,  isLoaded: true  }
# ...nothing further. No currentIndex: 1. No [trackChanged]. Tracks 1 & 2 never play.
```

Tapping **Manual `next()`** *does* move to track 1 and play it, so the queue
itself is intact and the sources are valid — only the **automatic** advance on
track-finish is broken.

### Additional notes

- Tried `loop: 'all'` — same result: it does not wrap to the next track, it just
  re-fires `didJustFinish` for index 0.
- The single-`http://` source loads fine once cleartext is allowed, confirming
  this is unrelated to the source scheme — auto-advance fails identically for
  `https` sources.
- Happy to test patches / provide additional logs.
