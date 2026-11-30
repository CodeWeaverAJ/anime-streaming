// Demo HLS streams — LEGAL, public test streams only.
// These are NOT anime episodes. They exist so the hls.js player, quality
// selector and playback can be tested without any copyrighted video.
// To play your OWN legal video, convert it to HLS with FFmpeg (see README.md)
// and point the player at your own .m3u8 URL.

export interface DemoStream {
  id: string;
  label: string;
  description: string;
  url: string;
}

export const DEMO_STREAMS: DemoStream[] = [
  {
    id: "mux",
    label: "Mux test stream",
    description: "Multi-quality HLS test stream (Big Buck Bunny)",
    url: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
  },
  {
    id: "sintel",
    label: "Sintel (Blender open movie)",
    description: "Open-source Blender film, HLS via Akamai test CDN",
    url: "https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8",
  },
  {
    id: "bipbop",
    label: "Apple BipBop test stream",
    description: "Apple's official HLS example stream",
    url: "https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_hevc/master.m3u8",
  },
  {
    id: "tears-of-steel",
    label: "Tears of Steel (Blender open movie)",
    description: "Open-source Blender film, HLS via Unified Streaming demo",
    url: "https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8",
  },
];
