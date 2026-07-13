// Zod validator for the SDK manifest contract. Mirrors the app's
// src/core/channels/manifest/schema.ts so authors get the same errors locally.
import { z } from 'zod';
import type { ChannelSourceManifest } from './types';

export const channelFeedKindSchema = z.enum([
  'video',
  'audio',
  'image',
  'live',
  'rss',
  'weather',
  'web',
  'playlist',
]);

export const channelFeedRefSchema = z.object({
  feedId: z.string().min(1),
  name: z.string().optional(),
});

export const ptzDirectionSchema = z.enum([
  'up',
  'down',
  'left',
  'right',
  'zoom-in',
  'zoom-out',
  'home',
]);

export const cameraCapabilitiesSchema = z.object({
  ptz: z.array(ptzDirectionSchema).optional(),
  snapshot: z.boolean().optional(),
  presets: z.boolean().optional(),
  recording: z.boolean().optional(),
  motionZones: z.boolean().optional(),
});

export const feedCapabilitiesSchema = z.object({
  camera: cameraCapabilitiesSchema.optional(),
  loop: z.boolean().optional(),
  requiresNetwork: z.boolean().optional(),
  kiosk: z.boolean().optional(),
});

export const channelFeedSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    kind: channelFeedKindSchema,
    uri: z.string().optional(),
    url: z.string().optional(),
    items: z.array(channelFeedRefSchema).optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
    capabilities: feedCapabilitiesSchema.optional(),
  })
  .superRefine((feed, ctx) => {
    const needsUri = feed.kind === 'video' || feed.kind === 'audio' || feed.kind === 'live';
    const needsUrl = feed.kind === 'rss' || feed.kind === 'web' || feed.kind === 'weather';
    if (needsUri && !feed.uri) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Feed of kind '${feed.kind}' requires a 'uri'`,
        path: ['uri'],
      });
    }
    if (needsUrl && !feed.url) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Feed of kind '${feed.kind}' requires a 'url'`,
        path: ['url'],
      });
    }
    if (feed.kind === 'playlist' && (!feed.items || feed.items.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Feed of kind 'playlist' requires non-empty 'items'`,
        path: ['items'],
      });
    }
  });

export const channelManifestAuthSchema = z
  .object({
    type: z.enum(['none', 'bearer']),
    token: z.string().optional(),
  })
  .default({ type: 'none' });

export const sourceConfigFieldSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  type: z.enum(['string', 'number', 'boolean', 'select']),
  required: z.boolean().optional(),
  default: z.union([z.string(), z.number(), z.boolean()]).optional(),
  options: z.array(z.object({ label: z.string(), value: z.string() })).optional(),
  secret: z.boolean().optional(),
  hint: z.string().optional(),
});

export const channelSourceManifestSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    version: z.string().min(1),
    manifestVersion: z.number().int().positive().optional(),
    description: z.string().optional(),
    icon: z.string().optional(),
    provides: z.array(channelFeedKindSchema).min(1),
    feeds: z.array(channelFeedSchema).min(1),
    baseUrl: z.string().optional(),
    refreshInterval: z.number().int().positive().optional(),
    auth: channelManifestAuthSchema.optional(),
    config: z.array(sourceConfigFieldSchema).optional(),
  })
  .superRefine((manifest, ctx) => {
    const provided = new Set(manifest.provides);
    for (const feed of manifest.feeds) {
      if (!provided.has(feed.kind)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Feed '${feed.id}' has kind '${feed.kind}' not declared in 'provides'`,
          path: ['feeds'],
        });
      }
    }
    const ids = new Set<string>();
    for (const feed of manifest.feeds) {
      if (ids.has(feed.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate feed id '${feed.id}'`,
          path: ['feeds'],
        });
      }
      ids.add(feed.id);
    }
  });

export type ChannelSourceManifestParsed = z.infer<typeof channelSourceManifestSchema>;

/** Validate a raw manifest object, throwing on invalid. */
export function validateManifest(obj: unknown): ChannelSourceManifest {
  return channelSourceManifestSchema.parse(obj) as ChannelSourceManifest;
}
