// Cloudflare Workers entry for the web app (Expo Router server output). `npm run web:build`
// copies this file to dist/server/_worker.js, next to the server bundle it loads.
//
// Static files in dist/client are served by Workers Static Assets before this runs (free, and
// not counted against the request limit). Everything else is server-rendered by expo-server,
// which loads dist/server's files as modules uploaded alongside this one (see wrangler.jsonc).
import { createRequestHandler } from 'expo-server/adapter/workerd';

// Evaluate the 2.7 MB server bundle at startup (Workers allow 1 s of startup CPU) instead of
// inside the first request: loading it takes ~25 ms of CPU, more than the Free plan's 10 ms per
// request. expo-server's own import() of the same module then gets this instance.
// eslint-disable-next-line import/no-unresolved -- resolved in dist/server at build time
import './_expo/server/render.js';

const handler = createRequestHandler({ build: '.' });

export default { fetch: handler };
