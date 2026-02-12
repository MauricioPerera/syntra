import { Hono } from 'hono';
import type { AppContext } from '../app.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { acquireServer, releaseServer } from './server.js';
import { extractAndVerifyApiKey } from './middleware.js';

export const mcpRoute = new Hono<AppContext>();

mcpRoute.all('/', async (c) => {
  // Authenticate via API key
  await extractAndVerifyApiKey(c.req.raw);

  // Acquire a pre-warmed server from the pool
  const server = acquireServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless mode
  });

  await server.connect(transport);
  const response = await transport.handleRequest(c.req.raw);

  // Close transport + return server to pool after response is consumed.
  // server.close() disconnects the transport and sets _transport = undefined,
  // allowing the server to be reconnected to a new transport later.
  if (response.body) {
    const [passthrough, monitor] = response.body.tee();
    monitor.pipeTo(new WritableStream()).finally(() => {
      server.close().then(() => releaseServer(server));
    });
    return new Response(passthrough, {
      status: response.status,
      headers: response.headers,
    });
  }

  await server.close();
  releaseServer(server);
  return response;
});
