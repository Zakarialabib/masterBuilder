// examples/generate.ts
// Generates N varied, schema-valid channel source manifests for load/soak
// testing the board, registry, and proxy. Every manifest is validated through
// `defineSource`, so a successful run is itself an end-to-end SDK test.
//
//   npm run generate 10        # write 10 manifests to examples/generated/manifests.json
//   npm run generate 3 --print # also print to stdout
import { defineSource, type ChannelFeedKind, type ChannelSourceManifest } from '../src';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const KINDS: ChannelFeedKind[] = [
  'video',
  'audio',
  'image',
  'live',
  'rss',
  'weather',
  'web',
  'playlist',
];

const SAMPLES: Record<Exclude<ChannelFeedKind, 'playlist'>, { uri?: string; url?: string }> = {
  video: { uri: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8' },
  audio: { uri: 'https://stream.example.com/radio.mp3' },
  image: { url: 'https://picsum.photos/1920/1080' },
  live: { uri: 'rtsp://example.com/cam' },
  rss: { url: 'https://feeds.bbci.co.uk/news/rss.xml' },
  weather: { url: 'https://api.open-meteo.com/v1/forecast?latitude=52.52&longitude=13.41&current_weather=true' },
  web: { url: 'https://example.com/board' },
};

function rand(n: number): number {
  return Math.floor(Math.random() * n);
}
function pick<T>(arr: T[]): T {
  return arr[rand(arr.length)];
}

function makeFeed(i: number, kind: Exclude<ChannelFeedKind, 'playlist'>): ChannelSourceManifest['feeds'][number] {
  const sample = SAMPLES[kind];
  const base = {
    id: `f${i}-${kind}`,
    name: `${kind} ${i}`,
    kind,
    capabilities: { kiosk: true },
  };
  return kind === 'video' || kind === 'audio' || kind === 'live'
    ? { ...base, uri: sample.uri }
    : { ...base, url: sample.url };
}

export function generateManifest(seed: number): ChannelSourceManifest {
  const kindCount = 1 + rand(3);
  const baseKinds = Array.from(
    new Set(Array.from({ length: kindCount }, () => pick(KINDS.filter((k) => k !== 'playlist'))) as Exclude<ChannelFeedKind, 'playlist'>[])
  );
  const feeds = baseKinds.map((k, i) => makeFeed(i, k));

  // Optionally wrap the generated feeds in a playlist.
  if (rand(2) === 0) {
    feeds.push({
      id: 'loop',
      name: 'Auto Playlist',
      kind: 'playlist',
      items: feeds.slice(0, 3).map((f) => ({ feedId: f.id })),
    });
    baseKinds.push('playlist');
  }

  return defineSource({
    id: `com.test.generated.${seed}`,
    name: `Generated ${seed}`,
    version: '1.0.0',
    description: 'Auto-generated test manifest.',
    provides: baseKinds,
    feeds,
  });
}

const args = process.argv.slice(2);
const count = Number(args[0] ?? 5);
const shouldPrint = args.includes('--print');

const manifests = Array.from({ length: count }, (_, i) => generateManifest(i + 1));

const here = dirname(fileURLToPath(import.meta.url));
mkdirSync(join(here, 'generated'), { recursive: true });
writeFileSync(
  join(here, 'generated', 'manifests.json'),
  JSON.stringify(manifests, null, 2)
);

if (shouldPrint) {
  // eslint-disable-next-line no-console
  console.log(JSON.stringify(manifests, null, 2));
}
// eslint-disable-next-line no-console
console.log(`Generated ${manifests.length} valid manifests -> examples/generated/manifests.json`);
