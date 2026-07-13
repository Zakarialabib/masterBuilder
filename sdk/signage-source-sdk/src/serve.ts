// serveManifest / listen — run a local HTTP server that exposes a manifest,
// so authors can develop and test a source without deploying. Mirrors the
// convenience of Stremio's addon SDK `serveHTTP`.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ChannelSourceManifest } from './types';

export interface ServeOptions {
  /** Path the manifest is served at (default "/manifest.json"). */
  path?: string;
}

/**
 * Returns a Node HTTP request handler that serves the manifest as JSON.
 * Also responds to "/" and the configured path; sets CORS + JSON headers.
 */
export function serveManifest(
  manifest: ChannelSourceManifest,
  opts: ServeOptions = {}
): (req: IncomingMessage, res: ServerResponse) => void {
  const path = opts.path ?? '/manifest.json';
  const body = JSON.stringify(manifest, null, 2);
  return (req, res) => {
    const url = req.url ?? '/';
    const reqPath = url.split('?')[0];
    if (reqPath === '/' || reqPath === path) {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.end(body);
      return;
    }
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'not found' }));
  };
}

/** Start a server for the manifest and log the URL. Node-only convenience. */
export async function listen(
  manifest: ChannelSourceManifest,
  port = 3000,
  opts: ServeOptions = {}
): Promise<{ close: () => void }> {
  const http = await import('node:http');
  const server = http.createServer(serveManifest(manifest, opts));
  await new Promise<void>((resolve) => server.listen(port, resolve));
  const path = opts.path ?? '/manifest.json';
  // eslint-disable-next-line no-console
  console.log(`Source "${manifest.name}" manifest served at http://localhost:${port}${path}`);
  return {
    close: () => server.close(),
  };
}
