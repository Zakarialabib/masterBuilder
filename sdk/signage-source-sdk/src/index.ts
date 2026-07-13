// @signsync/source-sdk — author SignSync channel sources.
//
// Quick start:
//   import { defineSource, listen } from '@signsync/source-sdk';
//   const manifest = defineSource({ id, name, version, feeds: [...] });
//   listen(manifest, 3000);
//
// The app validates every manifest with its own schema, so the contract here
// mirrors src/core/channels/manifest/{types,schema}.ts. No Stremio code is used.
export * from './types';
export { defineSource, type SourceDefinition } from './define';
export {
  validateManifest,
  channelSourceManifestSchema,
  channelFeedSchema,
  sourceConfigFieldSchema,
} from './schema';
export { serveManifest, listen, type ServeOptions } from './serve';
