// SDK manifest types — the authoring contract for SignSync channel sources.
// This is a focused, self-contained copy of the app's manifest contract
// (src/core/channels/manifest/types.ts) so source authors can build manifests
// without depending on the full app. The app re-validates every manifest with
// its own zod schema, so keep the two in sync.

export type ChannelFeedKind =
  | 'video'
  | 'audio'
  | 'image'
  | 'live'
  | 'rss'
  | 'weather'
  | 'web'
  | 'playlist';

export interface ChannelFeedRef {
  feedId: string;
  name?: string;
}

export type PtzDirection =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'zoom-in'
  | 'zoom-out'
  | 'home';

export interface CameraCapabilities {
  ptz?: PtzDirection[];
  snapshot?: boolean;
  presets?: boolean;
  recording?: boolean;
  motionZones?: boolean;
}

export interface FeedCapabilities {
  camera?: CameraCapabilities;
  loop?: boolean;
  requiresNetwork?: boolean;
  kiosk?: boolean;
}

export interface ChannelFeed {
  id: string;
  name: string;
  kind: ChannelFeedKind;
  uri?: string;
  url?: string;
  items?: ChannelFeedRef[];
  metadata?: Record<string, unknown>;
  capabilities?: FeedCapabilities;
}

export interface ChannelManifestAuth {
  type: 'none' | 'bearer';
  token?: string;
}

export interface SourceConfigField {
  key: string;
  label: string;
  type: 'string' | 'number' | 'boolean' | 'select';
  required?: boolean;
  default?: string | number | boolean;
  options?: { label: string; value: string }[];
  secret?: boolean;
  hint?: string;
}

export interface ChannelSourceManifest {
  id: string;
  name: string;
  version: string;
  manifestVersion?: number;
  description?: string;
  icon?: string;
  provides: ChannelFeedKind[];
  feeds: ChannelFeed[];
  baseUrl?: string;
  refreshInterval?: number;
  auth?: ChannelManifestAuth;
  config?: SourceConfigField[];
}
