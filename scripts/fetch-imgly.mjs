// Downloads the background-removal model + ONNX runtime files into public/imgly/ so the site
// serves them itself (no third-party code at runtime). Every chunk is named by its SHA-256 and
// is verified against the pinned manifest in scripts/imgly-resources.json before it is kept.
// Already-downloaded, valid chunks are skipped.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSION = '1.7.0'; // must match the installed @imgly/background-removal
const CDN = `https://staticimgly.com/@imgly/background-removal-data/${VERSION}/dist/`;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'imgly');
const manifest = JSON.parse(readFileSync(join(root, 'scripts', 'imgly-resources.json'), 'utf8'));

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
mkdirSync(out, { recursive: true });

const chunks = Object.values(manifest).flatMap((r) => r.chunks);
let fetched = 0;
for (const { hash, name } of chunks) {
  if (!/^[0-9a-f]{64}$/.test(name) || name !== hash) throw new Error(`unexpected chunk name ${name}`);
  const file = join(out, name);
  if (existsSync(file) && sha(readFileSync(file)) === hash) continue;
  let buf;
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(CDN + name);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      buf = Buffer.from(await r.arrayBuffer());
      break;
    } catch (e) {
      if (attempt >= 3) throw new Error(`download failed for ${name}: ${e.message}`);
    }
  }
  if (sha(buf) !== hash) throw new Error(`hash mismatch for ${name} — refusing to use it`);
  writeFileSync(file, buf);
  fetched++;
}
writeFileSync(join(out, 'resources.json'), JSON.stringify(manifest));
console.log(`imgly: ${chunks.length} chunks verified (${fetched} downloaded) → public/imgly/`);
