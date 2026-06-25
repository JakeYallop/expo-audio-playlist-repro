import { useEffect, useRef } from "react";
import { Button, SafeAreaView, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useAudioPlaylist, useAudioPlaylistStatus } from "expo-audio";

// Short public-domain clips so auto-advance is observable within seconds.
// Mixed schemes on purpose: the bug reproduces regardless of http vs https.
// (samplelib.com serves these over both http and https.)
const SOURCES = [
  { uri: "https://download.samplelib.com/mp3/sample-3s.mp3" },
  { uri: "https://download.samplelib.com/mp3/sample-5s.mp3" },
  { uri: "https://download.samplelib.com/mp3/sample-9s.mp3" },
];

export default function App() {
  const playlist = useAudioPlaylist({
    sources: SOURCES,
    loop: "none",
    updateInterval: 10,
  });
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
