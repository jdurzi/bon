// Bundles the server, so the image needs no packages except the ones with native code.
import { build } from 'esbuild';

await build({
  entryPoints: ['src/server/main.ts', 'src/server/ocr-child.ts'],
  outdir: 'dist/server',
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  external: ['@napi-rs/canvas', 'better-sqlite3', 'onnxruntime-node', 'ppu-paddle-ocr'],
  // Some bundled packages still call require().
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
});
