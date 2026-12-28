// Packages with native code carry it for every system. Keeps only the part for one processor on Linux.
import { globSync, rmSync } from 'node:fs';

const arch = process.argv[2];
const extra = [
  'better-sqlite3/{deps,src}',
  'better-sqlite3/prebuilds/*.node',
  'onnxruntime-node/bin/*/*/*',
];
const keep = [`better-sqlite3/prebuilds/linux-${arch}.node`, `/linux/${arch}`];
for (const path of globSync(extra, { cwd: 'node_modules' }))
  if (!keep.some((part) => path.endsWith(part)))
    rmSync(`node_modules/${path}`, { recursive: true });
