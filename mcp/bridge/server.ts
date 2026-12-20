import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleMcpBridgeRequest } from './handler.js';

export const DEFAULT_BRIDGE_PORT = Number.parseInt(
  process.env.ANTISLOP_MCP_BRIDGE_PORT ?? '43115',
  10
);

export function startMcpBridgeServer(port = DEFAULT_BRIDGE_PORT): http.Server {
  const server = http.createServer((req, res) => {
    handleMcpBridgeRequest(req, res)
      .then((handled) => {
        if (!handled) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Not found. Use /api/mcp/*' }));
        }
      })
      .catch((err) => {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({ error: err instanceof Error ? err.message : String(err) })
        );
      });
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`AntiSlop MCP Bridge listening on http://127.0.0.1:${port}/api/mcp/health`);
  });

  return server;
}

const isDirectRun =
  typeof import.meta !== 'undefined' &&
  typeof import.meta.url === 'string' &&
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  startMcpBridgeServer();
}
