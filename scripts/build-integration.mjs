// Puts the built panel where the integration serves it: custom_components/simui/frontend/.
// Home Assistant sends a `.gz` beside a file by itself when the browser takes it.
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const from = process.argv[2] ?? 'dist';
const to = process.argv[3] ?? 'custom_components/simui/frontend';
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });

let raw = 0, zipped = 0;
for (const f of readdirSync(to, { recursive: true, withFileTypes: true })) {
  if (!f.isFile()) continue;
  const path = join(f.parentPath, f.name);
  const data = readFileSync(path);
  // No time stamp inside, so the same source always gives the same bytes.
  const gz = gzipSync(data, { level: 9 });
  writeFileSync(`${path}.gz`, gz);
  if (f.name === 'simui-panel.js') console.log(`first load: ${(data.length / 1024).toFixed(0)} KB, ${(gz.length / 1024).toFixed(0)} KB sent`);
  raw += data.length; zipped += gz.length;
}
console.log(`everything: ${(raw / 1024).toFixed(0)} KB, ${(zipped / 1024).toFixed(0)} KB sent`);
