// defineSource — the primary authoring helper. Fills sensible defaults
// (manifestVersion: 1, refreshInterval: 300, provides derived from feeds) and
// validates the result before returning it.
import type { ChannelFeedKind, ChannelSourceManifest } from './types';
import { channelSourceManifestSchema } from './schema';

export type SourceDefinition = Omit<ChannelSourceManifest, 'manifestVersion' | 'provides'> & {
  /** Optional; derived from feed kinds when omitted. */
  provides?: ChannelFeedKind[];
};

function deriveProvides(feeds: ChannelSourceManifest['feeds']): ChannelFeedKind[] {
  return [...new Set(feeds.map((f) => f.kind))];
}

/**
 * Build and validate a channel source manifest.
 * @example
 * const manifest = defineSource({
 *   id: 'com.example.weather',
 *   name: 'Example Weather',
 *   version: '1.0.0',
 *   feeds: [{ id: 'w1', name: 'Weather', kind: 'weather', url: 'https://api...' }],
 * });
 */
export function defineSource(def: SourceDefinition): ChannelSourceManifest {
  const provides = def.provides ?? deriveProvides(def.feeds);
  const manifest: ChannelSourceManifest = {
    manifestVersion: 1,
    refreshInterval: 300,
    ...def,
    provides,
  };
  // Throws a ZodError on invalid input.
  channelSourceManifestSchema.parse(manifest);
  return manifest;
}
