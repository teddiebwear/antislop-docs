import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { handleMcpBridgeRequest } from './mcp/bridge/handler.ts';

function mcpBridgePlugin(): Plugin {
  const attach = (middlewares: {
    use: (
      fn: (
        req: import('node:http').IncomingMessage,
        res: import('node:http').ServerResponse,
        next: () => void
      ) => void
    ) => void;
  }) => {
    middlewares.use((req, res, next) => {
      if (!req.url?.startsWith('/api/mcp')) {
        next();
        return;
      }
      handleMcpBridgeRequest(req, res)
        .then((handled) => {
          if (!handled) next();
        })
        .catch((err) => {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({ error: err instanceof Error ? err.message : String(err) })
          );
        });
    });
  };

  return {
    name: 'antislop-mcp-bridge',
    configureServer(server) {
      attach(server.middlewares);
    },
    configurePreviewServer(server) {
      attach(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), mcpBridgePlugin()],
  worker: {
    format: 'es',
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react') || id.includes('react-dom')) return 'vendor-react';
            if (id.includes('@tiptap') || id.includes('prosemirror')) return 'vendor-tiptap';
            if (id.includes('docx') || id.includes('mammoth') || id.includes('jszip')) {
              return 'vendor-docx';
            }
            if (id.includes('lucide-react')) return 'vendor-icons';
          }
          return undefined;
        },
      },
    },
  },
});
