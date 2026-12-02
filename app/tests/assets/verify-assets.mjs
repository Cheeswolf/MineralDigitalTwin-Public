// T06 asset provenance check: file hashes must match the manifest.
// Run: node --experimental-strip-types tests/assets/verify-assets.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ASSET_MANIFEST } from '../../web/src/data/assetManifest.ts';

const root = path.resolve(import.meta.dirname, '../../web/public/models');
const out = path.resolve(import.meta.dirname, '../task-007/assets-verify.json');
const results = Object.values(ASSET_MANIFEST).map((asset) => {
  const file = path.join(root, asset.file);
  const bytes = fs.statSync(file).size;
  const sha256 = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  return {
    id: asset.id,
    file: asset.file,
    manifestBytes: asset.bytes,
    actualBytes: bytes,
    manifestSha256: asset.sha256,
    actualSha256: sha256,
    bytesMatch: bytes === asset.bytes,
    sha256Match: sha256 === asset.sha256,
    license: asset.license,
    sourcePage: asset.page,
  };
});
const ok = results.every((r) => r.bytesMatch && r.sha256Match);
fs.writeFileSync(out, JSON.stringify({ checkedAt: new Date().toISOString(), ok, results }, null, 2));
console.log(JSON.stringify({ okay: ok, assets: results.map((r) => ({ id: r.id, bytesMatch: r.bytesMatch, sha256Match: r.sha256Match })) }, null, 2));
process.exit(ok ? 0 : 1);

