import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { formatBytes, PACK_CATALOG } from './packCatalog';

test('formatBytes formats zero as 0 B by default and supports custom zero label', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(-5), '0 B');
  assert.equal(formatBytes(0, 'Built-in'), 'Built-in');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB');
});

test('all offline packs match public/packs files and byte totals exactly', () => {
  const publicDir = path.resolve(import.meta.dirname, '../../public');
  for (const pack of PACK_CATALOG) {
    let sum = 0;
    for (const file of pack.files) {
      sum += file.bytes;
      const targets = file.parts && file.parts.length > 0 ? file.parts : [{ url: file.url, bytes: file.bytes }];
      let partSum = 0;
      for (const target of targets) {
        partSum += target.bytes;
        const diskPath = path.join(publicDir, target.url.replace(/^\//, ''));
        assert.ok(fs.existsSync(diskPath), `Missing pack asset: ${target.url}`);
        const actualSize = fs.statSync(diskPath).size;
        assert.equal(actualSize, target.bytes, `Byte size mismatch for ${target.url}`);
      }
      assert.equal(partSum, file.bytes, `Part sum mismatch for ${file.url}`);
    }
    assert.equal(sum, pack.totalBytes, `Total bytes mismatch for pack ${pack.id}`);
  }
});
