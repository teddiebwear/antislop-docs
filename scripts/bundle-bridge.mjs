import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const outTargets = [
  path.resolve('dist-mcp/bridge-bundle.cjs'),
  path.resolve('src-tauri/resources/bridge.cjs'),
];

for (const target of outTargets) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
}

await build({
  entryPoints: [path.resolve('mcp/bridge/server.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  outfile: outTargets[0],
  banner: {
    js: '// Bundled AntiSlop MCP + AI Bridge (self-contained CJS)',
  },
  define: {
    'import.meta.url': 'undefined',
  },
  logLevel: 'info',
});

// Ensure direct-run entry launches the bridge automatically when bundled to CJS
const bundled = fs.readFileSync(outTargets[0], 'utf-8');
const runnerTail = `\nif (typeof require !== 'undefined' && require.main === module) { startMcpBridgeServer(); }\n`;
const finalCode = bundled.includes('require.main === module') ? bundled : `${bundled}${runnerTail}`;

for (const target of outTargets) {
  fs.writeFileSync(target, finalCode, 'utf-8');
}

console.log(`Bundled bridge written to:\n  - ${outTargets.join('\n  - ')}`);
